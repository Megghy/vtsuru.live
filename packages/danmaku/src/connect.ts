import { createDanmakuSocket } from './socket'
import type { DanmakuAuth, DanmakuSocket } from './socket'

const CONNECT_TIMEOUT_MS = 30_000
const WS_LIVENESS_TIMEOUT_MS = 75_000
const WS_DISCONNECT_GRACE_MS = 15_000

export type DanmakuStartResult = { success: boolean; message: string }

export interface ConnectDanmakuOptions {
  connectTimeoutMs?: number
  livenessTimeoutMs?: number
  disconnectGraceMs?: number
}

type LiveEvent = Event & { data?: unknown }

export function rawEventText(data: unknown) {
  return typeof data === 'string' ? data : JSON.stringify(data)
}

export function waitUntilLive(socket: DanmakuSocket, signal: AbortSignal, timeoutMs = CONNECT_TIMEOUT_MS) {
  if (signal.aborted) {
    return Promise.resolve<DanmakuStartResult>({ success: false, message: '弹幕客户端启动已取消' })
  }

  return new Promise<DanmakuStartResult>((resolve) => {
    let settled = false
    const finish = (result: DanmakuStartResult) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(result)
    }
    const onLive = () => finish({ success: true, message: '' })
    const onClose = () => finish({ success: false, message: '连接在握手完成前关闭' })
    const onError = () => finish({ success: false, message: 'WebSocket 连接发生错误' })
    const onAbort = () => finish({ success: false, message: '弹幕客户端启动已取消' })
    const timeoutId = setTimeout(() => finish({ success: false, message: '连接超时' }), timeoutMs)
    const cleanup = () => {
      clearTimeout(timeoutId)
      socket.removeEventListener('live', onLive)
      socket.removeEventListener('close', onClose)
      socket.removeEventListener('error', onError)
      signal.removeEventListener('abort', onAbort)
    }

    socket.addEventListener('live', onLive)
    socket.addEventListener('close', onClose)
    socket.addEventListener('error', onError)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export function connectDanmaku(auth: DanmakuAuth, options: ConnectDanmakuOptions = {}) {
  const connectTimeoutMs = options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS
  const livenessTimeoutMs = options.livenessTimeoutMs ?? WS_LIVENESS_TIMEOUT_MS
  const disconnectGraceMs = options.disconnectGraceMs ?? WS_DISCONNECT_GRACE_MS
  const socket = createDanmakuSocket(auth)
  const rawListeners = new Set<(raw: string) => void>()
  const lostListeners = new Set<(reason: string) => void>()

  let active = false
  let closed = false
  let lost = false
  let livenessTimer: ReturnType<typeof setTimeout> | undefined
  let disconnectTimer: ReturnType<typeof setTimeout> | undefined

  const clearTimers = () => {
    if (livenessTimer !== undefined) clearTimeout(livenessTimer)
    if (disconnectTimer !== undefined) clearTimeout(disconnectTimer)
    livenessTimer = undefined
    disconnectTimer = undefined
  }

  const detach = () => {
    socket.removeEventListener('msg', onMessage)
    socket.removeEventListener('heartbeat', onHeartbeat)
    socket.removeEventListener('live', onLive)
    socket.removeEventListener('close', onClose)
  }

  const reportLost = (reason: string) => {
    if (lost || closed) return
    lost = true
    active = false
    clearTimers()
    detach()
    socket.close()
    for (const listener of lostListeners) listener(reason)
  }

  const refreshLiveness = () => {
    if (!active || lost || closed) return
    if (livenessTimer !== undefined) clearTimeout(livenessTimer)
    livenessTimer = setTimeout(() => reportLost('WebSocket 长时间未收到心跳或消息'), livenessTimeoutMs)
  }

  const onMessage = (event: Event) => {
    if (active && !lost && !closed) refreshLiveness()
    const text = rawEventText((event as LiveEvent).data)
    for (const listener of rawListeners) listener(text)
  }
  const onHeartbeat = () => {
    refreshLiveness()
  }
  const onLive = () => {
    if (!active || lost || closed) return
    if (disconnectTimer !== undefined) {
      clearTimeout(disconnectTimer)
      disconnectTimer = undefined
    }
    refreshLiveness()
  }
  const onClose = () => {
    if (!active || lost || closed || disconnectTimer !== undefined) return
    disconnectTimer = setTimeout(() => reportLost('WebSocket 断开后未能自动恢复'), disconnectGraceMs)
  }

  socket.addEventListener('msg', onMessage)
  socket.addEventListener('heartbeat', onHeartbeat)
  socket.addEventListener('live', onLive)
  socket.addEventListener('close', onClose)

  const stop = () => {
    if (closed) return
    closed = true
    active = false
    clearTimers()
    detach()
    socket.close()
  }

  return {
    socket,
    onRaw(listener: (raw: string) => void) {
      rawListeners.add(listener)
      return () => rawListeners.delete(listener)
    },
    onLost(listener: (reason: string) => void) {
      lostListeners.add(listener)
      return () => lostListeners.delete(listener)
    },
    async start(signal: AbortSignal = new AbortController().signal) {
      const result = await waitUntilLive(socket, signal, connectTimeoutMs)
      if (!result.success) {
        stop()
        return result
      }
      if (!closed) {
        active = true
        refreshLiveness()
      }
      return result
    },
    stop,
  }
}
