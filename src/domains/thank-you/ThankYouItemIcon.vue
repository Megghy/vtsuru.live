<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { loadProxiedBiliImage, type ThankYouGiftEntry } from '@/api/thank-you'

import { getGuardBadgeTone } from './helpers'

const props = withDefaults(
  defineProps<{
    item: ThankYouGiftEntry
    size?: number
    tone?: 'light' | 'dark'
  }>(),
  {
    size: 16,
    tone: 'light',
  },
)

const imgFailed = ref(false)
const resolvedSrc = ref('')
const rawIconUrl = computed(() => (props.item.kind === 'gift' ? props.item.iconUrl || '' : ''))
const guardTone = computed(() => getGuardBadgeTone(props.item.name))

let loadSeq = 0
watch(
  rawIconUrl,
  async (url) => {
    const seq = ++loadSeq
    imgFailed.value = false
    resolvedSrc.value = ''
    if (!url) return
    try {
      const next = await loadProxiedBiliImage(url)
      if (seq === loadSeq) resolvedSrc.value = next
    } catch {
      if (seq === loadSeq) imgFailed.value = true
    }
  },
  { immediate: true },
)
</script>

<template>
  <span
    class="ty-item-icon"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <img
      v-if="item.kind === 'gift' && resolvedSrc && !imgFailed"
      :src="resolvedSrc"
      :alt="item.name"
      decoding="sync"
      loading="eager"
      class="ty-item-icon__img"
      @error="imgFailed = true"
    />
    <!-- 大航海徽章：舰长/提督/总督 -->
    <svg
      v-else-if="item.kind === 'guard'"
      viewBox="0 0 20 20"
      fill="none"
      class="ty-item-icon__svg"
      aria-hidden="true"
    >
      <circle
        cx="10"
        cy="10"
        r="8.5"
        :fill="guardTone.bg"
        :stroke="guardTone.stroke"
        stroke-width="1.2"
      />
      <path
        d="M10 4.6L11.6 8.2L15.4 8.6L12.5 11.2L13.3 15L10 13L6.7 15L7.5 11.2L4.6 8.6L8.4 8.2L10 4.6Z"
        :fill="guardTone.fill"
      />
    </svg>
    <!-- SC 醒目留言徽章 -->
    <svg
      v-else-if="item.kind === 'sc'"
      viewBox="0 0 20 20"
      fill="none"
      class="ty-item-icon__svg"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="3.5"
        width="16"
        height="11.5"
        rx="3"
        :fill="tone === 'dark' ? '#4C2E1E' : '#FDE8D7'"
        :stroke="tone === 'dark' ? '#E8A86C' : '#C7692B'"
        stroke-width="1.3"
      />
      <path
        d="M6.5 15L5 17.5L9.5 15"
        :fill="tone === 'dark' ? '#4C2E1E' : '#FDE8D7'"
        :stroke="tone === 'dark' ? '#E8A86C' : '#C7692B'"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
      <circle
        cx="7"
        cy="9.2"
        r="1.1"
        :fill="tone === 'dark' ? '#F3C794' : '#B5571E'"
      />
      <circle
        cx="10"
        cy="9.2"
        r="1.1"
        :fill="tone === 'dark' ? '#F3C794' : '#B5571E'"
      />
      <circle
        cx="13"
        cy="9.2"
        r="1.1"
        :fill="tone === 'dark' ? '#F3C794' : '#B5571E'"
      />
    </svg>
    <!-- 兜底礼物盒图标 -->
    <svg
      v-else
      viewBox="0 0 20 20"
      fill="none"
      class="ty-item-icon__svg"
      aria-hidden="true"
    >
      <rect
        x="3.2"
        y="8"
        width="13.6"
        height="8.8"
        rx="1.8"
        :stroke="tone === 'dark' ? '#D6DFEA' : '#967E66'"
        stroke-width="1.3"
      />
      <path
        d="M2.5 6.2H17.5V8.5H2.5V6.2Z"
        :fill="tone === 'dark' ? '#365271' : '#EFE5D3'"
        :stroke="tone === 'dark' ? '#D6DFEA' : '#967E66'"
        stroke-width="1.2"
      />
      <path
        d="M10 6.2V16.8"
        :stroke="tone === 'dark' ? '#E5C98B' : '#C4684B'"
        stroke-width="1.3"
      />
      <path
        d="M10 6.2C9.2 4.2 7.2 3.3 6.3 4.2C5.4 5.1 7.1 6.2 10 6.2ZM10 6.2C10.8 4.2 12.8 3.3 13.7 4.2C14.6 5.1 12.9 6.2 10 6.2Z"
        :stroke="tone === 'dark' ? '#E5C98B' : '#C4684B'"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
    </svg>
  </span>
</template>

<style scoped>
.ty-item-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  vertical-align: middle;
}

.ty-item-icon__img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.ty-item-icon__svg {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
