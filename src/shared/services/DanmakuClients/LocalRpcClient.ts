// LocalRpcClient.ts
// 通过本地 eventfetcher 的开放 RPC 接口获取弹幕事件的客户端。
//
// 与 OpenLive/Direct 不同, 数据来自本机已安装的 eventfetcher (birpc over WebSocket),
// 收到的已经是 EventModel, 无需解析 B 站原始命令, 因此直接继承协议无关的事件总线。
import { clearInterval, clearTimeout, setInterval, setTimeout } from 'worker-timers'

import type { RpcClient } from '@/shared/rpc/client'
import { connectLocalFetcher, probeLocalFetcher } from '@/shared/rpc/client'
import { DANMAKU_EVENT_NAMES } from '@/shared/rpc/contract'
import { getUserErrorMessage } from '@/shared/utils/userError'

import DanmakuEventEmitter from './DanmakuEventEmitter'

const RPC_PING_INTERVAL_MS = 30_000
const RPC_PING_TIMEOUT_MS = 5_000

export default class LocalRpcClient extends DanmakuEventEmitter {
  public type = 'local' as const
  private rpcClient: RpcClient | undefined
  private pingTimer: ReturnType<typeof setInterval> | undefined
  private pingTimeout: ReturnType<typeof setTimeout> | undefined
  private cancelPing: (() => void) | undefined

  public async Start(): Promise<{ success: boolean; message: string }> {
    if (this.state === 'connected') return { success: true, message: '已连接' }
    this.state = 'connecting'

    const health = await probeLocalFetcher()
    if (!health) {
      this.state = 'disconnected'
      return { success: false, message: '未检测到运行中的桌面客户端' }
    }

    try {
      this.rpcClient = await connectLocalFetcher(
        { onDanmakuEvent: (eventName, data) => this.emitModel(eventName, data) },
        () => this.onDisconnected(),
        health.port != null ? { port: health.port } : undefined,
      )
      await this.rpcClient.rpc.danmakuSubscribe([...DANMAKU_EVENT_NAMES])
      this.state = 'connected'
      const client = this.rpcClient
      this.pingTimer = setInterval(() => void this.ping(client), RPC_PING_INTERVAL_MS)
      console.log('[local] 已接入本地 eventfetcher 弹幕流')
      return { success: true, message: '' }
    } catch (err: any) {
      this.state = 'disconnected'
      this.rpcClient?.close()
      this.rpcClient = undefined
      return { success: false, message: getUserErrorMessage(err, '连接本地桌面客户端失败') }
    }
  }

  public Stop(): void {
    this.stopPing()
    if (this.state === 'disconnected') return
    this.state = 'disconnected'
    this.rpcClient?.close()
    this.rpcClient = undefined
    console.log('[local] 已断开本地 eventfetcher')
  }

  // 本地 fetcher 意外关闭 (WebSocket 断开)
  private onDisconnected() {
    this.stopPing()
    if (this.state === 'disconnected') return
    this.state = 'disconnected'
    this.rpcClient = undefined
    console.warn('[local] 本地 eventfetcher 连接已断开')
    this.onConnectionLost?.()
  }

  private async ping(client: RpcClient) {
    if (this.state !== 'connected' || this.rpcClient !== client || this.cancelPing) return

    try {
      const timeout = new Promise<void>((resolve, reject) => {
        this.cancelPing = resolve
        this.pingTimeout = setTimeout(() => reject(new Error('RPC 心跳超时')), RPC_PING_TIMEOUT_MS)
      })
      await Promise.race([client.rpc.hello(), timeout])
    } catch {
      if (this.rpcClient !== client) return
      this.onDisconnected()
      client.close()
    } finally {
      if (this.rpcClient === client) this.clearPingTimeout()
    }
  }

  private clearPingTimeout() {
    if (this.pingTimeout !== undefined) clearTimeout(this.pingTimeout)
    this.pingTimeout = undefined
    this.cancelPing?.()
    this.cancelPing = undefined
  }

  private stopPing() {
    if (this.pingTimer !== undefined) clearInterval(this.pingTimer)
    this.pingTimer = undefined
    this.clearPingTimeout()
  }
}
