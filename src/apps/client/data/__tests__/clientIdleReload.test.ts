import { describe, expect, it, vi } from 'vitest'

import type { RemoteEntryAssetCheckResult } from '@/shared/services/frontendUpdate'

import {
  createClientIdleReloadController,
  type ClientIdleReloadDeps,
} from '../clientIdleReloadController'

function createHarness(overrides: Partial<ClientIdleReloadDeps> = {}) {
  let now = 1_000_000
  let pending: { version: string; detectedAt: number } | null = { version: '48723697625', detectedAt: now }
  let activeTasks: string[] = []
  let backgrounded = false
  let editingInput = false
  let lastActivityAt = now - 120_000
  let remoteAsset: RemoteEntryAssetCheckResult = { status: 'changed', remoteSrc: '/assets/index-NEW.js' }
  let canReloadFn: (ts: number, targetSrc?: string | null) => boolean = () => true
  let latestBlockers: string[] = []
  const callOrder: string[] = []

  const deps: ClientIdleReloadDeps = {
    getPendingUpdate: () => pending,
    markUpdatePending: vi.fn((version: string, ts?: number) => {
      pending = { version, detectedAt: ts ?? now }
    }),
    getActiveTaskReasons: () => activeTasks,
    isWindowBackgrounded: async () => backgrounded,
    isEditingInput: () => editingInput,
    getLastUserActivityAt: () => lastActivityAt,
    checkRemoteAsset: vi.fn(async () => remoteAsset),
    canReload: (ts, targetSrc) => canReloadFn(ts, targetSrc),
    markReloaded: vi.fn((_ts, targetSrc) => {
      callOrder.push(`markReloaded:${targetSrc ?? ''}`)
    }),
    prepareReload: vi.fn(async () => {
      callOrder.push('prepareReload')
    }),
    finalizeBeforeReload: vi.fn(async () => {
      callOrder.push('finalizeBeforeReload')
    }),
    reload: vi.fn(() => {
      callOrder.push('reload')
    }),
    now: () => now,
    onBlockersChange: (reasons) => {
      latestBlockers = reasons
    },
    idleStableMs: 10_000,
    userInactiveMs: 60_000,
    htmlProbeIntervalMs: 300_000,
    ...overrides,
  }

  const controller = createClientIdleReloadController(deps)

  return {
    controller,
    deps,
    callOrder,
    advance: (ms: number) => {
      now += ms
    },
    setPending: (value: { version: string; detectedAt: number } | null) => {
      pending = value
    },
    setActiveTasks: (tasks: string[]) => {
      activeTasks = tasks
    },
    setBackgrounded: (value: boolean) => {
      backgrounded = value
    },
    setEditingInput: (value: boolean) => {
      editingInput = value
    },
    setLastActivityAt: (value: number) => {
      lastActivityAt = value
    },
    setRemoteAsset: (value: RemoteEntryAssetCheckResult) => {
      remoteAsset = value
    },
    setCanReload: (value: boolean | ((ts: number, targetSrc?: string | null) => boolean)) => {
      canReloadFn = typeof value === 'function' ? value : () => value
    },
    getLatestBlockers: () => latestBlockers,
  }
}

describe('createClientIdleReloadController', () => {
  it('reloads only after idle stability window passes with no active tasks', async () => {
    const h = createHarness()

    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.reload).not.toHaveBeenCalled()

    h.advance(9_999)
    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.reload).not.toHaveBeenCalled()

    h.advance(1)
    await expect(h.controller.evaluate()).resolves.toBe(true)
    expect(h.callOrder).toEqual([
      'prepareReload',
      'markReloaded:/assets/index-NEW.js',
      'finalizeBeforeReload',
      'reload',
    ])
  })

  it('resets idle stability immediately when notifyBusy or notifyActivity fires between polls', async () => {
    const h = createHarness()

    await h.controller.evaluate()
    h.advance(8_000)

    // 两次轮询之间短暂启动并结束任务，notifyBusy 必须打断空闲计时
    h.controller.notifyBusy()
    h.advance(5_000)
    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.reload).not.toHaveBeenCalled()

    h.advance(10_000)
    await expect(h.controller.evaluate()).resolves.toBe(true)
  })

  it('defers reload while user is typing or recently active, but allows reload when minimized/hidden', async () => {
    const h = createHarness()
    h.setLastActivityAt(1_000_000)
    h.setEditingInput(true)

    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.getLatestBlockers()).toEqual(['正在输入内容'])

    h.setEditingInput(false)
    h.advance(30_000)
    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.getLatestBlockers()).toEqual(['界面近期有交互'])

    h.setBackgrounded(true)
    await expect(h.controller.evaluate()).resolves.toBe(false)
    h.advance(10_000)
    await expect(h.controller.evaluate()).resolves.toBe(true)
  })

  it('never reloads when remote asset is unchanged or unavailable (e.g. 503 / offline)', async () => {
    const h = createHarness()
    h.setRemoteAsset({ status: 'unchanged', remoteSrc: '/assets/index-OLD.js' })

    await h.controller.evaluate()
    h.advance(10_000)
    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.reload).not.toHaveBeenCalled()

    h.setRemoteAsset({ status: 'unavailable' })
    await h.controller.evaluate()
    h.advance(10_000)
    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.reload).not.toHaveBeenCalled()

    h.setRemoteAsset({ status: 'changed', remoteSrc: '/assets/index-NEW.js' })
    await h.controller.evaluate()
    h.advance(10_000)
    await expect(h.controller.evaluate()).resolves.toBe(true)
  })

  it('aborts reload if window restores to foreground with input focus during remote check', async () => {
    let restoreDuringFetch = false
    const h = createHarness({
      checkRemoteAsset: async () => {
        if (restoreDuringFetch) {
          h.setBackgrounded(false)
          h.setEditingInput(true)
        }
        return { status: 'changed', remoteSrc: '/assets/index-NEW.js' }
      },
    })
    h.setBackgrounded(true)

    await h.controller.evaluate()
    h.advance(10_000)
    restoreDuringFetch = true

    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.finalizeBeforeReload).not.toHaveBeenCalled()
    expect(h.deps.reload).not.toHaveBeenCalled()
    expect(h.getLatestBlockers()).toEqual(['正在输入内容'])
  })

  it('aborts reload without calling finalizeBeforeReload if a task starts during window query or prepareReload', async () => {
    let startTaskOnPrepare = false
    const h = createHarness({
      prepareReload: async () => {
        if (startTaskOnPrepare) {
          h.setActiveTasks(['VTS 宏执行中'])
        }
      },
    })

    await h.controller.evaluate()
    h.advance(10_000)
    startTaskOnPrepare = true

    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.finalizeBeforeReload).not.toHaveBeenCalled()
    expect(h.deps.reload).not.toHaveBeenCalled()
    expect(h.getLatestBlockers()).toEqual(['VTS 宏执行中'])
  })

  it('aborts reload if a task starts while awaiting isWindowBackgrounded', async () => {
    let startTaskOnWindowQuery = false
    const h = createHarness({
      isWindowBackgrounded: async () => {
        if (startTaskOnWindowQuery) {
          h.setActiveTasks(['弹幕事件上传中'])
        }
        return true
      },
    })

    await h.controller.evaluate()
    h.advance(10_000)
    startTaskOnWindowQuery = true

    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.finalizeBeforeReload).not.toHaveBeenCalled()
    expect(h.deps.reload).not.toHaveBeenCalled()
    expect(h.getLatestBlockers()).toEqual(['弹幕事件上传中'])
  })

  it('respects cooldown and targetSrc retry guard', async () => {
    const h = createHarness()
    h.setCanReload((_ts, targetSrc) => targetSrc !== '/assets/index-NEW.js')

    await h.controller.evaluate()
    h.advance(15_000)
    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.reload).not.toHaveBeenCalled()
  })

  it('prevents overlapping probeHtmlAsset calls and skips already-attempted targetSrc', async () => {
    let resolveProbe: ((res: RemoteEntryAssetCheckResult) => void) | null = null
    const checkMock = vi.fn(
      () =>
        new Promise<RemoteEntryAssetCheckResult>((resolve) => {
          resolveProbe = resolve
        }),
    )
    const h = createHarness({
      checkRemoteAsset: checkMock,
    })
    h.setPending(null)

    const p1 = h.controller.probeHtmlAsset()
    const p2 = h.controller.probeHtmlAsset()
    await expect(p2).resolves.toBe(false)
    expect(checkMock).toHaveBeenCalledTimes(1)

    resolveProbe!({ status: 'changed', remoteSrc: '/assets/index-NEW.js' })
    await expect(p1).resolves.toBe(true)
    expect(h.deps.markUpdatePending).toHaveBeenCalledWith('asset:/assets/index-NEW.js', 1_000_000)
  })

  it('flushes, disconnects, and reloads immediately when triggered manually', async () => {
    const h = createHarness()
    h.setActiveTasks(['正在直播'])

    await h.controller.reloadNow()
    expect(h.callOrder).toEqual(['prepareReload', 'markReloaded:', 'finalizeBeforeReload', 'reload'])
  })

  it('aborts reload if a transient busy spike occurs during remote asset check or prepareReload', async () => {
    let spikeDuringFetch = false
    const h = createHarness({
      checkRemoteAsset: async () => {
        if (spikeDuringFetch) {
          h.controller.notifyBusy()
        }
        return { status: 'changed', remoteSrc: '/assets/index-NEW.js' }
      },
    })

    await h.controller.evaluate()
    h.advance(10_000)
    spikeDuringFetch = true

    await expect(h.controller.evaluate()).resolves.toBe(false)
    expect(h.deps.reload).not.toHaveBeenCalled()
  })

  it('cancels in-flight evaluate and probeHtmlAsset once disposed', async () => {
    let resolveFetch: ((res: RemoteEntryAssetCheckResult) => void) | null = null
    let markFetchStarted: (() => void) | null = null
    const fetchStarted = new Promise<void>((resolve) => {
      markFetchStarted = resolve
    })
    const h = createHarness({
      checkRemoteAsset: () => {
        markFetchStarted?.()
        return new Promise<RemoteEntryAssetCheckResult>((resolve) => {
          resolveFetch = resolve
        })
      },
    })

    await h.controller.evaluate()
    h.advance(10_000)
    const evalPromise = h.controller.evaluate()
    await fetchStarted
    h.controller.dispose()
    resolveFetch!({ status: 'changed', remoteSrc: '/assets/index-NEW.js' })

    await expect(evalPromise).resolves.toBe(false)
    expect(h.deps.finalizeBeforeReload).not.toHaveBeenCalled()
    expect(h.deps.reload).not.toHaveBeenCalled()
  })

  it('aborts reloadIfIdle if a task starts or input gains focus while preparing reload', async () => {
    const h = createHarness({
      prepareReload: async () => {
        h.setEditingInput(true)
      },
    })

    await expect(h.controller.reloadIfIdle()).resolves.toBe(false)
    expect(h.deps.finalizeBeforeReload).not.toHaveBeenCalled()
    expect(h.deps.reload).not.toHaveBeenCalled()
    expect(h.getLatestBlockers()).toEqual(['正在输入内容'])
  })

  it('completes reload once finalizeBeforeReload has started even if disposed mid-disconnect', async () => {
    const h = createHarness({
      finalizeBeforeReload: async () => {
        h.controller.dispose()
      },
    })

    await h.controller.evaluate()
    h.advance(10_000)
    await expect(h.controller.evaluate()).resolves.toBe(true)
    expect(h.deps.reload).toHaveBeenCalledTimes(1)
  })

  it('allows deferred stale-chunk recovery when site is reachable even if entry script is unchanged', async () => {
    const h = createHarness()
    h.setPending({ version: 'stale-chunk', detectedAt: 1_000_000 })
    h.setRemoteAsset({ status: 'unchanged', remoteSrc: '/assets/index-OLD.js' })

    await h.controller.evaluate()
    h.advance(10_000)
    await expect(h.controller.evaluate()).resolves.toBe(true)
    expect(h.deps.reload).toHaveBeenCalledTimes(1)
  })
})
