import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  canPerformFrontendReload,
  checkRemoteEntryScript,
  clearFrontendUpdatePending,
  extractEntryScriptSrc,
  FRONTEND_RELOAD_COOLDOWN_MS,
  FRONTEND_RELOAD_TARGET_KEY,
  markFrontendUpdatePending,
  pendingFrontendUpdate,
  recordFrontendReload,
} from '../frontendUpdate'

describe('frontendUpdate', () => {
  afterEach(() => {
    clearFrontendUpdatePending()
  })

  it('tracks pending frontend version without overwriting detectedAt on updates', () => {
    expect(pendingFrontendUpdate.value).toBeNull()

    markFrontendUpdatePending('v1', 1000)
    expect(pendingFrontendUpdate.value).toEqual({ version: 'v1', detectedAt: 1000 })

    markFrontendUpdatePending('v2', 5000)
    expect(pendingFrontendUpdate.value).toEqual({ version: 'v2', detectedAt: 1000 })

    clearFrontendUpdatePending()
    expect(pendingFrontendUpdate.value).toBeNull()
  })

  it('enforces reload cooldown window and blocks retrying identical failed target entry', () => {
    expect(canPerformFrontendReload(10_000, null)).toBe(true)
    expect(canPerformFrontendReload(10_000, 'invalid')).toBe(true)
    expect(canPerformFrontendReload(10_000 + FRONTEND_RELOAD_COOLDOWN_MS - 1, '10000')).toBe(false)
    expect(canPerformFrontendReload(10_000 + FRONTEND_RELOAD_COOLDOWN_MS, '10000')).toBe(true)

    // 同一远端入口已尝试刷新但未生效时阻止死循环，直到出现更新的入口指纹
    expect(
      canPerformFrontendReload(
        10_000 + FRONTEND_RELOAD_COOLDOWN_MS * 2,
        '10000',
        '/assets/index-B.js',
        '/assets/index-B.js',
      ),
    ).toBe(false)
    expect(
      canPerformFrontendReload(
        10_000 + FRONTEND_RELOAD_COOLDOWN_MS * 2,
        '10000',
        '/assets/index-C.js',
        '/assets/index-B.js',
      ),
    ).toBe(true)

    // 手动或无 targetSrc 的刷新记录不应抹除已记录的失败入口指纹
    const store: Record<string, string> = {}
    const storage = {
      setItem: (k: string, v: string) => {
        store[k] = v
      },
    }
    recordFrontendReload(storage, 1000, '/assets/index-B.js')
    recordFrontendReload(storage, 2000)
    expect(store[FRONTEND_RELOAD_TARGET_KEY]).toBe('/assets/index-B.js')
  })

  it('extracts module entry script pathname regardless of attribute order', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <script src="/legacy.js"></script>
          <script crossorigin src="/assets/index-BFjSyPtt.js" type="module"></script>
        </head>
      </html>
    `
    expect(extractEntryScriptSrc(html)).toBe('/assets/index-BFjSyPtt.js')

    const fullUrlHtml = `<script type="module" src="https://vtsuru.suki.club/assets/index-NEW999.js"></script>`
    expect(extractEntryScriptSrc(fullUrlHtml)).toBe('/assets/index-NEW999.js')
    expect(extractEntryScriptSrc('<html><body>no module script</body></html>')).toBeNull()
  })

  it('distinguishes changed, unchanged, unavailable, skipped, and timed-out remote entry checks', async () => {
    const unchangedFetch = vi.fn(async () =>
      new Response('<script type="module" crossorigin src="/assets/index-OLD.js"></script>', { status: 200 }),
    ) as unknown as typeof fetch
    await expect(checkRemoteEntryScript('/assets/index-OLD.js', unchangedFetch)).resolves.toEqual({
      status: 'unchanged',
      remoteSrc: '/assets/index-OLD.js',
    })

    const changedFetch = vi.fn(async () =>
      new Response('<script type="module" crossorigin src="/assets/index-NEW.js"></script>', { status: 200 }),
    ) as unknown as typeof fetch
    await expect(checkRemoteEntryScript('/assets/index-OLD.js', changedFetch)).resolves.toEqual({
      status: 'changed',
      remoteSrc: '/assets/index-NEW.js',
    })

    const failingFetch = vi.fn(async () => new Response('err', { status: 503 })) as unknown as typeof fetch
    await expect(checkRemoteEntryScript('/assets/index-OLD.js', failingFetch)).resolves.toEqual({
      status: 'unavailable',
    })

    await expect(checkRemoteEntryScript(null, changedFetch)).resolves.toEqual({
      status: 'skipped',
    })

    const hangingFetch = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })
    }) as unknown as typeof fetch
    await expect(checkRemoteEntryScript('/assets/index-OLD.js', hangingFetch, '/client/', 20)).resolves.toEqual({
      status: 'unavailable',
    })
  })
})
