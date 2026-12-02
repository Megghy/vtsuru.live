import { getDefaultApiClient, getDefaultRealtimeBus } from '@vtsuru/api'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import { useEffect, useEffectEvent, useState } from 'react'

import { asRecord, unwrapApiPayload } from '../lib/obs-params'

interface ObsWidgetStateSnapshot {
  config: Record<string, unknown>
  runtime: Record<string, unknown>
  raw: Record<string, unknown>
}

export interface ObsStoreBridgeResult {
  channel: string
  state: ObsWidgetStateSnapshot
  connected: boolean
  lastUpdated: number | null
}

function normalizeBridgePayload(
  incoming: unknown,
  prev: ObsWidgetStateSnapshot,
): ObsWidgetStateSnapshot | null {
  const rec = asRecord(incoming)
  if (!rec) return null

  const nestedData = asRecord(rec.data) ?? rec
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
 * - 依次聚合 localStorage 初始快照 + HTTP `/api/obs-store/sync/{userId}/{componentId}/{channel}`
 * - 实时监听 BroadcastChannel (`vtsuru:obs:...`) 与 SignalR (`obs-store:state:...`)
 * - 支持高频帧回调 `onHighFreqEvent`，供 60fps 挂件零重渲染直写 DOM
 */
export function useObsStoreBridge(
  userId: string,
  componentId: string,
  rawChannel?: string | null,
  onHighFreqEvent?: (payload: Record<string, unknown>) => void,
): ObsStoreBridgeResult {
  const channel = resolveObsSyncChannel(rawChannel)
  const normalizedUid = userId.trim()
  const normalizedComponent = componentId.trim().toLowerCase()

  const [state, setState] = useState<ObsWidgetStateSnapshot>(() =>
    readInitialLocalState(normalizedUid, normalizedComponent, channel),
  )
  const [connected, setConnected] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)

  const emitHighFreq = useEffectEvent((payload: Record<string, unknown>) => {
    onHighFreqEvent?.(payload)
  })

  useEffect(() => {
    if (!normalizedComponent) return

    const controller = new AbortController()
    const channels: BroadcastChannel[] = []

    const applyIncoming = (payload: unknown) => {
      const rec = asRecord(payload)
      if (rec && (rec.highFreq === true || rec.kind === 'frame' || rec.kind === 'input')) {
        emitHighFreq(rec)
        return
      }
      setState((prev) => {
        const next = normalizeBridgePayload(payload, prev)
        if (!next) return prev
        return next
      })
      setLastUpdated(Date.now())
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
            applyIncoming(ev.data)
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
        ? [`vtsuru:obs-store:${normalizedUid}:${normalizedComponent}:${channel}`]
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

    // 3. Initial HTTP sync
    if (normalizedUid) {
      const path = `/api/obs-store/sync/${encodeURIComponent(normalizedUid)}/${encodeURIComponent(normalizedComponent)}/${encodeURIComponent(channel)}`
      const syncInitial = async () => {
        try {
          const res = await getDefaultApiClient().request<unknown>(path, {
            signal: controller.signal,
          })
          if (controller.signal.aborted) return
          applyIncoming(unwrapApiPayload(res))
        } catch {
          // Widget falls back to default / BroadcastChannel / localStorage state
        }
      }
      void syncInitial()
    }

    // 4. SignalR realtime subscription
    let unsubscribe: (() => void) | null = null
    if (normalizedUid) {
      const bus = getDefaultRealtimeBus()
      const topic = `obs-store:state:${normalizedUid}:${normalizedComponent}:${channel}`
      unsubscribe = bus.subscribe(topic, '*', (payload) => {
        setConnected(true)
        applyIncoming(payload)
      })
    }

    return () => {
      controller.abort()
      window.removeEventListener('storage', onStorage)
      unsubscribe?.()
      for (const bc of channels) {
        bc.close()
      }
    }
  }, [channel, normalizedComponent, normalizedUid])

  return {
    channel,
    state,
    connected,
    lastUpdated,
  }
}
