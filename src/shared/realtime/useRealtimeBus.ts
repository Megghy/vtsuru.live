import { HttpTransportType, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import type { HubConnection } from '@microsoft/signalr'
import { effectScope, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import { getActiveAuthToken } from '@/api/auth'
import { getCurrentAPIUrl, isDev, markAPIFailover } from '@/shared/config'

import type { RealtimeBusStatus, RealtimeEventHandler } from '.'

interface TopicRegistration {
  key?: string
  refCount: number
  listeners: Map<string, Set<RealtimeEventHandler>>
  subSeq: number
  subscribedConn: HubConnection | null
  inFlightSubscribe: { conn: HubConnection; seq: number; promise: Promise<void> } | null
  deniedToken: string | null
}

function isSubscribeRejectedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return (
    msg.includes('无权订阅该主题') ||
    msg.includes('无效的主题') ||
    msg.includes('未识别的主题类型')
  )
}

class RealtimeBusService {
  private connection: HubConnection | null = null
  private connectingPromise: Promise<void> | null = null
  private rebuildingPromise: Promise<void> | null = null
  private connectedToken = ''
  private connectedUrl = ''
  private hasConnectedOnce = false
  private intentionallyStoppedConns = new WeakSet<HubConnection>()
  private topics = new Map<string, TopicRegistration>()
  private status = ref<RealtimeBusStatus>({
    connected: false,
    connecting: false,
    error: '',
  })
  private reconnectedCount = ref(0)

  constructor() {
    const scope = effectScope(true)
    scope.run(() => {
      watch(
        [() => this.getEffectiveToken(), () => getCurrentAPIUrl()],
        () => {
          void this.reconnectIfNeeded()
        },
      )
    })
  }

  private getEffectiveToken(): string {
    return getActiveAuthToken() || useAccount().value.token || ''
  }

  public getStatus() {
    return this.status
  }

  public getReconnectedCount() {
    return this.reconnectedCount
  }

  private hasActiveTopics(): boolean {
    for (const reg of this.topics.values()) {
      if (reg.refCount > 0) return true
    }
    return false
  }

  private buildConnection(): { conn: HubConnection; token: string; baseUrl: string } {
    const token = this.getEffectiveToken()
    const baseUrl = getCurrentAPIUrl()
    const url = new URL('hub/realtime', baseUrl)
    if (token) {
      url.searchParams.set('token', token)
    }

    const conn = new HubConnectionBuilder()
      .withUrl(url.toString(), {
        skipNegotiation: true,
        transport: HttpTransportType.WebSockets,
      })
      .configureLogging(LogLevel.Warning)
      .withAutomaticReconnect()
      .build()

    conn.on('Event', (topic: string, eventName: string, payload: unknown) => {
      this.dispatchEvent(topic, eventName, payload)
    })

    conn.on('Subscribed', (_topic: string, _success?: boolean) => {
      // 服务端订阅确认 ACK
    })

    conn.on('Unsubscribed', (_topic: string) => {
      // 服务端退订确认 ACK
    })

    conn.onreconnecting(() => {
      if (this.connection !== conn) return
      this.status.value.connected = false
      this.status.value.connecting = true
      this.clearConnectionSubscriptions(conn)
    })

    conn.onreconnected(async () => {
      if (this.isConnectionStale(conn, token, baseUrl)) return
      this.clearConnectionSubscriptions(conn)
      this.status.value.connected = true
      this.status.value.connecting = false
      this.status.value.error = ''
      await this.resubscribeAll(conn, token)
      this.reconnectedCount.value++
    })

    conn.onclose(() => {
      this.clearConnectionSubscriptions(conn)
      if (this.connection !== conn) return
      this.status.value.connected = false
      this.status.value.connecting = false
      this.connection = null
    })

    return { conn, token, baseUrl }
  }

  private clearConnectionSubscriptions(conn: HubConnection) {
    for (const reg of this.topics.values()) {
      if (reg.subscribedConn === conn) {
        reg.subscribedConn = null
      }
      if (reg.inFlightSubscribe?.conn === conn) {
        reg.subSeq++
        reg.inFlightSubscribe = null
      }
    }
  }

  private isConnectionStale(conn: HubConnection, connToken: string, connUrl: string): boolean {
    return (
      this.intentionallyStoppedConns.has(conn) ||
      this.connection !== conn ||
      this.getEffectiveToken() !== connToken ||
      getCurrentAPIUrl() !== connUrl
    )
  }

  private async reconnectIfNeeded(): Promise<void> {
    if (!this.connection && !this.connectingPromise) return
    if (this.rebuildingPromise) {
      await this.rebuildingPromise
      return
    }

    const nextToken = this.getEffectiveToken()
    const nextUrl = getCurrentAPIUrl()
    if (nextToken === this.connectedToken && nextUrl === this.connectedUrl) {
      return
    }

    this.rebuildingPromise = (async () => {
      try {
        while (true) {
          if (this.connectingPromise) {
            await this.connectingPromise.catch(() => {})
          }
          const targetToken = this.getEffectiveToken()
          const targetUrl = getCurrentAPIUrl()
          if (
            this.connection &&
            this.connection.state === HubConnectionState.Connected &&
            targetToken === this.connectedToken &&
            targetUrl === this.connectedUrl
          ) {
            break
          }
          const staleConn = this.connection
          this.connection = null
          this.status.value.connected = false
          if (staleConn) {
            this.intentionallyStoppedConns.add(staleConn)
            this.clearConnectionSubscriptions(staleConn)
            await staleConn.stop().catch(() => {})
          }
          if (!this.hasActiveTopics()) {
            break
          }
          const conn = await this.connectInternal()
          if (!this.isConnectionStale(conn, this.connectedToken, this.connectedUrl)) {
            await this.resubscribeAll(conn, this.connectedToken)
            if (!this.isConnectionStale(conn, this.connectedToken, this.connectedUrl)) {
              break
            }
          }
        }
      } finally {
        this.rebuildingPromise = null
      }
    })()

    await this.rebuildingPromise
  }

  public async ensureConnected(): Promise<HubConnection> {
    while (true) {
      if (this.rebuildingPromise) {
        await this.rebuildingPromise
      }

      const conn = await this.connectInternal()
      const nextToken = this.getEffectiveToken()
      const nextUrl = getCurrentAPIUrl()
      if (nextToken !== this.connectedToken || nextUrl !== this.connectedUrl) {
        await this.reconnectIfNeeded()
        continue
      }

      if (this.rebuildingPromise || this.intentionallyStoppedConns.has(conn) || this.connection !== conn) {
        continue
      }

      return conn
    }
  }

  private isCanceledByRebuild(conn: HubConnection): boolean {
    return (
      this.intentionallyStoppedConns.has(conn) ||
      this.rebuildingPromise !== null ||
      (this.connection !== null && this.connection !== conn)
    )
  }

  private async connectInternal(): Promise<HubConnection> {
    if (this.connection && this.connection.state === HubConnectionState.Connected) {
      return this.connection
    }
    if (this.connectingPromise) {
      await this.connectingPromise
      if (this.connection && this.connection.state === HubConnectionState.Connected) {
        return this.connection
      }
    }

    this.status.value.connecting = true
    this.status.value.error = ''

    let connectedForResubscribe: { conn: HubConnection; token: string; wasPreviouslyConnected: boolean } | null = null

    this.connectingPromise = (async () => {
      let activeBuilt: { conn: HubConnection; token: string; baseUrl: string } | null = null
      const startOnce = async () => {
        const built = this.buildConnection()
        activeBuilt = built
        this.connection = built.conn
        this.connectedToken = built.token
        this.connectedUrl = built.baseUrl
        await built.conn.start()
      }

      try {
        try {
          await startOnce()
        } catch (err) {
          if (!isDev && markAPIFailover()) {
            const failedConn = this.connection
            this.connection = null
            if (failedConn) {
              this.intentionallyStoppedConns.add(failedConn)
              this.clearConnectionSubscriptions(failedConn)
              await failedConn.stop().catch(() => {})
            }
            await startOnce()
          } else {
            throw err
          }
        }

        const built = activeBuilt!
        // 建连期间若 token/URL 已变更或正在重建，跳过旧连接上的全量重订阅，避免把需鉴权主题发往匿名连接
        if (this.isConnectionStale(built.conn, built.token, built.baseUrl)) {
          this.status.value.connecting = false
          return
        }

        const wasPreviouslyConnected = this.hasConnectedOnce
        this.hasConnectedOnce = true
        this.status.value.connected = true
        this.status.value.connecting = false
        connectedForResubscribe = {
          conn: built.conn,
          token: built.token,
          wasPreviouslyConnected,
        }
      } catch (err: unknown) {
        this.status.value.connected = false
        this.status.value.connecting = false
        this.status.value.error = err instanceof Error ? err.message : String(err)
        this.connection = null
        throw err
      } finally {
        this.connectingPromise = null
      }
    })()

    await this.connectingPromise
    if (!this.connection) throw new Error('未能建立实时网关连接')

    if (connectedForResubscribe) {
      const { conn, token, wasPreviouslyConnected } = connectedForResubscribe
      if (wasPreviouslyConnected && this.connection === conn && !this.isConnectionStale(conn, token, this.connectedUrl)) {
        await this.resubscribeAll(conn, token)
        this.reconnectedCount.value++
      }
    }

    return this.connection
  }

  private invokeSubscribe(
    conn: HubConnection,
    connToken: string,
    topic: string,
    reg: TopicRegistration,
    force = false,
  ): Promise<void> {
    if (!force && reg.subscribedConn === conn) {
      return Promise.resolve()
    }
    if (!force && reg.inFlightSubscribe?.conn === conn && reg.inFlightSubscribe.seq === reg.subSeq) {
      return reg.inFlightSubscribe.promise
    }

    const seq = ++reg.subSeq
    const keySnapshot = reg.key ?? null
    const entry: { conn: HubConnection; seq: number; promise: Promise<void> } = {
      conn,
      seq,
      promise: Promise.resolve(),
    }

    const promise = (async () => {
      try {
        await conn.invoke('Subscribe', topic, keySnapshot)
        if (this.connection !== conn) return
        if (reg.refCount <= 0) {
          // 订阅在途期间消费者已全部退订，主动补发 Unsubscribe 防止服务端残留分组订阅
          if (conn.state === HubConnectionState.Connected) {
            void conn.invoke('Unsubscribe', topic).catch(() => {})
          }
          return
        }
        if (reg.subSeq === seq) {
          reg.subscribedConn = conn
          reg.deniedToken = null
        }
      } catch (err) {
        if (reg.subSeq === seq && isSubscribeRejectedError(err)) {
          if (reg.subscribedConn !== conn) {
            reg.subscribedConn = null
          }
          reg.deniedToken = connToken
        }
        throw err
      } finally {
        if (reg.inFlightSubscribe === entry) {
          reg.inFlightSubscribe = null
        }
      }
    })()

    entry.promise = promise
    reg.inFlightSubscribe = entry
    return promise
  }

  private async resubscribeAll(conn: HubConnection, connToken: string) {
    if (conn.state !== HubConnectionState.Connected) return
    const promises: Promise<unknown>[] = []
    for (const [topic, reg] of this.topics.entries()) {
      if (reg.refCount <= 0) continue
      if (reg.subscribedConn === conn) continue
      if (reg.deniedToken !== null && reg.deniedToken === connToken) continue
      promises.push(this.invokeSubscribe(conn, connToken, topic, reg).catch(() => {}))
    }
    await Promise.allSettled(promises)
  }

  private dispatchEvent(topic: string, eventName: string, payload: unknown) {
    const reg = this.topics.get(topic)
    if (!reg) return
    const set = reg.listeners.get(eventName.toLowerCase())
    if (!set) return
    for (const handler of set) {
      try {
        handler(payload)
      } catch (err) {
        console.error(`[RealtimeBus] 处理器处理事件 ${topic}/${eventName} 异常:`, err)
      }
    }
  }

  public async subscribe(topic: string, key?: string): Promise<void> {
    let reg = this.topics.get(topic)
    if (!reg) {
      reg = {
        key,
        refCount: 0,
        listeners: new Map(),
        subSeq: 0,
        subscribedConn: null,
        inFlightSubscribe: null,
        deniedToken: null,
      }
      this.topics.set(topic, reg)
    }
    reg.refCount++
    const keyChanged = key !== undefined && key !== reg.key
    if (keyChanged) {
      reg.key = key
      reg.subSeq++
      reg.inFlightSubscribe = null
      reg.deniedToken = null
    }

    if (reg.refCount === 1 || keyChanged) {
      let forceResubscribe = keyChanged
      while (reg.refCount > 0) {
        const conn = await this.ensureConnected()
        if (reg.refCount <= 0) return
        const connToken = this.connectedToken
        if (!forceResubscribe && reg.subscribedConn === conn) return
        if (!forceResubscribe && reg.deniedToken !== null && reg.deniedToken === connToken) return
        try {
          await this.invokeSubscribe(conn, connToken, topic, reg, forceResubscribe)
          return
        } catch (err) {
          if (this.isCanceledByRebuild(conn)) {
            forceResubscribe = false
            continue
          }
          throw err
        }
      }
    }
  }

  public async unsubscribe(topic: string): Promise<void> {
    const reg = this.topics.get(topic)
    if (!reg) return
    reg.refCount = Math.max(0, reg.refCount - 1)

    if (reg.refCount === 0) {
      const subscribedConn = reg.subscribedConn
      reg.subSeq++
      reg.subscribedConn = null
      reg.inFlightSubscribe = null
      reg.deniedToken = null
      const conn = this.connection
      if (conn && conn === subscribedConn && conn.state === HubConnectionState.Connected) {
        try {
          await conn.invoke('Unsubscribe', topic)
        } catch (err) {
          if (!this.isCanceledByRebuild(conn)) {
            console.warn(`[RealtimeBus] 退订主题 ${topic} 失败:`, err)
          }
        }
      }
    }
  }

  public on(topic: string, eventName: string, handler: RealtimeEventHandler): () => void {
    let reg = this.topics.get(topic)
    if (!reg) {
      reg = {
        refCount: 0,
        listeners: new Map(),
        subSeq: 0,
        subscribedConn: null,
        inFlightSubscribe: null,
        deniedToken: null,
      }
      this.topics.set(topic, reg)
    }
    const evt = eventName.toLowerCase()
    let set = reg.listeners.get(evt)
    if (!set) {
      set = new Set()
      reg.listeners.set(evt, set)
    }
    set.add(handler)

    return () => {
      set.delete(handler)
      if (set.size === 0) {
        reg.listeners.delete(evt)
      }
    }
  }

  public async publish(topic: string, eventName: string, payload: unknown): Promise<void> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const conn = await this.ensureConnected()
      try {
        await conn.invoke('Publish', topic, eventName, payload)
        return
      } catch (err) {
        if (attempt === 0 && this.isCanceledByRebuild(conn)) {
          continue
        }
        throw err
      }
    }
  }
}

let busInstance: RealtimeBusService | null = null

export function getRealtimeBus(): RealtimeBusService {
  if (!busInstance) {
    busInstance = new RealtimeBusService()
  }
  return busInstance
}

export function useRealtimeBus() {
  const bus = getRealtimeBus()
  return {
    bus,
    status: bus.getStatus(),
    reconnectedCount: bus.getReconnectedCount(),
    ensureConnected: () => bus.ensureConnected(),
    publish: (topic: string, eventName: string, payload: unknown) => bus.publish(topic, eventName, payload),
    on: (topic: string, eventName: string, handler: RealtimeEventHandler) => bus.on(topic, eventName, handler),
  }
}
