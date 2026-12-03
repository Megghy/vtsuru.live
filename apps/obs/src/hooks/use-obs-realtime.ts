import { getDefaultRealtimeBus, type RealtimeEventHandler } from '@vtsuru/api'
import { useEffect, useEffectEvent, useState } from 'react'

import { useObsRunning } from '../obs-layout'

export interface UseObsRealtimeSyncOptions {
  /** SignalR topic to subscribe (null/empty disables subscription) */
  topic: string | null | undefined
  /** Event name to match, defaults to '*' */
  eventName?: string
  /** Optional topic authorization key */
  topicKey?: string | null
  /** Enable hook */
  enabled?: boolean
  /** Callback executed when a SignalR event arrives */
  onEvent?: RealtimeEventHandler
  refreshOnEvent?: boolean
  /** HTTP fetcher called on mount, on reconnect, and during polling fallback */
  onSync?: (signal: AbortSignal) => void | Promise<void>
  /** Base polling interval in ms when SignalR is not connected (default 8000ms) */
  pollIntervalMs?: number
  /** Heartbeat refresh interval even while connected (0 disables, default 60000ms) */
  connectedRefreshMs?: number
  /** Reduce frequency when OBS source is hidden/inactive (default true) */
  throttleWhenHidden?: boolean
}

export interface ObsRealtimeStatus {
  realtimeConnected: boolean
  lastSyncedAt: number | null
}

/**
 * OBS 实时同步 Hook：
 * - 封装 `getDefaultRealtimeBus().subscribe(topic, eventName, handler)`
 * - 首次挂载立即拉取，断线自动降级为 HTTP 轮询
 * - 页面隐藏或非激活时自动降频（4x），减轻 OBS 浏览器源开销
 */
export function useObsRealtimeSync(options: UseObsRealtimeSyncOptions): ObsRealtimeStatus {
  const running = useObsRunning()
  const {
    topic,
    eventName = '*',
    topicKey = null,
    enabled = true,
    onEvent,
    refreshOnEvent = false,
    onSync,
    pollIntervalMs = 8_000,
    connectedRefreshMs = 60_000,
    throttleWhenHidden = true,
  } = options

  const [status, setStatus] = useState<ObsRealtimeStatus>({
    realtimeConnected: false,
    lastSyncedAt: null,
  })

  const handleEvent = useEffectEvent((payload: unknown, rawEvent: string) => {
    setStatus((prev) => ({
      realtimeConnected: true,
      lastSyncedAt: Date.now() || prev.lastSyncedAt,
    }))
    onEvent?.(payload, rawEvent)
  })

  const runSync = useEffectEvent(async (signal: AbortSignal) => {
    if (!onSync) return
    try {
      await onSync(signal)
      if (!signal.aborted) {
        setStatus((prev) => ({
          ...prev,
          lastSyncedAt: Date.now(),
        }))
      }
    } catch {
      // Errors are surfaced or ignored by caller's onSync; avoid unhandled rejection in polling loop
    }
  })

  useEffect(() => {
    if (!enabled) return

    const bus = getDefaultRealtimeBus()
    const abortController = new AbortController()

    let fetching = false
    let pending = false
    const refresh = async () => {
      pending = true
      if (fetching) return
      fetching = true
      while (pending && !abortController.signal.aborted) {
        pending = false
        await runSync(abortController.signal)
      }
      fetching = false
    }

    let unsubscribe: (() => void) | null = null
    if (topic) {
      unsubscribe = bus.subscribe(
        topic,
        eventName,
        (payload, rawEvent) => {
          handleEvent(payload, rawEvent)
          if (refreshOnEvent) void refresh()
        },
        topicKey,
      )
    }

    // Initial sync scheduled asynchronously to avoid synchronous setState inside effect
    const initTimer = window.setTimeout(() => {
      void refresh()
    }, 0)

    const isHidden = throttleWhenHidden && !running
    const factor = isHidden ? 4 : 1
    let lastPollAt = Date.now()

    const checkIntervalMs = Math.max(1_500, Math.min(pollIntervalMs, 4_000))
    const timer = window.setInterval(() => {
      const connected = String(bus.state) === 'Connected'
      setStatus((prev) =>
        prev.realtimeConnected === connected ? prev : { ...prev, realtimeConnected: connected },
      )

      const targetInterval = connected
        ? connectedRefreshMs > 0
          ? connectedRefreshMs * factor
          : Number.POSITIVE_INFINITY
        : pollIntervalMs * factor

      if (Date.now() - lastPollAt >= targetInterval) {
        lastPollAt = Date.now()
        void refresh()
      }
    }, checkIntervalMs)

    return () => {
      abortController.abort()
      window.clearTimeout(initTimer)
      window.clearInterval(timer)
      unsubscribe?.()
    }
  }, [
    running,
    connectedRefreshMs,
    enabled,
    eventName,
    pollIntervalMs,
    refreshOnEvent,
    throttleWhenHidden,
    topic,
    topicKey,
  ])

  return status
}
