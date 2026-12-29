import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, watch } from 'vue'

import { AddBiliBlackList, SaveSetting, useAccount } from '@/api/account'
import { type DanmakuUserInfo, type ResponseSongModel, type SettingMusicRequest } from '@/api/generated/model'
import { getApiMusicRequestGet } from '@/api/generated/music-request/music-request'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { useOBSNotification } from '@/domains/danmaku/useOBSNotification'
import { onOtherMusicRequestPlayStarted } from '@/domains/music/audioCoordinator'
import { fetchUnifiedSyncedLyric, type SyncedLyricLine } from '@/domains/music/lyric'
import {
  desktopCapabilities,
  desktopInvokeInternal,
  desktopMusicHostStatus,
  isDesktopBridgeAvailable,
  refreshDesktopMusicHostStatus,
} from '@/shared/rpc/desktopBridge'
import { usePersistedStorage } from '@/shared/storage/persist'
import { GuidUtils, message, showUndoToast } from '@/shared/utils'
import { formatUserError, getUserErrorMessage } from '@/shared/utils/userError'

import { createMusicRequestCommands } from './musicRequestCommands'
import { type Music } from './musicRequestHelpers'
import { createMusicRequestLiveSync } from './musicRequestLiveSync'
import { createMusicRequestObsSync } from './musicRequestObsSync'
import { createMusicRequestPlayback } from './musicRequestPlayback'
export type { Music } from './musicRequestHelpers'

export interface WaitMusicInfo {
  from: DanmakuUserInfo
  music: ResponseSongModel
  requestId?: string
  isPinned?: boolean
  orderSeq?: number
}

/** 点歌历史记录项 (前端本地记录, 因后端不保存点歌机历史) */
export interface MusicHistoryEntry {
  from: DanmakuUserInfo
  music: ResponseSongModel
  /** played: 已播放 / cancelled: 已取消 */
  status: 'played' | 'cancelled'
  time: number
}

export type MusicSearchPlatform = 'netease' | 'kugou' | 'bilibili' | 'fivesing'
export type MusicRequestHostContext = 'client' | 'manage' | 'none'
export type MusicLiveRequestIdleAction = 'none' | 'resume-only' | 'resume-or-idle'

export function normalizeMusicSearchPlatform(
  raw?: string | null,
  fallback: MusicSearchPlatform = 'netease',
): MusicSearchPlatform {
  const val = raw?.trim().toLowerCase()
  if (val === 'netease' || val === 'kugou' || val === 'bilibili' || val === 'fivesing') {
    return val
  }
  return fallback
}

export function normalizeLiveRequestIdleAction(
  raw?: string | null,
  fallback: MusicLiveRequestIdleAction = 'none',
): MusicLiveRequestIdleAction {
  const val = raw?.trim().toLowerCase()
  if (val === 'none' || val === 'resume-only' || val === 'resume-or-idle') {
    return val
  }
  return fallback
}

export type MusicRequestSettings = Omit<
  SettingMusicRequest,
  | 'platform'
  | 'repeat'
  | 'obsTitle'
  | 'pauseOnLiveRequestKaraoke'
  | 'pauseOnLiveRequestSinging'
  | 'liveRequestIdleAction'
  | 'liveRequestResumeDelaySec'
  | 'liveRequestFadeMs'
> & {
  repeat: 'repeat-one' | 'repeat-all' | 'no-repeat'
  platform: MusicSearchPlatform
  obsTitle: string
  listMaxHeight: string
  deviceId?: string
  pauseOnLiveRequestKaraoke: boolean
  pauseOnLiveRequestSinging: boolean
  liveRequestIdleAction: MusicLiveRequestIdleAction
  liveRequestResumeDelaySec: number
  liveRequestFadeMs: number
}

export function createDefaultMusicRequestSettings(): MusicRequestSettings {
  return {
    enabled: false,
    playMusicWhenFree: true,
    repeat: 'repeat-all',
    listMaxHeight: '300',
    shuffle: true,
    volume: 0.5,
    orderPrefix: '点歌',
    orderCooldown: 600,
    orderMusicFirst: true,
    platform: 'netease',
    autoFallbackPlatform: true,
    obsTitle: '点歌机',
    hideWhenEmpty: false,
    obsMaxDisplayCount: 0,
    showIdlePlaybackInObs: false,
    maxWaitingSize: 0,
    maxSongsPerUser: 0,
    preventDuplicateInQueue: true,
    onlyAllowLibrary: false,
    requireFansMedal: false,
    minFansMedalLevel: 0,
    guardIgnoreCooldown: false,
    guardAutoPin: false,
    allowSkipCommand: false,
    skipPrefix: '切歌',
    allowCancelCommand: true,
    cancelPrefix: '取消点歌',
    blacklist: [],
    pauseOnLiveRequestKaraoke: true,
    pauseOnLiveRequestSinging: false,
    liveRequestIdleAction: 'none',
    liveRequestResumeDelaySec: 4,
    liveRequestFadeMs: 400,
  }
}

export function createEmptyMusic(): Music {
  return {
    id: -1,
    title: '',
    artist: '',
    src: '',
    pic: '',
    lrc: '',
  }
}

export const useMusicRequestProvider = defineStore('MusicRequest', () => {
  const accountInfo = useAccount()
  const obsNotification = useOBSNotification()
  const danmakuClient = useDanmakuClient()

  const waitingMusics = usePersistedStorage<WaitMusicInfo[]>('Setting.MusicRequest.Waiting', [])
  const history = usePersistedStorage<MusicHistoryEntry[]>('Setting.MusicRequest.History', [])
  const cooldownMap = usePersistedStorage<Record<string, number>>('vtsuru:setting:music-request:cooldown-map', {})
  const cooldownNames = usePersistedStorage<Record<string, string>>('vtsuru:setting:music-request:cooldown-names', {})
  const settings = usePersistedStorage<MusicRequestSettings>(
    'Setting.MusicRequest',
    createDefaultMusicRequestSettings(),
  )

  const originMusics = ref<ResponseSongModel[]>([])
  const isLoadingLibrary = ref(false)
  const currentMusic = ref<Music>(createEmptyMusic())
  const currentOriginMusic = ref<WaitMusicInfo>()
  const currentLibrarySong = ref<ResponseSongModel>()
  const isPlayingOrderMusic = ref(false)

  // 原生音频播放态（由 ManageMusicPlayer 或其他播放器宿主绑定）
  const audioEl = ref<HTMLAudioElement | null>(null)
  const isPlaying = ref(false)
  const isBuffering = ref(false)
  const currentTime = ref(0)
  const duration = ref(0)
  const isDanmakuListening = ref(false)
  const isPlayerDismissed = usePersistedStorage('Settings.MusicPlayer.Dismissed', false)
  const hostContext = ref<MusicRequestHostContext>('none')
  // 桌面客户端本机启用开关：默认关闭，避免存量主播升级后在不知情的情况下由客户端后台出声
  const clientHostEnabled = usePersistedStorage('vtsuru:client:music-request:host-enabled', false)

  const desktopClientMusicStatus = computed(() => (hostContext.value === 'manage' ? desktopMusicHostStatus.value : null))
  const delegatedToClient = computed(() => {
    if (hostContext.value !== 'manage') return false
    const status = desktopMusicHostStatus.value
    const selfAccountId = accountInfo.value?.id
    if (!status?.enabled || !status.accountId || !selfAccountId) return false
    return status.accountId === selfAccountId
  })
  const canListenDanmaku = computed(() => {
    if (hostContext.value === 'client') return clientHostEnabled.value
    if (hostContext.value === 'manage') return !delegatedToClient.value
    return true
  })
  const isActiveAudioHost = computed(() => {
    if (hostContext.value === 'client') return clientHostEnabled.value
    if (hostContext.value === 'manage') return !delegatedToClient.value
    return false
  })

  // 当前播放曲目的同步歌词状态（管理页与底部播放器共享，避免重复检索）
  const lyricLines = ref<SyncedLyricLine[]>([])
  const lyricSource = ref<string | null>(null)
  const isLoadingLyrics = ref(false)
  const lyricOffsetMs = ref(0)
  let lyricLoadSeq = 0

  const activeLyricIndex = computed(() => {
    const lines = lyricLines.value
    if (lines.length === 0) return -1
    const effectiveMs = Math.max(0, currentTime.value * 1000 + lyricOffsetMs.value)
    let idx = 0
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeMs <= effectiveMs) idx = i
      else break
    }
    return idx
  })

  const currentLyricLine = computed<SyncedLyricLine | null>(() => {
    const idx = activeLyricIndex.value
    if (idx < 0) return null
    return lyricLines.value[idx] ?? null
  })

  const currentLyricText = computed(() => currentLyricLine.value?.text ?? '')
  const hasRomajiLyrics = computed(() => lyricLines.value.some((line) => Boolean(line.romaji)))
  const hasTranslationLyrics = computed(() => lyricLines.value.some((line) => Boolean(line.translation)))

  const searchInFlightCount = ref(0)
  const isSearchingSong = computed(() => searchInFlightCount.value > 0)
  const accountId = computed(() => accountInfo.value?.id ?? 0)
  const isDemoMode = computed(() => Boolean((accountInfo.value as { isDemo?: boolean } | undefined)?.isDemo))
  const isLoggedIn = computed(() => accountId.value > 0)
  const canSyncToServer = computed(() => isLoggedIn.value && !isDemoMode.value)

  let playerSaveTimer: ReturnType<typeof setTimeout> | null = null
  let waitRequestSeq = 0

  function ensureWaitRequestId(info: WaitMusicInfo): WaitMusicInfo {
    if (!info.requestId) {
      info.requestId = `req-${Date.now()}-${++waitRequestSeq}`
    }
    return info
  }

  function nextWaitingOrderSeq(list: readonly WaitMusicInfo[] = waitingMusics.value): number {
    let maxSeq = -1
    for (const item of list) {
      if (typeof item.orderSeq === 'number' && Number.isFinite(item.orderSeq) && item.orderSeq > maxSeq) {
        maxSeq = item.orderSeq
      }
    }
    return maxSeq + 1
  }

  function ensureWaitingOrderSeq(list: WaitMusicInfo[]) {
    let seq = nextWaitingOrderSeq(list)
    for (const item of list) {
      if (typeof item.orderSeq !== 'number' || !Number.isFinite(item.orderSeq)) {
        item.orderSeq = seq++
      }
    }
  }

  function findWaitingIndex(info: WaitMusicInfo): number {
    const refIdx = waitingMusics.value.indexOf(info)
    if (refIdx > -1) return refIdx
    if (info.requestId) {
      const idIdx = waitingMusics.value.findIndex((w) => w.requestId === info.requestId)
      if (idIdx > -1) return idIdx
    }
    return waitingMusics.value.findIndex((w) => w.music.id === info.music.id && w.from?.name === info.from?.name)
  }

  function normalizeSettings(
    raw?: Partial<SettingMusicRequest> | Partial<MusicRequestSettings> | null,
  ): MusicRequestSettings {
    const base = createDefaultMusicRequestSettings()
    const current = settings.value
    return {
      ...base,
      listMaxHeight: current.listMaxHeight ?? base.listMaxHeight,
      deviceId: current.deviceId,
      ...raw,
      enabled: raw?.enabled ?? current.enabled ?? base.enabled,
      autoFallbackPlatform: raw?.autoFallbackPlatform ?? current.autoFallbackPlatform ?? base.autoFallbackPlatform,
      obsTitle: (raw?.obsTitle ?? current.obsTitle ?? base.obsTitle) || '点歌机',
      hideWhenEmpty: raw?.hideWhenEmpty ?? current.hideWhenEmpty ?? base.hideWhenEmpty,
      obsMaxDisplayCount: Math.max(0, raw?.obsMaxDisplayCount ?? current.obsMaxDisplayCount ?? base.obsMaxDisplayCount),
      showIdlePlaybackInObs: raw?.showIdlePlaybackInObs ?? current.showIdlePlaybackInObs ?? base.showIdlePlaybackInObs,
      maxWaitingSize: Math.max(0, raw?.maxWaitingSize ?? current.maxWaitingSize ?? base.maxWaitingSize),
      maxSongsPerUser: Math.max(0, raw?.maxSongsPerUser ?? current.maxSongsPerUser ?? base.maxSongsPerUser),
      preventDuplicateInQueue:
        raw?.preventDuplicateInQueue ?? current.preventDuplicateInQueue ?? base.preventDuplicateInQueue,
      onlyAllowLibrary: raw?.onlyAllowLibrary ?? current.onlyAllowLibrary ?? base.onlyAllowLibrary,
      requireFansMedal: raw?.requireFansMedal ?? current.requireFansMedal ?? base.requireFansMedal,
      minFansMedalLevel: Math.max(0, raw?.minFansMedalLevel ?? current.minFansMedalLevel ?? base.minFansMedalLevel),
      guardIgnoreCooldown: raw?.guardIgnoreCooldown ?? current.guardIgnoreCooldown ?? base.guardIgnoreCooldown,
      guardAutoPin: raw?.guardAutoPin ?? current.guardAutoPin ?? base.guardAutoPin,
      allowSkipCommand: raw?.allowSkipCommand ?? current.allowSkipCommand ?? base.allowSkipCommand,
      skipPrefix: (raw?.skipPrefix ?? current.skipPrefix ?? base.skipPrefix) || '切歌',
      allowCancelCommand: raw?.allowCancelCommand ?? current.allowCancelCommand ?? base.allowCancelCommand,
      cancelPrefix: (raw?.cancelPrefix ?? current.cancelPrefix ?? base.cancelPrefix) || '取消点歌',
      repeat: (raw?.repeat as MusicRequestSettings['repeat']) || current.repeat || base.repeat,
      platform: normalizeMusicSearchPlatform(raw?.platform, normalizeMusicSearchPlatform(current.platform, 'netease')),
      volume: Math.min(1, Math.max(0, Number(raw?.volume ?? current.volume ?? base.volume))),
      blacklist: [...(raw?.blacklist ?? current.blacklist ?? [])],
      pauseOnLiveRequestKaraoke:
        raw?.pauseOnLiveRequestKaraoke ?? current.pauseOnLiveRequestKaraoke ?? base.pauseOnLiveRequestKaraoke,
      pauseOnLiveRequestSinging:
        raw?.pauseOnLiveRequestSinging ?? current.pauseOnLiveRequestSinging ?? base.pauseOnLiveRequestSinging,
      liveRequestIdleAction: normalizeLiveRequestIdleAction(
        raw?.liveRequestIdleAction,
        normalizeLiveRequestIdleAction(current.liveRequestIdleAction, base.liveRequestIdleAction),
      ),
      liveRequestResumeDelaySec: Math.min(
        60,
        Math.max(0, Math.round(Number(raw?.liveRequestResumeDelaySec ?? current.liveRequestResumeDelaySec ?? base.liveRequestResumeDelaySec))),
      ),
      liveRequestFadeMs: Math.min(
        3000,
        Math.max(0, Math.round(Number(raw?.liveRequestFadeMs ?? current.liveRequestFadeMs ?? base.liveRequestFadeMs))),
      ),
    }
  }

  function hydrateSettingsFromAccount() {
    const remote = accountInfo.value?.settings?.musicRequest
    if (remote) {
      settings.value = normalizeSettings(remote)
    }
  }

  watch(
    () => accountInfo.value?.id,
    (id) => {
      if (id && id > 0) {
        hydrateSettingsFromAccount()
      }
    },
    { immediate: true },
  )

  function buildSettingPayload(merged: MusicRequestSettings): SettingMusicRequest {
    return {
      enabled: merged.enabled,
      orderPrefix: merged.orderPrefix,
      platform: merged.platform,
      autoFallbackPlatform: merged.autoFallbackPlatform,
      orderCooldown: merged.orderCooldown ?? 0,
      orderMusicFirst: merged.orderMusicFirst,
      playMusicWhenFree: merged.playMusicWhenFree,
      repeat: merged.repeat,
      shuffle: merged.shuffle,
      volume: merged.volume,
      blacklist: [...merged.blacklist],
      obsTitle: merged.obsTitle,
      hideWhenEmpty: merged.hideWhenEmpty,
      obsMaxDisplayCount: merged.obsMaxDisplayCount,
      showIdlePlaybackInObs: merged.showIdlePlaybackInObs,
      maxWaitingSize: merged.maxWaitingSize ?? 0,
      maxSongsPerUser: merged.maxSongsPerUser ?? 0,
      preventDuplicateInQueue: merged.preventDuplicateInQueue ?? true,
      onlyAllowLibrary: merged.onlyAllowLibrary,
      requireFansMedal: merged.requireFansMedal,
      minFansMedalLevel: merged.minFansMedalLevel,
      guardIgnoreCooldown: merged.guardIgnoreCooldown,
      guardAutoPin: merged.guardAutoPin,
      allowSkipCommand: merged.allowSkipCommand,
      skipPrefix: merged.skipPrefix,
      allowCancelCommand: merged.allowCancelCommand,
      cancelPrefix: merged.cancelPrefix,
      pauseOnLiveRequestKaraoke: merged.pauseOnLiveRequestKaraoke,
      pauseOnLiveRequestSinging: merged.pauseOnLiveRequestSinging,
      liveRequestIdleAction: merged.liveRequestIdleAction,
      liveRequestResumeDelaySec: merged.liveRequestResumeDelaySec,
      liveRequestFadeMs: merged.liveRequestFadeMs,
    }
  }

  async function saveSettings(next?: Partial<MusicRequestSettings>, options?: { silent?: boolean }): Promise<boolean> {
    const prevSettings = normalizeSettings(settings.value)
    const merged = normalizeSettings(next ? { ...settings.value, ...next } : settings.value)
    settings.value = merged

    if (!isLoggedIn.value) {
      if (!options?.silent) message.success('点歌机设置已保存在本地')
      return true
    }

    try {
      const payload = buildSettingPayload(merged)
      await SaveSetting('MusicRequest', payload)
      if (
        hostContext.value === 'manage' &&
        isDesktopBridgeAvailable.value &&
        desktopCapabilities.value?.internalActions.includes('music.settings.sync')
      ) {
        void desktopInvokeInternal('music.settings.sync', {
          accountId: accountInfo.value?.id,
          settings: payload,
        }).catch(() => {
          // 客户端未就绪或旧版不支持实时同步时静默忽略
        })
      }
      scheduleSnapshotSync()
      if (prevSettings.showIdlePlaybackInObs !== merged.showIdlePlaybackInObs) {
        syncMusicPlaybackState(true, !merged.showIdlePlaybackInObs && !currentOriginMusic.value)
      }
      if (!options?.silent) message.success('点歌机设置已保存并同步到云端')
      return true
    } catch (err) {
      settings.value = prevSettings
      if (!options?.silent) {
        message.error(formatUserError('保存设置失败', err))
      }
      return false
    }
  }

  /** 底部播放器高频参数（音量/循环/随机）防抖静默同步云端 */
  function schedulePlayerSettingsSave() {
    if (!canSyncToServer.value) return
    if (playerSaveTimer) clearTimeout(playerSaveTimer)
    playerSaveTimer = setTimeout(() => {
      playerSaveTimer = null
      void saveSettings(undefined, { silent: true })
    }, 800)
  }

  function updatePlaybackPreference(patch: Partial<Pick<MusicRequestSettings, 'volume' | 'shuffle' | 'repeat'>>) {
    if (patch.volume !== undefined) {
      const clamped = Math.min(1, Math.max(0, patch.volume))
      cancelActiveFade({ restoreTargetVolume: false, finishPendingPause: true })
      settings.value.volume = clamped
      if (audioEl.value) {
        audioEl.value.volume = clamped
      }
    }
    if (patch.shuffle !== undefined) {
      settings.value.shuffle = patch.shuffle
    }
    if (patch.repeat !== undefined) {
      settings.value.repeat = patch.repeat
    }
    schedulePlayerSettingsSave()
  }

  const { syncMusicPlaybackState, scheduleSnapshotSync, disposeSync } = createMusicRequestObsSync({
    accountId,
    isLoggedIn: canSyncToServer,
    waitingMusics,
    settings,
    currentOriginMusic,
    currentLibrarySong,
    currentMusic,
    currentTime,
    duration,
    isPlaying,
    lyricOffsetMs,
  })

  function adjustLyricOffset(deltaMs: number) {
    lyricOffsetMs.value = Math.max(-15000, Math.min(15000, lyricOffsetMs.value + deltaMs))
    syncMusicPlaybackState(true)
  }

  function resetLyricOffset() {
    if (lyricOffsetMs.value === 0) return
    lyricOffsetMs.value = 0
    syncMusicPlaybackState(true)
  }

  watch(
    [
      () => currentMusic.value.from,
      () => currentMusic.value.sourceId,
      () => currentMusic.value.id,
      () => currentMusic.value.title,
      () => currentMusic.value.artist,
    ],
    async ([from, sourceId, id, title, artist]) => {
      const seq = ++lyricLoadSeq
      if (!title) {
        lyricLines.value = []
        lyricSource.value = null
        isLoadingLyrics.value = false
        return
      }
      isLoadingLyrics.value = true
      lyricLines.value = []
      lyricSource.value = null
      try {
        const res = await fetchUnifiedSyncedLyric({
          platform: from,
          sourceId: sourceId ?? null,
          id,
          name: title,
          artist,
          durationMs: currentMusic.value.durationMs ?? null,
        })
        if (seq === lyricLoadSeq) {
          lyricLines.value = res.lines
          lyricSource.value = res.source ?? null
        }
      } finally {
        if (seq === lyricLoadSeq) {
          isLoadingLyrics.value = false
        }
      }
    },
    { immediate: true },
  )

  let isLiveRequestBlockedCheck: () => boolean = () => false
  let notifyDeferredByLiveRequest: () => void = () => {}

  const {
    attachAudioElement,
    cancelActiveFade,
    isFadingOut,
    hasActiveOrPendingPlayback,
    playMusic,
    playLibrarySong: rawPlayLibrarySong,
    startPlayback: rawStartPlayback,
    pauseMusic: rawPauseMusic,
    fadeOutAndPause,
    cancelFadeOutAndRestore,
    resumeWithFadeIn,
    stopLocalPlayback,
    closePlayer: rawClosePlayer,
    togglePlay: rawTogglePlay,
    seekTo,
    playPrevious,
    onMusicEnd,
    onMusicError,
    onMusicPlay,
    onMusicPause,
    onTimeUpdate,
    playWaitingMusic,
    setSinkId,
    nextMusic,
    setPendingHistoryTrack,
  } = createMusicRequestPlayback({
    waitingMusics,
    settings,
    originMusics,
    currentMusic,
    currentOriginMusic,
    currentLibrarySong,
    isPlayingOrderMusic,
    audioEl,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    isPlayerDismissed,
    syncMusicPlaybackState,
    pushHistory,
    createEmptyMusic,
    lyricOffsetMs,
    shouldDeferAutoPlay: () => isLiveRequestBlockedCheck(),
    onDeferredByLiveRequest: () => notifyDeferredByLiveRequest(),
  })

  const liveSync = createMusicRequestLiveSync({
    accountId,
    isLoggedIn: canSyncToServer,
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
    startPlayback: rawStartPlayback,
  })
  isLiveRequestBlockedCheck = () => liveSync.isLiveRequestBlocking.value
  notifyDeferredByLiveRequest = () => liveSync.markDeferredByLiveRequest()

  const stopOtherTabMusicWatch = onOtherMusicRequestPlayStarted(() => {
    if (isPlaying.value || (audioEl.value && !audioEl.value.paused)) {
      rawPauseMusic()
    }
  })

  function playLibrarySong(music: ResponseSongModel, options?: { fadeInMs?: number }) {
    liveSync.markManualPlay()
    rawPlayLibrarySong(music, { ...options, bypassLiveRequestBlock: true })
  }

  function startPlayback(options?: { fadeInMs?: number; silentWhenEmpty?: boolean }) {
    liveSync.markManualPlay()
    rawStartPlayback({ ...options, bypassLiveRequestBlock: true })
  }

  function pauseMusic() {
    liveSync.markManualPause()
    rawPauseMusic()
  }

  function closePlayer() {
    liveSync.markManualPause()
    rawClosePlayer()
  }

  function togglePlay() {
    if (audioEl.value && !audioEl.value.paused) {
      liveSync.markManualPause()
    } else {
      liveSync.markManualPlay()
    }
    rawTogglePlay()
  }

  const { clearCooldown, clearAllCooldowns, searchOnlineCandidates, searchOnlineSong, handleDanmaku } =
    createMusicRequestCommands({
      accountInfo,
      obsNotification,
      waitingMusics,
      cooldownMap,
      cooldownNames,
      settings,
      originMusics,
      currentOriginMusic,
      isPlayingOrderMusic,
      searchInFlightCount,
      isLoggedIn,
      canListenDanmaku,
      beforeConsumeDanmaku: async () => {
        if (hostContext.value === 'manage' && !isDesktopBridgeAvailable.value) {
          await refreshDesktopMusicHostStatus(false)
        }
      },
      pushHistory,
      nextMusic: () => nextMusic({ allowAutoDefer: true }),
      addWaitingMusic,
    })

  function setHostContext(ctx: MusicRequestHostContext) {
    hostContext.value = ctx
    if (!canListenDanmaku.value) {
      stopDanmakuListener()
    }
  }

  function applyRemoteSyncedSettings(remote: Partial<SettingMusicRequest>) {
    settings.value = normalizeSettings(remote)
  }

  function setClientHostEnabled(enabled: boolean) {
    clientHostEnabled.value = enabled
    if (!enabled) {
      stopDanmakuListener()
      const hasLocalTrack =
        isPlaying.value ||
        Boolean(currentMusic.value.src) ||
        Boolean(currentOriginMusic.value) ||
        Boolean(currentLibrarySong.value)
      if (hasLocalTrack) {
        closePlayer()
      } else {
        stopLocalPlayback()
      }
      return
    }
    if (isLoggedIn.value) {
      startDanmakuListener()
      if (originMusics.value.length === 0) {
        void loadLibrary()
      }
    }
  }

  function startDanmakuListener() {
    if (!canListenDanmaku.value) {
      stopDanmakuListener()
      return
    }
    if (isDanmakuListening.value) return
    danmakuClient.onEvent('danmaku', handleDanmaku)
    isDanmakuListening.value = true
  }

  function stopDanmakuListener() {
    if (!isDanmakuListening.value) return
    danmakuClient.offEvent('danmaku', handleDanmaku)
    isDanmakuListening.value = false
  }

  watch(delegatedToClient, (delegated) => {
    if (delegated) {
      stopDanmakuListener()
      const wasAudible = isPlaying.value || Boolean(audioEl.value && !audioEl.value.paused)
      stopLocalPlayback()
      if (wasAudible) {
        message.info('桌面客户端已接管点歌机，网页端已自动暂停播放')
      }
      return
    }
    if (hostContext.value === 'manage' && isLoggedIn.value) {
      startDanmakuListener()
    }
  })

  onScopeDispose(() => {
    liveSync.dispose()
    stopOtherTabMusicWatch()
    if (playerSaveTimer) {
      clearTimeout(playerSaveTimer)
      playerSaveTimer = null
    }
    disposeSync()
    stopDanmakuListener()
  })

  watch(
    [waitingMusics, currentOriginMusic, currentLibrarySong],
    () => {
      scheduleSnapshotSync()
    },
    { deep: true },
  )

  async function loadLibrary(): Promise<ResponseSongModel[]> {
    if (!isLoggedIn.value) return originMusics.value
    isLoadingLibrary.value = true
    try {
      const res = await getApiMusicRequestGet()
      if (res.code === 200 && res.data) {
        originMusics.value = res.data
        return res.data
      }
    } catch (err) {
      console.error('[MUSIC-REQUEST] 获取曲库失败', err)
    } finally {
      isLoadingLibrary.value = false
    }
    return originMusics.value
  }

  /** 记录一条点歌历史 (本地保留最多 200 条) */
  function pushHistory(info: WaitMusicInfo, status: MusicHistoryEntry['status']) {
    history.value.unshift({
      from: info.from,
      music: info.music,
      status,
      time: Date.now(),
    })
    if (history.value.length > 200) {
      history.value.splice(200)
    }
  }

  function playWaitingItemNow(info: WaitMusicInfo) {
    liveSync.markManualPlay()
    const index = findWaitingIndex(info)
    if (index > -1) {
      waitingMusics.value.splice(index, 1)
    }
    const target = ensureWaitRequestId(info)
    currentLibrarySong.value = undefined
    currentOriginMusic.value = target
    isPlayingOrderMusic.value = true
    setPendingHistoryTrack(target)
    playMusic(target.music, { bypassLiveRequestBlock: true })
    message.success(`正在切播 [${target.from?.name || '观众'}] 点的 ${target.music.name}`)
  }

  /** 从等待队列取消一首 (并记入历史) */
  function cancelWaiting(info: WaitMusicInfo) {
    const index = findWaitingIndex(info)
    if (index > -1) {
      waitingMusics.value.splice(index, 1)
    }
    pushHistory(info, 'cancelled')
  }

  function canMoveWaiting(index: number, direction: 'up' | 'down'): boolean {
    const targetIdx = direction === 'up' ? index - 1 : index + 1
    if (index < 0 || index >= waitingMusics.value.length || targetIdx < 0 || targetIdx >= waitingMusics.value.length) {
      return false
    }
    return Boolean(waitingMusics.value[index].isPinned) === Boolean(waitingMusics.value[targetIdx].isPinned)
  }

  function moveWaiting(index: number, direction: 'up' | 'down') {
    if (!canMoveWaiting(index, direction)) return
    const targetIdx = direction === 'up' ? index - 1 : index + 1
    const next = waitingMusics.value.map((w) => ({ ...w }))
    ensureWaitingOrderSeq(next)
    const [moved] = next.splice(index, 1)
    next.splice(targetIdx, 0, moved)
    if (!moved.isPinned) {
      const prevIdx = direction === 'up' ? targetIdx + 1 : targetIdx - 1
      const swapped = next[prevIdx]
      const movedSeq = moved.orderSeq
      moved.orderSeq = swapped.orderSeq
      swapped.orderSeq = movedSeq
    }
    waitingMusics.value = next
  }

  /** 支持拖拽调整待播顺序（若跨过置顶分组则保持目标分组属性） */
  function reorderWaiting(fromIndex: number, toIndex: number) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= waitingMusics.value.length ||
      toIndex >= waitingMusics.value.length
    ) {
      return
    }
    const next = waitingMusics.value.map((w) => ({ ...w }))
    const targetPinned = Boolean(next[toIndex].isPinned)
    const [moved] = next.splice(fromIndex, 1)
    moved.isPinned = targetPinned
    next.splice(toIndex, 0, moved)
    next.forEach((item, idx) => {
      item.orderSeq = idx
    })
    waitingMusics.value = next
  }

  function pinWaiting(index: number, pinned?: boolean) {
    if (index < 0 || index >= waitingMusics.value.length) return
    const next = waitingMusics.value.map((w) => ({ ...w }))
    ensureWaitingOrderSeq(next)
    const target = next[index]
    const nextPinned = pinned ?? !target.isPinned
    if (nextPinned === Boolean(target.isPinned)) return

    if (nextPinned) {
      next.splice(index, 1)
      target.isPinned = true
      next.unshift(target)
      waitingMusics.value = next
      message.success(`已将「${target.music.name}」置顶至下一首播放`)
      return
    }

    target.isPinned = false
    const pinnedItems = next.filter((w) => Boolean(w.isPinned))
    const unpinnedItems = next.filter((w) => !w.isPinned).toSorted((a, b) => (a.orderSeq ?? 0) - (b.orderSeq ?? 0))
    waitingMusics.value = [...pinnedItems, ...unpinnedItems]
    message.success(`已取消置顶「${target.music.name}」`)
  }

  function clearWaitingWithUndo() {
    if (waitingMusics.value.length === 0) return
    const snapshot = [...waitingMusics.value]
    waitingMusics.value = []
    showUndoToast(`已清空 ${snapshot.length} 首待播点歌`, () => {
      waitingMusics.value = [...snapshot, ...waitingMusics.value]
    })
  }

  /** 将歌曲名加入拦截黑名单并取消当前待播 */
  async function blockSongKeyword(info: WaitMusicInfo) {
    const keyword = info.music.name?.trim()
    if (!keyword) return
    const existingBlacklist = settings.value.blacklist ?? []
    if (!existingBlacklist.includes(keyword)) {
      const ok = await saveSettings({ blacklist: [...existingBlacklist, keyword] }, { silent: true })
      if (!ok) return
    }
    cancelWaiting(info)
    message.success(`已屏蔽歌曲关键词「${keyword}」并移出待播`)
  }

  /** 一键拉黑当前正在播放的歌曲名并切下一首 */
  async function blockCurrentSongAndSkip() {
    const songName = currentOriginMusic.value?.music?.name?.trim() || currentMusic.value.title?.trim()
    if (!songName) return
    const existingBlacklist = settings.value.blacklist ?? []
    if (!existingBlacklist.includes(songName)) {
      await saveSettings({ blacklist: [...existingBlacklist, songName] }, { silent: true })
    }
    message.success(`已将「${songName}」加入黑名单并切歌`)
    nextMusic()
  }

  /** 将点歌观众加入B站黑名单并取消当前待播 */
  async function blockUser(info: WaitMusicInfo) {
    if (!isLoggedIn.value || (!info.from?.uid && !info.from?.oid)) {
      message.warning(`观众「${info.from?.name || '未知'}」缺少可识别的账号信息，请改用屏蔽歌名关键词`)
      return
    }
    try {
      const ouid = GuidUtils.toOuid(info.from.uid, info.from.oid)
      const res = await AddBiliBlackList(ouid, info.from.name)
      if (res.code === 200) {
        cancelWaiting(info)
        message.success(`已将观众「${info.from.name}」加入B站黑名单`)
      } else {
        message.error(getUserErrorMessage(res.message, '拉黑失败'))
      }
    } catch (err) {
      message.error(formatUserError('拉黑失败', err))
    }
  }

  function requeueFromHistory(entry: MusicHistoryEntry) {
    addWaitingMusic(
      {
        from: entry.from,
        music: entry.music,
      },
      { queueOnly: true },
    )
  }

  function clearHistory() {
    history.value = []
  }

  function addWaitingMusic(info: WaitMusicInfo, options?: { queueOnly?: boolean; pin?: boolean }) {
    const target = ensureWaitRequestId(info)
    const isIdle = audioEl.value ? audioEl.value.paused : !isPlaying.value
    const blockedByLiveRequest = liveSync.isLiveRequestBlocking.value
    const shouldStartNow =
      !blockedByLiveRequest &&
      !options?.queueOnly &&
      !isPlayingOrderMusic.value &&
      (settings.value.orderMusicFirst || isIdle)
    const requesterName = target.from?.name || '观众'
    if (shouldStartNow) {
      currentOriginMusic.value = target
      isPlayingOrderMusic.value = true
      setPendingHistoryTrack(target)
      playMusic(target.music)
      message.success(`正在播放 [${requesterName}] 点的 ${target.music.name}`)
      return
    }

    ensureWaitingOrderSeq(waitingMusics.value)
    const shouldPin = Boolean(options?.pin)
    target.isPinned = shouldPin
    target.orderSeq = nextWaitingOrderSeq()
    if (shouldPin) {
      const insertAt = waitingMusics.value.findIndex((w) => !w.isPinned)
      if (insertAt === -1) {
        waitingMusics.value.push(target)
      } else {
        waitingMusics.value.splice(insertAt, 0, target)
      }
    } else {
      waitingMusics.value.push(target)
    }
    message.success(
      options?.queueOnly
        ? `已加入待播: ${target.music.name}`
        : blockedByLiveRequest
          ? `[${requesterName}] 点了一首 ${target.music.name}（点播占用中，已加入待播）`
          : `[${requesterName}] 点了一首 ${target.music.name}`,
    )
  }

  return {
    waitingMusics,
    history,
    cooldownMap,
    cooldownNames,
    originMusics,
    isLoadingLibrary,
    currentMusic,
    currentOriginMusic,
    currentLibrarySong,
    isPlayingOrderMusic,
    isSearchingSong,
    isDanmakuListening,
    hostContext,
    clientHostEnabled,
    delegatedToClient,
    desktopClientMusicStatus,
    canListenDanmaku,
    settings,

    // 同步歌词状态
    lyricLines,
    lyricSource,
    isLoadingLyrics,
    lyricOffsetMs,
    activeLyricIndex,
    currentLyricLine,
    currentLyricText,
    hasRomajiLyrics,
    hasTranslationLyrics,
    adjustLyricOffset,
    resetLyricOffset,

    // 原生音频状态与控制
    audioEl,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    isPlayerDismissed,
    isLiveRequestBlocking: liveSync.isLiveRequestBlocking,
    isPausedByLiveRequest: liveSync.isPausedByLiveRequest,
    isResumePending: liveSync.isResumePending,
    attachAudioElement,
    updatePlaybackPreference,
    setHostContext,
    setClientHostEnabled,
    startDanmakuListener,
    stopDanmakuListener,

    loadLibrary,
    saveSettings,
    applyRemoteSyncedSettings,
    setSinkId,
    playWaitingMusic,
    playWaitingItemNow,
    playMusic,
    playLibrarySong,
    startPlayback,
    closePlayer,
    togglePlay,
    seekTo,
    playPrevious,
    addWaitingMusic,
    cancelWaiting,
    canMoveWaiting,
    moveWaiting,
    reorderWaiting,
    pinWaiting,
    clearWaitingWithUndo,
    blockSongKeyword,
    blockCurrentSongAndSkip,
    blockUser,
    requeueFromHistory,
    clearCooldown,
    clearAllCooldowns,
    clearHistory,
    searchOnlineSong,
    searchOnlineCandidates,
    handleDanmaku,
    onMusicEnd,
    onMusicError,
    onMusicPlay,
    onMusicPause,
    onTimeUpdate,
    pauseMusic,
    nextMusic,
  }
})
