import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { connectLocalFetcher, probeLocalFetcher } from '@/shared/rpc/client'
import { LEGACY_RPC_PORT, RPC_PORT } from '@/shared/rpc/contract'

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response
}

class MockWebSocket {
  static OPEN = 1
  static instances: MockWebSocket[] = []
  static handler: ((ws: MockWebSocket) => void) | null = null

  public readonly url: string
  public readyState = 0
  private listeners = new Map<string, Set<(ev: any) => void>>()

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
    queueMicrotask(() => MockWebSocket.handler?.(this))
  }

  addEventListener(type: string, fn: (ev: any) => void) {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    set.add(fn)
  }

  send = vi.fn()

  close = vi.fn(() => {
    this.readyState = 3
    this.emit('close', {})
  })

  emit(type: string, ev: any) {
    if (type === 'open') this.readyState = MockWebSocket.OPEN
    for (const fn of this.listeners.get(type) ?? []) {
      fn(ev)
    }
  }
}

describe('shared/rpc/client dual-port compatibility', () => {
  const originalFetch = globalThis.fetch
  const originalWebSocket = globalThis.WebSocket

  beforeEach(() => {
    vi.useFakeTimers()
    MockWebSocket.instances = []
    MockWebSocket.handler = null
    globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket
  })

  afterEach(() => {
    vi.useRealTimers()
    globalThis.fetch = originalFetch
    globalThis.WebSocket = originalWebSocket
  })

  it('prefers the new port (19304) and aborts the legacy port probe', async () => {
    const signals = new Map<string, AbortSignal | undefined>()
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      signals.set(url, init?.signal ?? undefined)
      if (url.includes(`:${RPC_PORT}/`)) {
        return Promise.resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.18', rpc: true }))
      }
      return new Promise<Response>(() => {})
    }) as unknown as typeof fetch

    const health = await probeLocalFetcher(800)
    expect(health).toMatchObject({ version: '0.1.18', port: RPC_PORT })
    expect(signals.get(`http://127.0.0.1:${LEGACY_RPC_PORT}/health`)?.aborted).toBe(true)
  })

  it('falls back to legacy port (29304) when new port refuses connection and connects to 29304', async () => {
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes(`:${RPC_PORT}/`)) {
        return Promise.reject(new TypeError('Failed to fetch'))
      }
      return Promise.resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.17', rpc: true }))
    }) as unknown as typeof fetch

    const health = await probeLocalFetcher(800)
    expect(health).toMatchObject({ version: '0.1.17', port: LEGACY_RPC_PORT })

    MockWebSocket.handler = (ws) => ws.emit('open', {})
    const client = await connectLocalFetcher()
    expect(client.port).toBe(LEGACY_RPC_PORT)
    expect(MockWebSocket.instances.map((w) => w.url)).toEqual([`ws://127.0.0.1:${LEGACY_RPC_PORT}/rpc`])
  })

  it('prefers new port when it replies within grace window even if legacy port replies first', async () => {
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes(`:${LEGACY_RPC_PORT}/`)) {
        return Promise.resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.17', rpc: true }))
      }
      return new Promise<Response>((resolve) => {
        setTimeout(() => {
          resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.18', rpc: true }))
        }, 50)
      })
    }) as unknown as typeof fetch

    const promise = probeLocalFetcher(800)
    await vi.advanceTimersByTimeAsync(50)
    const health = await promise
    expect(health).toMatchObject({ version: '0.1.18', port: RPC_PORT })
  })

  it('falls back to legacy port after grace window when new port hangs', async () => {
    const signals = new Map<string, AbortSignal | undefined>()
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      signals.set(url, init?.signal ?? undefined)
      if (url.includes(`:${LEGACY_RPC_PORT}/`)) {
        return Promise.resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.17', rpc: true }))
      }
      return new Promise<Response>(() => {})
    }) as unknown as typeof fetch

    const promise = probeLocalFetcher(800)
    await vi.advanceTimersByTimeAsync(150)
    const health = await promise
    expect(health).toMatchObject({ version: '0.1.17', port: LEGACY_RPC_PORT })
    expect(signals.get(`http://127.0.0.1:${RPC_PORT}/health`)?.aborted).toBe(true)
  })

  it('falls back to legacy port during direct connectLocalFetcher when new port fails', async () => {
    // 先把缓存的 activeRpcPort 置空
    globalThis.fetch = vi.fn(() => Promise.reject(new TypeError('offline'))) as unknown as typeof fetch
    expect(await probeLocalFetcher(200)).toBeNull()

    MockWebSocket.handler = (ws) => {
      if (ws.url.includes(`:${RPC_PORT}/`)) {
        ws.emit('error', {})
        ws.emit('close', {})
      } else {
        ws.emit('open', {})
      }
    }

    const client = await connectLocalFetcher()
    expect(client.port).toBe(LEGACY_RPC_PORT)
    expect(MockWebSocket.instances.map((w) => w.url)).toEqual([
      `ws://127.0.0.1:${RPC_PORT}/rpc`,
      `ws://127.0.0.1:${LEGACY_RPC_PORT}/rpc`,
    ])
  })

  it('ignores client versions older than RPC_MIN_CLIENT_VERSION', async () => {
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.0', rpc: true })),
    ) as unknown as typeof fetch

    expect(await probeLocalFetcher(300)).toBeNull()
  })

  it('falls back to other port when explicitly requested port fails handshake', async () => {
    MockWebSocket.handler = (ws) => {
      if (ws.url.includes(`:${RPC_PORT}/`)) {
        ws.emit('error', {})
        ws.emit('close', {})
      } else {
        ws.emit('open', {})
      }
    }

    const client = await connectLocalFetcher({}, undefined, { port: RPC_PORT })
    expect(client.port).toBe(LEGACY_RPC_PORT)
    expect(MockWebSocket.instances.map((w) => w.url)).toEqual([
      `ws://127.0.0.1:${RPC_PORT}/rpc`,
      `ws://127.0.0.1:${LEGACY_RPC_PORT}/rpc`,
    ])
  })

  it('times out a hanging handshake, closes the socket, and falls back to the next port', async () => {
    const onClose = vi.fn()
    MockWebSocket.handler = (ws) => {
      if (ws.url.includes(`:${LEGACY_RPC_PORT}/`)) {
        ws.emit('open', {})
      }
      // RPC_PORT 故意不触发任何事件以模拟握手挂起
    }

    const connectPromise = connectLocalFetcher({}, onClose, { port: RPC_PORT, timeoutMs: 200 })
    await vi.advanceTimersByTimeAsync(200)
    const client = await connectPromise

    expect(client.port).toBe(LEGACY_RPC_PORT)
    expect(MockWebSocket.instances[0].close).toHaveBeenCalledTimes(1)
    // 迟到的 open 应被立即关闭且不触发 onClose
    MockWebSocket.instances[0].emit('open', {})
    expect(MockWebSocket.instances[0].close).toHaveBeenCalledTimes(2)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not let an earlier slower probe overwrite a newer active port', async () => {
    let callCount = 0
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      callCount++
      const url = String(input)
      // 第一次 probe（前两次 fetch）永远挂起直至超时
      if (callCount <= 2) {
        return new Promise<Response>(() => {})
      }
      // 第二次 probe 快速命中旧端口 29304
      if (url.includes(`:${LEGACY_RPC_PORT}/`)) {
        return Promise.resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.17', rpc: true }))
      }
      return Promise.reject(new TypeError('refused'))
    }) as unknown as typeof fetch

    const slowProbe = probeLocalFetcher(500)
    const fastProbe = await probeLocalFetcher(500)
    expect(fastProbe).toMatchObject({ port: LEGACY_RPC_PORT })

    await vi.advanceTimersByTimeAsync(500)
    expect(await slowProbe).toBeNull()

    // 较早的慢探测超时返回 null 后，不应清空较新探活记录的 29304
    MockWebSocket.handler = (ws) => ws.emit('open', {})
    const client = await connectLocalFetcher()
    expect(client.port).toBe(LEGACY_RPC_PORT)
    expect(MockWebSocket.instances.map((w) => w.url)).toEqual([`ws://127.0.0.1:${LEGACY_RPC_PORT}/rpc`])
  })

  it('returns legacy port immediately when total timeout expires before grace window', async () => {
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes(`:${LEGACY_RPC_PORT}/`)) {
        return Promise.resolve(jsonResponse({ name: 'vtsuru-fetcher-client', version: '0.1.17', rpc: true }))
      }
      return new Promise<Response>(() => {})
    }) as unknown as typeof fetch

    const promise = probeLocalFetcher(80)
    await vi.advanceTimersByTimeAsync(80)
    expect(await promise).toMatchObject({ port: LEGACY_RPC_PORT })
  })
})
