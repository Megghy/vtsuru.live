import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import BaseDanmakuClient from '../DanmakuClients/BaseDanmakuClient'
import DirectClient from '../DanmakuClients/DirectClient'
import type { AuthInfo } from '../DanmakuClients/OpenLiveClient'
import OpenLiveClient from '../DanmakuClients/OpenLiveClient'

const mocks = vi.hoisted(() => {
  class KeepLiveWSMock extends EventTarget {
    public static instances: KeepLiveWSMock[] = []
    public closeCalls = 0
    public closed = false
    public heartbeat = vi.fn()

    public constructor(
      public roomId: number,
      public options?: unknown,
    ) {
      super()
      KeepLiveWSMock.instances.push(this)
    }

    public emit(type: string, data?: unknown) {
      const event = new Event(type)
      Object.defineProperty(event, 'data', { value: data })
      this.dispatchEvent(event)
    }

    public close() {
      if (this.closed) return
      this.closed = true
      this.closeCalls++
      this.emit('close')
    }
  }

  return {
    KeepLiveWSMock,
    queryGet: vi.fn(),
    queryPost: vi.fn(),
  }
})

vi.mock('@laplace.live/ws/client', () => ({
  KeepLiveWS: mocks.KeepLiveWSMock,
}))

vi.mock('@/api/query', () => ({
  QueryGetAPI: mocks.queryGet,
  QueryPostAPI: mocks.queryPost,
  QueryPostAPIWithParams: vi.fn(async (url, _params, body, contentType, headers, options) =>
    mocks.queryPost(url, body, headers, contentType, options),
  ),
}))

class TestDanmakuClient extends BaseDanmakuClient {
  public type = 'direct' as const
  public serverUrl = 'wss://test'
  public socket: InstanceType<typeof mocks.KeepLiveWSMock> | undefined
  public beforeCreate: Promise<void> = Promise.resolve()

  protected async initClient(signal: AbortSignal) {
    await this.beforeCreate
    this.socket = new mocks.KeepLiveWSMock(1)
    return this.initClientInner(this.socket as never, signal)
  }

  public onDanmaku() {}
  public onGift() {}
  public onSC() {}
  public onGuard() {}
  public onEnter() {}
  public onScDel() {}
  public onLike() {}
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

async function startOpenLive(client: OpenLiveClient) {
  const startPromise = client.Start()
  await vi.advanceTimersByTimeAsync(0)
  const socket = mocks.KeepLiveWSMock.instances.at(-1)
  socket.emit('live')
  expect(await startPromise).toEqual({ success: true, message: '' })
  return socket
}

describe('base danmaku client lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.KeepLiveWSMock.instances.length = 0
  })
  afterEach(() => vi.useRealTimers())

  async function startClient() {
    const client = new TestDanmakuClient()
    const lost = vi.fn()
    client.onConnectionLost = lost
    const starting = client.Start()
    await Promise.resolve()
    const socket = client.socket!
    socket.emit('live')
    await starting
    return { client, socket, lost }
  }

  it('recovers when live arrives within disconnect grace', async () => {
    const { client, socket, lost } = await startClient()
    socket.emit('close')
    await vi.advanceTimersByTimeAsync(14_999)
    socket.emit('live')
    await vi.advanceTimersByTimeAsync(15_000)
    expect(lost).not.toHaveBeenCalled()
    expect(client.client).toBe(socket)
    client.Stop()
  })

  it('reports loss once after the original 15 second grace', async () => {
    const { client, socket, lost } = await startClient()
    socket.emit('close')
    await vi.advanceTimersByTimeAsync(14_999)
    socket.emit('close')
    expect(lost).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(lost).toHaveBeenCalledOnce()
    socket.emit('live')
    await vi.advanceTimersByTimeAsync(75_000)
    expect(lost).toHaveBeenCalledOnce()
    client.Stop()
  })

  it('sends fallback heartbeats and reports a silent socket after 75 seconds', async () => {
    const { client, socket, lost } = await startClient()
    await vi.advanceTimersByTimeAsync(34_999)
    expect(socket.heartbeat).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(socket.heartbeat).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(39_999)
    expect(socket.heartbeat).toHaveBeenCalledTimes(2)
    expect(lost).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(lost).toHaveBeenCalledOnce()
    client.Stop()
  })

  it('refreshes liveness on heartbeat and message and clears all timers on Stop', async () => {
    const { client, socket, lost } = await startClient()
    await vi.advanceTimersByTimeAsync(30_000)
    socket.emit('heartbeat')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(socket.heartbeat).not.toHaveBeenCalled()
    socket.emit('msg', { cmd: 'TEST' })
    await vi.advanceTimersByTimeAsync(50_000)
    expect(lost).not.toHaveBeenCalled()
    socket.emit('close')
    client.Stop()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(75_000)
    expect(lost).not.toHaveBeenCalled()
  })

  it('does not revive a start that was stopped while initialization was pending', async () => {
    const gate = deferred()
    const client = new TestDanmakuClient()
    client.beforeCreate = gate.promise

    const startPromise = client.Start()
    client.Stop()
    gate.resolve()

    expect(await startPromise).toEqual({ success: false, message: '弹幕客户端启动已取消' })
    expect(client.state).toBe('disconnected')
    expect(client.client).toBeNull()
    expect(client.socket?.closed).toBe(true)
  })

  it('fails immediately when the socket closes before the live handshake', async () => {
    const client = new TestDanmakuClient()
    const startPromise = client.Start()
    await Promise.resolve()
    client.socket.emit('close')

    expect(await startPromise).toEqual({ success: false, message: '连接在握手完成前关闭' })
    expect(client.state).toBe('disconnected')
    expect(client.client).toBeNull()
  })

  it('keeps the wrapper active after a connected inner socket closes', async () => {
    const client = new TestDanmakuClient()
    const startPromise = client.Start()
    await Promise.resolve()
    client.socket.emit('live')
    await startPromise

    client.socket.emit('close')

    expect(client.state).toBe('connected')
    expect(client.client).toBe(client.socket)
    client.Stop()
  })

  it('ignores lifecycle events from a stopped connection after restarting', async () => {
    const client = new TestDanmakuClient()
    const firstStart = client.Start()
    await Promise.resolve()
    const firstSocket = client.socket
    firstSocket.emit('live')
    await firstStart

    client.Stop()
    const secondStart = client.Start()
    await Promise.resolve()
    const secondSocket = client.socket
    secondSocket.emit('live')
    await secondStart

    firstSocket.emit('close')

    expect(client.state).toBe('connected')
    expect(client.client).toBe(secondSocket)
    client.Stop()
  })

  it('tries the next Direct node with the supplied credentials', async () => {
    const client = new DirectClient({
      roomId: 1, tokenUserId: 2, token: 'fresh', buvid: 'buvid',
      addresses: ['wss://first/sub', 'wss://second/sub'],
    })
    const starting = client.Start()
    mocks.KeepLiveWSMock.instances[0].emit('error')
    await vi.advanceTimersByTimeAsync(0)
    const second = mocks.KeepLiveWSMock.instances[1]
    expect(second.options).toMatchObject({ address: 'wss://second/sub', key: 'fresh' })
    second.emit('live')
    expect((await starting).success).toBe(true)
    expect(client.serverUrl).toBe('wss://second/sub')
    client.Stop()
  })
})

describe('open live client heartbeat lifecycle', () => {
  const authInfo: AuthInfo = {
    Timestamp: '123',
    Code: 'code',
    Mid: 'mid',
    Caller: 'caller',
    CodeSign: 'sign',
  }
  const startResponse = {
    code: 200,
    message: '',
    data: {
      anchor_info: { room_id: 1 },
      websocket_info: { auth_body: '{}', wss_link: ['wss://test'] },
    },
  }

  beforeEach(() => {
    vi.useFakeTimers()
    mocks.KeepLiveWSMock.instances.length = 0
    mocks.queryGet.mockReset()
    mocks.queryPost.mockReset()
    mocks.queryPost.mockResolvedValue(startResponse)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs one HTTP heartbeat at a time and aborts it on Stop without losing AuthInfo', async () => {
    let heartbeatSignal: AbortSignal | undefined
    let heartbeatCalls = 0
    mocks.queryPost.mockImplementation(async (url: string, ...args: unknown[]) => {
      if (url.endsWith('/start')) return Promise.resolve(startResponse)
      heartbeatCalls++
      heartbeatSignal = (args[3] as { signal: AbortSignal }).signal
      return new Promise((_resolve, reject) => {
        heartbeatSignal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
          once: true,
        })
      })
    })

    const client = new OpenLiveClient(authInfo)
    const connectionLost = vi.fn()
    client.onConnectionLost = connectionLost
    await startOpenLive(client)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(heartbeatCalls).toBe(1)
    expect(heartbeatSignal?.aborted).toBe(false)

    client.Stop()
    await vi.advanceTimersByTimeAsync(0)

    expect(heartbeatSignal?.aborted).toBe(true)
    expect(connectionLost).not.toHaveBeenCalled()
    expect(client.authInfo).toBe(authInfo)
    expect(client.state).toBe('disconnected')
  })

  it('sends internal heartbeat every 15s when authInfo has no Code', async () => {
    mocks.queryGet.mockResolvedValue({ code: 200, message: '', data: 'game-id' })

    const client = new OpenLiveClient({} as AuthInfo)
    await startOpenLive(client)

    await vi.advanceTimersByTimeAsync(15_000)
    expect(mocks.queryGet).toHaveBeenCalledTimes(1)
    expect(mocks.queryGet.mock.calls[0][3]).toMatchObject({ timeoutMs: 10_000 })
    expect(mocks.queryPost).toHaveBeenCalledTimes(1) // 仅 /start，未误调 /heartbeat

    client.Stop()
  })

  it('passes HTTP timeouts and reports an explicit heartbeat refusal immediately', async () => {
    mocks.queryPost.mockResolvedValueOnce(startResponse).mockResolvedValue({ code: 403, message: 'expired' })
    const client = new OpenLiveClient(authInfo)
    const lost = vi.fn()
    client.onConnectionLost = lost
    await startOpenLive(client)
    await vi.advanceTimersByTimeAsync(15_000)
    expect(mocks.queryPost.mock.calls.map((call) => call[4].timeoutMs)).toEqual([15_000, 10_000])
    expect(lost).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    client.Stop()
  })

  it('retries network errors in 3 seconds and resets the failure count on success', async () => {
    mocks.queryGet.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ code: 200 })
      .mockRejectedValue(new Error('network'))
    const client = new OpenLiveClient()
    const lost = vi.fn()
    client.onConnectionLost = lost
    await startOpenLive(client)
    await vi.advanceTimersByTimeAsync(17_999)
    expect(mocks.queryGet).toHaveBeenCalledOnce()
    expect(lost).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(15_001)
    expect(mocks.queryGet).toHaveBeenCalledTimes(3)
    expect(lost).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(mocks.queryGet).toHaveBeenCalledTimes(4)
    expect(lost).toHaveBeenCalledOnce()
    client.Stop()
  })

  it('skips invalid nodes and falls back after a failed handshake', async () => {
    mocks.queryPost.mockResolvedValueOnce({
      ...startResponse,
      data: {
        ...startResponse.data,
        websocket_info: { auth_body: '{}', wss_link: ['', 'wss://first/sub', 'wss://second/sub'] },
      },
    })
    const client = new OpenLiveClient()
    const starting = client.Start()
    await vi.advanceTimersByTimeAsync(0)
    mocks.KeepLiveWSMock.instances[0].emit('close')
    await vi.advanceTimersByTimeAsync(0)
    const second = mocks.KeepLiveWSMock.instances[1]
    expect(second.options).toMatchObject({ address: 'wss://second/sub' })
    second.emit('live')
    expect((await starting).success).toBe(true)
    expect(client.serverUrl).toBe('wss://second/sub')
    client.Stop()
  })
})
