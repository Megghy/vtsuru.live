import * as signalR from '@microsoft/signalr'
import * as msgpack from '@microsoft/signalr-protocol-msgpack'
import { encode } from '@msgpack/msgpack'
import type { ZstdCodec } from '@oneidentity/zstd-js/wasm'
import { clearTimeout, setTimeout } from 'worker-timers'

import { getHubBaseUrl } from '@/shared/config'

export interface WebFetcherUploadResult {
  success: boolean
  message: string
  standby: boolean
  bytes: number
}

interface RawUploadResponse {
  Success?: boolean
  Message?: string
  success?: boolean
  message?: string
}

let zstdPromise: Promise<ZstdCodec | undefined> | undefined

/**
 * 懒加载并缓存 Zstd WASM 编码器；浏览器不支持时回退为 undefined（改走未压缩通道）。
 */
export async function loadZstdCodec(): Promise<ZstdCodec | undefined> {
  if (!zstdPromise) {
    zstdPromise = import('@oneidentity/zstd-js/wasm')
      .then(({ ZstdInit }) => ZstdInit())
      .catch(() => undefined)
  }
  return zstdPromise
}

export function buildWebFetcherHubUrl(token?: string, clientRole?: string): string {
  const hubUrl = new URL('web-fetcher', getHubBaseUrl())
  hubUrl.searchParams.set('token', token ?? '')
  if (clientRole) {
    hubUrl.searchParams.set('clientRole', clientRole)
  }
  return hubUrl.toString()
}

export function createWebFetcherHubConnection(url: string, authCookie?: string): signalR.HubConnection {
  const headers: Record<string, string> = {}
  if (authCookie) {
    headers.Authorization = `Bearer ${authCookie}`
  }
  return new signalR.HubConnectionBuilder()
    .withUrl(url, {
      headers,
      skipNegotiation: true,
      transport: signalR.HttpTransportType.WebSockets,
    })
    .withAutomaticReconnect({
      nextRetryDelayInMilliseconds: (retryContext) =>
        retryContext.elapsedMilliseconds < 60 * 1000 ? 10 * 1000 : 30 * 1000,
    })
    .withHubProtocol(new msgpack.MessagePackHubProtocol())
    .build()
}

/**
 * 等待 SignalR 连接建立并收到服务端 "Finished" 确认握手。
 */
export async function waitWebFetcherAcceptance(
  connection: signalR.HubConnection,
  timeoutMs = 30_000,
): Promise<void> {
  let finished!: () => void
  let timeout!: ReturnType<typeof setTimeout>
  const accepted = new Promise<void>((resolve, reject) => {
    finished = resolve
    connection.on('Finished', finished)
    connection.onclose((error) => reject(error ?? new Error('SignalR 在服务端确认前关闭')))
    timeout = setTimeout(() => reject(new Error('等待 SignalR 服务端确认超时')), timeoutMs)
  })
  try {
    await Promise.all([accepted, connection.start()])
  } finally {
    connection.off('Finished', finished)
    clearTimeout(timeout)
  }
}

/**
 * 批量上报弹幕原始事件（优先 MessagePack + Zstd，短批次或不支持 WASM 时走原始数组）。
 */
export async function uploadWebFetcherBatch(
  connection: signalR.HubConnection,
  batch: string[],
  options: { zstd?: ZstdCodec; useDirect?: boolean } = {},
): Promise<WebFetcherUploadResult> {
  let raw: RawUploadResponse | undefined
  let bytes = 0
  const eventCharLength = batch.reduce((sum, item) => sum + item.length, 0)

  if (options.zstd && eventCharLength > 100) {
    const compressed = options.zstd.ZstdSimple.compress(encode(batch), 11)
    bytes = compressed.length
    raw = await connection.invoke<RawUploadResponse>('UploadEventsCompressedV2', compressed)
  } else {
    bytes = new TextEncoder().encode(batch.join()).length
    raw = await connection.invoke<RawUploadResponse>('UploadEvents', batch, Boolean(options.useDirect))
  }

  const success = Boolean(raw?.Success ?? raw?.success)
  const message = String(raw?.Message ?? raw?.message ?? '')
  const standby = message.toLowerCase() === 'standby'
  return { success, message, standby, bytes }
}

/**
 * 尽力通知服务端连接即将关闭的原因，用于准确标记直播录制分段结束原因。
 */
export async function notifyWebFetcherClosing(
  connection: signalR.HubConnection | undefined,
  reason: 'page_closed' | 'user_stopped',
): Promise<void> {
  if (!connection || connection.state !== signalR.HubConnectionState.Connected) return
  try {
    await connection.send('NotifyClosing', reason)
  } catch {
    // 关闭阶段网络可能已不可用，静默交由后端断开回调兜底
  }
}
