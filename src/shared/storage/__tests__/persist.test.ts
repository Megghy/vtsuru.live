import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'

import {
  initPersistedStorage,
  persistedGetJson,
  persistedRemoveItem,
  usePersistedStorage,
  whenPersistedReady,
} from '../persist'

const TEST_KEY = 'vtsuru:test:persist-shared-scope'

afterEach(async () => {
  await persistedRemoveItem(TEST_KEY)
})

describe('usePersistedStorage detached effectScope', () => {
  it('第一个消费作用域停止后，共享静态 key 的后续写入仍能落盘', async () => {
    await initPersistedStorage()

    const scopeA = effectScope()
    let refA!: ReturnType<typeof usePersistedStorage<{ count: number }>>
    scopeA.run(() => {
      refA = usePersistedStorage(TEST_KEY, { count: 0 })
    })
    await whenPersistedReady(refA)

    // 模拟首个调用组件卸载销毁 scope
    scopeA.stop()

    const scopeB = effectScope()
    let refB!: ReturnType<typeof usePersistedStorage<{ count: number }>>
    scopeB.run(() => {
      refB = usePersistedStorage(TEST_KEY, { count: 0 })
    })
    expect(refB).toBe(refA)

    refB.value = { count: 42 }
    await vi.waitFor(async () => {
      expect(await persistedGetJson<{ count: number }>(TEST_KEY)).toEqual({ count: 42 })
    })

    // 深层属性变更同样应继续同步落盘
    refB.value.count = 99
    await vi.waitFor(async () => {
      expect(await persistedGetJson<{ count: number }>(TEST_KEY)).toEqual({ count: 99 })
    })

    scopeB.stop()
  })
})

describe('persist storage fallback', () => {
  it('IndexedDB 挂起且 localStorage 抛 SecurityError 时超时降级为内存存储且不阻塞启动', async () => {
    vi.resetModules()
    vi.useFakeTimers()

    const origIdb = Object.getOwnPropertyDescriptor(window, 'indexedDB')
    const origLs = Object.getOwnPropertyDescriptor(window, 'localStorage')

    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      get: () => ({ open: () => ({}) }),
    })
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('Access is denied', 'SecurityError')
      },
    })

    try {
      const fresh = await import('../persist')
      const initPromise = fresh.initPersistedStorage()
      await vi.advanceTimersByTimeAsync(2000)
      await initPromise

      await fresh.persistedSetJson('vtsuru:test:memory-fallback', { ok: true })
      expect(await fresh.persistedGetJson<{ ok: boolean }>('vtsuru:test:memory-fallback')).toEqual({ ok: true })
    } finally {
      vi.useRealTimers()
      if (origIdb) Object.defineProperty(window, 'indexedDB', origIdb)
      if (origLs) Object.defineProperty(window, 'localStorage', origLs)
      vi.resetModules()
    }
  })

  it('localStorage 写入失败落入内存覆盖层时，写后立即可读且不覆盖磁盘旧值', async () => {
    vi.resetModules()
    const origIdb = Object.getOwnPropertyDescriptor(window, 'indexedDB')
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem')

    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      get: () => undefined,
    })

    try {
      const fresh = await import('../persist')
      await fresh.initPersistedStorage()
      await fresh.persistedSetJson('vtsuru:test:overlay', { step: 1 })
      expect(await fresh.persistedGetJson<{ step: number }>('vtsuru:test:overlay')).toEqual({ step: 1 })

      // 模拟配额满导致后续写入失败，降级写入内存覆盖层
      setItemSpy.mockImplementation(() => {
        throw new DOMException('QuotaExceededError', 'QuotaExceededError')
      })
      await fresh.persistedSetJson('vtsuru:test:overlay', { step: 2 })
      expect(window.localStorage.getItem('vtsuru:test:overlay')).toBe(JSON.stringify({ step: 1 }))
      expect(await fresh.persistedGetJson<{ step: number }>('vtsuru:test:overlay')).toEqual({ step: 2 })

      const all = await fresh.persistedEntries()
      expect(all.find(([k]) => k === 'vtsuru:test:overlay')?.[1]).toEqual({ step: 2 })
    } finally {
      setItemSpy.mockRestore()
      window.localStorage.removeItem('vtsuru:test:overlay')
      if (origIdb) Object.defineProperty(window, 'indexedDB', origIdb)
      vi.resetModules()
    }
  })
})
