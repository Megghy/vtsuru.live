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
}

export class RealtimeBus {
  private readonly endpoints: ApiEndpointManager
  private readonly getToken: () => string | null
  private readonly hubPath: string

  private connection: HubConnection | null = null
  private startPromise: Promise<void> | null = null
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
      this.dispatch(topic, eventName, payload)
    })

    conn.onreconnected(async () => {
      log.info('reconnected, restoring subscriptions', { count: this.topics.size })
      await Promise.allSettled(
        Array.from(this.topics.entries(), async ([topic, sub]) => {
          try {
            await conn.invoke('Subscribe', topic, sub.key)
          } catch (err) {
            log.warn(`failed to resubscribe ${topic}`, err)
          }
        }),
      )
    })

    return conn
  }

  async ensureConnected(): Promise<void> {
    if (this.connection?.state === HubConnectionState.Connected) return
    if (this.startPromise) return this.startPromise

    this.startPromise = (async () => {
      const startOnce = async () => {
        const conn = this.buildConnection()
        this.connection = conn
        await conn.start()
      }
      try {
        await startOnce()
      } catch (err) {
        if (this.endpoints.markFailover()) {
          log.warn('primary hub connection failed, retrying on failover endpoint', err)
          await startOnce()
        } else {
          throw err
        }
      }
    })().finally(() => {
      this.startPromise = null
    })

    return this.startPromise
  }

  subscribe(
    topic: string,
    eventName: string,
    handler: RealtimeEventHandler,
    key: string | null = null,
  ): () => void {
    const normalizedEvent = eventName.toLowerCase()
    let sub = this.topics.get(topic)
    const isNewTopic = !sub

    if (!sub) {
      sub = { key, listeners: new Map() }
      this.topics.set(topic, sub)
    }

    let set = sub.listeners.get(normalizedEvent)
    if (!set) {
      set = new Set()
      sub.listeners.set(normalizedEvent, set)
    }
    set.add(handler)

    if (isNewTopic) {
      void this.ensureConnected()
        .then(() => this.connection?.invoke('Subscribe', topic, key))
        .catch((err) => log.warn(`subscribe failed for ${topic}`, err))
    }

    return () => {
      const current = this.topics.get(topic)
      if (!current) return
      const eventSet = current.listeners.get(normalizedEvent)
      eventSet?.delete(handler)
      if (eventSet && eventSet.size === 0) {
        current.listeners.delete(normalizedEvent)
      }
      if (current.listeners.size === 0) {
        this.topics.delete(topic)
        if (this.connection?.state === HubConnectionState.Connected) {
          void this.connection.invoke('Unsubscribe', topic).catch(() => {})
        }
      }
    }
  }

  async publish(topic: string, eventName: string, payload: unknown): Promise<void> {
    await this.ensureConnected()
    await this.connection?.invoke('Publish', topic, eventName, payload)
  }

  async stop(): Promise<void> {
    this.topics.clear()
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
