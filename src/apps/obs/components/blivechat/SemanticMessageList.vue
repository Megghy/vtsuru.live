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

const isBare = computed(() => props.appearance.preset === 'bare-stroke' || props.appearance.preset === 'bare-soft')
const expandedPaidId = ref<string | null>(null)
const expandedPaidMessage = computed(
  () => visiblePaidMessages.value.find((item) => item.id === expandedPaidId.value) ?? null,
)

function togglePaid(id: string) {
  expandedPaidId.value = expandedPaidId.value === id ? null : id
}

function paidAccent(item: any): string {
  if (item.type === constants.MESSAGE_TYPE_MEMBER) return '#0f9d58'
  const price = item.price || 0
  if (price >= 1000) return '#ef4444'
  if (price >= 500) return '#f97316'
  if (price >= 100) return '#eab308'
  if (price >= 50) return '#22c55e'
  return '#38bdf8'
}
</script>

<template>
  <div class="vd-shell flex flex-col w-full h-full min-h-0">
    <!-- 顶部置顶 SC / 高价值礼物 / 舰长胶囊条 -->
    <div
      v-if="appearance.pinned && visiblePaidMessages.length > 0"
      class="vd-pinned shrink-0 px-2 pt-1.5 pb-1 flex flex-wrap gap-1.5 z-10"
    >
      <button
        v-for="item in visiblePaidMessages.slice(0, 6)"
        :key="item.id"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-transform active:scale-95 cursor-pointer"
        :style="{
          backgroundColor: isBare ? 'transparent' : `${paidAccent(item)}d9`,
          color: '#ffffff',
          textShadow: isBare ? 'var(--vd-text-shadow)' : 'none',
          border: isBare ? 'none' : '1px solid rgba(255,255,255,0.22)',
        }"
        @click="togglePaid(item.id)"
      >
        <span>{{ item.authorName }}</span>
        <span class="tabular-nums opacity-95">{{
          item.type === constants.MESSAGE_TYPE_MEMBER
            ? item.title || '舰长'
            : `¥${Math.round((item.price || 0) * 10) / 10}`
        }}</span>
      </button>

      <div
        v-if="expandedPaidMessage"
        class="w-full rounded-lg px-3 py-2 text-xs text-white shadow-md flex-between gap-2"
        :style="{ backgroundColor: `${paidAccent(expandedPaidMessage)}e6` }"
      >
        <div class="min-w-0 flex-1">
          <div class="font-semibold truncate">
            {{
              expandedPaidMessage.type === constants.MESSAGE_TYPE_MEMBER
                ? `${getShowAuthorName(expandedPaidMessage)} · ${expandedPaidMessage.title || '舰长'}`
                : `${getShowAuthorName(expandedPaidMessage)} · ¥${expandedPaidMessage.price}`
            }}
          </div>
          <div
            v-if="expandedPaidMessage.type !== constants.MESSAGE_TYPE_MEMBER"
            class="opacity-95 break-words"
          >
            {{
              expandedPaidMessage.type === constants.MESSAGE_TYPE_GIFT
                ? getGiftShowContent(expandedPaidMessage)
                : getShowContent(expandedPaidMessage)
            }}
          </div>
        </div>
        <button
          type="button"
          class="text-white/80 hover:text-white px-1 cursor-pointer"
          @click="expandedPaidId = null"
        >
          ×
        </button>
      </div>
    </div>

    <!-- 滚动消息区（由父级 MessageRender 挂载 #item-scroller / #item-offset / #items） -->
    <div class="flex-1 min-h-0 relative">
      <slot />
    </div>
  </div>
</template>
