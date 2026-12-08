<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import type { PlaybackSyncState } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import ObsSyncedLyricRenderer, {
  OBS_DEMO_LYRIC_LINES,
  type ObsLyricSongInfo,
} from '@/apps/obs/components/request/ObsSyncedLyricRenderer.vue'
import { useLiveRequestData } from '@/apps/obs/components/request/useLiveRequestData'
import type { ObsLyricContentConfig, ObsTextAlign, ObsWidgetConfig } from '@/apps/obs/core/obsWidgetConfig'
import { useObsPlaybackProgress } from '@/apps/obs/core/useObsPlaybackProgress'
import { useObsWidgetRuntimeConfig } from '@/apps/obs/core/useObsWidgetConfig'
import { fetchUnifiedSyncedLyric, type SyncedLyricLine } from '@/domains/music/lyric'
import { useObsRealtimeSync } from '@/domains/obs/useObsRealtimeSync'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'
import { normalizeTimestampMs } from '@/shared/utils/queue'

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

const queryAlign = computed<ObsTextAlign | undefined>(() => {
  const a = firstQueryValue(route.query.align).trim().toLowerCase()
  if (a === 'left' || a === 'center' || a === 'right') return a
  return undefined
})

const { config } = useObsWidgetRuntimeConfig<ObsLyricContentConfig>({
  moduleId: 'live-request-lyric',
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

const { singing, activeSongs: waiting, settings, update } = useLiveRequestData(currentId)
const playback = useObsPlaybackProgress(targetUserId, 'karaoke')

async function handleSync() {
  await Promise.all([update(), playback.refreshPlaybackState()])
}

const { on } = useObsRealtimeSync({
  topic: () => (targetUserId.value ? `obs:display:live-request:${targetUserId.value}` : ''),
  active: () => props.active,
  visible: () => props.visible,
  onSync: handleSync,
})
on('Changed', () => {
  void update()
})
on<PlaybackSyncState>('PlaybackState', (payload) => {
  playback.applyPlaybackState(payload)
})

const lyricCache = new Map<string, SyncedLyricLine[]>()
const lyricLines = ref<SyncedLyricLine[]>([])
const isLoadingLyric = ref(false)
const nowMs = ref(Date.now())

useIntervalFn(
  () => {
    nowMs.value = Date.now()
  },
  160,
  { immediate: true },
)

const activeLyricKey = computed(() => {
  const cur = singing.value
  if (!cur) return ''
  const song = cur.song
  const platform = song?.lyricSource ?? song?.from ?? SongPlatform.Custom
  const sourceId = song?.lyricSourceId ?? song?.sourceId ?? (song?.id && song.id > 0 ? String(song.id) : '')
  const artist = song?.author?.join(' / ') ?? ''
  return `${platform}::${sourceId}::${cur.songName}::${artist}`
})

function resolveLyricPlatform(song?: { from?: SongPlatform; lyricSource?: string | null } | null): SongPlatform | undefined {
  const src = song?.lyricSource?.trim().toLowerCase()
  if (src === 'netease') return SongPlatform.Netease
  if (src === 'kugou') return SongPlatform.Kugou
  return song?.from
}

watch(
  [activeLyricKey, isDemoMode],
  async ([key, demo]) => {
    if (demo || !key) {
      lyricLines.value = []
      isLoadingLyric.value = false
      return
    }
    const cached = lyricCache.get(key)
    if (cached) {
      lyricLines.value = cached
      isLoadingLyric.value = false
      return
    }
    const cur = singing.value
    if (!cur) return
    const song = cur.song
    isLoadingLyric.value = true
    try {
      const res = await fetchUnifiedSyncedLyric({
        platform: resolveLyricPlatform(song),
        sourceId: song?.lyricSourceId ?? song?.sourceId,
        id: song?.id,
        name: cur.songName,
        artist: song?.author?.join(' '),
        durationMs: song?.durationMs,
      })
      lyricCache.set(key, res.lines)
      if (activeLyricKey.value === key) {
        lyricLines.value = res.lines
      }
    } finally {
      if (activeLyricKey.value === key) {
        isLoadingLyric.value = false
      }
    }
  },
  { immediate: true },
)

const startSingMs = computed(() => {
  if (!singing.value) return 0
  return normalizeTimestampMs(singing.value.startSingAt) || normalizeTimestampMs(singing.value.createAt)
})

const matchedPlaybackSync = computed(() => {
  const cur = singing.value
  const sync = playback.playbackState.value
  if (!cur || !sync) return null
  if (sync.durationMs <= 0 && sync.positionMs <= 0 && !sync.isPlaying) return null
  if (sync.requestId && cur.id && sync.requestId === cur.id) return sync
  if (sync.title && cur.songName && sync.title === cur.songName) return sync
  return null
})

const elapsedMs = computed(() => {
  if (isDemoMode.value) {
    return nowMs.value % 17000
  }
  if (!singing.value) return 0
  const songOffset = singing.value.song?.lyricOffsetMs ?? 0
  const sync = matchedPlaybackSync.value
  const extraOffset = config.value.content.offsetMs + queryOffsetMs.value
  if (sync) {
    const delta = sync.isPlaying ? Math.max(0, nowMs.value - playback.receivedAtMs.value) : 0
    const effectiveOffset = (sync.lyricOffsetMs || songOffset) + extraOffset
    return Math.max(0, sync.positionMs + delta + effectiveOffset)
  }
  if (!startSingMs.value) return 0
  return Math.max(0, nowMs.value - startSingMs.value + songOffset + extraOffset)
})

const activeLinesSource = computed(() => (isDemoMode.value ? OBS_DEMO_LYRIC_LINES : lyricLines.value))

const activeSongInfo = computed<ObsLyricSongInfo | null>(() => {
  if (isDemoMode.value) {
    return {
      songName: '群青',
      authorText: 'YOASOBI',
      requester: '星野观测站',
      durationMs: 245000,
      currentMs: 62000 + (nowMs.value % 17000),
      nextSongName: 'Lemon',
    }
  }
  const cur = singing.value
  if (!cur) return null
  const sync = matchedPlaybackSync.value
  const durationMs = sync?.durationMs || cur.song?.durationMs || 0
  return {
    songName: cur.songName,
    authorText: cur.song?.author?.join(' / ') ?? '',
    requester: cur.user?.name ?? '',
    durationMs,
    currentMs: durationMs > 0 ? Math.min(durationMs, elapsedMs.value) : 0,
    nextSongName: waiting.value[0]?.songName ?? '',
  }
})

const shouldHide = computed(() => {
  if (props.id !== undefined || props.previewConfig || isDemoMode.value) return false
  return Boolean(settings.value.hideWhenEmpty || config.value.appearance.layout.hideWhenEmpty) && !singing.value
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
    empty-text="当前暂无正在演唱曲目"
    fallback-playing-text="正在演唱中"
    :hidden="shouldHide"
  />
</template>
