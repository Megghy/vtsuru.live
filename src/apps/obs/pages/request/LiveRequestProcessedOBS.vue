<script setup lang="ts">
import { computed } from 'vue'

import ObsListRenderer from '@/apps/obs/components/list/ObsListRenderer.vue'
import { useLiveRequestProcessedObsView } from '@/apps/obs/components/request/useLiveRequestProcessedObsView'
import { useObsRealtimeSync } from '@/apps/obs/composables/useObsRealtimeSync'
import { getObsListDemoData } from '@/apps/obs/core/obsDemoData'
import type { ObsListContentConfig, ObsWidgetConfig } from '@/apps/obs/core/obsWidgetConfig'
import { useObsListPage } from '@/apps/obs/core/useObsListPage'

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

const { currentId, targetUserId, config, allowAutoHide } = useObsListPage('live-request-today', props, 'classic-card')
const view = useLiveRequestProcessedObsView(currentId)
const demo = getObsListDemoData('live-request-today')

const { on } = useObsRealtimeSync({
  topic: () => (targetUserId.value ? `obs:display:live-request:${targetUserId.value}` : ''),
  active: () => props.active,
  visible: () => props.visible,
  onSync: view.update,
})
on('Changed', () => {
  void view.update()
})

const shouldHide = computed(
  () => allowAutoHide.value && config.value.appearance.layout.hideWhenEmpty && view.isEmpty.value,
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
    empty-text="今日暂无"
    :hidden="shouldHide"
    v-bind="$attrs"
  />
</template>
