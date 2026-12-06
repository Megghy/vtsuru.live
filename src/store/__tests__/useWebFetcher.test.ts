import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'

import { useWebFetcher } from '../useWebFetcher'

const { build } = vi.hoisted(() => ({ build: vi.fn() }))
const client = reactive({
  state: 'connected',
  phase: 'connected',
  connected: true,
  danmakuClient: { serverUrl: 'wss://first' },
  on: vi.fn(), off: vi.fn(), dispose: vi.fn(),
})

vi.mock('./../useDanmakuClient', () => ({ useDanmakuClient: () => client }))
vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: class {
    withUrl() { return this }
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
    onreconnected: vi.fn(),
    onreconnecting: vi.fn(),
    invoke: vi.fn(),
    send: vi.fn(),
  }
  return connection
}

describe('WebFetcher lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    build.mockReset()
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
})
