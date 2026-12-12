import { computed, type ComputedRef, type Ref, ref, watch } from 'vue'

import { getApiLiveRequestGetAll, getApiLiveRequestPlaybackState } from '@/api/generated/live-request/live-request'
import { type PlaybackSyncState, type ResponseSongModel, SongRequestStatus } from '@/api/generated/model'
import { getRealtimeBus, useRealtimeTopic } from '@/shared/realtime'

import {
  getLocalKaraokePlaying,
  getLocalLiveRequestSinging,
  onKaraokePlayStarted,
  onKaraokePlayStopped,
  onLiveRequestSingingChanged,
} from './audioCoordinator'
import { type Music } from './musicRequestHelpers'
import type { MusicRequestSettings, WaitMusicInfo } from './useMusicRequest'

const STALE_SNAPSHOT_MS = 12 * 60 * 60 * 1000
const DURATION_GRACE_MS = 15_000

/**
 * 判断来自服务端的伴奏播放快照是否仍处于有效播放态，防止异常关闭浏览器留下的陈旧 isPlaying=true 导致死锁。
 */
export function isKaraokeSnapshotActive(
  snapshot: PlaybackSyncState | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!snapshot || snapshot.source !== 'karaoke' || !snapshot.isPlaying) {
    return false
  }
  const syncedAt = snapshot.syncedAtUnixMs ?? 0
  if (syncedAt > 0 && nowMs - syncedAt > STALE_SNAPSHOT_MS) {
    return false
  }
  const durationMs = snapshot.durationMs ?? 0
  if (durationMs > 0 && syncedAt > 0) {
    const estimatedPosMs = (snapshot.positionMs ?? 0) + Math.max(0, nowMs - syncedAt)
    if (estimatedPosMs >= durationMs + DURATION_GRACE_MS) {
      return false
    }
  }
  return true
}

function computeSnapshotExpiryDelayMs(snapshot: PlaybackSyncState, nowMs = Date.now()): number | null {
  if (!isKaraokeSnapshotActive(snapshot, nowMs)) return null
  const syncedAt = snapshot.syncedAtUnixMs || nowMs
  const durationMs = snapshot.durationMs ?? 0
  if (durationMs > 0) {
    const estimatedPosMs = (snapshot.positionMs ?? 0) + Math.max(0, nowMs - syncedAt)
    return Math.max(1000, durationMs - estimatedPosMs + DURATION_GRACE_MS)
  }
  const remainStaleMs = STALE_SNAPSHOT_MS - Math.max(0, nowMs - syncedAt)
  return Math.max(1000, remainStaleMs)
}

export interface CreateMusicRequestLiveSyncDeps {
  accountId: Ref<number>
  isLoggedIn: Ref<boolean>
  isActiveAudioHost: ComputedRef<boolean>
  settings: Ref<MusicRequestSettings>
  isPlaying: Ref<boolean>
  audioEl: Ref<HTMLAudioElement | null>
  currentMusic: Ref<Music>
  waitingMusics: Ref<WaitMusicInfo[]>
  originMusics: Ref<ResponseSongModel[]>
  isPlayerDismissed: Ref<boolean>
  loadLibrary: () => Promise<ResponseSongModel[]>
  hasActiveOrPendingPlayback?: () => boolean
  isFadingOut?: () => boolean
  fadeOutAndPause: (fadeMs?: number) => Promise<void>
  cancelFadeOutAndRestore?: (fadeMs?: number) => Promise<void>
  resumeWithFadeIn: (fadeMs?: number) => Promise<void>
  startPlayback: (options?: { fadeInMs?: number; silentWhenEmpty?: boolean }) => void
  enableRealtime?: boolean
}

export function createMusicRequestLiveSync(deps: CreateMusicRequestLiveSyncDeps) {
  const {
    accountId,
    isLoggedIn,
    isActiveAudioHost,
    settings,
    isPlaying,
    audioEl,
    currentMusic,
    waitingMusics,
    originMusics,
    isPlayerDismissed,
    loadLibrary,
    hasActiveOrPendingPlayback,
    isFadingOut,
    fadeOutAndPause,
    cancelFadeOutAndRestore,
    resumeWithFadeIn,
    startPlayback,
    enableRealtime = true,
  } = deps

  const isKaraokePlaying = ref(getLocalKaraokePlaying())
  const hasSingingRequest = ref(getLocalLiveRequestSinging() ?? false)
  const isPausedByLiveRequest = ref(false)
  const isResumePending = ref(false)
  const userManuallyPaused = ref(false)

  let resumeTimer: ReturnType<typeof setTimeout> | null = null
  let remoteKaraokeExpiryTimer: ReturnType<typeof setTimeout> | null = null
  let resumeActionSeq = 0
  let syncEpoch = 0
  let karaokeEventSeq = 0
  let singingEventSeq = 0
  let lastKaraokeStateAt = 0
  let lastSingingStateAt = 0
  let disposed = false

  const isLiveRequestBlocking = computed(() => {
    const byKaraoke = settings.value.pauseOnLiveRequestKaraoke && isKaraokePlaying.value
    const bySinging = settings.value.pauseOnLiveRequestSinging && hasSingingRequest.value
    return byKaraoke || bySinging
  })

  const shouldSubscribeRealtime = computed(() => {
    if (!enableRealtime || !isLoggedIn.value || accountId.value <= 0 || !isActiveAudioHost.value) {
      return false
    }
    return settings.value.pauseOnLiveRequestKaraoke || settings.value.pauseOnLiveRequestSinging
  })

  function clearResumeTimer() {
    resumeActionSeq++
    if (resumeTimer) {
      clearTimeout(resumeTimer)
      resumeTimer = null
    }
    isResumePending.value = false
  }

  function clearRemoteKaraokeExpiryTimer() {
    if (remoteKaraokeExpiryTimer) {
      clearTimeout(remoteKaraokeExpiryTimer)
      remoteKaraokeExpiryTimer = null
    }
  }

  function scheduleRemoteKaraokeExpiry(snapshot: PlaybackSyncState, epoch: number) {
    clearRemoteKaraokeExpiryTimer()
    const delayMs = computeSnapshotExpiryDelayMs(snapshot, Date.now())
    if (delayMs === null) return
    remoteKaraokeExpiryTimer = setTimeout(() => {
      remoteKaraokeExpiryTimer = null
      if (disposed || epoch !== syncEpoch) return
      // 对端可能异常关闭未发停止消息，到期后复核远端状态；若已过期或本地无活跃伴奏则解除占用
      if (enableRealtime && isLoggedIn.value && accountId.value > 0) {
        void syncRemoteKaraokeState(true)
      } else if (!getLocalKaraokePlaying()) {
        applyKaraokeState(false, Math.max(Date.now(), lastKaraokeStateAt))
      }
    }, delayMs)
  }

  function applyKaraokeState(playing: boolean, atMs = Date.now(), remoteSnapshot?: PlaybackSyncState | null) {
    if (atMs < lastKaraokeStateAt) return
    karaokeEventSeq++
    lastKaraokeStateAt = atMs
    isKaraokePlaying.value = playing
    if (playing && remoteSnapshot) {
      scheduleRemoteKaraokeExpiry(remoteSnapshot, syncEpoch)
    } else {
      clearRemoteKaraokeExpiryTimer()
    }
  }

  function applySingingState(hasSinging: boolean, atMs = Date.now()) {
    if (atMs < lastSingingStateAt) return
    singingEventSeq++
    lastSingingStateAt = atMs
    hasSingingRequest.value = hasSinging
  }

  function isPlayerCurrentlyAudible(): boolean {
    return isPlaying.value || Boolean(audioEl.value && !audioEl.value.paused)
  }

  function isPlayerAudibleOrResolving(): boolean {
    return hasActiveOrPendingPlayback ? hasActiveOrPendingPlayback() : isPlayerCurrentlyAudible()
  }

  async function syncRemoteKaraokeState(forceApplyOnExpired = false) {
    if (!isLoggedIn.value || accountId.value <= 0 || !settings.value.pauseOnLiveRequestKaraoke) return
    const epoch = syncEpoch
    const seqBefore = karaokeEventSeq
    const targetAccountId = accountId.value
    const reqAt = Date.now()
    try {
      const res = await getApiLiveRequestPlaybackState({ id: targetAccountId, source: 'karaoke' })
      if (disposed || epoch !== syncEpoch || karaokeEventSeq !== seqBefore || res.code !== 200) return
      const active = isKaraokeSnapshotActive(res.data, Date.now())
      if (!active && getLocalKaraokePlaying()) return
      const snapAt = active
        ? res.data?.syncedAtUnixMs || reqAt
        : forceApplyOnExpired
          ? Math.max(Date.now(), lastKaraokeStateAt)
          : res.data?.syncedAtUnixMs || reqAt
      applyKaraokeState(active, snapAt, active ? res.data : null)
    } catch {
      if (forceApplyOnExpired && !disposed && epoch === syncEpoch && karaokeEventSeq === seqBefore && !getLocalKaraokePlaying()) {
        applyKaraokeState(false, Math.max(Date.now(), lastKaraokeStateAt))
      }
    }
  }

  async function syncRemoteSingingState() {
    if (!isLoggedIn.value || accountId.value <= 0 || !settings.value.pauseOnLiveRequestSinging) return
    const epoch = syncEpoch
    const seqBefore = singingEventSeq
    const reqAt = Date.now()
    try {
      const res = await getApiLiveRequestGetAll()
      if (disposed || epoch !== syncEpoch || singingEventSeq !== seqBefore || res.code !== 200 || !Array.isArray(res.data)) return
      const singing = res.data.some((item) => item.status === SongRequestStatus.Singing)
      applySingingState(singing, reqAt)
    } catch {
      // 网络瞬断时保持现状
    }
  }

  async function executeAutoResume(seq: number) {
    isResumePending.value = false
    if (disposed || seq !== resumeActionSeq) return
    if (!isActiveAudioHost.value || isLiveRequestBlocking.value) return

    const action = settings.value.liveRequestIdleAction
    if (action === 'none') {
      isPausedByLiveRequest.value = false
      return
    }

    const fadeInMs = settings.value.liveRequestFadeMs
    // 若点播退出时点歌机仍在淡出途中（例如恢复延迟设为 0s），立即取消淡出并恢复目标音量
    if (isFadingOut?.() && isPausedByLiveRequest.value) {
      isPausedByLiveRequest.value = false
      if (cancelFadeOutAndRestore) {
        await cancelFadeOutAndRestore(fadeInMs)
      } else {
        await resumeWithFadeIn(fadeInMs)
      }
      return
    }

    if (isPlayerCurrentlyAudible()) {
      isPausedByLiveRequest.value = false
      return
    }

    const wasPausedByUs = isPausedByLiveRequest.value

    if (wasPausedByUs) {
      isPausedByLiveRequest.value = false
      if (currentMusic.value.src && audioEl.value) {
        await resumeWithFadeIn(fadeInMs)
        return
      }
      if (waitingMusics.value.length > 0 || (settings.value.playMusicWhenFree && originMusics.value.length > 0)) {
        startPlayback({ fadeInMs, silentWhenEmpty: true })
      }
      return
    }

    if (action !== 'resume-or-idle' || userManuallyPaused.value || isPlayerDismissed.value) {
      return
    }

    if (waitingMusics.value.length === 0 && originMusics.value.length === 0 && isLoggedIn.value) {
      await loadLibrary()
      if (
        disposed ||
        seq !== resumeActionSeq ||
        !isActiveAudioHost.value ||
        isLiveRequestBlocking.value ||
        isPlayerCurrentlyAudible() ||
        userManuallyPaused.value ||
        isPlayerDismissed.value
      ) {
        return
      }
    }

    if (waitingMusics.value.length > 0 || originMusics.value.length > 0) {
      startPlayback({ fadeInMs, silentWhenEmpty: true })
    }
  }

  function scheduleAutoResume() {
    clearResumeTimer()
    const action = settings.value.liveRequestIdleAction
    if (action === 'none' || !isActiveAudioHost.value) {
      isPausedByLiveRequest.value = false
      return
    }

    const shouldResumePaused = isPausedByLiveRequest.value
    const shouldStartIdle =
      action === 'resume-or-idle' &&
      !isPlayerCurrentlyAudible() &&
      !userManuallyPaused.value &&
      !isPlayerDismissed.value

    if (!shouldResumePaused && !shouldStartIdle) {
      return
    }

    const delayMs = Math.max(0, settings.value.liveRequestResumeDelaySec) * 1000
    const seq = ++resumeActionSeq
    if (delayMs <= 0) {
      void executeAutoResume(seq)
      return
    }
    isResumePending.value = true
    resumeTimer = setTimeout(() => {
      resumeTimer = null
      void executeAutoResume(seq)
    }, delayMs)
  }

  function handleBlockingEntered() {
    clearResumeTimer()
    if (!isActiveAudioHost.value) return
    if (isPlayerAudibleOrResolving()) {
      isPausedByLiveRequest.value = true
      void fadeOutAndPause(settings.value.liveRequestFadeMs)
    }
  }

  watch(isLiveRequestBlocking, (blocking, prevBlocking) => {
    if (blocking) {
      handleBlockingEntered()
    } else if (prevBlocking) {
      scheduleAutoResume()
    }
  })

  watch(isActiveAudioHost, (active) => {
    if (!active) {
      clearResumeTimer()
      isPausedByLiveRequest.value = false
    } else if (isLiveRequestBlocking.value) {
      handleBlockingEntered()
    }
  })

  watch(
    () => settings.value.liveRequestIdleAction,
    (action) => {
      if (action === 'none') {
        clearResumeTimer()
        isPausedByLiveRequest.value = false
      }
    },
  )

  watch(accountId, () => {
    syncEpoch++
    clearResumeTimer()
    clearRemoteKaraokeExpiryTimer()
    lastKaraokeStateAt = 0
    lastSingingStateAt = 0
    isKaraokePlaying.value = getLocalKaraokePlaying()
    hasSingingRequest.value = getLocalLiveRequestSinging() ?? false
    isPausedByLiveRequest.value = false
  })

  const stopKaraokeStart = onKaraokePlayStarted(() => {
    applyKaraokeState(true, Math.max(Date.now(), lastKaraokeStateAt))
  })
  const stopKaraokeStop = onKaraokePlayStopped(() => {
    applyKaraokeState(false, Math.max(Date.now(), lastKaraokeStateAt))
  })
  const stopSingingWatch = onLiveRequestSingingChanged((singing) => {
    applySingingState(singing, Math.max(Date.now(), lastSingingStateAt))
  })

  const realtimeCleanups: Array<() => void> = []

  if (enableRealtime) {
    const liveRequestTopic = computed(() =>
      shouldSubscribeRealtime.value ? `obs:display:live-request:${accountId.value}` : '',
    )
    const { on } = useRealtimeTopic(liveRequestTopic)
    const bus = getRealtimeBus()

    realtimeCleanups.push(
      on<PlaybackSyncState>('PlaybackState', (payload) => {
        if (!payload || payload.source !== 'karaoke') return
        const active = isKaraokeSnapshotActive(payload, Date.now())
        if (!active && getLocalKaraokePlaying()) return
        applyKaraokeState(active, payload.syncedAtUnixMs || Date.now(), active ? payload : null)
      }),
    )

    realtimeCleanups.push(
      on<{ updatedAt?: number; hasSinging?: boolean }>('Changed', (payload) => {
        if (!settings.value.pauseOnLiveRequestSinging) return
        if (typeof payload?.hasSinging === 'boolean') {
          applySingingState(payload.hasSinging, payload.updatedAt || Date.now())
        } else {
          void syncRemoteSingingState()
        }
      }),
    )

    watch(
      [
        shouldSubscribeRealtime,
        accountId,
        () => settings.value.pauseOnLiveRequestKaraoke,
        () => settings.value.pauseOnLiveRequestSinging,
      ],
      ([active, _id, watchKaraoke, watchSinging]) => {
        if (!active) return
        if (watchKaraoke) void syncRemoteKaraokeState()
        if (watchSinging) void syncRemoteSingingState()
      },
      { immediate: true },
    )

    watch(bus.getReconnectedCount(), () => {
      if (!shouldSubscribeRealtime.value) return
      if (settings.value.pauseOnLiveRequestKaraoke) void syncRemoteKaraokeState()
      if (settings.value.pauseOnLiveRequestSinging) void syncRemoteSingingState()
    })
  }

  function markDeferredByLiveRequest() {
    if (isActiveAudioHost.value && isLiveRequestBlocking.value) {
      isPausedByLiveRequest.value = true
    }
  }

  function markManualPause() {
    clearResumeTimer()
    isPausedByLiveRequest.value = false
    userManuallyPaused.value = true
  }

  function markManualPlay() {
    clearResumeTimer()
    isPausedByLiveRequest.value = false
    userManuallyPaused.value = false
  }

  function dispose() {
    disposed = true
    syncEpoch++
    clearResumeTimer()
    clearRemoteKaraokeExpiryTimer()
    stopKaraokeStart()
    stopKaraokeStop()
    stopSingingWatch()
    for (const fn of realtimeCleanups) {
      fn()
    }
    realtimeCleanups.length = 0
  }

  return {
    isKaraokePlaying,
    hasSingingRequest,
    isLiveRequestBlocking,
    isPausedByLiveRequest,
    isResumePending,
    userManuallyPaused,
    markDeferredByLiveRequest,
    markManualPause,
    markManualPlay,
    dispose,
  }
}
