import { getDefaultApiClient, getDefaultRealtimeBus } from '@vtsuru/api'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import {
  normalizeObsStoreUserId,
  obsStoreTransport,
  parseObsStoreData,
  readObsStoreCache,
  writeObsStoreCache,
} from '@vtsuru/shared'
import { useEffect, useEffectEvent, useMemo } from 'react'
import { create } from 'zustand'

import { asRecord, unwrapApiPayload } from '../lib/obs-params'

type Payload = Record<string, unknown>
type Unsubscribe = () => void

interface WidgetSnapshot {
  config: Payload
  runtime: Payload
  raw: Payload
}

interface WidgetState {
  state: WidgetSnapshot
  connected: boolean
  lastUpdated: number | null
  hash: string
}

interface WidgetScope {
  userId: string
  component: string
  channel: string
  demo: boolean
  transport: ReturnType<typeof obsStoreTransport>
}

interface WidgetListener {
  frame: (payload: Payload) => void
  action: (payload: Payload) => void
}

const EMPTY_SNAPSHOT: WidgetSnapshot = { config: {}, runtime: {}, raw: {} }
const EMPTY_STATE: WidgetState = {
  state: EMPTY_SNAPSHOT,
  connected: false,
  lastUpdated: null,
  hash: '',
}
const useWidgetStates = create<ReadonlyMap<string, WidgetState>>()(() => new Map())
const connections = new Map<string, { listeners: Set<WidgetListener>; close: Unsubscribe }>()

function mergeSnapshot(previous: WidgetSnapshot, incoming: Payload): WidgetSnapshot {
  const config = asRecord(incoming.config) ?? asRecord(incoming.settings)
  const runtime = asRecord(incoming.runtime) ?? asRecord(incoming.state)
  return {
    config: config || !runtime ? { ...previous.config, ...(config ?? incoming) } : previous.config,
    runtime:
      runtime || !config ? { ...previous.runtime, ...(runtime ?? incoming) } : previous.runtime,
    raw: { ...previous.raw, ...incoming },
  }
}

function initialState(scope: WidgetScope): WidgetState {
  const cached = readObsStoreCache(scope.transport.storageKeys)
  return cached ? { ...EMPTY_STATE, state: mergeSnapshot(EMPTY_SNAPSHOT, cached) } : EMPTY_STATE
}

function setWidget(key: string, widget: WidgetState | null) {
  useWidgetStates.setState((previous) => {
    const next = new Map(previous)
    if (widget) next.set(key, widget)
    else next.delete(key)
    return next
  }, true)
}

function createWidgetReceiver(transport: WidgetScope['transport'], listeners: Set<WidgetListener>) {
  let revision = 0
  let serverUpdatedAt = 0

  function emit(kind: keyof WidgetListener, payload: Payload) {
    for (const listener of listeners) listener[kind](payload)
  }

  function apply(incoming: unknown, source: 'patch' | 'local' | 'server') {
    const record = asRecord(incoming)
    const current = useWidgetStates.getState().get(transport.key)
    if (!record || !current) return
    if (record.highFreq === true || record.kind === 'frame' || record.kind === 'input') {
      emit('frame', record)
      return
    }
    const isServer = source === 'server'
    let hash = current.hash
    let data: Payload | null = record
    if (isServer) {
      const updatedAt = typeof record.updatedAt === 'number' ? record.updatedAt : 0
      if (typeof record.hash !== 'string' || updatedAt < serverUpdatedAt) return
      data = record.changed === false ? null : parseObsStoreData(record.data)
      if (!data) return
      hash = record.hash
      serverUpdatedAt = updatedAt
    }

    revision++
    const state = mergeSnapshot(source === 'patch' ? current.state : EMPTY_SNAPSHOT, data)
    setWidget(transport.key, { ...current, state, hash, lastUpdated: Date.now() })
    if (isServer) writeObsStoreCache(transport.storageKey, state.raw)
  }

  function setConnected(connected: boolean) {
    const current = useWidgetStates.getState().get(transport.key)
    if (current && current.connected !== connected) {
      setWidget(transport.key, { ...current, connected })
    }
  }

  return { apply, emit, setConnected, getRevision: () => revision }
}

function connectWidget(scope: WidgetScope, listeners: Set<WidgetListener>): Unsubscribe {
  const { transport, component, channel, userId, demo } = scope
  const { apply, emit, setConnected, getRevision } = createWidgetReceiver(transport, listeners)
  const controller = new AbortController()
  const unsubs: Unsubscribe[] = []
  const canFetch = Boolean(userId) && !demo
  let fetching = false
  let refreshRequested = false

  async function fetchState(): Promise<void> {
    if (!canFetch || controller.signal.aborted) return
    if (fetching) {
      refreshRequested = true
      return
    }
    fetching = true
    const requestedRevision = getRevision()
    try {
      const response = await getDefaultApiClient().request<unknown>(
        '/api/obs-store/sync/get-state',
        { params: { component, channel, id: userId }, signal: controller.signal },
      )
      if (!controller.signal.aborted && !refreshRequested && requestedRevision === getRevision()) {
        apply(unwrapApiPayload(response), 'server')
      }
    } catch {
      // Realtime and local preview can still supply the current state.
    } finally {
      fetching = false
      if (refreshRequested) {
        refreshRequested = false
        void fetchState()
      }
    }
  }

  function onMessage(event: MessageEvent) {
    const data = asRecord(event.data)
    if (!data) return
    if (data.type === 'refresh') void fetchState()
    else if (data.type === 'action') {
      const action = asRecord(data.action)
      if (action) emit('action', action)
    } else if (data.type === 'state' && 'state' in data) apply(data.state, 'local')
    else apply(data, 'patch')
  }

  function onStorage(event: StorageEvent) {
    if (!event.key || !transport.storageKeys.includes(event.key)) return
    apply(parseObsStoreData(event.newValue), 'local')
  }

  if (typeof BroadcastChannel !== 'undefined') {
    const broadcast = new BroadcastChannel(transport.broadcast)
    broadcast.addEventListener('message', onMessage)
    unsubs.push(() => broadcast.close())
  }
  window.addEventListener('storage', onStorage)
  unsubs.push(() => window.removeEventListener('storage', onStorage))
  if (canFetch) {
    const bus = getDefaultRealtimeBus()
    unsubs.push(
      bus.subscribe(
        transport.topic,
        'StateChanged',
        (payload) => apply(payload, 'server'),
        null,
        setConnected,
      ),
      bus.subscribe(transport.topic, 'Action', (payload) => {
        const action = asRecord(payload)
        if (action) emit('action', action)
      }),
    )
    void fetchState()
  }
  return () => {
    controller.abort()
    for (const unsubscribe of unsubs) unsubscribe()
  }
}

function subscribeWidget(
  scope: WidgetScope,
  initial: WidgetState,
  listener: WidgetListener,
): Unsubscribe {
  const { key } = scope.transport
  let connection = connections.get(key)
  if (!connection) {
    const listeners = new Set([listener])
    setWidget(key, initial)
    connection = { listeners, close: connectWidget(scope, listeners) }
    connections.set(key, connection)
  } else connection.listeners.add(listener)
  const { listeners, close } = connection
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      close()
      connections.delete(key)
      setWidget(key, null)
    }
  }
}

export function useObsStoreBridge(
  rawUserId: string,
  componentId: string,
  rawChannel?: string | null,
  onHighFreqEvent?: (payload: Payload) => void,
  onAction?: (action: Payload) => void,
  demo = false,
) {
  const userId = normalizeObsStoreUserId(rawUserId)
  const component = componentId.trim().toLowerCase()
  const channel = resolveObsSyncChannel(rawChannel)
  const scope = useMemo<WidgetScope>(
    () => ({
      userId,
      component,
      channel,
      demo,
      transport: obsStoreTransport(userId, component, channel, demo),
    }),
    [userId, component, channel, demo],
  )
  const initial = useMemo(() => initialState(scope), [scope])
  const result = useWidgetStates((states) => states.get(scope.transport.key) ?? initial)
  const onFrame = useEffectEvent((payload: Payload) => onHighFreqEvent?.(payload))
  const onWidgetAction = useEffectEvent((payload: Payload) => onAction?.(payload))
  useEffect(() => {
    if (component)
      return subscribeWidget(scope, initial, { frame: onFrame, action: onWidgetAction })
  }, [component, scope, initial])
  return { ...result, channel, userId }
}
