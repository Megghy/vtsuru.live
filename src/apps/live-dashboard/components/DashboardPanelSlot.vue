<script setup lang="ts">
import { type Component, defineAsyncComponent } from 'vue'

import type { PanelId } from '../core/types'
import DanmakuPanel from './DanmakuPanel.vue'
import PaidPanel from './PaidPanel.vue'
import QueuePanel from './QueuePanel.vue'
import SongRequestPanel from './SongRequestPanel.vue'
import VotePanel from './VotePanel.vue'

const TodoQueuePanel = defineAsyncComponent(() => import('./TodoQueuePanel.vue'))
const QuestionBoxPanel = defineAsyncComponent(() => import('./QuestionBoxPanel.vue'))
const PointRedeemPanel = defineAsyncComponent(() => import('./PointRedeemPanel.vue'))
const VideoCollectWatchPanel = defineAsyncComponent(() => import('./VideoCollectWatchPanel.vue'))
const LotteryHubPanel = defineAsyncComponent(() => import('./LotteryHubPanel.vue'))
const ChecklistPanel = defineAsyncComponent(() => import('./ChecklistPanel.vue'))
const TranscriptPanel = defineAsyncComponent(() => import('./TranscriptPanel.vue'))

const PANEL_COMPONENTS: Record<Exclude<PanelId, 'sc' | 'gift'>, Component> = {
  danmaku: DanmakuPanel,
  vote: VotePanel,
  song_request: SongRequestPanel,
  queue: QueuePanel,
  todo: TodoQueuePanel,
  question_box: QuestionBoxPanel,
  point_redeem: PointRedeemPanel,
  video_collect: VideoCollectWatchPanel,
  lottery: LotteryHubPanel,
  checklist: ChecklistPanel,
  transcript: TranscriptPanel,
}

defineProps<{
  panelId: PanelId
  blurred?: boolean
}>()
</script>

<template>
  <PaidPanel
    v-if="panelId === 'sc' || panelId === 'gift'"
    :panel="panelId"
    :blurred="blurred"
  />
  <component
    :is="PANEL_COMPONENTS[panelId]"
    v-else
    :blurred="blurred"
  />
</template>
