import {
  HttpTransportType,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from '@microsoft/signalr'
import { MessagePackHubProtocol } from '@microsoft/signalr-protocol-msgpack'
import { createLogger } from '@vtsuru/shared'
import { useEffect, useEffectEvent } from 'react'

import { getDefaultAuthSession } from './auth'
import { ApiEndpointManager, getDefaultApiEndpoints } from './endpoints'

const log = createLogger('realtime')
const START_RETRY_DELAYS = [1_000, 2_000, 5_000, 10_000, 30_000] as const

export type RealtimeEventHandler<TPayload = unknown> = (
  payload: TPayload,
  eventName: string,
) => void

export interface RealtimeBusOptions {
  endpoints?: ApiEndpointManager
  getToken?: () => string | null
  hubPath?: string
}

interface TopicSubscription {
  key: string | null
  listeners: Map<string, Set<RealtimeEventHandler>>
  statusListeners: Set<(connected: boolean) => void>
  subscribed: boolean
  joining: Promise<void> | null
}

function setTopicSubscribed(subscription: TopicSubscription, subscribed: boolean) {
  if (subscription.subscribed === subscribed) return
  subscription.subscribed = subscribed
  for (const listener of subscription.statusListeners) listener(subscribed)
}

export class RealtimeBus {
  private readonly endpoints: ApiEndpointManager
  private readonly getToken: () => string | null
  private readonly hubPath: string

  private connection: HubConnection | null = null
  private startPromise: Promise<void> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private retryAttempt = 0
  private readonly topics = new Map<string, TopicSubscription>()

  constructor(options: RealtimeBusOptions = {}) {
    this.endpoints = options.endpoints ?? getDefaultApiEndpoints()
    this.getToken = options.getToken ?? (() => getDefaultAuthSession().token)
    this.hubPath = options.hubPath ?? 'hub/realtime'
  }

  get state(): HubConnectionState {
    return this.connection?.state ?? HubConnectionState.Disconnected
  }

  private buildConnection(): HubConnection {
    const url = new URL(this.hubPath, this.endpoints.origin)
    const token = this.getToken()
    if (token) {
      url.searchParams.set('token', token)
    }

    const conn = new HubConnectionBuilder()
      .withUrl(url.toString(), {
        skipNegotiation: true,
        transport: HttpTransportType.WebSockets,
      })
      .withAutomaticReconnect([0, 2_000, 5_000, 10_000, 30_000])
      .configureLogging(LogLevel.Warning)
      .build()

    conn.on('Event', (topic: string, eventName: string, payload: unknown) => {
      if (this.connection === conn) this.dispatch(topic, eventName, payload)
    })

    conn.onreconnecting(() => this.clearSubscriptionStatus(conn))
    conn.onclose(() => {
      if (this.connection !== conn) return
      this.clearSubscriptionStatus(conn)
      this.scheduleStart()
    })
    conn.onreconnected(() => this.restoreSubscriptions(conn))

    return conn
  }

  private clearSubscriptionStatus(conn: HubConnection) {
    if (this.connection !== conn) return
    for (const subscription of this.topics.values()) {
      subscription.joining = null
      setTopicSubscribed(subscription, false)
    }
  }

  private restoreSubscriptions(conn: HubConnection) {
    if (this.connection !== conn) return
    for (const [topic, subscription] of this.topics) this.join(conn, topic, subscription)
  }

  private join(conn: HubConnection, topic: string, subscription: TopicSubscription) {
    if (subscription.joining || subscription.subscribed) return
    const isCurrent = () =>
      this.connection === conn &&
      this.topics.get(topic) === subscription &&
      subscription.joining === joining
    const joining = conn
      .invoke('Subscribe', topic, subscription.key)
      .then(() => {
        if (isCurrent() && conn.state === HubConnectionState.Connected) {
          return setTopicSubscribed(subscription, true)
        }
        return undefined
      })
      .catch((error) => {
        if (isCurrent()) log.warn(`subscribe failed for ${topic}`, error)
      })
      .finally(() => {
        if (isCurrent()) subscription.joining = null
      })
    subscription.joining = joining
  }

  private clearRetry() {
    clearTimeout(this.retryTimer)
    this.retryTimer = undefined
    this.retryAttempt = 0
  }

  private scheduleStart() {
    if (this.topics.size === 0 || this.retryTimer !== undefined) return
    const index = Math.min(this.retryAttempt++, START_RETRY_DELAYS.length - 1)
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      if (this.topics.size > 0) this.connectTopics()
    }, START_RETRY_DELAYS[index])
  }

  private connectTopics() {
    if (this.startPromise || this.retryTimer !== undefined) return
    void this.ensureConnected().catch(() => {})
  }

  private async startConnection() {
    let conn = this.buildConnection()
    this.connection = conn
    try {
      await conn.start()
    } catch (error) {
      if (this.connection !== conn || !this.endpoints.markFailover()) throw error
      log.warn('primary hub connection failed, retrying on failover endpoint', error)
      conn = this.buildConnection()
      this.connection = conn
      await conn.start()
    }
    if (this.connection !== conn) return
    this.clearRetry()
    this.restoreSubscriptions(conn)
  }

  ensureConnected(): Promise<void> {
    if (this.connection?.state === HubConnectionState.Connected) return Promise.resolve()
    if (this.startPromise) return this.startPromise
    if (this.connection?.state === HubConnectionState.Reconnecting) {
      return Promise.reject(new Error('实时连接正在重连'))
    }

    const pending = this.startConnection()
      .catch((error) => {
        if (this.startPromise === pending && this.topics.size > 0) {
          log.warn('realtime connection failed', error)
          this.scheduleStart()
        }
        throw error
      })
      .finally(() => {
        if (this.startPromise === pending) this.startPromise = null
      })
    this.startPromise = pending
    return pending
  }

  subscribe(
    topic: string,
    eventName: string,
    handler: RealtimeEventHandler,
    key: string | null = null,
    onSubscriptionChange?: (connected: boolean) => void,
  ): () => void {
    const normalizedEvent = eventName.toLowerCase()
    let sub = this.topics.get(topic)
    const isNewTopic = !sub

    if (!sub) {
      sub = {
        key,
        listeners: new Map(),
        statusListeners: new Set(),
        subscribed: false,
        joining: null,
      }
      this.topics.set(topic, sub)
    }

    let set = sub.listeners.get(normalizedEvent)
    if (!set) {
      set = new Set()
      sub.listeners.set(normalizedEvent, set)
    }
    set.add(handler)

    const subscription = sub
    if (onSubscriptionChange) {
      subscription.statusListeners.add(onSubscriptionChange)
      onSubscriptionChange(subscription.subscribed)
    }
    if (isNewTopic) {
      const conn = this.connection
      if (conn?.state === HubConnectionState.Connected) this.join(conn, topic, subscription)
      else if (conn?.state !== HubConnectionState.Reconnecting) this.connectTopics()
    }

    return () => {
      const current = this.topics.get(topic)
      if (current !== subscription) return
      if (onSubscriptionChange) current.statusListeners.delete(onSubscriptionChange)
      const eventSet = current.listeners.get(normalizedEvent)
      eventSet?.delete(handler)
      if (eventSet && eventSet.size === 0) {
        current.listeners.delete(normalizedEvent)
      }
      if (current.listeners.size === 0) {
        this.topics.delete(topic)
        if (this.topics.size === 0) this.clearRetry()
        if (this.connection?.state === HubConnectionState.Connected) {
          void this.connection.invoke('Unsubscribe', topic).catch(() => {})
        }
      }
    }
  }

  async publish(topic: string, eventName: string, payload: unknown): Promise<void> {
    await this.ensureConnected()
    const conn = this.connection
    if (conn?.state !== HubConnectionState.Connected) throw new Error('实时连接已断开')
    await conn.invoke('Publish', topic, eventName, payload)
  }

  async stop(): Promise<void> {
    for (const subscription of this.topics.values()) setTopicSubscribed(subscription, false)
    this.topics.clear()
    this.clearRetry()
    this.startPromise = null
    const conn = this.connection
    this.connection = null
    if (conn) {
      await conn.stop()
    }
  }

  dispatch(topic: string, eventName: string, payload: unknown): void {
    const sub = this.topics.get(topic)
    if (!sub) return
    const normalized = eventName.toLowerCase()
    const exact = sub.listeners.get(normalized)
    if (exact) {
      for (const handler of exact) {
        handler(payload, eventName)
      }
    }
    const wildcard = sub.listeners.get('*')
    if (wildcard) {
      for (const handler of wildcard) {
        handler(payload, eventName)
      }
    }
  }
}

export function createMsgPackHubConnection(options: {
  hubPath: string
  endpoints?: ApiEndpointManager
  token?: string | null
}): HubConnection {
  const manager = options.endpoints ?? getDefaultApiEndpoints()
  const url = new URL(options.hubPath, manager.origin)
  const token = options.token ?? getDefaultAuthSession().token
  if (token) {
    url.searchParams.set('token', token)
  }

  return new HubConnectionBuilder()
    .withUrl(url.toString(), {
      skipNegotiation: true,
      transport: HttpTransportType.WebSockets,
      accessTokenFactory: token ? () => token : undefined,
    })
    .withHubProtocol(new MessagePackHubProtocol())
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build()
}

let defaultBus: RealtimeBus | null = null

export function getDefaultRealtimeBus(): RealtimeBus {
  if (!defaultBus) {
    defaultBus = new RealtimeBus()
  }
  return defaultBus
}

export function useRealtimeTopic(
  topic: string | null,
  eventName: string,
  handler: RealtimeEventHandler,
  options?: { bus?: RealtimeBus; key?: string | null; enabled?: boolean },
): void {
  const onEvent = useEffectEvent(handler)
  const bus = options?.bus ?? getDefaultRealtimeBus()
  const key = options?.key ?? null
  const enabled = options?.enabled ?? true

  useEffect(() => {
    if (!enabled || !topic) return
    return bus.subscribe(topic, eventName, (payload, rawEvent) => onEvent(payload, rawEvent), key)
  }, [bus, enabled, eventName, key, topic])
}
