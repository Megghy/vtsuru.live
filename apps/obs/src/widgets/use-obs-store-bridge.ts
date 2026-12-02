import { getDefaultApiClient, getDefaultRealtimeBus } from '@vtsuru/api'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { asRecord, unwrapApiPayload } from '../lib/obs-params'

interface ObsWidgetStateSnapshot {
  config: Record<string, unknown>
  runtime: Record<string, unknown>
  raw: Record<string, unknown>
}

export interface ObsStoreBridgeResult {
  channel: string
  userId: string
  state: ObsWidgetStateSnapshot
  connected: boolean
  lastUpdated: number | null
  hash: string
}

function parseSyncData(rawData: unknown): Record<string, unknown> | null {
  if (typeof rawData === 'string' && rawData.trim()) {
    try {
      return asRecord(JSON.parse(rawData))
    } catch {
      return null
    }
  }
  return asRecord(rawData)
}

function normalizeBridgePayload(
  incoming: unknown,
  prev: ObsWidgetStateSnapshot,
): ObsWidgetStateSnapshot | null {
  const rec = asRecord(incoming)
  if (!rec) return null

  const nestedData =
    'data' in rec && ('hash' in rec || 'changed' in rec || 'updatedAt' in rec)
      ? parseSyncData(rec.data)
      : (parseSyncData(rec.data) ?? rec)

  if (!nestedData) return null

  const configPatch = asRecord(nestedData.config) ?? asRecord(nestedData.settings)
  const runtimePatch = asRecord(nestedData.runtime) ?? asRecord(nestedData.state)

  if (configPatch || runtimePatch) {
    return {
      config: configPatch ? { ...prev.config, ...configPatch } : prev.config,
      runtime: runtimePatch ? { ...prev.runtime, ...runtimePatch } : prev.runtime,
      raw: { ...prev.raw, ...nestedData },
    }
  }

  return {
    config: { ...prev.config, ...nestedData },
    runtime: { ...prev.runtime, ...nestedData },
    raw: { ...prev.raw, ...nestedData },
  }
}

function readInitialLocalState(
  userId: string,
  componentId: string,
  channel: string,
): ObsWidgetStateSnapshot {
  const empty: ObsWidgetStateSnapshot = { config: {}, runtime: {}, raw: {} }
  if (typeof localStorage === 'undefined') return empty

  const keys = [
    userId ? `vtsuru_obs_state:${userId}:${componentId}:${channel}` : '',
    userId ? `vtsuru:obs-store:${userId}:${componentId}:${channel}` : '',
    `vtsuru:obs:${componentId}:${channel}`,
    `vtsuru:obs-store:${componentId}:${channel}`,
  ].filter(Boolean)

  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed: unknown = JSON.parse(raw)
      const normalized = normalizeBridgePayload(parsed, empty)
      if (normalized) return normalized
    } catch {
      // Ignore malformed localStorage cache
    }
  }

  return empty
}

/**
 * OBS-Store 挂件状态同步桥：
 * - 依次聚合 localStorage 初始快照 (`vtsuru_obs_state:...`) + HTTP `/api/obs-store/sync/get-state`
 * - 实时监听 BroadcastChannel (`vtsuru:obs:${userId}:${component}:${channel}`) 与 SignalR (`obs-store:state:${userId}:${component}:${channel}` 的 `StateChanged` 与 `Action`)
 * - 支持高频帧回调 `onHighFreqEvent` 与瞬态动作回调 `onAction`
 */
export function useObsStoreBridge(
  userId: string,
  componentId: string,
  rawChannel?: string | null,
  onHighFreqEvent?: (payload: Record<string, unknown>) => void,
  onAction?: (action: Record<string, unknown>) => void,
): ObsStoreBridgeResult {
  const channel = resolveObsSyncChannel(rawChannel)
  const normalizedUid = userId.trim()
  const normalizedComponent = componentId.trim().toLowerCase()

  const [state, setState] = useState<ObsWidgetStateSnapshot>(() =>
    readInitialLocalState(normalizedUid, normalizedComponent, channel),
  )
  const [connected, setConnected] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const [hash, setHash] = useState('')
  const hashRef = useRef('')

  const emitHighFreq = useEffectEvent((payload: Record<string, unknown>) => {
    onHighFreqEvent?.(payload)
  })

  const emitAction = useEffectEvent((action: Record<string, unknown>) => {
    onAction?.(action)
  })

  useEffect(() => {
    if (!normalizedComponent) return

    hashRef.current = ''
    const controller = new AbortController()
    const channels: BroadcastChannel[] = []

    const applyIncoming = (payload: unknown) => {
      const rec = asRecord(payload)
      if (rec && (rec.highFreq === true || rec.kind === 'frame' || rec.kind === 'input')) {
        emitHighFreq(rec)
        return
      }
      if (rec && typeof rec.hash === 'string') {
        hashRef.current = rec.hash
        setHash(rec.hash)
        if (rec.changed === false) return
      }
      setState((prev) => {
        const next = normalizeBridgePayload(payload, prev)
        if (!next) return prev
        if (typeof localStorage !== 'undefined' && normalizedUid) {
          try {
            localStorage.setItem(
              `vtsuru_obs_state:${normalizedUid}:${normalizedComponent}:${channel}`,
              JSON.stringify(next.raw),
            )
          } catch {
            // Ignore storage quota errors
          }
        }
        return next
      })
      setLastUpdated(Date.now())
    }

    const fetchSyncState = async () => {
      if (!normalizedUid) return
      try {
        const query: Record<string, string> = {
          component: normalizedComponent,
          channel,
          id: normalizedUid,
        }
        if (hashRef.current) query.hash = hashRef.current

        const res = await getDefaultApiClient().request<unknown>('/api/obs-store/sync/get-state', {
          params: query,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const payload = unwrapApiPayload(res)
        applyIncoming(payload)
      } catch {
        // Widget falls back to default / BroadcastChannel / localStorage state
      }
    }

    const handleControlMessage = (data: unknown) => {
      const rec = asRecord(data)
      if (!rec) return
      if (rec.type === 'refresh') {
        void fetchSyncState()
        return
      }
      if (rec.type === 'action') {
        const act = asRecord(rec.action)
        if (act) emitAction(act)
        return
      }
      if (rec.type === 'state' && 'state' in rec) {
        applyIncoming(rec.state)
        return
      }
      applyIncoming(data)
    }

    // 1. BroadcastChannel local zero-latency sync
    if (typeof BroadcastChannel !== 'undefined') {
      const names = new Set<string>([`vtsuru:obs:${normalizedComponent}:${channel}`])
      if (normalizedUid) {
        names.add(`vtsuru:obs:${normalizedUid}:${normalizedComponent}:${channel}`)
      }
      for (const name of names) {
        try {
          const bc = new BroadcastChannel(name)
          bc.addEventListener('message', (ev: MessageEvent) => {
            handleControlMessage(ev.data)
          })
          channels.push(bc)
        } catch {
          // Ignore BroadcastChannel restriction in isolated frames
        }
      }
    }

    // 2. localStorage cross-tab storage event
    const expectedKeys = new Set<string>([
      `vtsuru:obs:${normalizedComponent}:${channel}`,
      `vtsuru:obs-store:${normalizedComponent}:${channel}`,
      ...(normalizedUid
        ? [
            `vtsuru_obs_state:${normalizedUid}:${normalizedComponent}:${channel}`,
            `vtsuru:obs-store:${normalizedUid}:${normalizedComponent}:${channel}`,
          ]
        : []),
    ])
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || !expectedKeys.has(ev.key) || !ev.newValue) return
      try {
        applyIncoming(JSON.parse(ev.newValue))
      } catch {
        // Ignore non-JSON storage writes
      }
    }
    window.addEventListener('storage', onStorage)

    // 3. Initial HTTP sync + fallback polling when SignalR disconnected
    const initTimer = window.setTimeout(() => {
      void fetchSyncState()
    }, 0)

    // 4. SignalR realtime subscription
    const unsubs: Array<() => void> = []
    if (normalizedUid) {
      const bus = getDefaultRealtimeBus()
      const topic = `obs-store:state:${normalizedUid}:${normalizedComponent}:${channel}`
      unsubs.push(
        bus.subscribe(topic, 'StateChanged', (payload) => {
          setConnected(true)
          applyIncoming(payload)
        }),
      )
      unsubs.push(
        bus.subscribe(topic, 'Action', (payload) => {
          setConnected(true)
          const act = asRecord(payload)
          if (act) emitAction(act)
        }),
      )
    }

    return () => {
      controller.abort()
      window.clearTimeout(initTimer)
      window.removeEventListener('storage', onStorage)
      for (const unsub of unsubs) unsub()
      for (const bc of channels) {
        bc.close()
      }
    }
  }, [channel, normalizedComponent, normalizedUid])

  return {
    channel,
    userId: normalizedUid,
    state,
    connected,
    lastUpdated,
    hash,
  }
}
