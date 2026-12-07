<script setup lang="ts">
import { type Component, defineAsyncComponent } from 'vue'

import type { PanelId } from '../../core/types'
import DanmakuPanel from '../danmaku/DanmakuPanel.vue'
import PaidPanel from '../events/PaidPanel.vue'
import QueuePanel from '../interaction/QueuePanel.vue'
import SongRequestPanel from '../interaction/SongRequestPanel.vue'
import VotePanel from '../interaction/VotePanel.vue'

const TodoQueuePanel = defineAsyncComponent(() => import('../interaction/TodoQueuePanel.vue'))
const QuestionBoxPanel = defineAsyncComponent(() => import('../interaction/QuestionBoxPanel.vue'))
const PointRedeemPanel = defineAsyncComponent(() => import('../interaction/PointRedeemPanel.vue'))
const VideoCollectWatchPanel = defineAsyncComponent(() => import('../interaction/VideoCollectWatchPanel.vue'))
const LotteryHubPanel = defineAsyncComponent(() => import('../interaction/LotteryHubPanel.vue'))
const ChecklistPanel = defineAsyncComponent(() => import('../interaction/ChecklistPanel.vue'))
const TranscriptPanel = defineAsyncComponent(() => import('../control/TranscriptPanel.vue'))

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
