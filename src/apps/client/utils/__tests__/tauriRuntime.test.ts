// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  isTauri: false,
  tauriFetch: vi.fn(),
  tauriError: vi.fn(async () => {}),
  tauriOpenUrl: vi.fn(async () => {}),
}))

vi.mock('@/shared/config', () => ({
  isTauri: () => mocks.isTauri,
}))
vi.mock('@/shared/config/api', () => ({
  isTauri: () => mocks.isTauri,
}))
vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: mocks.tauriFetch,
}))
vi.mock('@tauri-apps/plugin-log', () => ({
  debug: vi.fn(async () => {}),
  info: vi.fn(async () => {}),
  warn: vi.fn(async () => {}),
  error: mocks.tauriError,
}))
vi.mock('@tauri-apps/plugin-opener', () => ({
  openUrl: mocks.tauriOpenUrl,
}))

import { DesktopOnlyClientError, safeOpenExternalUrl, safeTauriLog, tauriHttpFetch } from '../tauriRuntime'

describe('tauriRuntime', () => {
  beforeEach(() => {
    mocks.isTauri = false
    mocks.tauriFetch.mockClear()
    mocks.tauriError.mockClear()
    mocks.tauriOpenUrl.mockClear()
  })

  it('非 Tauri 环境调用 tauriHttpFetch 直接抛出 DesktopOnlyClientError 且不触达 plugin-http', async () => {
    await expect(tauriHttpFetch('https://api.bilibili.com/x/space/myinfo')).rejects.toThrow(DesktopOnlyClientError)
    expect(mocks.tauriFetch).not.toHaveBeenCalled()
  })

  it('非 Tauri 环境调用 safeTauriLog 与 safeOpenExternalUrl 不触发 Tauri IPC', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

    safeTauriLog.error('test error')
    await safeOpenExternalUrl('https://vtsuru.suki.club')

    expect(mocks.tauriError).not.toHaveBeenCalled()
    expect(mocks.tauriOpenUrl).not.toHaveBeenCalled()
    expect(consoleSpy).toHaveBeenCalledWith('test error')
    expect(openSpy).toHaveBeenCalledWith('https://vtsuru.suki.club', '_blank', 'noopener,noreferrer')

    consoleSpy.mockRestore()
    openSpy.mockRestore()
  })

  it('Tauri 环境下正常委托给底层插件', async () => {
    mocks.isTauri = true
    mocks.tauriFetch.mockResolvedValue(new Response('ok'))

    const resp = await tauriHttpFetch('https://api.bilibili.com/x/space/myinfo')
    expect(await resp.text()).toBe('ok')
    expect(mocks.tauriFetch).toHaveBeenCalledTimes(1)

    await safeOpenExternalUrl('https://vtsuru.suki.club')
    expect(mocks.tauriOpenUrl).toHaveBeenCalledWith('https://vtsuru.suki.club')
  })
})
