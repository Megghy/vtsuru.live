import { describe, expect, it, vi } from 'vitest'

import { startFetcher } from './session'
import type { EventHub, LiveSession } from './session'
import { decodeClientUpload } from './upload'
import { ErrorCodes } from './version'

interface Timer {
  ms: number
  fn: () => void
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

interface MockHub extends EventHub {
  handlers: Map<string, (...args: unknown[]) => unknown>
  sent: Array<{ method: string; args: unknown[] }>
  emitClose: (error?: Error) => void
  emitReconnected: () => void
}

interface MockLive extends LiveSession {
  stop: ReturnType<typeof vi.fn>
  raw?: (raw: string) => void
  lost?: (reason: string) => void
}

function createHarness(fetchImpl: typeof fetch) {
  const timers: Timer[] = []
  const hubs: MockHub[] = []
  const lives: MockLive[] = []
  const urls: string[] = []
  const invokes: Uint8Array[] = []
  const logs: string[] = []
  let uploadResponse = { Success: true, Message: 'room-a', Version: '1.0.0.0', EventCount: 0 }

  const deps = {
    fetch: fetchImpl,
    sleep: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    log: (message: string) => {
      logs.push(message)
    },
    schedule: (ms: number, fn: () => void) => {
      const timer = { ms, fn }
      timers.push(timer)
      return () => {
        const index = timers.indexOf(timer)
        if (index >= 0) timers.splice(index, 1)
      }
    },
    connectHub: (url: string) => {
      urls.push(url)
      const handlers = new Map<string, (...args: unknown[]) => unknown>()
      const sent: Array<{ method: string; args: unknown[] }> = []
      let closeHandler: ((error?: Error) => void) | undefined
      let reconnectedHandler: (() => void) | undefined
      const hub: MockHub = {
        state: 'disconnected',
        handlers,
        sent,
        async start() {
          this.state = 'connected'
        },
        async stop() {
          this.state = 'disconnected'
        },
        on(method: string, handler: (...args: unknown[]) => unknown) {
          handlers.set(method, handler)
        },
        onClose(handler) {
          closeHandler = handler
        },
        onReconnected(handler) {
          reconnectedHandler = handler
        },
        emitClose(error?: Error) {
          this.state = 'disconnected'
          closeHandler?.(error)
        },
        emitReconnected() {
          this.state = 'connected'
          reconnectedHandler?.()
        },
        async send(method: string, ...args: unknown[]) {
          sent.push({ method, args })
        },
        async invoke(_method: string, bytes: unknown) {
          invokes.push(bytes as Uint8Array)
          return uploadResponse
        },
      }
      hubs.push(hub)
      return hub
    },
    connectLive: () => {
      const live: MockLive = {
        raw: undefined,
        lost: undefined,
        onRaw(listener: (raw: string) => void) {
          live.raw = listener
          return () => undefined
        },
        onLost(listener: (reason: string) => void) {
          live.lost = listener
          return () => undefined
        },
        async start() {
          return { success: true, message: '' }
        },
        stop: vi.fn(),
      }
      lives.push(live)
      return live
    },
  }

  return {
    deps,
    timers,
    hubs,
    lives,
    urls,
    invokes,
    logs,
    setUploadResponse(response: typeof uploadResponse) {
      uploadResponse = response
    },
  }
}

const openLiveFetch: typeof fetch = async (url) => {
  const href = String(url)
  if (href.includes('account/self')) {
    return jsonResponse({ code: 200, data: { biliAuthCode: 'auth', biliId: 3, biliRoomId: 8 } })
  }
  if (href.includes('open-live/start')) {
    return jsonResponse({
      code: 200,
      data: {
        websocket_info: { auth_body: '{"ok":true}', wss_link: ['wss://open.example/sub'] },
        anchor_info: { room_id: 8 },
      },
    })
  }
  if (href.includes('heartbeat-internal')) return jsonResponse({ code: 500 })
  return jsonResponse({ code: 200 })
}

const waitFor = <T>(callback: () => T | Promise<T>) => vi.waitFor(callback, { interval: 2 })

describe('event fetcher session', () => {
  it('connects open live, uploads raw frames, logs activity, and restarts when the room code changes', async () => {
    const harness = createHarness(openLiveFetch)
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(harness.lives).toHaveLength(1))
    harness.lives[0].raw?.('{"cmd":"LIVE_OPEN_PLATFORM_DM"}')
    harness.timers.find((timer) => timer.ms === 1_000)?.fn()
    await waitFor(() => expect(harness.invokes).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(decodeClientUpload(harness.invokes[0]).Events).toEqual(['{"cmd":"LIVE_OPEN_PLATFORM_DM"}'])
    expect(harness.logs).toContain('已连接至 VTsuru 服务器')
    expect(harness.logs).toContain('[OpenLive] 已连接直播间: 8')
    expect(harness.logs).toContain('[上传] 已发送 1 条事件')

    harness.lives[0].raw?.('next')
    harness.setUploadResponse({ Success: true, Message: 'room-b', Version: '1.0.0.0', EventCount: 0 })
    harness.timers.find((timer) => timer.ms === 1_000)?.fn()
    await waitFor(() => expect(harness.lives).toHaveLength(2))
    expect(harness.lives[0].stop).toHaveBeenCalled()
    await fetcher.stop()
  })

  it('restarts open live when the heartbeat is no longer accepted', async () => {
    const harness = createHarness(openLiveFetch)
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(harness.timers.some((timer) => timer.ms === 20_000)).toBe(true))
    harness.timers.find((timer) => timer.ms === 20_000)?.fn()
    await waitFor(() => expect(harness.lives).toHaveLength(2))
    await fetcher.stop()
  })

  it('restarts live with fresh auth when the live websocket reports connection loss', async () => {
    const harness = createHarness(openLiveFetch)
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(harness.lives[0]?.lost).toBeDefined())
    harness.lives[0].lost?.('WebSocket 断开后未能自动恢复')
    await waitFor(() => expect(harness.lives).toHaveLength(2))
    expect(harness.lives[0].stop).toHaveBeenCalled()
    expect(harness.logs.some((line) => line.includes('弹幕连接断开'))).toBe(true)
    await fetcher.stop()
  })

  it('falls back to secondary websocket nodes when the first node fails handshake', async () => {
    const tried: string[] = []
    const harness = createHarness(async (url) => {
      const href = String(url)
      if (href.includes('account/self')) {
        return jsonResponse({ code: 200, data: { biliAuthCode: 'auth', biliId: 3, biliRoomId: 8 } })
      }
      return jsonResponse({
        code: 200,
        data: {
          websocket_info: {
            auth_body: '{"ok":true}',
            wss_link: ['wss://bad.example/sub', 'wss://good.example/sub'],
          },
          anchor_info: { room_id: 8 },
        },
      })
    })
    harness.deps.connectLive = (auth) => {
      const address = auth.address ?? ''
      tried.push(address)
      const live: MockLive = {
        onRaw: () => () => undefined,
        onLost: () => () => undefined,
        async start() {
          return address.includes('good')
            ? { success: true, message: '' }
            : { success: false, message: '连接超时' }
        },
        stop: vi.fn(),
      }
      harness.lives.push(live)
      return live
    }
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(tried).toEqual(['wss://bad.example/sub', 'wss://good.example/sub']))
    expect(harness.lives[0].stop).toHaveBeenCalled()
    expect(harness.lives[1].stop).not.toHaveBeenCalled()
    await fetcher.stop()
  })

  it('reconnects hub after close, keeps live session buffering, and resends ConnectFinished on auto-reconnect', async () => {
    const harness = createHarness(openLiveFetch)
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(harness.lives).toHaveLength(1))

    harness.hubs[0].emitReconnected()
    expect(harness.hubs[0].sent.filter((item) => item.method === 'ConnectFinished')).toHaveLength(2)

    harness.hubs[0].emitClose(new Error('network down'))
    harness.lives[0].raw?.('{"cmd":"BUFFERED_DM"}')
    await waitFor(() => expect(harness.hubs).toHaveLength(2))
    await waitFor(() => expect(harness.hubs[1].state).toBe('connected'))
    expect(harness.urls[1]).toContain('https://failover-api.vtsuru.suki.club/hub/event-fetcher?token=token')
    expect(harness.lives).toHaveLength(1)

    harness.timers.find((timer) => timer.ms === 1_000)?.fn()
    await waitFor(() => expect(harness.invokes).toHaveLength(1))
    expect(decodeClientUpload(harness.invokes[0]).Events).toEqual(['{"cmd":"BUFFERED_DM"}'])
    await fetcher.stop()
  })

  it('uses the failover hub after the primary connection fails', async () => {
    let failed = false
    const harness = createHarness(openLiveFetch)
    harness.deps.connectHub = (url: string) => {
      harness.urls.push(url)
      const hub: MockHub = {
        state: 'disconnected',
        handlers: new Map<string, (...args: unknown[]) => unknown>(),
        sent: [],
        async start() {
          if (!failed) {
            failed = true
            throw new Error('offline')
          }
          this.state = 'connected'
        },
        async stop() {
          this.state = 'disconnected'
        },
        on(method: string, handler: (...args: unknown[]) => unknown) {
          this.handlers.set(method, handler)
        },
        emitClose() {},
        emitReconnected() {},
        async send() {},
        async invoke() {
          return { Success: true, Message: 'room-a', Version: '1.0.0.0' }
        },
      }
      harness.hubs.push(hub)
      return hub
    }
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(harness.hubs.some((hub) => hub.state === 'connected')).toBe(true))
    await waitFor(() => expect(harness.lives).toHaveLength(1))
    expect(harness.urls[0]).toContain('https://api.vtsuru.suki.club/hub/event-fetcher?token=token')
    expect(harness.urls.at(-1)).toContain('https://failover-api.vtsuru.suki.club/hub/event-fetcher?token=token')
    await fetcher.stop()
  })

  it('reports and logs an unbound account without opening a live socket', async () => {
    const harness = createHarness(async () => jsonResponse({ code: 200, data: { biliAuthCode: null } }))
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(harness.timers.some((timer) => timer.ms === 1_000)).toBe(true))
    await waitFor(() => {
      harness.timers.find((timer) => timer.ms === 1_000)?.fn()
      const uploaded = harness.invokes.at(-1)
      expect(uploaded && decodeClientUpload(uploaded).Error[ErrorCodes.ACCOUNT_NOT_BIND]).toContain('尚未绑定')
    })
    expect(harness.logs.some((line) => line.includes('尚未绑定'))).toBe(true)
    expect(harness.lives).toHaveLength(0)
    await fetcher.stop()
  })

  it('connects a direct room using the cookie account mid when a cookie is configured', async () => {
    const harness = createHarness(async (url) => {
      const href = String(url)
      if (href.includes('account/self')) {
        return jsonResponse({ code: 200, data: { biliAuthCode: 'auth', biliId: 3, biliRoomId: 8 } })
      }
      if (href.includes('/nav')) {
        return jsonResponse({
          code: 0,
          data: {
            mid: 99,
            wbi_img: {
              img_url: 'https://i0.hdslb.com/bfs/wbi/abcdefghijklmnopqrstuvwxyz012345.png',
              sub_url: 'https://i0.hdslb.com/bfs/wbi/ABCDEFGHIJKLMNOPQRSTUVWXYZ678901.png',
            },
          },
        })
      }
      if (href.includes('getbuvid')) return jsonResponse({ code: 0, data: { buvid: 'buvid' } })
      return jsonResponse({
        code: 0,
        data: { token: 'room-token', host_list: [{ host: 'broadcastlv.chat.bilibili.com', wss_port: 443 }] },
      })
    })
    const auths: unknown[] = []
    harness.deps.connectLive = (auth) => {
      auths.push(auth)
      const live: MockLive = {
        onRaw: () => () => undefined,
        onLost: () => () => undefined,
        async start() {
          return { success: true, message: '' }
        },
        stop: vi.fn(),
      }
      harness.lives.push(live)
      return live
    }
    const fetcher = startFetcher({ token: 'token', cookie: 'SESSDATA=abc' }, harness.deps)
    await waitFor(() => expect(auths).toHaveLength(1))
    expect(auths[0]).toMatchObject({ type: 'direct', roomId: 8, token: 'room-token', uid: 99 })
    await fetcher.stop()
  })

  it('answers a hub request through the bilibili proxy', async () => {
    const harness = createHarness(async (url) => {
      const href = String(url)
      if (href.includes('account/self')) {
        return jsonResponse({ code: 200, data: { biliAuthCode: 'auth', biliId: 3, biliRoomId: 8 } })
      }
      if (href.includes('open-live/start')) {
        return jsonResponse({
          code: 200,
          data: {
            websocket_info: { auth_body: '{"ok":true}', wss_link: ['wss://open.example/sub'] },
            anchor_info: { room_id: 8 },
          },
        })
      }
      return new Response('{"code":0}', { status: 200 })
    })
    const fetcher = startFetcher({ token: 'token', cookie: 'SESSDATA=abc' }, harness.deps)
    await waitFor(() => expect(harness.hubs).toHaveLength(1))
    const result = await harness.hubs[0].handlers.get('Request')?.(
      'https://api.bilibili.com/x/relation/stat?vmid=1',
      'GET',
      null,
      true,
    )
    expect(result).toMatchObject({ Success: true, Data: '{"code":0}' })
    await fetcher.stop()
  })

  it('registers Finished, ConnectClient, and Standby handlers and ignores stale hub Disconnect events', async () => {
    const harness = createHarness(openLiveFetch)
    const fetcher = startFetcher({ token: 'token' }, harness.deps)
    await waitFor(() => expect(harness.hubs).toHaveLength(1))
    await waitFor(() => expect(harness.lives).toHaveLength(1))

    expect(harness.hubs[0].handlers.has('Finished')).toBe(true)
    expect(harness.hubs[0].handlers.has('ConnectClient')).toBe(true)
    expect(harness.hubs[0].handlers.has('Standby')).toBe(true)

    harness.hubs[0].handlers.get('Standby')?.('新版桌面客户端已在线')
    expect(harness.logs).toContain('当前实例已让位: 新版桌面客户端已在线')

    // Move to a second active hub, then fire Disconnect on the stale first hub
    harness.hubs[0].emitClose(new Error('network drop'))
    await waitFor(() => expect(harness.hubs).toHaveLength(2))
    await waitFor(() => expect(harness.hubs[1].state).toBe('connected'))

    await harness.hubs[0].handlers.get('Disconnect')?.('旧连接清理')
    expect(harness.lives[0].stop).not.toHaveBeenCalled()
    expect(harness.timers.some((timer) => timer.ms === 1_000)).toBe(true)
    await fetcher.stop()
  })
})
