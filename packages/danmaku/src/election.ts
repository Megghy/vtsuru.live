import type { DanmakuEventModel, DanmakuSessionSnapshot } from './types'

export const DANMAKU_BROADCAST_CHANNEL = 'vtsuru.danmaku.model-events.v2'
const LEADER_LOCK_NAME = 'vtsuru.danmaku.leader.v2'
const HEARTBEAT_MS = 3000
const REMOTE_TTL_MS = 15_000

export type DanmakuChannelMessage =
  | { kind: 'event'; sourceId: string; event: DanmakuEventModel }
  | { kind: 'state'; sourceId: string; snapshot: DanmakuSessionSnapshot }
  | { kind: 'state-request'; sourceId: string }

export interface DanmakuSessionCoordinatorOptions {
  channelName?: string
  lockName?: string
  onBecomeLeader: (signal: AbortSignal) => void | Promise<void>
  onEvent: (event: DanmakuEventModel) => void
  onStateChange?: (snapshot: DanmakuSessionSnapshot) => void
}

/**
 * 跨标签页弹幕连接主从选举协调器：
 * - 优先通过 Web Locks API (`navigator.locks`) 竞选唯一 leader；
 * - 无 Web Locks 时降级为 BroadcastChannel 字典序 sourceId 竞选；
 * - leader 定时广播心跳，follower 直接消费主节点分发的规范化事件流。
 */
export class DanmakuSessionCoordinator {
  readonly sourceId: string
  private readonly channelName: string
  private readonly lockName: string
  private readonly options: DanmakuSessionCoordinatorOptions
  private channel: BroadcastChannel | null = null
  private leaderAbort: AbortController | null = null
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private watchdogTimer: ReturnType<typeof setInterval> | null = null
  private disposed = false
  private lastRemoteHeartbeatAt = 0
  private snapshot: DanmakuSessionSnapshot

  constructor(options: DanmakuSessionCoordinatorOptions) {
    this.options = options
    this.channelName = options.channelName ?? DANMAKU_BROADCAST_CHANNEL
    this.lockName = options.lockName ?? LEADER_LOCK_NAME
    this.sourceId = `dm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    this.snapshot = {
      status: 'idle',
      role: 'follower',
      sourceId: this.sourceId,
      updatedAt: Date.now(),
    }
  }

  getSnapshot(): DanmakuSessionSnapshot {
    return this.snapshot
  }

  start(): void {
    if (this.disposed) return
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(this.channelName)
      this.channel.onmessage = (ev: MessageEvent<DanmakuChannelMessage>) => {
        this.handleMessage(ev.data)
      }
      this.post({ kind: 'state-request', sourceId: this.sourceId })
    }

    if (typeof navigator !== 'undefined' && navigator.locks) {
      void this.electWithWebLocks()
    } else {
      this.electFallback()
    }
  }

  broadcastEvent(event: DanmakuEventModel): void {
    this.options.onEvent(event)
    if (this.snapshot.role === 'leader') {
      this.post({ kind: 'event', sourceId: this.sourceId, event })
    }
  }

  updateStatus(status: DanmakuSessionSnapshot['status'], extra?: { roomId?: number; error?: string }): void {
    this.snapshot = {
      ...this.snapshot,
      status,
      roomId: extra?.roomId ?? this.snapshot.roomId,
      error: extra?.error,
      updatedAt: Date.now(),
    }
    this.options.onStateChange?.(this.snapshot)
    if (this.snapshot.role === 'leader') {
      this.post({ kind: 'state', sourceId: this.sourceId, snapshot: this.snapshot })
    }
  }

  stop(): void {
    this.disposed = true
    this.leaderAbort?.abort()
    this.leaderAbort = null
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer)
      this.watchdogTimer = null
    }
    this.channel?.close()
    this.channel = null
  }

  private handleMessage(msg: DanmakuChannelMessage | undefined): void {
    if (!msg || msg.sourceId === this.sourceId) return
    if (msg.kind === 'event') {
      this.lastRemoteHeartbeatAt = Date.now()
      this.options.onEvent(msg.event)
      return
    }
    if (msg.kind === 'state') {
      this.lastRemoteHeartbeatAt = Date.now()
      if (this.snapshot.role !== 'leader') {
        this.snapshot = {
          ...msg.snapshot,
          role: 'follower',
        }
        this.options.onStateChange?.(this.snapshot)
      }
      return
    }
    if (msg.kind === 'state-request' && this.snapshot.role === 'leader') {
      this.post({ kind: 'state', sourceId: this.sourceId, snapshot: this.snapshot })
    }
  }

  private async electWithWebLocks(): Promise<void> {
    if (this.disposed || typeof navigator === 'undefined' || !navigator.locks) return
    await navigator.locks.request(this.lockName, async () => {
      if (this.disposed) return
      await this.runAsLeader()
    })
  }

  private electFallback(): void {
    const tryPromote = () => {
      if (this.disposed || this.snapshot.role === 'leader') return
      if (Date.now() - this.lastRemoteHeartbeatAt > REMOTE_TTL_MS || this.lastRemoteHeartbeatAt === 0) {
        void this.runAsLeader()
      }
    }
    setTimeout(tryPromote, 600)
    this.watchdogTimer = setInterval(tryPromote, HEARTBEAT_MS)
  }

  private async runAsLeader(): Promise<void> {
    const controller = new AbortController()
    this.leaderAbort = controller
    this.snapshot = {
      ...this.snapshot,
      role: 'leader',
      status: 'connecting',
      sourceId: this.sourceId,
      updatedAt: Date.now(),
    }
    this.options.onStateChange?.(this.snapshot)
    this.post({ kind: 'state', sourceId: this.sourceId, snapshot: this.snapshot })

    this.heartbeatTimer = setInterval(() => {
      if (this.disposed) return
      this.snapshot = { ...this.snapshot, updatedAt: Date.now() }
      this.post({ kind: 'state', sourceId: this.sourceId, snapshot: this.snapshot })
    }, HEARTBEAT_MS)

    await this.options.onBecomeLeader(controller.signal)

    await new Promise<void>((resolve) => {
      if (controller.signal.aborted) {
        resolve()
        return
      }
      controller.signal.addEventListener('abort', () => resolve(), { once: true })
    })
  }

  private post(message: DanmakuChannelMessage): void {
    this.channel?.postMessage(message)
  }
}
