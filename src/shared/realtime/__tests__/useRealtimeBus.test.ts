import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, watch } from 'vue'

const mockAccount = ref({ id: 100, token: 'test-token' })
vi.mock('@/api/account', () => ({
  useAccount: () => mockAccount,
}))

const mockActiveAuthToken = ref<string | undefined>(undefined)
vi.mock('@/api/auth', () => ({
  getActiveAuthToken: () => mockActiveAuthToken.value,
}))

const mockApiUrl = ref('https://api.vtsuru.suki.club/')
vi.mock('@/shared/config', () => ({
  getCurrentAPIUrl: () => mockApiUrl.value,
  isDev: false,
  markAPIFailover: vi.fn(() => false),
}))

let mockConnection: MockHubConnection | null = null
let lastBuiltUrl = ''
let nextStartGate: (() => Promise<void>) | null = null

class MockHubConnection {
  state = 'Disconnected'
  handlers = new Map<string, (...args: unknown[]) => void>()
  reconnectingCb?: () => void
  reconnectedCb?: () => void
  closeCb?: () => void

  start = vi.fn(async () => {
    const gate = nextStartGate
    nextStartGate = null
    if (gate) {
      await gate()
    }
    this.state = 'Connected'
  })

  stop = vi.fn(async () => {
    this.state = 'Disconnected'
  })

  invoke = vi.fn(async (_method: string, ..._args: unknown[]) => {
    return null
  })

  on(name: string, cb: (...args: unknown[]) => void) {
    this.handlers.set(name, cb)
  }

  onreconnecting(cb: () => void) {
    this.reconnectingCb = cb
  }

  onreconnected(cb: () => void) {
    this.reconnectedCb = cb
  }

  onclose(cb: () => void) {
    this.closeCb = cb
  }

  emit(name: string, ...args: unknown[]) {
    this.handlers.get(name)?.(...args)
  }
}

vi.mock('@microsoft/signalr', () => ({
  HttpTransportType: { WebSockets: 1 },
  HubConnectionState: {
    Connected: 'Connected',
    Disconnected: 'Disconnected',
    Reconnecting: 'Reconnecting',
  },
  LogLevel: { Warning: 2 },
  HubConnectionBuilder: class {
    withUrl(url: string) {
      lastBuiltUrl = url
      return this
    }
    configureLogging() {
      return this
    }
    withAutomaticReconnect() {
      return this
    }
    build() {
      mockConnection = new MockHubConnection()
      return mockConnection
    }
  },
}))

import { getRealtimeBus, useRealtimeTopic } from '../index'

describe('RealtimeBus and useRealtimeTopic', () => {
  beforeEach(() => {
    mockConnection = null
    lastBuiltUrl = ''
    nextStartGate = null
    mockAccount.value = { id: 100, token: 'test-token' }
    mockActiveAuthToken.value = undefined
    mockApiUrl.value = 'https://api.vtsuru.suki.club/'
    // 重置全局单例
    const bus = getRealtimeBus()
    // @ts-expect-error test reset
    bus.topics.clear()
    // @ts-expect-error test reset
    bus.connection = null
    // @ts-expect-error test reset
    bus.connectedToken = ''
    // @ts-expect-error test reset
    bus.connectedUrl = ''
    // @ts-expect-error test reset
    bus.hasConnectedOnce = false
  })

  it('subscribes topic on mount and unsubscribes on scope dispose with refCount', async () => {
    const scope1 = effectScope()
    const scope2 = effectScope()

    scope1.run(() => {
      useRealtimeTopic('pngtuber:room:R12345')
    })
    await flushPromises()

    expect(mockConnection).not.toBeNull()
    expect(mockConnection?.handlers.has('Event')).toBe(true)
    expect(mockConnection?.handlers.has('Subscribed')).toBe(true)
    expect(mockConnection?.handlers.has('Unsubscribed')).toBe(true)
    expect(mockConnection?.start).toHaveBeenCalled()
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'pngtuber:room:R12345', null)
    const subscribeCalls = mockConnection?.invoke.mock.calls.filter((call) => call[0] === 'Subscribe') ?? []
    expect(subscribeCalls).toHaveLength(1)

    // 第二个组件也订阅同一主题，不应重复向服务端发送 Subscribe
    const invokeCountBefore = mockConnection?.invoke.mock.calls.length
    scope2.run(() => {
      useRealtimeTopic('pngtuber:room:R12345')
    })
    await flushPromises()
    expect(mockConnection?.invoke.mock.calls.length).toBe(invokeCountBefore)

    // 销毁 scope1，引用计数减 1，但仍有 scope2 在用，不触发 Unsubscribe
    scope1.stop()
    await flushPromises()
    expect(mockConnection?.invoke).not.toHaveBeenCalledWith('Unsubscribe', 'pngtuber:room:R12345')

    // 销毁 scope2，引用计数归零，触发 Unsubscribe
    scope2.stop()
    await flushPromises()
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Unsubscribe', 'pngtuber:room:R12345')
  })

  it('dispatches events to registered listeners and supports publish', async () => {
    const scope = effectScope()
    let receivedPayload: any = null

    scope.run(() => {
      const topic = useRealtimeTopic('pngtuber:room:ABCDEF')
      topic.on('member_audio', (payload) => {
        receivedPayload = payload
      })
      void topic.publish('audio', { volume: 80, isSpeaking: true })
    })

    await flushPromises()

    // 检查 publish
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Publish', 'pngtuber:room:ABCDEF', 'audio', {
      volume: 80,
      isSpeaking: true,
    })

    // 模拟服务端推事件
    mockConnection?.emit('Event', 'pngtuber:room:ABCDEF', 'member_audio', { userId: 2, volume: 90 })
    expect(receivedPayload).toEqual({ userId: 2, volume: 90 })

    scope.stop()
  })

  it('resubscribes all active topics upon reconnect', async () => {
    const scope = effectScope()
    scope.run(() => {
      useRealtimeTopic('pngtuber:room:TEST1')
      useRealtimeTopic('pngtuber:room:TEST2')
    })

    await Promise.resolve()
    mockConnection?.invoke.mockClear()

    // 触发重连
    mockConnection?.reconnectedCb?.()
    await Promise.resolve()

    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'pngtuber:room:TEST1', null)
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'pngtuber:room:TEST2', null)

    scope.stop()
  })

  it('rebuilds connection and resubscribes when token or API URL changes', async () => {
    const scope = effectScope()
    const bus = getRealtimeBus()
    const beforeCount = bus.getReconnectedCount().value

    scope.run(() => {
      useRealtimeTopic('obs:display:qa:100')
    })
    await flushPromises()
    const firstConn = mockConnection
    expect(lastBuiltUrl).toContain('token=test-token')

    // Token 变化应重建连接并重新订阅
    mockAccount.value = { id: 100, token: 'new-token-2' }
    await nextTick()
    await flushPromises()
    expect(firstConn?.stop).toHaveBeenCalled()
    expect(mockConnection).not.toBe(firstConn)
    expect(lastBuiltUrl).toContain('token=new-token-2')
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'obs:display:qa:100', null)
    expect(bus.getReconnectedCount().value).toBeGreaterThan(beforeCount)

    // API URL Failover 变化也应重建连接
    const secondConn = mockConnection
    mockApiUrl.value = 'https://failover-api.vtsuru.suki.club/'
    await nextTick()
    await flushPromises()
    expect(secondConn?.stop).toHaveBeenCalled()
    expect(lastBuiltUrl).toContain('failover-api.vtsuru.suki.club')
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'obs:display:qa:100', null)

    scope.stop()
  })

  it('clears activeTopic when topicRef becomes empty', async () => {
    const scope = effectScope()
    const topicRef = ref('obs:display:qa:100')
    let activeTopicValue = ''

    scope.run(() => {
      const topic = useRealtimeTopic(topicRef)
      topic.on('Scroll', () => {})
      activeTopicValue = topic.activeTopic.value
      topicRef.value = ''
    })
    await nextTick()
    await Promise.resolve()

    expect(activeTopicValue).toBe('obs:display:qa:100')
    scope.stop()
  })

  it('recovers without error when connection is stopped for rebuild during Subscribe invoke', async () => {
    const scope = effectScope()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    let rejectPendingSubscribe: ((err: Error) => void) | null = null

    let invokeCount = 0
    scope.run(() => {
      useRealtimeTopic('obs:display:qa:1')
    })

    // 首次建连创建连接后，让唯一一次 Subscribe 挂起直到 stop()
    const firstConn = mockConnection!
    firstConn.invoke.mockImplementation(async (method: string) => {
      if (method === 'Subscribe') {
        invokeCount++
        if (invokeCount === 1) {
          return await new Promise((_resolve, reject) => {
            rejectPendingSubscribe = reject
          })
        }
      }
      return null
    })
    firstConn.stop.mockImplementationOnce(async () => {
      firstConn.state = 'Disconnected'
      rejectPendingSubscribe?.(new Error('Invocation canceled due to the underlying connection being closed.'))
    })

    await flushPromises()

    // 模拟在 Subscribe 尚未返回时 token 变化触发 rebuild
    mockAccount.value = { id: 1, token: 'refreshed-token' }
    await nextTick()
    await flushPromises()

    expect(errorSpy).not.toHaveBeenCalled()
    expect(mockConnection).not.toBe(firstConn)
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'obs:display:qa:1', null)

    errorSpy.mockRestore()
    scope.stop()
  })

  it('subscribes when topic changes from empty to non-empty before initial microtask settles', async () => {
    const scope = effectScope()
    const preFlushTrigger = ref(0)
    const topicRef = ref('')
    let received: unknown = null

    scope.run(() => {
      // 前置响应式写入先将 Vue flushJobs 排入微任务队列，再初始化空 topic 的 useRealtimeTopic
      watch(preFlushTrigger, () => {})
      preFlushTrigger.value++

      const topic = useRealtimeTopic(topicRef)
      topic.on('Changed', (payload) => {
        received = payload
      })

      // 同一同步轮内切为有效 topic，watcher 会并入早先排队的 flushJobs
      topicRef.value = 'obs:display:queue:1381'
    })

    await flushPromises()
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'obs:display:queue:1381', null)

    mockConnection?.emit('Event', 'obs:display:queue:1381', 'Changed', { updatedAt: 999 })
    expect(received).toEqual({ updatedAt: 999 })

    scope.stop()
    await flushPromises()
  })

  it('skips subscribing stale intermediate topic when topic changes during unsubscribe', async () => {
    const scope = effectScope()
    const topicRef = ref('obs:display:queue:1')
    let unsubscribeStarted = false
    let releaseUnsubscribe = () => {}

    scope.run(() => {
      useRealtimeTopic(topicRef)
    })
    await flushPromises()
    mockConnection?.invoke.mockClear()

    mockConnection!.invoke.mockImplementationOnce(async (method: string) => {
      if (method === 'Unsubscribe') {
        unsubscribeStarted = true
        await new Promise<void>((resolve) => {
          releaseUnsubscribe = resolve
        })
      }
      return null
    })

    topicRef.value = 'obs:display:queue:2'
    await nextTick()
    expect(unsubscribeStarted).toBe(true)

    topicRef.value = 'obs:display:queue:3'
    await nextTick()
    releaseUnsubscribe()
    await flushPromises()

    expect(mockConnection?.invoke).toHaveBeenCalledWith('Unsubscribe', 'obs:display:queue:1')
    expect(mockConnection?.invoke).not.toHaveBeenCalledWith('Subscribe', 'obs:display:queue:2', null)
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'obs:display:queue:3', null)

    scope.stop()
    await flushPromises()
  })

  it('prefers getActiveAuthToken (JWT / demo token) even when account.token is empty', async () => {
    mockAccount.value = { id: 999, token: '' }
    mockActiveAuthToken.value = 'demo.jwt.token'
    const scope = effectScope()

    scope.run(() => {
      useRealtimeTopic('user:events:999')
    })
    await flushPromises()

    expect(lastBuiltUrl).toContain('token=demo.jwt.token')
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'user:events:999', null)

    scope.stop()
    await flushPromises()
  })

  it('does not subscribe private topic on stale anonymous connection when login completes mid-connect', async () => {
    mockAccount.value = { id: 0, token: '' }
    const scope = effectScope()
    const privateTopic = ref('')
    let releaseAnonStart!: () => void
    nextStartGate = () =>
      new Promise<void>((resolve) => {
        releaseAnonStart = resolve
      })

    scope.run(() => {
      useRealtimeTopic('obs:display:live-request:2951')
      useRealtimeTopic(privateTopic)
    })

    const anonConn = mockConnection!
    expect(lastBuiltUrl).not.toContain('token=')

    // 模拟在匿名连接 start() 尚未返回时登录态完成加载并注册私有主题
    mockAccount.value = { id: 42, token: 'authed-token' }
    privateTopic.value = 'user:events:42'
    await nextTick()

    releaseAnonStart()
    await flushPromises()

    // 匿名连接不得发送任何私有主题订阅，必须重建为带 token 的连接后再订阅
    expect(anonConn.invoke).not.toHaveBeenCalledWith('Subscribe', 'user:events:42', null)
    expect(anonConn.stop).toHaveBeenCalled()
    expect(mockConnection).not.toBe(anonConn)
    expect(lastBuiltUrl).toContain('token=authed-token')
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'obs:display:live-request:2951', null)
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'user:events:42', null)

    scope.stop()
    await flushPromises()
  })

  it('stops retrying permanently rejected topic on reconnect until auth token changes', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const scope = effectScope()

    scope.run(() => {
      useRealtimeTopic('obs:scene:stale-key')
    })

    const firstConn = mockConnection!
    firstConn.invoke.mockImplementation(async (method: string) => {
      if (method === 'Subscribe') {
        throw new Error('An unexpected error occurred invoking \'Subscribe\' on the server. HubException: 无权订阅该主题')
      }
      return null
    })

    await flushPromises()

    // 首次仅发一次 Subscribe，不因 resubscribeAll 重复触发
    const initialCalls = firstConn.invoke.mock.calls.filter((call) => call[0] === 'Subscribe')
    expect(initialCalls).toHaveLength(1)

    // 同一凭据下重连不再盲目重发已拒主题
    firstConn.invoke.mockClear()
    await firstConn.reconnectedCb?.()
    expect(firstConn.invoke).not.toHaveBeenCalledWith('Subscribe', 'obs:scene:stale-key', null)

    // 凭据变更后允许在新连接上重试
    mockAccount.value = { id: 100, token: 'updated-token' }
    await nextTick()
    await flushPromises()
    expect(mockConnection).not.toBe(firstConn)
    expect(mockConnection?.invoke).toHaveBeenCalledWith('Subscribe', 'obs:scene:stale-key', null)

    errorSpy.mockRestore()
    scope.stop()
    await flushPromises()
  })

  it('sends Unsubscribe when last consumer unsubscribes while Subscribe is still in flight', async () => {
    const scope = effectScope()
    let releaseSubscribe!: () => void

    scope.run(() => {
      useRealtimeTopic('obs:display:qa:77')
    })

    const conn = mockConnection!
    conn.invoke.mockImplementation(async (method: string) => {
      if (method === 'Subscribe') {
        await new Promise<void>((resolve) => {
          releaseSubscribe = resolve
        })
      }
      return null
    })

    await flushPromises()
    scope.stop()
    await flushPromises()

    // 退订发生时 Subscribe 尚未完成，待 Subscribe 返回后应自动补发 Unsubscribe
    releaseSubscribe()
    await flushPromises()
    expect(conn.invoke).toHaveBeenCalledWith('Unsubscribe', 'obs:display:qa:77')
  })

  it('re-subscribes immediately when a second consumer provides a new key after rejection', async () => {
    const bus = getRealtimeBus()
    const scope = effectScope()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    scope.run(() => {
      useRealtimeTopic('obs:scene:keyed', { key: 'bad-key' })
    })

    const conn = mockConnection!
    conn.invoke.mockImplementation(async (method: string, _topic: string, key: string | null) => {
      if (method === 'Subscribe' && key !== 'good-key') {
        throw new Error('HubException: 无权订阅该主题')
      }
      return null
    })

    await flushPromises()
    expect(conn.invoke).toHaveBeenCalledWith('Subscribe', 'obs:scene:keyed', 'bad-key')

    await bus.subscribe('obs:scene:keyed', 'good-key')
    expect(conn.invoke).toHaveBeenCalledWith('Subscribe', 'obs:scene:keyed', 'good-key')

    await bus.unsubscribe('obs:scene:keyed')
    errorSpy.mockRestore()
    scope.stop()
    await flushPromises()
  })
})
