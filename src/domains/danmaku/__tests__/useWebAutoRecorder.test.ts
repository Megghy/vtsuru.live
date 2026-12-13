import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref } from 'vue'

import { BiliAuthCodeStatusType } from '@/api/generated/model'

import { useWebAutoRecorder } from '../useWebAutoRecorder'

const { buildMock, isTauriMock } = vi.hoisted(() => ({
  buildMock: vi.fn(),
  isTauriMock: vi.fn(() => false),
}))

const accountRef = ref({
  id: 42,
  token: 'test-token',
  isBiliVerified: true,
  biliAuthCodeStatus: BiliAuthCodeStatusType.Active,
})

const rawListeners = new Set<(cmd: unknown) => void>()
const danmakuClientMock = reactive({
  connected: true,
  danmakuClient: { type: 'openlive' as 'openlive' | 'broadcast' | 'local' },
  on: vi.fn((event: string, fn: (cmd: unknown) => void) => {
    if (event === 'all') rawListeners.add(fn)
  }),
  off: vi.fn((event: string, fn: (cmd: unknown) => void) => {
    if (event === 'all') rawListeners.delete(fn)
  }),
})

const webFetcherMock = reactive({
  state: 'disconnected' as 'disconnected' | 'connecting' | 'connected',
})

vi.mock('@/api/account', () => ({ useAccount: () => accountRef }))
vi.mock('@/api/auth', () => ({ cookie: ref(undefined) }))
vi.mock('@/shared/config', () => ({
  getHubBaseUrl: () => 'https://hub.test/',
  isTauri: () => isTauriMock(),
}))
vi.mock('../useDanmakuClient', () => ({ useDanmakuClient: () => danmakuClientMock }))
vi.mock('../useWebFetcher', () => ({ useWebFetcher: () => webFetcherMock }))
vi.mock('@oneidentity/zstd-js/wasm', () => ({ ZstdInit: vi.fn().mockRejectedValue(new Error('no wasm')) }))
vi.mock('@microsoft/signalr-protocol-msgpack', () => ({ MessagePackHubProtocol: class {} }))
vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: class {
    url = ''
    withUrl(url: string) {
      this.url = url
      return this
    }
    withAutomaticReconnect() {
      return this
    }
    withHubProtocol() {
      return this
    }
    build() {
      return buildMock(this.url)
    }
  },
  HubConnectionState: { Connected: 'Connected', Disconnected: 'Disconnected' },
  HttpTransportType: { WebSockets: 1 },
}))

function createMockHub() {
  const handlers = new Map<string, (...args: unknown[]) => void>()
  const closeHandlers: ((error?: Error) => void)[] = []
  const hub = {
    state: 'Disconnected',
    async start() {
      hub.state = 'Connected'
      handlers.get('Finished')?.()
    },
    async stop() {
      if (hub.state === 'Disconnected') return
      hub.state = 'Disconnected'
      for (const cb of closeHandlers) cb()
    },
    on(name: string, cb: (...args: unknown[]) => void) {
      handlers.set(name, cb)
    },
    off(name: string) {
      handlers.delete(name)
    },
    onclose(cb: (error?: Error) => void) {
      closeHandlers.push(cb)
    },
    onreconnecting: vi.fn(),
    onreconnected: vi.fn(),
    invoke: vi.fn(async (method: string) => {
      if (method === 'UploadEvents' || method === 'UploadEventsCompressedV2') {
        return { Success: true, Message: 'ok' }
      }
      return undefined
    }),
    send: vi.fn(async () => undefined),
    trigger(name: string, ...args: unknown[]) {
      handlers.get(name)?.(...args)
    },
  }
  return hub
}

describe('useWebAutoRecorder', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    buildMock.mockReset()
    isTauriMock.mockReturnValue(false)
    rawListeners.clear()
    danmakuClientMock.connected = true
    danmakuClientMock.danmakuClient = { type: 'openlive' }
    webFetcherMock.state = 'disconnected'
    setActivePinia(createPinia())
  })

  afterEach(async () => {
    await useWebAutoRecorder().stop('none')
    vi.useRealTimers()
  })

  it('connects with web-auto role, uploads raw danmaku events, and sends NotifyClosing on disable', async () => {
    const hub = createMockHub()
    buildMock.mockReturnValue(hub)

    const recorder = useWebAutoRecorder()
    expect(recorder.status).toBe('idle')

    recorder.acquireConsumer('live-dashboard')
    await nextTick()
    await vi.advanceTimersByTimeAsync(0)

    expect(buildMock).toHaveBeenCalledWith(expect.stringContaining('clientRole=web-auto'))
    expect(hub.invoke).toHaveBeenCalledWith('SetSelfInfo', expect.any(String), 'web', '1.0.0', false)
    expect(recorder.status).toBe('recording')

    for (const listener of rawListeners) {
      listener({ cmd: 'LIVE_OPEN_PLATFORM_DM', data: { msg: 'hello' } })
    }
    await vi.advanceTimersByTimeAsync(1_000)

    expect(hub.invoke).toHaveBeenCalledWith('UploadEvents', [expect.stringContaining('hello')], false)
    expect(recorder.uploadedEventCount).toBe(1)

    // 关闭前再推入 1 条未到定时器的事件，验证停录前尽力 flush
    for (const listener of rawListeners) {
      listener({ cmd: 'LIVE_OPEN_PLATFORM_DM', data: { msg: 'last-msg' } })
    }
    recorder.setEnabled(false)
    await nextTick()
    await vi.advanceTimersByTimeAsync(0)

    expect(hub.invoke).toHaveBeenCalledWith('UploadEvents', [expect.stringContaining('last-msg')], false)
    expect(hub.send).toHaveBeenCalledWith('NotifyClosing', 'user_stopped')
    expect(recorder.uploadedEventCount).toBe(2)
    expect(recorder.status).toBe('off')
  })

  it('yields to standby, reconnects after retry window, and respects broadcast follower tab', async () => {
    const firstHub = createMockHub()
    const recoveredHub = createMockHub()
    buildMock.mockReturnValueOnce(firstHub).mockReturnValueOnce(recoveredHub)

    const recorder = useWebAutoRecorder()
    recorder.acquireConsumer('manage-banner')
    await nextTick()
    await vi.advanceTimersByTimeAsync(0)
    expect(recorder.status).toBe('recording')

    firstHub.trigger('Standby', '桌面客户端已在线，网页端自动让位')
    await nextTick()
    expect(recorder.status).toBe('standby')
    expect(firstHub.state).toBe('Disconnected')

    // 30 秒后桌面端已退出，重新探测成功并恢复录制
    await vi.advanceTimersByTimeAsync(30_000)
    await nextTick()
    expect(buildMock).toHaveBeenCalledTimes(2)
    expect(recorder.status).toBe('recording')

    danmakuClientMock.danmakuClient = { type: 'broadcast' }
    await nextTick()
    await vi.advanceTimersByTimeAsync(0)
    expect(recorder.status).toBe('follower')
  })
})
