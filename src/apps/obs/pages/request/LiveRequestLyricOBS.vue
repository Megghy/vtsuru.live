<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { Music2 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import type { PlaybackSyncState } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import { useLiveRequestData } from '@/apps/obs/components/request/useLiveRequestData'
import ObsSurfaceShell from '@/apps/obs/components/shared/ObsSurfaceShell.vue'
import { useObsRealtimeSync } from '@/apps/obs/composables/useObsRealtimeSync'
import type { ObsLyricContentConfig, ObsTextAlign, ObsWidgetConfig } from '@/apps/obs/core/obsWidgetConfig'
import { useObsPlaybackProgress } from '@/apps/obs/core/useObsPlaybackProgress'
import { useObsWidgetRuntimeConfig } from '@/apps/obs/core/useObsWidgetConfig'
import { firstQueryValue, parsePositiveId } from '@/shared/obs/obsUrl'
import { fetchUnifiedSyncedLyric, type SyncedLyricLine } from '@/shared/utils/lyric'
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

const DEMO_LINES: SyncedLyricLine[] = [
  { timeMs: 0, text: '嗚呼、憧れを抱きしめて', romaji: 'aa akogare wo dakishimete', translation: '啊啊 怀抱着心中的憧憬' },
  { timeMs: 4200, text: '好きなことを続けること', romaji: 'suki na koto wo tsuzukeru koto', translation: '将热爱的事情一直坚持下去' },
  { timeMs: 8500, text: 'それは「楽しい」だけじゃない', romaji: 'sore wa tanoshii dake ja nai', translation: '那绝不仅仅是“快乐”而已' },
  { timeMs: 13200, text: '本当にできる？不安になるけど', romaji: 'hontou ni dekiru fuan ni naru kedo', translation: '真的能做到吗 虽然也会感到不安' },
]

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
    return (nowMs.value % 17000)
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

const activeLinesSource = computed(() => (isDemoMode.value ? DEMO_LINES : lyricLines.value))

const activeLineIndex = computed(() => {
  const lines = activeLinesSource.value
  if (lines.length === 0) return -1
  const current = elapsedMs.value
  let idx = 0
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeMs <= current) idx = i
    else break
  }
  return idx
})

const isInterludeWaiting = computed(() => {
  if (!config.value.content.showInterludeHint) return false
  const lines = activeLinesSource.value
  if (lines.length === 0) return false
  const curIdx = activeLineIndex.value
  if (curIdx < 0) return lines[0].timeMs - elapsedMs.value > 5000
  const nextLine = lines[curIdx + 1]
  if (!nextLine) return false
  const gap = nextLine.timeMs - lines[curIdx].timeMs
  return gap > 10000 && elapsedMs.value - lines[curIdx].timeMs > 5500
})

const displayLines = computed(() => {
  const lines = activeLinesSource.value
  if (lines.length === 0) return []
  const count = visibleLines.value
  const currentIdx = Math.max(0, activeLineIndex.value)
  const before = Math.floor((count - 1) / 2)
  let start = currentIdx - before
  if (start < 0) start = 0
  if (start + count > lines.length) start = Math.max(0, lines.length - count)
  return lines.slice(start, start + count).map((line, offset) => ({
    ...line,
    index: start + offset,
    isCurrent: start + offset === currentIdx,
    isPast: start + offset < currentIdx,
  }))
})

const activeSongInfo = computed(() => {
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

const progressRatio = computed(() => {
  const info = activeSongInfo.value
  if (!info || info.durationMs <= 0) return 0
  return Math.min(1, Math.max(0, info.currentMs / info.durationMs))
})

function formatTime(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
}

const isBare = computed(() => config.value.appearance.surface.mode === 'bare')
const align = computed(() => config.value.appearance.layout.align)
const alignJustifyClass = computed(() =>
  align.value === 'center' ? 'justify-center' : align.value === 'right' ? 'justify-end' : 'justify-start',
)

const shouldHide = computed(() => {
  if (props.id !== undefined || props.previewConfig || isDemoMode.value) return false
  return Boolean(settings.value.hideWhenEmpty || config.value.appearance.layout.hideWhenEmpty) && !singing.value
})
</script>

<template>
  <ObsSurfaceShell
    :appearance="config.appearance"
    :hidden="shouldHide"
  >
    <div class="w-full h-full flex flex-col justify-center gap-2 select-none">
      <template v-if="activeSongInfo">
        <!-- 顶部曲目与进度条 -->
        <div
          v-if="config.content.showSongInfo"
          class="w-full space-y-1.5 pb-1.5"
          :class="!isBare ? 'border-b border-current/12' : ''"
        >
          <div
            class="flex items-center gap-2 min-w-0 flex-wrap"
            :class="align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-between'"
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <Music2 class="size-[0.9em] text-[var(--obs-accent)] shrink-0" />
              <span class="font-bold text-[0.95em] truncate">{{ activeSongInfo.songName }}</span>
              <span
                v-if="activeSongInfo.authorText"
                class="text-[0.82em] text-[var(--obs-muted)] truncate"
              >
                - {{ activeSongInfo.authorText }}
              </span>
            </div>
            <span
              v-if="config.content.showRequester && activeSongInfo.requester"
              class="text-[0.76em] text-[var(--obs-muted)] shrink-0"
            >
              点歌：{{ activeSongInfo.requester }}
            </span>
          </div>

          <div
            v-if="config.content.showProgress && activeSongInfo.durationMs > 0"
            class="flex items-center gap-2 text-[0.72em] text-[var(--obs-muted)]"
          >
            <span>{{ formatTime(activeSongInfo.currentMs) }}</span>
            <div class="flex-1 h-1 rounded-full bg-current/15 overflow-hidden">
              <div
                class="h-full rounded-full bg-[var(--obs-accent)] transition-all duration-200"
                :style="{ width: `${(progressRatio * 100).toFixed(1)}%` }"
              />
            </div>
            <span>{{ formatTime(activeSongInfo.durationMs) }}</span>
          </div>
        </div>

        <!-- 同步歌词主区域 -->
        <div
          v-if="displayLines.length > 0"
          class="w-full space-y-2 py-0.5"
        >
          <div
            v-if="isInterludeWaiting"
            class="flex items-center gap-1.5 text-[0.75em] text-[var(--obs-accent)]"
            :class="alignJustifyClass"
          >
            <span class="size-1.5 rounded-full bg-current animate-bounce" />
            <span class="size-1.5 rounded-full bg-current animate-bounce [animation-delay:120ms]" />
            <span class="size-1.5 rounded-full bg-current animate-bounce [animation-delay:240ms]" />
            <span class="ml-1 opacity-85">间奏中</span>
          </div>

          <div
            v-for="line in displayLines"
            :key="`${line.timeMs}-${line.index}`"
            class="transition-all duration-200"
            :style="{
              fontSize: line.isCurrent ? `${config.content.currentScale}em` : '0.88em',
              opacity: line.isCurrent ? 1 : line.isPast ? 0.45 : 0.72,
              fontWeight: line.isCurrent ? 700 : 500,
            }"
          >
            <div
              v-if="showRomajiResolved && line.romaji"
              class="font-normal tracking-wide leading-tight mb-0.5 text-[var(--obs-accent)] break-words opacity-90"
              :style="{ fontSize: `${config.content.romajiScale}em` }"
            >
              {{ line.romaji }}
            </div>
            <div class="break-words leading-snug">{{ line.text }}</div>
            <div
              v-if="showTranslationResolved && line.translation"
              class="font-normal mt-0.5 text-[var(--obs-muted)] break-words leading-snug"
              :style="{ fontSize: `${config.content.translationScale}em` }"
            >
              {{ line.translation }}
            </div>
          </div>
        </div>

        <!-- 无同步歌词降级 -->
        <div
          v-else
          class="py-2 text-[0.86em] text-[var(--obs-muted)]"
        >
          <template v-if="isLoadingLyric">正在加载同步歌词…</template>
          <template v-else>
            正在演唱中{{
              config.content.showNextSongPreview && activeSongInfo.nextSongName
                ? ` · 下一首：${activeSongInfo.nextSongName}`
                : ''
            }}
          </template>
        </div>
      </template>

      <div
        v-else-if="config.content.showEmptyState"
        class="py-2 text-[0.88em] text-[var(--obs-muted)] flex items-center gap-1.5"
        :class="alignJustifyClass"
      >
        <Music2 class="size-[0.95em] shrink-0" />
        <span>当前暂无正在演唱曲目</span>
      </div>
    </div>
  </ObsSurfaceShell>
</template>
