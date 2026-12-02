import { ApiHttpError, getDefaultApiClient, getDefaultRealtimeBus } from '@vtsuru/api'
import type {
  RequestObsSyncUpdate,
  ResponseResultOfResponseObsSyncState,
} from '@vtsuru/api/generated'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useRef, useState } from 'react'

import { buildObsUrl } from '../_helpers'
import { DEFAULT_WIDGET_STATES } from './types'

const CHANNEL_RE = /^[a-zA-Z0-9_-]{1,64}$/

export function isValidObsChannel(raw: string): boolean {
  return CHANNEL_RE.test(raw.trim())
}

export function normalizeObsChannel(raw: string): string {
  const trimmed = raw.trim()
  return CHANNEL_RE.test(trimmed) ? trimmed : 'default'
}

export function buildObsSourceUrl(
  widgetId: string,
  userId: string,
  channel: string,
  extraParams?: Record<string, string | number | boolean | undefined>,
): string {
  return buildObsUrl(`/obs-store/${widgetId}`, {
    id: userId,
    channel,
    ...extraParams,
  })
}

export interface ObsStoreSyncController {
  state: Record<string, unknown>
  hash: string
  syncing: boolean
  loading: boolean
  realtimeConnected: boolean
  lastSyncedAt: number | null
  updateLocal: (updater: (prev: Record<string, unknown>) => Record<string, unknown>) => void
  pushState: (overrideState?: Record<string, unknown>, silent?: boolean) => Promise<void>
  resetDefault: () => Promise<void>
  sendAction: (action: Record<string, unknown>) => void
}

function getDefaultState(widgetId: string): Record<string, unknown> {
  return structuredClone(DEFAULT_WIDGET_STATES[widgetId] ?? {})
}

function readLocalCache(
  userId: string,
  widgetId: string,
  channel: string,
): Record<string, unknown> | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(`vtsuru_obs_state:${userId}:${widgetId}:${channel}`)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function writeLocalCache(
  userId: string,
  widgetId: string,
  channel: string,
  state: Record<string, unknown>,
) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(`vtsuru_obs_state:${userId}:${widgetId}:${channel}`, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors
  }
}

function broadcastMessage(userId: string, widgetId: string, channel: string, payload: unknown) {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const bc = new BroadcastChannel(`vtsuru:obs:${userId}:${widgetId}:${channel}`)
    bc.postMessage(payload)
    bc.close()
  } catch {
    // Ignore BroadcastChannel restriction
  }
}

export function useObsStoreSync({
  widgetId,
  userId,
  channel,
  isDemoMode,
}: {
  widgetId: string
  userId: string
  channel: string
  isDemoMode: boolean
}): ObsStoreSyncController {
  const safeChannel = normalizeObsChannel(channel)
  const key = `${userId}:${widgetId}:${safeChannel}`

  const [stateMap, setStateMap] = useState<Record<string, Record<string, unknown>>>({})
  const [hash, setHash] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [realtimeConnected, setRealtimeConnected] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  const hashRef = useRef('')
  const stateRef = useRef<Record<string, unknown>>(getDefaultState(widgetId))

  const currentState: Record<string, unknown> =
    stateMap[key] ??
    (() => {
      const cached = readLocalCache(userId, widgetId, safeChannel)
      const base = getDefaultState(widgetId)
      return cached ? { ...base, ...cached } : base
    })()

  useEffect(() => {
    stateRef.current = currentState
  }, [currentState])

  useEffect(() => {
    hashRef.current = ''
    let disposed = false

    const loadInitial = async () => {
      if (isDemoMode || !userId || Number(userId) <= 0) return
      setLoading(true)
      try {
        const res = await getDefaultApiClient().request<ResponseResultOfResponseObsSyncState>(
          '/api/obs-store/sync/get-state',
          {
            method: 'GET',
            params: {
              component: widgetId,
              channel: safeChannel,
              id: Number(userId),
            },
          },
        )
        if (disposed) return
        if (res.code === 200 && res.data) {
          hashRef.current = res.data.hash
          setHash(res.data.hash)
          if (res.data.data) {
            try {
              const parsed = JSON.parse(res.data.data) as Record<string, unknown>
              const merged = { ...getDefaultState(widgetId), ...parsed }
              setStateMap((prev) => ({ ...prev, [key]: merged }))
              writeLocalCache(userId, widgetId, safeChannel, merged)
            } catch {
              // Keep local default
            }
          }
          setLastSyncedAt(Date.now())
        }
      } catch {
        // Offline or not yet published on server; fallback to defaults/localStorage
      } finally {
        if (!disposed) setLoading(false)
      }
    }

    const timer = window.setTimeout(() => {
      void loadInitial()
    }, 0)

    const bus = getDefaultRealtimeBus()
    let unsub: (() => void) | null = null
    if (!isDemoMode && userId) {
      const topic = `obs-store:state:${userId}:${widgetId}:${safeChannel}`
      unsub = bus.subscribe(topic, 'StateChanged', (payload) => {
        setRealtimeConnected(true)
        const rec = payload as { hash?: string; data?: string | null; changed?: boolean } | null
        if (!rec) return
        if (typeof rec.hash === 'string') {
          hashRef.current = rec.hash
          setHash(rec.hash)
        }
        if (rec.changed && rec.data) {
          try {
            const parsed = JSON.parse(rec.data) as Record<string, unknown>
            const merged = { ...getDefaultState(widgetId), ...parsed }
            setStateMap((prev) => ({ ...prev, [key]: merged }))
            writeLocalCache(userId, widgetId, safeChannel, merged)
            setLastSyncedAt(Date.now())
          } catch {
            // Ignore malformed JSON
          }
        }
      })
    }

    return () => {
      disposed = true
      window.clearTimeout(timer)
      unsub?.()
    }
  }, [isDemoMode, key, safeChannel, userId, widgetId])

  const updateLocal = useCallback(
    (updater: (prev: Record<string, unknown>) => Record<string, unknown>) => {
      setStateMap((prev) => {
        const current =
          prev[key] ??
          (() => {
            const cached = readLocalCache(userId, widgetId, safeChannel)
            const base = getDefaultState(widgetId)
            return cached ? { ...base, ...cached } : base
          })()
        const next = updater(current)
        writeLocalCache(userId, widgetId, safeChannel, next)
        broadcastMessage(userId, widgetId, safeChannel, { type: 'state', state: next })
        return { ...prev, [key]: next }
      })
    },
    [key, safeChannel, setStateMap, userId, widgetId],
  )

  const pushState = useCallback(
    async (overrideState?: Record<string, unknown>, silent = false) => {
      const payloadState = overrideState ?? stateRef.current
      writeLocalCache(userId, widgetId, safeChannel, payloadState)
      broadcastMessage(userId, widgetId, safeChannel, { type: 'state', state: payloadState })

      if (isDemoMode || !userId || Number(userId) <= 0) {
        setLastSyncedAt(Date.now())
        if (!silent) toast.success(`已同步本地预览（通道 ${safeChannel}）`)
        return
      }

      setSyncing(true)
      try {
        const doUpdate = async (stateObj: Record<string, unknown>, expectedHash: string) => {
          const body: RequestObsSyncUpdate = {
            component: widgetId,
            channel: safeChannel,
            data: JSON.stringify(stateObj),
            expectedHash,
          }
          return getDefaultApiClient().request<ResponseResultOfResponseObsSyncState>(
            '/api/obs-store/sync/update-state',
            { method: 'POST', body },
          )
        }

        try {
          const res = await doUpdate(payloadState, hashRef.current)
          if (res.code === 200 && res.data) {
            hashRef.current = res.data.hash
            setHash(res.data.hash)
          }
        } catch (err) {
          // 409 conflict: re-fetch server state, merge local changes, retry once
          if (err instanceof ApiHttpError && err.status === 409) {
            const latest =
              await getDefaultApiClient().request<ResponseResultOfResponseObsSyncState>(
                '/api/obs-store/sync/get-state',
                {
                  method: 'GET',
                  params: {
                    component: widgetId,
                    channel: safeChannel,
                    id: Number(userId),
                  },
                },
              )
            let serverState: Record<string, unknown> = {}
            if (latest.data?.data) {
              try {
                serverState = JSON.parse(latest.data.data) as Record<string, unknown>
              } catch {
                serverState = {}
              }
            }
            const merged = { ...getDefaultState(widgetId), ...serverState, ...payloadState }
            const latestHash = latest.data?.hash ?? ''
            const retryRes = await doUpdate(merged, latestHash)
            if (retryRes.code === 200 && retryRes.data) {
              hashRef.current = retryRes.data.hash
              setHash(retryRes.data.hash)
            }
            setStateMap((prev) => ({ ...prev, [key]: merged }))
            writeLocalCache(userId, widgetId, safeChannel, merged)
          } else {
            throw err
          }
        }

        broadcastMessage(userId, widgetId, safeChannel, { type: 'refresh' })
        setLastSyncedAt(Date.now())
        if (!silent) toast.success(`已推送至 OBS（通道 ${safeChannel}）`)
      } catch (err) {
        toast.error(`推送失败：${err instanceof Error ? err.message : String(err)}`)
      } finally {
        setSyncing(false)
      }
    },
    [
      isDemoMode,
      key,
      safeChannel,
      setHash,
      setLastSyncedAt,
      setStateMap,
      setSyncing,
      userId,
      widgetId,
    ],
  )

  const resetDefault = useCallback(async () => {
    const def = getDefaultState(widgetId)
    setStateMap((prev) => ({ ...prev, [key]: def }))
    await pushState(def, false)
  }, [key, pushState, setStateMap, widgetId])

  const sendAction = useCallback(
    (action: Record<string, unknown>) => {
      broadcastMessage(userId, widgetId, safeChannel, { type: 'action', action })
      if (!isDemoMode && userId) {
        const topic = `obs-store:state:${userId}:${widgetId}:${safeChannel}`
        void getDefaultRealtimeBus()
          .publish(topic, 'Action', action)
          .catch(() => {})
      }
    },
    [isDemoMode, safeChannel, userId, widgetId],
  )

  return {
    state: currentState,
    hash,
    syncing,
    loading,
    realtimeConnected,
    lastSyncedAt,
    updateLocal,
    pushState,
    resetDefault,
    sendAction,
  }
}
