import { getDefaultRealtimeBus } from '@vtsuru/api'
import type { ObsNotificationPayload } from '@vtsuru/danmaku'
import { useEffect, useState } from 'react'

import { asRecord, readNum, readStr } from '../lib/obs-params'

export interface ActiveObsNotification {
  id: string
  title?: string
  message: string
  type: 'info' | 'success' | 'warning' | 'error'
}

function normalizeNotification(
  payload: unknown,
): (ActiveObsNotification & { durationMs: number }) | null {
  if (typeof payload === 'string' && payload.trim()) {
    return {
      id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      message: payload.trim(),
      type: 'info',
      durationMs: 4200,
    }
  }
  const rec = asRecord(payload)
  if (!rec) return null
  const message = readStr(rec, ['message', 'Message', 'content', 'Content', 'text', 'Text'])
  if (!message) return null
  const level = readStr(rec, ['type', 'Type', 'level', 'Level'], 'info').toLowerCase()
  const rawType = level === 'failed' ? 'error' : level
  const type: ActiveObsNotification['type'] =
    rawType === 'success' || rawType === 'warning' || rawType === 'error' ? rawType : 'info'
  const typed = payload as Partial<ObsNotificationPayload>
  return {
    id: typed.id ?? `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: readStr(rec, ['title', 'Title']) || undefined,
    message,
    type,
    durationMs: Math.max(
      1500,
      Math.min(15000, readNum(rec, ['durationMs', 'DurationMs', 'duration'], 4200)),
    ),
  }
}

export function useObsNotification(
  uid?: string | number | null,
  enabled = true,
): ActiveObsNotification[] {
  const [items, setItems] = useState<ActiveObsNotification[]>([])
  const normalizedUid = uid !== null && uid !== undefined ? String(uid).trim() : ''

  useEffect(() => {
    if (!enabled || !normalizedUid) return

    const bus = getDefaultRealtimeBus()
    const timers = new Map<string, number>()

    const unsubscribe = bus.subscribe(`obs:notify:${normalizedUid}`, '*', (payload) => {
      const next = normalizeNotification(payload)
      if (!next) return
      setItems((prev) => [
        ...prev.slice(-2),
        { id: next.id, title: next.title, message: next.message, type: next.type },
      ])
      const timerId = window.setTimeout(() => {
        timers.delete(next.id)
        setItems((prev) => prev.filter((item) => item.id !== next.id))
      }, next.durationMs)
      timers.set(next.id, timerId)
    })

    return () => {
      unsubscribe()
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId)
      }
      timers.clear()
    }
  }, [enabled, normalizedUid])

  return items
}
