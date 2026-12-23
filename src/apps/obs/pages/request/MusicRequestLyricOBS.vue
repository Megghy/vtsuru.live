<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import type { PlaybackSyncState } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import ObsSyncedLyricRenderer, {
  OBS_DEMO_LYRIC_LINES,
  type ObsLyricSongInfo,
} from '@/apps/obs/components/request/ObsSyncedLyricRenderer.vue'
import { useMusicRequestObsView } from '@/apps/obs/components/request/useMusicRequestObsView'
import type { ObsLyricContentConfig, ObsWidgetConfig } from '@/apps/obs/core/obsWidgetConfig'
import { useObsPlaybackProgress } from '@/apps/obs/core/useObsPlaybackProgress'
import { useObsLyricQueryAlign, useObsSyncedLyric } from '@/apps/obs/core/useObsSyncedLyric'
import { useObsWidgetRuntimeConfig } from '@/apps/obs/core/useObsWidgetConfig'
import { useObsRealtimeSync } from '@/domains/obs/useObsRealtimeSync'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'

const props = withDefaults(
  defineProps<{
    id?: number
    active?: boolean
    visible?: boolean
    themeStyle?: string
    profile?: string
    previewConfig?: ObsWidgetConfig<ObsLyricContentConfig>
    lines?: number
    showTranslation?: boolean
    showRomaji?: boolean
    borderRadiusOverride?: number
    disableShadow?: boolean
    demoMode?: boolean
  }>(),
  {
    active: true,
    visible: true,
  },
)

const route = useRoute()
const account = useAccount()

const isDemoMode = computed(
  () => Boolean(props.demoMode) || ['1', 'true'].includes(firstQueryValue(route.query.demoMode).trim().toLowerCase()),
)

const currentId = computed<string>(() => {
  const value = props.id ?? firstQueryValue(route.query.id)
  return value === undefined || value === null ? '' : String(value)
})

const targetUserId = computed(
  () => parsePositiveId(currentId.value) || (account.value.id > 0 ? String(account.value.id) : ''),
)

const queryAlign = useObsLyricQueryAlign()

const { config } = useObsWidgetRuntimeConfig<ObsLyricContentConfig>({
  moduleId: 'music-request-lyric',
  userId: targetUserId,
  defaultPresetId: 'glass-dark',
  previewConfig: () => props.previewConfig,
  overrides: () => ({
    profile: props.profile,
    style: props.themeStyle,
    align: queryAlign.value,
    borderRadiusOverride: props.borderRadiusOverride,
    disableShadow: props.disableShadow,
  }),
})

const visibleLines = computed(() => {
  if (props.lines && props.lines > 0) return Math.min(7, Math.max(1, props.lines))
  const parsed = Number(firstQueryValue(route.query.lines))
  if (!props.previewConfig && Number.isFinite(parsed) && parsed > 0) {
    return Math.min(7, Math.max(1, Math.round(parsed)))
  }
  return config.value.content.visibleLines
})

const showTranslationResolved = computed(() => {
  if (!props.previewConfig) {
    const q = firstQueryValue(route.query.showTranslation)
    if (q === 'false' || q === '0') return false
    if (q === 'true' || q === '1') return true
  }
  return props.showTranslation ?? config.value.content.showTranslation
})

const showRomajiResolved = computed(() => {
  if (!props.previewConfig) {
    const q = firstQueryValue(route.query.showRomaji)
    if (q === 'true' || q === '1') return true
    if (q === 'false' || q === '0') return false
  }
  return props.showRomaji ?? config.value.content.showRomaji
})

const queryOffsetMs = computed(() => {
  const parsed = Number(firstQueryValue(route.query.offset))
  return Number.isFinite(parsed) ? parsed : 0
})

const playback = useObsPlaybackProgress(targetUserId, 'music_request')
const view = useMusicRequestObsView(currentId, playback)

async function handleSync() {
  await Promise.all([view.update(), playback.refreshPlaybackState()])
}

const { on } = useObsRealtimeSync({
  topic: () => (targetUserId.value ? `obs:display:music-request:${targetUserId.value}` : ''),
  active: () => props.active,
  visible: () => props.visible,
  onSync: handleSync,
})
on('Snapshot', (payload) => {
  if (payload) {
    view.applySnapshot(payload)
  }
})
on<PlaybackSyncState>('PlaybackState', (payload) => {
  playback.applyPlaybackState(payload)
})

const nowMs = ref(Date.now())

useIntervalFn(
  () => {
    nowMs.value = Date.now()
  },
  160,
  { immediate: true },
)

function isPlaybackMatchingTrack(
  sync: PlaybackSyncState | null,
  track: { songName: string; sourceId: string },
): sync is PlaybackSyncState {
  if (!sync) return false
  if (sync.songId && track.sourceId && sync.songId === track.sourceId) return true
  if (sync.title && track.songName && sync.title === track.songName) return true
  return false
}

const activeTrackMeta = computed(() => {
  const playingItem = view.playing.value
  const sync = playback.playbackState.value
  if (playingItem?.music) {
    const sourceId = playingItem.music.sourceId ?? (playingItem.music.id > 0 ? String(playingItem.music.id) : '')
    const matchedSync = isPlaybackMatchingTrack(sync, { songName: playingItem.music.name, sourceId }) ? sync : null
    return {
      songName: playingItem.music.name,
      authorText: playingItem.music.author?.join(' / ') ?? '',
      requester: playingItem.from?.name ?? '',
      platform: playingItem.music.from,
      sourceId,
      id: playingItem.music.id,
      durationMs: matchedSync?.durationMs || playingItem.music.durationMs || 0,
      lyricOffsetMs: playingItem.music.lyricOffsetMs ?? 0,
    }
  }
  if (sync?.title) {
    return {
      songName: sync.title,
      authorText: sync.artist ?? '',
      requester: '',
      platform: sync.platform ?? SongPlatform.Custom,
      sourceId: sync.songId ?? '',
      id: undefined as number | undefined,
      durationMs: sync.durationMs || 0,
      lyricOffsetMs: sync.lyricOffsetMs ?? 0,
    }
  }
  return null
})

const matchedPlaybackSync = computed(() => {
  const track = activeTrackMeta.value
  const sync = playback.playbackState.value
  if (!track || !isPlaybackMatchingTrack(sync, track)) return null
  return sync
})

const activeLyricKey = computed(() => {
  const track = activeTrackMeta.value
  if (!track) return ''
  return `${track.platform ?? ''}::${track.sourceId}::${track.songName}::${track.authorText}`
})

const { lyricLines, isLoadingLyric } = useObsSyncedLyric({
  key: activeLyricKey,
  disabled: isDemoMode,
  getParams: () => {
    const track = activeTrackMeta.value
    if (!track) return null
    return {
      platform: track.platform,
      sourceId: track.sourceId || undefined,
      id: track.id,
      name: track.songName,
      artist: track.authorText || undefined,
      durationMs: track.durationMs || undefined,
    }
  },
})

const playbackPositionMs = computed(() => {
  if (isDemoMode.value) {
    return nowMs.value % 17000
  }
  const sync = matchedPlaybackSync.value
  if (!sync) return 0
  const delta = sync.isPlaying ? Math.max(0, nowMs.value - playback.receivedAtMs.value) : 0
  return Math.max(0, sync.positionMs + delta)
})

const elapsedMs = computed(() => {
  if (isDemoMode.value) {
    return nowMs.value % 17000
  }
  const track = activeTrackMeta.value
  if (!track) return 0
  const sync = matchedPlaybackSync.value
  const extraOffset = config.value.content.offsetMs + queryOffsetMs.value
  const effectiveOffset = (sync ? sync.lyricOffsetMs || track.lyricOffsetMs : track.lyricOffsetMs) + extraOffset
  return Math.max(0, playbackPositionMs.value + effectiveOffset)
})

const activeLinesSource = computed(() => (isDemoMode.value ? OBS_DEMO_LYRIC_LINES : lyricLines.value))

const activeSongInfo = computed<ObsLyricSongInfo | null>(() => {
  if (isDemoMode.value) {
    return {
      songName: '群青',
      authorText: 'YOASOBI',
      requester: '小橘子',
      durationMs: 245000,
      currentMs: 62000 + (nowMs.value % 17000),
      nextSongName: 'KICK BACK',
    }
  }
  const track = activeTrackMeta.value
  if (!track) return null
  return {
    songName: track.songName,
    authorText: track.authorText,
    requester: track.requester,
    durationMs: track.durationMs,
    currentMs: track.durationMs > 0 ? Math.min(track.durationMs, playbackPositionMs.value) : 0,
    nextSongName: view.waiting.value[0]?.music.name ?? '',
  }
})

const shouldHide = computed(() => {
  if (props.id !== undefined || props.previewConfig || isDemoMode.value) return false
  return Boolean(view.hideWhenEmpty.value || config.value.appearance.layout.hideWhenEmpty) && !activeTrackMeta.value
})
</script>

<template>
  <ObsSyncedLyricRenderer
    :appearance="config.appearance"
    :content="config.content"
    :lines="activeLinesSource"
    :elapsed-ms="elapsedMs"
    :is-loading="isLoadingLyric"
    :show-translation="showTranslationResolved"
    :show-romaji="showRomajiResolved"
    :visible-lines="visibleLines"
    :song-info="activeSongInfo"
    empty-text="当前暂无正在播放曲目"
    fallback-playing-text="正在播放中"
    :hidden="shouldHide"
  />
</template>
