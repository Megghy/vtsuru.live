<script setup lang="ts">
import { computed, ref } from 'vue'

import type { DanmujiStyle } from '@/shared/danmujiStyle'

import * as constants from './constants'

const props = defineProps<{
  paidMessages: any[]
  appearance: DanmujiStyle
  getShowContent: (msg: any) => string
  getShowAuthorName: (msg: any) => string
  getGiftShowContent: (msg: any) => string
}>()

const expandedId = ref<string | null>(null)
const expandedMessage = computed(
  () => props.paidMessages.find((item) => item.id === expandedId.value) ?? null,
)
</script>

<template>
  <div class="laplace-shell flex flex-col w-full h-full min-h-0">
    <!-- LAPLACE 顶部置顶醒目栏 -->
    <div
      v-if="appearance.pinned && paidMessages.length > 0"
      class="laplace-pinned pinned-events shrink-0 px-2 pt-1.5 pb-1 flex flex-wrap gap-1.5 z-10"
    >
      <button
        v-for="item in paidMessages.slice(0, 6)"
        :key="item.id"
        type="button"
        class="pinned-event inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-500/85 text-white cursor-pointer"
        @click="expandedId = expandedId === item.id ? null : item.id"
      >
        <span class="event-username">{{ item.authorName }}</span>
        <span class="tabular-nums">¥{{ Math.round((item.price || 0) * 10) / 10 }}</span>
      </button>

      <div
        v-if="expandedMessage"
        class="w-full rounded-lg px-3 py-2 text-xs bg-amber-600/95 text-white flex-between gap-2"
      >
        <div class="min-w-0 flex-1">
          <div class="font-semibold">{{ getShowAuthorName(expandedMessage) }} · ¥{{ expandedMessage.price }}</div>
          <div class="break-words">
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
