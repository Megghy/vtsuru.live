// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'

import type { EventModel } from '@/api/client-types'
import type { DirectClientAuthInfo } from '@/shared/services/DanmakuClients/DirectClient'

const account = ref({ id: 1001 })
const startMock = vi.fn(async () => ({ success: true, message: '' }))
const stopMock = vi.fn()

const EVENT_NAMES = ['danmaku', 'gift', 'sc', 'guard', 'enter', 'scDel', 'all', 'follow', 'like'] as const

function createListeners() {
  return Object.fromEntries(EVENT_NAMES.map((name) => [name, []]))
}

class MockDanmakuClient {
  public client = null
  public state: 'padding' | 'connected' | 'connecting' | 'disconnected' = 'padding'
  public type = 'openlive' as const
  public serverUrl = ''
  public roomAuthInfo = undefined
  public eventsAsModel = createListeners()
  public eventsRaw = createListeners()

  public createEmptyEventModelListeners() {
    return createListeners()
  }

  public createEmptyRawEventlisteners() {
    return createListeners()
  }

  public async Start() {
    this.state = 'connected'
    return startMock()
  }

  public Stop() {
    this.state = 'disconnected'
    stopMock()
  }
}

vi.mock('@/api/account', () => ({
  useAccount: () => account,
}))

vi.mock('@/shared/services/DanmakuClients/OpenLiveClient', () => ({
  default: MockDanmakuClient,
}))

vi.mock('@/shared/services/DanmakuClients/DirectClient', () => ({
  default: class extends MockDanmakuClient {
    constructor(public authInfo: DirectClientAuthInfo) {
      super()
    }
  },
}))

// 测试环境无本地 eventfetcher: 探测直接返回 null, 走上游回退, 避免真实网络请求
vi.mock('@/shared/rpc/client', () => ({
  probeLocalFetcher: vi.fn(async () => null),
  connectLocalFetcher: vi.fn(),
}))

class BroadcastChannelMock {
  private static channels = new Map<string, Set<BroadcastChannelMock>>()
  private listeners = new Set<(event: MessageEvent) => void>()

  public static reset() {
    BroadcastChannelMock.channels.clear()
  }

  public constructor(public readonly name: string) {
    const channels = BroadcastChannelMock.channels.get(name) ?? new Set<BroadcastChannelMock>()
    channels.add(this)
    BroadcastChannelMock.channels.set(name, channels)
  }

  public addEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (type === 'message') this.listeners.add(listener)
  }

  public postMessage(data: unknown) {
    // 与真实 BroadcastChannel 一致: 不可克隆对象在此失败
    const cloned = structuredClone(data)
    for (const channel of BroadcastChannelMock.channels.get(this.name) ?? []) {
      if (channel === this) continue
      channel.dispatch(cloned)
    }
  }

  public close() {
    BroadcastChannelMock.channels.get(this.name)?.delete(this)
    this.listeners.clear()
  }

  private dispatch(data: unknown) {
    const event = { data } as MessageEvent
    for (const listener of this.listeners) listener(event)
  }
}

const { useDanmakuClient } = await import('../useDanmakuClient')

function makeEvent(overrides: Partial<EventModel> = {}): EventModel {
  return {
    uid: 1,
    uname: 'tester',
    msg: '小心心',
    num: 1,
    price: 0,
    guard_level: 0,
    fans_medal_wearing_status: false,
    fans_medal_level: 0,
    ...overrides,
  } as EventModel
}

async function createStore() {
  setActivePinia(createPinia())
  return useDanmakuClient()
}

describe('useDanmakuClient event sharing', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2030, 0, 1, 12))
    vi.stubGlobal('BroadcastChannel', BroadcastChannelMock)
    BroadcastChannelMock.reset()
    account.value = { id: 1001 }
    startMock.mockReset().mockResolvedValue({ success: true, message: '' })
    stopMock.mockClear()
  })

  afterEach(async () => {
    await useDanmakuClient().dispose()
    vi.unstubAllGlobals()
    vi.useRealTimers()
    BroadcastChannelMock.reset()
  })

  // initOpenlive 现走统一选择链, 首个标签页也要先等 600ms 确认无同浏览器上游再建连
  async function initUpstream(store: ReturnType<typeof useDanmakuClient>) {
    const p = store.initOpenlive()
    await vi.advanceTimersByTimeAsync(600)
    await p
  }

  it('uses initial Direct credentials once and refreshes on reconnect and retry', async () => {
    const store = await createStore()
    const auth = { roomId: 1, tokenUserId: 2, token: 'initial', buvid: 'buvid' }
    const addresses = ['wss://fresh/sub']
    const refreshAuth = vi.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...auth, token: 'fresh', addresses })
    const starting = store.initDirect({ ...auth, refreshAuth })
    await vi.advanceTimersByTimeAsync(600)
    await starting
    expect(refreshAuth).not.toHaveBeenCalled()
    expect(store.danmakuClient).toMatchObject({ authInfo: { token: 'initial' } })

    store.danmakuClient?.onConnectionLost?.()
    await vi.advanceTimersByTimeAsync(600)
    expect(refreshAuth).toHaveBeenCalledOnce()
    expect(startMock).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(refreshAuth).toHaveBeenCalledTimes(2)
    expect(store.danmakuClient).toMatchObject({ authInfo: { token: 'fresh', addresses } })
    expect(store.state).toBe('connected')
  })

  it.each([false, true])('retries after five failures unless disposed (%s)', async (dispose) => {
    const store = await createStore()
    startMock.mockResolvedValue({ success: false, message: 'upstream offline' })
    const starting = store.initOpenlive()
    await vi.advanceTimersByTimeAsync(20_600)
    await starting
    expect(startMock).toHaveBeenCalledTimes(5)
    expect(store).toMatchObject({ state: 'waiting', phase: 'error', lastError: 'upstream offline' })

    if (dispose) await store.dispose()
    startMock.mockResolvedValue({ success: true, message: '' })
    await vi.advanceTimersByTimeAsync(29_999)
    expect(startMock).toHaveBeenCalledTimes(5)
    await vi.advanceTimersByTimeAsync(601)
    expect(startMock).toHaveBeenCalledTimes(dispose ? 5 : 6)
    expect(store.state).toBe(dispose ? 'waiting' : 'connected')
  })

  it('emits model gift events from the active client to store listeners', async () => {
    const store = await createStore()
    const giftListener = vi.fn()
    const allListener = vi.fn()
    store.onEvent('gift', giftListener)
    store.onEvent('all', allListener)

    await initUpstream(store)
    const event = makeEvent({ uname: 'Alice', msg: '辣条', num: 3 })
    store.danmakuClient.eventsAsModel.gift[0](event, { cmd: 'gift' })

    expect(giftListener).toHaveBeenCalledWith(event, { cmd: 'gift' })
    expect(allListener).toHaveBeenCalledWith(event)
    expect(startMock).toHaveBeenCalledTimes(1)
  })

  it('keeps later listeners and cross-page readers alive when one listener throws', async () => {
    const owner = await createStore()
    await initUpstream(owner)
    const laterListener = vi.fn()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    owner.onEvent('gift', () => {
      throw new Error('broken consumer')
    })
    owner.onEvent('gift', laterListener)

    const reader = await createStore()
    const remoteListener = vi.fn()
    reader.onEvent('gift', remoteListener)
    const ensurePromise = reader.ensureOpenlive({ connect: false })
    await vi.advanceTimersByTimeAsync(600)
    await ensurePromise

    const event = makeEvent({ msg: '小花花' })
    owner.danmakuClient.eventsAsModel.gift[0](event)

    expect(laterListener).toHaveBeenCalledWith(event, undefined)
    expect(remoteListener).toHaveBeenCalledTimes(1)
    expect(remoteListener.mock.calls[0][0]).toEqual({
      ...event,
      eventId: expect.stringMatching(/^gift:[0-9a-f]{32}$/),
    })
  })

  it('receives gift events from another local page without starting a new client', async () => {
    const owner = await createStore()
    await initUpstream(owner)

    const reader = await createStore()
    const giftListener = vi.fn()
    reader.onEvent('gift', giftListener)
    const ensurePromise = reader.ensureOpenlive({ connect: false })
    await vi.advanceTimersByTimeAsync(600)
    await ensurePromise

    const event = makeEvent({ uname: 'Bob', msg: '小花花', num: 2 })
    owner.danmakuClient.eventsAsModel.gift[0](event)

    expect(giftListener).toHaveBeenCalledTimes(1)
    expect(giftListener.mock.calls[0][0]).toEqual({
      ...event,
      eventId: expect.stringMatching(/^gift:[0-9a-f]{32}$/),
    })
    expect(startMock).toHaveBeenCalledTimes(1)
  })

  it('consumes a fresh remote source via a broadcast client instead of opening a duplicate upstream', async () => {
    const owner = await createStore()
    await initUpstream(owner)

    const reader = await createStore()
    const ensurePromise = reader.ensureOpenlive()
    await vi.advanceTimersByTimeAsync(600)
    await ensurePromise

    // reader 发现上游后作为 broadcast 消费者接入: 既有远端源、也是 connected, 但未建新的上游连接
    expect(reader.hasRemoteSource).toBe(true)
    expect(reader.connected).toBe(true)
    expect(reader.danmakuClient?.type).toBe('broadcast')
    expect(startMock).toHaveBeenCalledTimes(1)
  })

  it('does not deliver gift events from a different scope to the broadcast reader', async () => {
    const owner = await createStore()
    await initUpstream(owner)

    const reader = await createStore()
    const giftListener = vi.fn()
    reader.onEvent('gift', giftListener)
    const ensurePromise = reader.ensureOpenlive()
    await vi.advanceTimersByTimeAsync(600)
    await ensurePromise

    // 错误 scope: 即使落在当前 v2 channel 上, 也不应进入 reader 的 model 监听
    new BroadcastChannelMock('vtsuru.danmaku.model-events.v2').postMessage({
      kind: 'event',
      sourceId: 'foreign-tab',
      scope: 'openlive:account:9999',
      eventName: 'gift',
      data: makeEvent({ uname: 'Other' }),
    })

    expect(giftListener).not.toHaveBeenCalled()
  })

  it('broadcasts reactive gift payloads across pages without clone errors', async () => {
    const owner = await createStore()
    await initUpstream(owner)

    const reader = await createStore()
    const giftListener = vi.fn()
    reader.onEvent('gift', giftListener)
    const ensurePromise = reader.ensureOpenlive()
    await vi.advanceTimersByTimeAsync(600)
    await ensurePromise

    const event = reactive(
      makeEvent({
        uname: '永恒の楪祈',
        msg: '锦书传意',
        price: 19,
        num: 1,
      }),
    )

    expect(() => owner.danmakuClient.eventsAsModel.gift[0](event)).not.toThrow()
    expect(giftListener).toHaveBeenCalledWith(
      expect.objectContaining({
        uname: '永恒の楪祈',
        msg: '锦书传意',
        price: 19,
      }),
      undefined,
    )
  })

  it('unregisters model listeners via offEvent', async () => {
    const store = await createStore()
    const giftListener = vi.fn()
    store.onEvent('gift', giftListener)
    store.offEvent('gift', giftListener)

    await initUpstream(store)
    store.danmakuClient.eventsAsModel.gift[0](makeEvent())

    expect(giftListener).not.toHaveBeenCalled()
  })

  it('waits for Web Lock release before re-electing on connection loss instead of falling back to broadcast', async () => {
    const heldLocks = new Set<string>()
    const locksMock = {
      request: vi.fn(
        async (
          name: string,
          options: { ifAvailable?: boolean },
          callback: (lock: { name: string } | null) => Promise<void> | void,
        ) => {
          if (options?.ifAvailable && heldLocks.has(name)) {
            return await callback(null)
          }
          heldLocks.add(name)
          try {
            await callback({ name })
            // 模拟浏览器 LockManager 在 callback settle 之后才异步释放锁
            await Promise.resolve()
          } finally {
            heldLocks.delete(name)
          }
        },
      ),
      query: vi.fn(async () => ({
        held: [...heldLocks].map((name) => ({ name })),
        pending: [],
      })),
    }
    vi.stubGlobal('navigator', { ...navigator, locks: locksMock })

    const store = await createStore()
    await store.initOpenlive()
    expect(store.danmakuClient?.type).toBe('openlive')
    expect(startMock).toHaveBeenCalledTimes(1)

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    ;(store.danmakuClient as unknown as { onConnectionLost?: () => void }).onConnectionLost?.()
    await vi.advanceTimersByTimeAsync(0)
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(store.danmakuClient?.type).toBe('openlive')
    expect(store.connected).toBe(true)
    expect(startMock).toHaveBeenCalledTimes(2)
    warnSpy.mockRestore()
  })

  it('switches internal openlive intent when ensureOpenlive is called after account switch', async () => {
    const store = await createStore()
    await initUpstream(store)
    expect(startMock).toHaveBeenCalledTimes(1)

    // 同账号再次 ensureOpenlive 复用现有连接
    await store.ensureOpenlive()
    expect(startMock).toHaveBeenCalledTimes(1)

    // 切换账号（如 ?as= 模拟）后重新建立新账号作用域的连接
    account.value = { id: 2002 }
    const switchPromise = store.ensureOpenlive()
    await vi.advanceTimersByTimeAsync(600)
    await switchPromise

    expect(stopMock).toHaveBeenCalledTimes(1)
    expect(startMock).toHaveBeenCalledTimes(2)
    expect(store.connected).toBe(true)
  })

  it('keeps existing direct connection when ensureOpenlive is called', async () => {
    const store = await createStore()
    const starting = store.initDirect({ roomId: 1, tokenUserId: 2, token: 'initial', buvid: 'buvid' })
    await vi.advanceTimersByTimeAsync(600)
    await starting
    expect(startMock).toHaveBeenCalledTimes(1)

    account.value = { id: 2002 }
    await store.ensureOpenlive()
    expect(startMock).toHaveBeenCalledTimes(1)
    expect(store.danmakuClient).toMatchObject({ authInfo: { token: 'initial' } })
  })
})
