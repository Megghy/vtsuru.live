<script setup lang="ts">
import { computed } from 'vue'

import ObsListRenderer from '@/apps/obs/components/list/ObsListRenderer.vue'
import { useQueueObsView } from '@/apps/obs/components/queue/useQueueObsView'
import type { ObsDisplayFeedback } from '@/apps/obs/components/shared/obsDisplay'
import { useObsListFeedback } from '@/apps/obs/components/shared/useObsListFeedback'
import { useObsRealtimeSync } from '@/domains/obs/useObsRealtimeSync'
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
    previewFeedback?: ObsDisplayFeedback | null
    borderRadiusOverride?: number
    disableShadow?: boolean
    demoMode?: boolean
  }>(),
  { active: true, visible: true },
)

const { currentId, targetUserId, config, allowAutoHide } = useObsListPage('queue', props, 'classic-card')
const view = useQueueObsView(currentId)
const demo = getObsListDemoData('queue')

const { activeFeedback } = useObsListFeedback({
  source: 'queue',
  targetUserId,
  feedbackMode: () => config.value.content.feedbackMode,
  isPreview: () => props.id !== undefined,
  previewFeedback: () => props.previewFeedback,
})
const { on } = useObsRealtimeSync({
  topic: () => (targetUserId.value ? `obs:display:queue:${targetUserId.value}` : ''),
  active: () => props.active,
  visible: () => props.visible,
  onSync: view.update,
})
on('Changed', () => {
  void view.update()
})

const shouldHide = computed(
  () =>
    allowAutoHide.value &&
    !activeFeedback.value &&
    (view.shouldHide.value ||
      (config.value.appearance.layout.hideWhenEmpty &&
        view.progressingList.value.length === 0 &&
        view.activeItems.value.length === 0)),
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
    :feedback="activeFeedback"
    empty-text="暂无人排队"
    :hidden="shouldHide"
    v-bind="$attrs"
  />
</template>
