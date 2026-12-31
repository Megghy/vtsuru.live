// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'

import { useWebFetcher } from '../useWebFetcher'

const { build, withUrl } = vi.hoisted(() => ({ build: vi.fn(), withUrl: vi.fn() }))
const client = reactive({
  state: 'connected',
  phase: 'connected',
  connected: true,
  danmakuClient: { serverUrl: 'wss://first' },
  on: vi.fn(), off: vi.fn(), dispose: vi.fn(),
})

vi.mock('@/shared/platform', () => ({
  getTauriAppVersion: vi.fn(async () => '0.1.17'),
  getTauriOsInfo: vi.fn(async () => ({ platform: 'windows', version: '10.0.22631' })),
}))
vi.mock('../useDanmakuClient', () => ({ useDanmakuClient: () => client }))
vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: class {
    withUrl(url: string) {
      withUrl(url)
      return this
    }
    withAutomaticReconnect() { return this }
    withHubProtocol() { return this }
    build() { return build() }
  },
  HubConnectionState: { Connected: 'Connected', Disconnected: 'Disconnected' },
  HttpTransportType: { WebSockets: 1 },
}))
vi.mock('@microsoft/signalr-protocol-msgpack', () => ({ MessagePackHubProtocol: class {} }))
vi.mock('@oneidentity/zstd-js/wasm', () => ({ ZstdInit: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))
vi.mock('@/api/account', () => ({ useAccount: () => ({ value: { token: '' } }) }))
vi.mock('@/api/auth', () => ({ cookie: { value: undefined } }))
vi.mock('@/apps/client/data/info', () => ({ streamingInfo: {}, getEventType: vi.fn(), recordEvent: vi.fn() }))
vi.mock('@/apps/client/data/notification', () => ({
  onDanmakuConnectionAlert: vi.fn(), onReceivedNotification: vi.fn(),
}))
vi.mock('@/shared/config', () => ({ getHubBaseUrl: () => 'https://hub.test/', isDev: false, isTauri: () => false }))
vi.mock('@/shared/utils', () => ({ message: { error: vi.fn() } }))

function hub(outcome: 'accepted' | 'closed' | 'failed' = 'accepted') {
  const callbacks = new Map<string, () => void>()
  const closeCallbacks: (() => void)[] = []
  const reconnectingCallbacks: ((error?: Error) => void)[] = []
  const reconnectedCallbacks: ((connectionId?: string) => Promise<void> | void)[] = []
  const connection = {
    state: 'Disconnected',
    connectionId: 'connection-id',
    async start() {
      if (outcome === 'failed') throw new Error('connection refused')
      connection.state = 'Connected'
      if (outcome === 'accepted') callbacks.get('Finished')?.()
      else connection.close()
    },
    close() {
      if (connection.state === 'Disconnected') return
      connection.state = 'Disconnected'
      for (const callback of closeCallbacks) callback()
    },
    async stop() { connection.close() },
    on: (name: string, callback: () => void) => callbacks.set(name, callback),
    off: vi.fn((name: string) => callbacks.delete(name)),
    onclose: (callback: () => void) => closeCallbacks.push(callback),
    onreconnected: vi.fn((callback: (connectionId?: string) => Promise<void> | void) => {
      reconnectedCallbacks.push(callback)
    }),
    onreconnecting: vi.fn((callback: (error?: Error) => void) => {
      reconnectingCallbacks.push(callback)
    }),
    triggerReconnecting(error?: Error) {
      connection.state = 'Reconnecting'
      for (const callback of reconnectingCallbacks) callback(error)
    },
    triggerReconnected(connectionId?: string) {
      connection.state = 'Connected'
      connection.connectionId = connectionId ?? connection.connectionId
      return Promise.all(reconnectedCallbacks.map(callback => callback(connectionId)))
    },
    invoke: vi.fn(),
    send: vi.fn(async () => {}),
  }
  return connection
}

describe('WebFetcher lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    build.mockReset()
    withUrl.mockReset()
    setActivePinia(createPinia())
    Object.assign(client, { state: 'connected', phase: 'connected', connected: true, danmakuClient: { serverUrl: 'wss://first' } })
  })

  afterEach(async () => {
    await useWebFetcher().Stop()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('keeps retrying SignalR after a failed reconnect and restores connected state', async () => {
    const first = hub()
    const failed = hub('failed')
    const recovered = hub()
    build.mockReturnValueOnce(first).mockReturnValueOnce(failed).mockReturnValueOnce(recovered)
    const store = useWebFetcher()
    expect((await store.Start()).success).toBe(true)
    expect(client.on).toHaveBeenCalledWith('all', expect.any(Function))

    first.close()
    expect(store.state).toBe('connecting')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(build).toHaveBeenCalledTimes(2)
    expect(store.state).toBe('connecting')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(3)
    expect(store.state).toBe('connected')

    recovered.close()
    await store.Stop()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(3)
    expect(store.state).toBe('disconnected')
  })

  it('cleans up Finished on premature close and releases the startup lock after a retry', async () => {
    const request = vi.fn(async (_name: string, callback: () => Promise<unknown>) => callback())
    vi.stubGlobal('navigator', { userAgent: 'test', locks: { request } })
    const closed = hub('closed')
    build.mockReturnValueOnce(closed).mockReturnValueOnce(hub())
    const store = useWebFetcher()
    const starting = store.Start()
    await vi.advanceTimersByTimeAsync(0)
    expect(closed.off).toHaveBeenCalledWith('Finished', expect.any(Function))
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await starting).toMatchObject({ success: true })
    expect(request).toHaveBeenCalledWith('webFetcherStartLock', expect.any(Function))
    expect(store.state).toBe('connected')
  })

  it('updates danmaku status after the shared source reconnects', async () => {
    build.mockReturnValueOnce(hub())
    const store = useWebFetcher()
    await store.Start()
    expect(store.danmakuServerUrl).toBe('wss://first')
    Object.assign(client, { state: 'connecting', phase: 'reconnecting', connected: false })
    await nextTick()
    expect(store.danmakuClientState).toBe('connecting')
    Object.assign(client, { state: 'connected', phase: 'connected', connected: true, danmakuClient: { serverUrl: 'wss://second' } })
    await nextTick()
    expect(store.danmakuClientState).toBe('connected')
    expect(store.danmakuServerUrl).toBe('wss://second')
  })

  it('passes clientRole in the hub handshake URL for tauri, obs, and web clients', async () => {
    const tauriConn = hub()
    build.mockReturnValueOnce(tauriConn)
    const store = useWebFetcher()
    await store.Start('openlive', undefined, true)
    expect(new URL(withUrl.mock.calls[0][0]).searchParams.get('clientRole')).toBe('tauri')
    expect(tauriConn.invoke).toHaveBeenCalledWith('SetSelfInfo', 'tauri windows 10.0.22631', 'tauri', '0.1.17', false)
    await store.Stop()

    const obsConn = hub()
    build.mockReturnValueOnce(obsConn)
    vi.stubGlobal('obsstudio', {})
    await store.Start('openlive', undefined, false)
    expect(new URL(withUrl.mock.calls[1][0]).searchParams.get('clientRole')).toBe('obs')
    expect(obsConn.invoke).toHaveBeenCalledWith('SetSelfInfo', expect.any(String), 'obs', '1.0.0', false)
    await store.Stop()

    vi.unstubAllGlobals()
    const webConn = hub()
    build.mockReturnValueOnce(webConn)
    await store.Start('openlive', undefined, false)
    expect(new URL(withUrl.mock.calls[2][0]).searchParams.get('clientRole')).toBe('web')
    expect(webConn.invoke).toHaveBeenCalledWith('SetSelfInfo', expect.any(String), 'web', '1.0.0', false)
  })

  it('handles SetSelfInfo failure, Stop during reconnect, and back-to-back reconnect generations', async () => {
    const conn = hub()
    build.mockReturnValueOnce(conn)
    const store = useWebFetcher()
    await store.Start('openlive', undefined, true)
    conn.send.mockClear()

    // 1. SetSelfInfo 拒绝时不应抛出未处理异常，且仍完成 Reconnected 同步
    conn.invoke.mockRejectedValueOnce(new Error('transient setSelfInfo error'))
    await conn.triggerReconnected('conn-r1')
    expect(conn.send).toHaveBeenCalledTimes(1)
    expect(conn.send).toHaveBeenCalledWith('Reconnected')
    expect(store.signalRId).toBe('conn-r1')
    conn.send.mockClear()

    // 2. 连续重连时，旧重连回调恢复后不得重复发送 Reconnected 或覆盖最新 ID
    let resolveFirst!: () => void
    let resolveSecond!: () => void
    conn.invoke
      .mockImplementationOnce(() => new Promise<void>((resolve) => { resolveFirst = resolve }))
      .mockImplementationOnce(() => new Promise<void>((resolve) => { resolveSecond = resolve }))

    const firstReconnect = conn.triggerReconnected('conn-r2')
    await vi.advanceTimersByTimeAsync(0)
    conn.triggerReconnecting(new Error('drop'))
    const secondReconnect = conn.triggerReconnected('conn-r3')
    await vi.advanceTimersByTimeAsync(0)
    resolveSecond()
    await secondReconnect
    resolveFirst()
    await firstReconnect

    expect(conn.send).toHaveBeenCalledTimes(1)
    expect(conn.send).toHaveBeenCalledWith('Reconnected')
    expect(store.signalRId).toBe('conn-r3')
    conn.send.mockClear()

    // 3. 等待 SetSelfInfo 期间调用 Stop()，完成后不得再发送 Reconnected
    let resolveThird!: () => void
    conn.invoke.mockImplementationOnce(() => new Promise<void>((resolve) => { resolveThird = resolve }))
    const thirdReconnect = conn.triggerReconnected('conn-r4')
    await vi.advanceTimersByTimeAsync(0)
    await store.Stop()
    resolveThird()
    await thirdReconnect
    expect(conn.send).not.toHaveBeenCalledWith('Reconnected')
  })
})
