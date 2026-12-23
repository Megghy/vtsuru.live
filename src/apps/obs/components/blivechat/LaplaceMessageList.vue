<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

import type { DanmujiStyle } from '@/shared/danmujiStyle'

import * as constants from './constants'

const props = defineProps<{
  paidMessages: any[]
  appearance: DanmujiStyle
  getShowContent: (msg: any) => string
  getShowAuthorName: (msg: any) => string
  getGiftShowContent: (msg: any) => string
}>()

const nowMs = ref(Date.now())
const updateTimerId = window.setInterval(() => {
  nowMs.value = Date.now()
}, 1000)
onBeforeUnmount(() => {
  window.clearInterval(updateTimerId)
})

function getPinTime(message: any): number {
  if (message.type === constants.MESSAGE_TYPE_MEMBER) return 2
  return Math.max(2, constants.getPriceConfig(message.price || 0).pinTime)
}

const visiblePaidMessages = computed(() =>
  props.paidMessages.filter((item) => {
    if (item.type === constants.MESSAGE_TYPE_GIFT && (item.price || 0) < (props.appearance.pinnedMinPrice ?? 0)) {
      return false
    }
    const addTime = item.addTime instanceof Date ? item.addTime.getTime() : nowMs.value
    return (nowMs.value - addTime) / (60 * 1000) < getPinTime(item)
  }),
)

const expandedId = ref<string | null>(null)
const expandedMessage = computed(
  () => visiblePaidMessages.value.find((item) => item.id === expandedId.value) ?? null,
)
</script>

<template>
  <div class="laplace-shell flex flex-col w-full h-full min-h-0">
    <!-- LAPLACE 顶部置顶醒目栏 -->
    <div
      v-if="appearance.pinned && visiblePaidMessages.length > 0"
      class="laplace-pinned pinned-events shrink-0 px-2 pt-1.5 pb-1 flex flex-wrap gap-1.5 z-10"
    >
      <button
        v-for="item in visiblePaidMessages.slice(0, 6)"
        :key="item.id"
        type="button"
        class="pinned-event inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-500/85 text-white cursor-pointer"
        @click="expandedId = expandedId === item.id ? null : item.id"
      >
        <span class="event-username">{{ item.authorName }}</span>
        <span class="tabular-nums">{{
          item.type === constants.MESSAGE_TYPE_MEMBER
            ? item.title || '舰长'
            : `¥${Math.round((item.price || 0) * 10) / 10}`
        }}</span>
      </button>

      <div
        v-if="expandedMessage"
        class="w-full rounded-lg px-3 py-2 text-xs bg-amber-600/95 text-white flex-between gap-2"
      >
        <div class="min-w-0 flex-1">
          <div class="font-semibold">{{
            expandedMessage.type === constants.MESSAGE_TYPE_MEMBER
              ? `${getShowAuthorName(expandedMessage)} · ${expandedMessage.title || '舰长'}`
              : `${getShowAuthorName(expandedMessage)} · ¥${expandedMessage.price}`
          }}</div>
          <div
            v-if="expandedMessage.type !== constants.MESSAGE_TYPE_MEMBER"
            class="break-words"
          >
            {{
              expandedMessage.type === constants.MESSAGE_TYPE_GIFT
                ? getGiftShowContent(expandedMessage)
                : getShowContent(expandedMessage)
            }}
          </div>
        </div>
        <button
          type="button"
          class="text-white/80 hover:text-white px-1 cursor-pointer"
          @click="expandedId = null"
        >
          ×
        </button>
      </div>
    </div>

    <div class="flex-1 min-h-0 relative">
      <slot />
    </div>
  </div>
</template>
