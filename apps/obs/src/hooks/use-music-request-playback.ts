import { unwrapOk } from '@vtsuru/api'
import { getApiLiveRequestPlaybackState } from '@vtsuru/api/generated/live-request'
import { useEffect, useState } from 'react'

import { asRecord, readBool, readNum, readStr } from '../lib/obs-params'
import { useObsRealtimeSync } from './use-obs-realtime'

function parsePlayback(payload: unknown, userId: string) {
  const data = asRecord(payload)
  if (readStr(data, ['source']) !== 'music_request') return null
  return {
    userId,
    title: readStr(data, ['title']),
    artist: readStr(data, ['artist']),
    cover: readStr(data, ['cover']),
    playing: readBool(data, ['isPlaying'], false),
    positionMs: Math.max(0, readNum(data, ['positionMs'], 0)),
    durationMs: Math.max(0, readNum(data, ['durationMs'], 0)),
    syncedAt: readNum(data, ['syncedAtUnixMs'], Date.now()),
    receivedAt: Date.now(),
  }
}

export function useMusicRequestPlayback(userId: string) {
  const [snapshot, setSnapshot] = useState<ReturnType<typeof parsePlayback>>(null)
  const [now, setNow] = useState(0)
  const apply = (payload: unknown) => {
    const next = parsePlayback(payload, userId)
    if (next)
      setSnapshot((previous) =>
        previous?.userId === userId && previous.syncedAt > next.syncedAt ? previous : next,
      )
  }
  useObsRealtimeSync({
    topic: userId ? `obs:display:music-request:${userId}` : null,
    enabled: Boolean(userId),
    eventName: 'PlaybackState',
    pollIntervalMs: 4_000,
    onSync: async (signal) => {
      const data = unwrapOk(
        await getApiLiveRequestPlaybackState(
          { id: Number(userId), source: 'music_request' },
          { signal },
        ),
      )
      if (!signal.aborted) apply(data)
    },
    onEvent: apply,
  })
  const active = snapshot?.userId === userId ? snapshot : null
  const playing = active?.playing ?? false
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [playing])
  if (!active) return null
  const elapsed = playing ? Math.max(0, now - active.receivedAt) : 0
  return { ...active, positionMs: Math.min(active.durationMs, active.positionMs + elapsed) }
}
