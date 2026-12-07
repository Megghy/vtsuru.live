<script setup lang="ts">
import { computed, onMounted } from 'vue'

import type { PlaybackSyncState } from '@/api/generated/model'
import ObsListRenderer from '@/apps/obs/components/list/ObsListRenderer.vue'
import { useLiveRequestObsView } from '@/apps/obs/components/request/useLiveRequestObsView'
import { useObsRealtimeSync } from '@/domains/obs/useObsRealtimeSync'
import { getObsListDemoData } from '@/apps/obs/core/obsDemoData'
import type { ObsListContentConfig, ObsWidgetConfig } from '@/apps/obs/core/obsWidgetConfig'
import { useObsListPage } from '@/apps/obs/core/useObsListPage'
import { useObsPlaybackProgress } from '@/apps/obs/core/useObsPlaybackProgress'
import { useOBSNotification } from '@/domains/danmaku/useOBSNotification'

const props = withDefaults(
  defineProps<{
    id?: number
    active?: boolean
    visible?: boolean
    speedMultiplier?: number
    themeStyle?: string
    profile?: string
    previewConfig?: ObsWidgetConfig<ObsListContentConfig>
    borderRadiusOverride?: number
    disableShadow?: boolean
    demoMode?: boolean
  }>(),
  { active: true, visible: true },
)

const { currentId, targetUserId, config, allowAutoHide } = useObsListPage('live-request', props, 'classic-card')
const playback = useObsPlaybackProgress(targetUserId, 'karaoke')
const view = useLiveRequestObsView(currentId, playback)
const demo = getObsListDemoData('live-request')

const obsNotification = useOBSNotification()
const { on } = useObsRealtimeSync({
  topic: () => (targetUserId.value ? `obs:display:live-request:${targetUserId.value}` : ''),
  active: () => props.active,
  visible: () => props.visible,
  onSync: async () => {
    await Promise.all([view.update(), playback.refreshPlaybackState()])
  },
})
on('Changed', () => {
  void view.update()
})
on<PlaybackSyncState>('PlaybackState', (payload) => {
  playback.applyPlaybackState(payload)
})

onMounted(() => {
  if (props.id === undefined) {
    void obsNotification.init(['live-request'])
  }
})

const shouldHide = computed(
  () =>
    allowAutoHide.value &&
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
    :current="demoMode ? demo.current : view.current.value"
    :items="demoMode ? demo.items : view.items.value"
    :footer-tags="demoMode ? demo.footerTags : view.footerTags.value"
    empty-text="暂无人点播"
    :hidden="shouldHide"
    v-bind="$attrs"
  />
</template>
