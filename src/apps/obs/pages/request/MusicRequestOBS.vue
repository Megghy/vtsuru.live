<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { computed, ref } from 'vue'

import type { PlaybackSyncState } from '@/api/generated/model'
import ObsListRenderer from '@/apps/obs/components/list/ObsListRenderer.vue'
import { useMusicRequestObsView } from '@/apps/obs/components/request/useMusicRequestObsView'
import type { ObsDisplayFeedback } from '@/apps/obs/components/shared/obsDisplay'
import { useObsListFeedback } from '@/apps/obs/components/shared/useObsListFeedback'
import { getObsListDemoData } from '@/apps/obs/core/obsDemoData'
import type { ObsListContentConfig, ObsWidgetConfig } from '@/apps/obs/core/obsWidgetConfig'
import { useObsListPage } from '@/apps/obs/core/useObsListPage'
import { useObsPlaybackProgress } from '@/apps/obs/core/useObsPlaybackProgress'
import { useObsSyncedLyric } from '@/apps/obs/core/useObsSyncedLyric'
import { useObsRealtimeSync } from '@/domains/obs/useObsRealtimeSync'

const props = withDefaults(
  defineProps<{
    id?: number
    active?: boolean
    visible?: boolean
    speedMultiplier?: number
    themeStyle?: string
    profile?: string
    previewConfig?: ObsWidgetConfig<ObsListContentConfig>
    previewFeedback?: ObsDisplayFeedback | null
    borderRadiusOverride?: number
    disableShadow?: boolean
    demoMode?: boolean
  }>(),
  { active: true, visible: true },
)

const { currentId, targetUserId, config, allowAutoHide } = useObsListPage('music-request', props, 'classic-card')
const playback = useObsPlaybackProgress(targetUserId, 'music_request')
const view = useMusicRequestObsView(currentId, playback)
const demo = getObsListDemoData('music-request')

const { activeFeedback } = useObsListFeedback({
  source: 'music-request',
  targetUserId,
  feedbackMode: () => config.value.content.feedbackMode,
  isPreview: () => props.id !== undefined,
  previewFeedback: () => props.previewFeedback,
})
const { on } = useObsRealtimeSync({
  topic: () => (targetUserId.value ? `obs:display:music-request:${targetUserId.value}` : ''),
  active: () => props.active,
  visible: () => props.visible,
  onSync: async () => {
    await Promise.all([view.update(), playback.refreshPlaybackState()])
  },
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

const activeLyricKey = computed(() => {
  if (props.demoMode || !config.value.content.showCurrentLyric) return ''
  const music = view.playing.value?.music
  if (!music?.name) return ''
  const sid = music.sourceId ?? (music.id > 0 ? String(music.id) : '')
  return `${music.from ?? ''}::${sid}::${music.name}::${music.author?.join(' / ') ?? ''}`
})

const { lyricLines } = useObsSyncedLyric({
  key: activeLyricKey,
  getParams: () => {
    const music = view.playing.value?.music
    if (!music) return null
    return {
      platform: music.from,
      sourceId: music.sourceId ?? undefined,
      id: music.id,
      name: music.name,
      artist: music.author?.join(' / '),
      durationMs: music.durationMs,
    }
  },
})

useIntervalFn(
  () => {
    if (playback.playbackState.value?.isPlaying && lyricLines.value.length > 0) {
      nowMs.value = Date.now()
    }
  },
  250,
  { immediate: true },
)

const currentLyricText = computed(() => {
  const lines = lyricLines.value
  const music = view.playing.value?.music
  if (lines.length === 0 || !music) return ''
  const rawSync = playback.playbackState.value
  const sid = music.sourceId ?? (music.id > 0 ? String(music.id) : '')
  const sync =
    rawSync && ((rawSync.songId && sid && rawSync.songId === sid) || (rawSync.title && rawSync.title === music.name))
      ? rawSync
      : null
  const songOffset = music.lyricOffsetMs ?? 0
  const effectiveMs = sync
    ? Math.max(
        0,
        sync.positionMs +
          (sync.isPlaying ? Math.max(0, nowMs.value - playback.receivedAtMs.value) : 0) +
          (sync.lyricOffsetMs || songOffset),
      )
    : Math.max(0, songOffset)
  let idx = 0
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeMs <= effectiveMs) idx = i
    else break
  }
  return lines[idx]?.text ?? ''
})

const currentWithLyric = computed(() => {
  const base = view.current.value
  if (!base.active || !config.value.content.showCurrentLyric || !currentLyricText.value) {
    return base
  }
  return {
    ...base,
    lyric: currentLyricText.value,
  }
})

const shouldHide = computed(
  () =>
    allowAutoHide.value &&
    !activeFeedback.value &&
    (view.hideWhenEmpty.value || config.value.appearance.layout.hideWhenEmpty) &&
    view.isEmpty.value,
)
</script>

<template>
  <ObsListRenderer
    :appearance="config.appearance"
    :content="config.content"
    :title="demoMode ? demo.title : view.title.value"
    :count-text="demoMode ? demo.countText : view.countText.value"
    :current="demoMode ? demo.current : currentWithLyric"
    :items="demoMode ? demo.items : view.items.value"
    :footer-tags="demoMode ? demo.footerTags : view.footerTags.value"
    :feedback="activeFeedback"
    empty-text="暂无人点歌"
    :hidden="shouldHide"
    v-bind="$attrs"
  />
</template>
