import type { DanmakuSocket } from '@vtsuru/danmaku'
import { clearTimeout, setTimeout } from 'worker-timers'

import { getUserErrorMessage } from '@/shared/utils/userError'

import DanmakuEventEmitter from './DanmakuEventEmitter'

type StartResult = { success: boolean; message: string }
type ConnectOutcome = 'connected' | 'error' | 'timeout' | 'cancelled'

const CONNECT_TIMEOUT_MS = 30_000
const WS_HEARTBEAT_FALLBACK_MS = 35_000
const WS_LIVENESS_TIMEOUT_MS = 75_000
const WS_DISCONNECT_GRACE_MS = 15_000
type Timer = ReturnType<typeof setTimeout>

export default abstract class BaseDanmakuClient extends DanmakuEventEmitter {
  public client: DanmakuSocket | null = null
  public abstract type: 'openlive' | 'direct'
  public abstract serverUrl: string

  private lifecycle = 0
  private lifecycleController: AbortController | undefined
  protected connectionLossReported = false
  private livenessTimer: Timer | undefined
  private fallbackTimer: Timer | undefined
  private disconnectTimer: Timer | undefined

  public async Start(): Promise<StartResult> {
    if (this.state === 'connected') {
      return { success: true, message: '弹幕客户端已启动' }
    }
    if (this.state === 'connecting') {
      return { success: false, message: '弹幕客户端正在启动' }
    }

    const generation = ++this.lifecycle
    this.connectionLossReported = false
    const controller = new AbortController()
    this.lifecycleController = controller
    this.state = 'connecting'
    console.log(`[${this.type}] 正在启动弹幕客户端`)

    try {
      const result = await this.initClient(controller.signal)
      if (!this.isCurrentLifecycle(generation, controller)) {
        return { success: false, message: '弹幕客户端启动已取消' }
      }

      this.state = result.success ? 'connected' : 'disconnected'
      if (result.success) {
        this.refreshLiveness()
        this.scheduleFallbackHeartbeat()
        console.log(`[${this.type}] 弹幕客户端已完成启动`)
      } else {
        this.closeCurrentClient()
        console.error(`[${this.type}] 弹幕客户端启动失败: ${result.message}`)
        this.lifecycleController = undefined
      }
      return result
    } catch (error) {
      if (!this.isCurrentLifecycle(generation, controller)) {
        return { success: false, message: '弹幕客户端启动已取消' }
      }

      const message = getUserErrorMessage(error, '弹幕连接启动失败')
      console.error(`[${this.type}] 启动过程中发生异常:`, error)
      this.state = 'disconnected'
      this.closeCurrentClient()
      this.lifecycleController = undefined
      return { success: false, message }
    }
  }

  public Stop(): void {
    ++this.lifecycle
    this.state = 'disconnected'

    const controller = this.lifecycleController
    this.lifecycleController = undefined
    controller?.abort()

    if (this.client) console.log(`[${this.type}] 正在停止弹幕客户端`)
    this.closeCurrentClient()
  }

  protected abstract initClient(signal: AbortSignal): Promise<StartResult>

  protected reportConnectionLoss(reason: string) {
    if (this.connectionLossReported || this.state !== 'connected') return
    this.connectionLossReported = true
    this.clearConnectionTimers()
    console.error(`[${this.type}] ${reason}, 将重新连接`)
    this.onConnectionLost?.()
  }

  private refreshLiveness() {
    if (this.livenessTimer !== undefined) clearTimeout(this.livenessTimer)
    this.livenessTimer = setTimeout(
      () => this.reportConnectionLoss('WebSocket 长时间未收到心跳或消息'),
      WS_LIVENESS_TIMEOUT_MS,
    )
  }

  private scheduleFallbackHeartbeat() {
    if (this.fallbackTimer !== undefined) clearTimeout(this.fallbackTimer)
    this.fallbackTimer = setTimeout(() => {
      this.fallbackTimer = undefined
      if (this.state !== 'connected' || this.connectionLossReported || this.disconnectTimer !== undefined) return
      const client = this.client as (DanmakuSocket & { heartbeat?: () => void }) | null
      try {
        client?.heartbeat?.()
      } catch (error) {
        console.warn(`[${this.type}] WebSocket 补发心跳失败:`, error)
      }
      if (this.client === client && !this.connectionLossReported && this.disconnectTimer === undefined)
        this.scheduleFallbackHeartbeat()
    }, WS_HEARTBEAT_FALLBACK_MS)
  }

  private clearConnectionTimers() {
    for (const timer of [this.livenessTimer, this.fallbackTimer, this.disconnectTimer]) {
      if (timer !== undefined) clearTimeout(timer)
    }
    this.livenessTimer = this.fallbackTimer = this.disconnectTimer = undefined
  }

  protected async initClientInner(chatClient: DanmakuSocket, signal: AbortSignal): Promise<StartResult> {
    if (signal.aborted) {
      chatClient.close()
      return { success: false, message: '弹幕客户端启动已取消' }
    }

    let message = ''
    let finish!: (outcome: ConnectOutcome) => void
    const outcomePromise = new Promise<ConnectOutcome>((resolve) => {
      let settled = false
      finish = (outcome) => {
        if (settled) return
        settled = true
        resolve(outcome)
      }
    })

    const failHandshake = (reason: string) => {
      if (this.client !== chatClient || this.state !== 'connecting') return
      message = reason
      finish('error')
    }
    const isActive = () => this.client === chatClient && !signal.aborted && !this.connectionLossReported
    const onLive = () => {
      if (!isActive()) return
      if (this.state === 'connecting') finish('connected')
      else if (this.state === 'connected') {
        if (this.disconnectTimer !== undefined) {
          clearTimeout(this.disconnectTimer)
          this.disconnectTimer = undefined
          console.log(`[${this.type}] 弹幕客户端已自动重连`)
        }
        this.refreshLiveness()
        this.scheduleFallbackHeartbeat()
      }
    }
    const onClose = () => {
      if (!isActive()) return
      if (this.state === 'connecting') failHandshake('连接在握手完成前关闭')
      else if (this.state === 'connected' && this.disconnectTimer === undefined) {
        console.warn(`[${this.type}] WebSocket 已断开，等待自动重连`)
        this.disconnectTimer = setTimeout(
          () => this.reportConnectionLoss('WebSocket 断开后未能自动恢复'),
          WS_DISCONNECT_GRACE_MS,
        )
      }
    }
    const onError = (error: Event) => {
      console.error(`[${this.type}] WebSocket 发生错误:`, error)
      failHandshake('WebSocket 连接发生错误')
    }
    const onAbort = () => finish('cancelled')

    chatClient.addEventListener('live', onLive)
    chatClient.addEventListener('close', onClose)
    chatClient.addEventListener('error', onError)
    chatClient.addEventListener('heartbeat', () => {
      if (!isActive() || this.state !== 'connected') return
      this.refreshLiveness()
      this.scheduleFallbackHeartbeat()
    })
    chatClient.addEventListener('msg', (event) => {
      if (!isActive()) return
      if (this.state === 'connected') this.refreshLiveness()
      this.onRawMessage(event.data)
    })
    signal.addEventListener('abort', onAbort, { once: true })
    this.client = chatClient

    const timeoutId = setTimeout(() => finish('timeout'), CONNECT_TIMEOUT_MS)
    const outcome = await outcomePromise
    clearTimeout(timeoutId)
    signal.removeEventListener('abort', onAbort)

    if (outcome === 'connected') return { success: true, message: '' }

    if (outcome === 'timeout') message = '连接超时'
    if (outcome === 'cancelled') message = '弹幕客户端启动已取消'
    if (this.client === chatClient) this.client = null
    chatClient.close()
    return { success: false, message }
  }

  private isCurrentLifecycle(generation: number, controller: AbortController) {
    return generation === this.lifecycle && controller === this.lifecycleController && !controller.signal.aborted
  }

  private closeCurrentClient() {
    this.clearConnectionTimers()
    const client = this.client
    this.client = null
    if (!client) return
    try {
      client.close()
    } catch (error) {
      console.error(`[${this.type}] 关闭客户端时发生错误:`, error)
    }
  }

  public abstract onDanmaku(command: any): void
  public abstract onGift(command: any): void
  public abstract onSC(command: any): void
  public abstract onGuard(command: any): void
  public abstract onEnter(command: any): void
  public abstract onScDel(command: any): void
  public abstract onLike(command: any): void
}
