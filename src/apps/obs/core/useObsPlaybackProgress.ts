import { computed, type MaybeRefOrGetter, onUnmounted, ref, toValue, watch } from 'vue'

import { getApiLiveRequestPlaybackState } from '@/api/generated/live-request/live-request'
import type { PlaybackSyncState } from '@/api/generated/model'
import type { ObsDisplayProgress } from '@/apps/obs/components/shared/obsDisplay'
import { parsePositiveId } from '@/shared/obs/obsUrl'

type BroadcastPlaybackSyncState = PlaybackSyncState & { ownerUserId?: number }

export function useObsPlaybackProgress(
  userId: MaybeRefOrGetter<string | number | null | undefined>,
  source: 'karaoke' | 'music_request',
) {
  const playbackState = ref<PlaybackSyncState | null>(null)
  const receivedAtMs = ref(0)
  let lastSyncedAtUnixMs = 0

  function applyPlaybackState(payload?: PlaybackSyncState | null, allowOlder = false) {
    if (!payload || payload.source !== source) return
    const incomingTs = Number(payload.syncedAtUnixMs ?? 0)
    if (!allowOlder && incomingTs > 0 && lastSyncedAtUnixMs > 0 && incomingTs < lastSyncedAtUnixMs) {
      return
    }
    if (incomingTs > 0) {
      lastSyncedAtUnixMs = incomingTs
    }
    if (!payload.title && payload.durationMs <= 0 && !payload.isPlaying) {
      playbackState.value = null
      receivedAtMs.value = Date.now()
      return
    }
    playbackState.value = payload
    receivedAtMs.value = Date.now()
  }

  async function refreshPlaybackState() {
    const uid = Number(parsePositiveId(toValue(userId)) || 0)
    if (uid <= 0) return
    try {
      const res = await getApiLiveRequestPlaybackState({ id: uid, source })
      if (res.code === 200 && res.data) {
        applyPlaybackState(res.data)
      }
    } catch {
      // ignore
    }
  }

  let channel: BroadcastChannel | null = null
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('vtsuru:playback-sync')
    channel.onmessage = (evt: MessageEvent<BroadcastPlaybackSyncState>) => {
      if (evt.data?.source !== source) return
      const targetUid = Number(parsePositiveId(toValue(userId)) || 0)
      if (
        typeof evt.data.ownerUserId === 'number' &&
        evt.data.ownerUserId > 0 &&
        targetUid > 0 &&
        evt.data.ownerUserId !== targetUid
      ) {
        return
      }
      applyPlaybackState(evt.data)
    }
  }

  onUnmounted(() => {
    channel?.close()
    channel = null
  })

  watch(
    () => parsePositiveId(toValue(userId)),
    (uid) => {
      if (uid) {
        void refreshPlaybackState()
      }
    },
    { immediate: true },
  )

  const progress = computed<ObsDisplayProgress | undefined>(() => {
    const st = playbackState.value
    if (!st || st.durationMs <= 0) return undefined
    return {
      currentMs: st.positionMs,
      durationMs: st.durationMs,
      isPlaying: st.isPlaying,
      receivedAtMs: receivedAtMs.value,
    }
  })

  return {
    playbackState,
    receivedAtMs,
    progress,
    applyPlaybackState,
    refreshPlaybackState,
  }
}

export type ObsPlaybackProgressResult = ReturnType<typeof useObsPlaybackProgress>
