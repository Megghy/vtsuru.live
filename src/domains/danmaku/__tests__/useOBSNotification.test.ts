// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'

import { useOBSNotification, type ObsNotificationRecord } from '../useOBSNotification'

const mockAccount = ref({ id: 10, token: 'token-10' })
vi.mock('@/api/account', () => ({
  useAccount: () => mockAccount,
}))

const mockRoute = vi.hoisted(() => ({ query: {} as Record<string, string> }))
vi.mock('@/app/router', () => ({
  default: {
    currentRoute: {
      get value() {
        return mockRoute
      },
    },
  },
}))

const mockStopListener = vi.fn()
const mockUnsubscribe = vi.fn()

const mockRealtimeState = {
  subscribed: [] as string[],
  published: [] as Array<{ topic: string; event: string; payload: unknown }>,
  handlers: new Map<string, (payload: unknown) => void>(),
}

vi.mock('@/shared/realtime', () => ({
  useRealtimeBus: () => ({
    bus: {
      subscribe: vi.fn((topic: string) => {
        mockRealtimeState.subscribed.push(topic)
      }),
      unsubscribe: mockUnsubscribe,
    },
    on: vi.fn((topic: string, event: string, handler: (payload: unknown) => void) => {
      mockRealtimeState.handlers.set(`${topic}:${event}`, handler)
      return mockStopListener
    }),
    publish: vi.fn(async (topic: string, event: string, payload: unknown) => {
      mockRealtimeState.published.push({ topic, event, payload })
    }),
  }),
}))

describe('useOBSNotification (RealtimeBus Topic)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockRealtimeState.subscribed = []
    mockRealtimeState.published = []
    mockRealtimeState.handlers.clear()
    mockStopListener.mockClear()
    mockUnsubscribe.mockClear()
    window.$message = {
      success: vi.fn(),
      error: vi.fn(),
    } as any
    mockRoute.query = {}
    mockAccount.value = { id: 10, token: 'token-10' }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('subscribes to obs:notify topic using route id and unsubscribes on dispose', () => {
    mockRoute.query = { id: '99' }
    const store = useOBSNotification()
    const stop = store.subscribe(['live-request'], () => {})

    expect(mockRealtimeState.subscribed).toContain('obs:notify:99')

    stop()
    expect(mockStopListener).toHaveBeenCalledTimes(1)
    expect(mockUnsubscribe).toHaveBeenCalledWith('obs:notify:99')
  })

  it('dispatches normalized record to matching subscribers without firing global toast', () => {
    mockRoute.query = { id: '99' }
    const store = useOBSNotification()
    const received: ObsNotificationRecord[] = []
    store.subscribe(['live-request'], (rec) => received.push(rec))

    const handler = mockRealtimeState.handlers.get('obs:notify:99:ObsNotification')
    expect(handler).toBeDefined()

    handler!({
      Type: 'failed',
      Title: '点歌',
      Message: '观众A 点播失败: 冷却中, 剩余 42 秒',
      Source: 'live-request',
      UserName: '观众A',
      Extras: {
        reasonCode: 'cooldown',
        publicMessage: '冷却中 (42s)',
        cooldownRemainSec: '42',
      },
    })

    expect(window.$message.success).not.toHaveBeenCalled()
    expect(window.$message.error).not.toHaveBeenCalled()
    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({
      type: 'failed',
      source: 'live-request',
      userName: '观众A',
      publicText: '冷却中 (42s)',
      publicSilent: false,
      reasonCode: 'cooldown',
      cooldownRemainSec: 42,
    })
    expect(store.getRecent('live-request')).toHaveLength(1)
  })

  it('filters out notifications from non-matching sources and marks blacklist publicSilent', () => {
    mockRoute.query = { id: '99' }
    const store = useOBSNotification()
    const musicReceived: ObsNotificationRecord[] = []
    const queueReceived: ObsNotificationRecord[] = []
    store.subscribe(['music-request'], (rec) => musicReceived.push(rec))
    store.subscribe(['queue'], (rec) => queueReceived.push(rec))

    const handler = mockRealtimeState.handlers.get('obs:notify:99:ObsNotification')
    handler!({
      Type: 'failed',
      Title: '排队',
      Message: '黑名单用户 排队失败: 处于黑名单中',
      Source: 'queue',
      UserName: '黑名单用户',
      Extras: { reasonCode: 'blacklist', publicSilent: 'true' },
    })

    expect(musicReceived).toHaveLength(0)
    expect(queueReceived).toHaveLength(1)
    expect(queueReceived[0].publicSilent).toBe(true)

    handler!({
      Type: 'failed',
      Title: '点歌机',
      Message: '命中黑名单关键词',
      Source: 'music-request',
      UserName: '观众C',
      Extras: { reasonCode: 'blacklist', publicSilent: 'false', publicMessage: '该歌曲不可点播' },
    })
    expect(musicReceived).toHaveLength(1)
    expect(musicReceived[0].publicSilent).toBe(false)
  })

  it('deduplicates identical local record and gateway echo within short window', () => {
    mockRoute.query = { id: '99' }
    const store = useOBSNotification()
    const received: ObsNotificationRecord[] = []
    store.subscribe(['music-request'], (rec) => received.push(rec))

    const now = Date.now()
    store.recordLocal({
      Type: 'failed',
      Title: '点歌机',
      Message: '当前待播队列已达上限 (10 首)，请稍后再点',
      Source: 'music-request',
      UserName: '观众B',
      Timestamp: now,
      Extras: { reasonCode: 'queue_full', publicMessage: '待播队列已满 (10首)' },
    })

    const handler = mockRealtimeState.handlers.get('obs:notify:99:ObsNotification')
    handler!({
      Type: 'failed',
      Title: '点歌机',
      Message: '当前待播队列已达上限 (10 首)，请稍后再点',
      Source: 'music-request',
      UserName: '观众B',
      Timestamp: now + 300,
      Extras: { reasonCode: 'queue_full', publicMessage: '待播队列已满 (10首)' },
    })

    expect(received).toHaveLength(1)
    expect(store.getRecent('music-request')).toHaveLength(1)
  })

  it('publishes notification to realtime gateway', async () => {
    const store = useOBSNotification()
    await store.publish({
      Type: 'success',
      Message: '通知测试',
      Source: 'test',
    })

    expect(mockRealtimeState.published).toHaveLength(1)
    expect(mockRealtimeState.published[0]).toMatchObject({
      topic: 'obs:notify:10',
      event: 'PublishObsNotification',
      payload: expect.objectContaining({
        Message: '通知测试',
        Source: 'test',
      }),
    })
  })

  it('resubscribes when reactive ownerId changes', async () => {
    const ownerId = ref<number | undefined>(99)
    const store = useOBSNotification()
    store.subscribe(['live-request'], () => {}, ownerId)
    expect(mockRealtimeState.subscribed).toContain('obs:notify:99')

    ownerId.value = 123
    await nextTick()
    expect(mockStopListener).toHaveBeenCalledTimes(1)
    expect(mockUnsubscribe).toHaveBeenCalledWith('obs:notify:99')
    expect(mockRealtimeState.subscribed).toContain('obs:notify:123')
  })
})
