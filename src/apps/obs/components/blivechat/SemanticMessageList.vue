<script setup lang="ts">
import { computed, ref } from 'vue'

import type { DanmujiStyle } from '@/shared/danmujiStyle'

import * as constants from './constants'
import * as utils from './utils'

const props = defineProps<{
  messages: any[]
  paidMessages: any[]
  appearance: DanmujiStyle
  showGiftName: boolean
  getShowContentParts: (msg: any) => any[]
  getShowContent: (msg: any) => string
  getShowAuthorName: (msg: any) => string
  getGiftShowContent: (msg: any) => string
  getGiftShowNameAndNum: (msg: any) => string
}>()

const CONTENT_TYPE_TEXT = constants.CONTENT_TYPE_TEXT
const CONTENT_TYPE_IMAGE = constants.CONTENT_TYPE_IMAGE
const MESSAGE_TYPE_TEXT = constants.MESSAGE_TYPE_TEXT
const MESSAGE_TYPE_GIFT = constants.MESSAGE_TYPE_GIFT
const MESSAGE_TYPE_MEMBER = constants.MESSAGE_TYPE_MEMBER
const MESSAGE_TYPE_SUPER_CHAT = constants.MESSAGE_TYPE_SUPER_CHAT

const isBare = computed(() => props.appearance.preset === 'bare-stroke' || props.appearance.preset === 'bare-soft')
const expandedPaidId = ref<string | null>(null)
const expandedPaidMessage = computed(
  () => props.paidMessages.find((item) => item.id === expandedPaidId.value) ?? null,
)

function togglePaid(id: string) {
  expandedPaidId.value = expandedPaidId.value === id ? null : id
}

function roleColor(msg: any): string {
  if (msg.authorType === constants.AUTHOR_TYPE_OWNER) return '#38bdf8'
  if (msg.privilegeType === 1) return '#fb7185'
  if (msg.privilegeType === 2) return '#c084fc'
  if (msg.privilegeType === 3) return '#60a5fa'
  return props.appearance.preset === 'glass-light' ? '#334155' : '#e2e8f0'
}

function guardLabel(level?: number): string {
  return constants.getShowGuardLevelText(level) || ''
}

function formatTime(date: Date): string {
  return utils.getTimeTextHourMin(date)
}

function scTierAccent(price: number): string {
  if (price >= 1000) return '#ef4444'
  if (price >= 500) return '#f97316'
  if (price >= 100) return '#eab308'
  if (price >= 50) return '#22c55e'
  return '#38bdf8'
}
</script>

<template>
  <div class="vd-shell flex flex-col w-full h-full min-h-0">
    <!-- 顶部置顶 SC / 高价值礼物胶囊条 -->
    <div
      v-if="appearance.pinned && paidMessages.length > 0"
      class="vd-pinned shrink-0 px-2 pt-1.5 pb-1 flex flex-wrap gap-1.5 z-10"
    >
      <button
        v-for="item in paidMessages.slice(0, 6)"
        :key="item.id"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-transform active:scale-95 cursor-pointer"
        :style="{
          backgroundColor: isBare ? 'transparent' : `${scTierAccent(item.price || 0)}d9`,
          color: '#ffffff',
          textShadow: isBare ? 'var(--vd-text-shadow)' : 'none',
          border: isBare ? 'none' : '1px solid rgba(255,255,255,0.22)',
        }"
        @click="togglePaid(item.id)"
      >
        <span>{{ item.authorName }}</span>
        <span class="tabular-nums opacity-95">¥{{ Math.round((item.price || 0) * 10) / 10 }}</span>
      </button>

      <div
        v-if="expandedPaidMessage"
        class="w-full rounded-lg px-3 py-2 text-xs text-white shadow-md flex-between gap-2"
        :style="{ backgroundColor: `${scTierAccent(expandedPaidMessage.price || 0)}e6` }"
      >
        <div class="min-w-0 flex-1">
          <div class="font-semibold truncate">
            {{ getShowAuthorName(expandedPaidMessage) }} · ¥{{ expandedPaidMessage.price }}
          </div>
          <div class="opacity-95 break-words">
            {{
              expandedPaidMessage.type === MESSAGE_TYPE_GIFT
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
