<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { resolveObsSyncChannel, useObsBridge } from '@/apps/obs-store/sync'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'

import { DEFAULT_SUBTITLE_STATE } from './types'
import type { SubtitleAction, SubtitleLineItem, SubtitleState } from './types'

const props = defineProps<{
  channelId?: string
  userId?: number
  inlineMode?: boolean
  noShadow?: boolean
}>()

const route = useRoute()
const targetChannel = computed(() => resolveObsSyncChannel(props.channelId ?? route.query.channel))

const { state, onAction } = useObsBridge<SubtitleState, SubtitleAction>({
  componentId: 'subtitle',
  channelId: targetChannel,
  userId: () => props.userId,
  defaultState: DEFAULT_SUBTITLE_STATE,
  role: 'viewer',
})

const nowMs = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
let actionSeq = 0
const pushedLines = ref<Array<SubtitleLineItem & { key: string }>>([])
const clearedAt = ref(0)

const mergedLines = computed(() => {
  const fromState = state.value.lines
    .filter((item) => item.text && item.ts > clearedAt.value)
    .map((item, idx) => ({
      key: `state-${item.ts}-${idx}-${item.text}`,
      text: item.text,
      ts: item.ts,
    }))
  const fromAction = pushedLines.value.filter((item) => item.text && item.ts > clearedAt.value)
  return [...fromState, ...fromAction]
})

const latestTimestamp = computed(() => {
  const stateTs = state.value.updatedAt || 0
  const actionTs = pushedLines.value[pushedLines.value.length - 1]?.ts || 0
  return Math.max(stateTs, actionTs)
})

const hasAnyContent = computed(() => {
  return mergedLines.value.length > 0 || Boolean(state.value.showPartial && state.value.partialText.trim())
})

function stopTimer() {
  if (timer) {
    clearInterval(timer)
    timer = undefined
  }
}

const isExpired = computed(() => {
  const fadeMs = (state.value.fadeSeconds ?? 8) * 1000
  if (fadeMs <= 0) return false
  if (!latestTimestamp.value) return false
  return nowMs.value - latestTimestamp.value > fadeMs
})

function syncTimer() {
  const fadeMs = (state.value.fadeSeconds ?? 8) * 1000
  const shouldTick = fadeMs > 0 && hasAnyContent.value && !isExpired.value
  if (shouldTick && !timer) {
    nowMs.value = Date.now()
    timer = setInterval(() => {
      nowMs.value = Date.now()
      if (isExpired.value) stopTimer()
    }, 500)
  } else if (!shouldTick) {
    stopTimer()
  }
}

watch(
  () => state.value.updatedAt,
  (next, prev) => {
    if (prev !== undefined && next !== prev) {
      pushedLines.value = []
      if (next > clearedAt.value) clearedAt.value = 0
    }
    nowMs.value = Date.now()
    syncTimer()
  },
)

watch([() => state.value.fadeSeconds, hasAnyContent, isExpired], syncTimer)

let stopActionListener: (() => void) | undefined

onMounted(() => {
  stopActionListener = onAction((action) => {
    const now = Date.now()
    if (action.type === 'push') {
      const text = action.text?.trim()
      if (!text) return
      pushedLines.value = [...pushedLines.value, { key: `act-${now}-${++actionSeq}`, text, ts: now }].slice(-6)
      nowMs.value = now
      syncTimer()
    } else if (action.type === 'clear') {
      pushedLines.value = []
      clearedAt.value = now
      nowMs.value = now
      stopTimer()
    }
  })
  syncTimer()
})

onUnmounted(() => {
  stopActionListener?.()
  stopTimer()
})

const visibleLines = computed(() => {
  if (isExpired.value) return []
  const max = Math.max(1, Math.min(5, Math.round(state.value.maxLines || 2)))
  const list = mergedLines.value.map(({ key, text }) => ({ key, text }))
  const partial = state.value.showPartial ? state.value.partialText.trim() : ''
  const combined = partial ? [...list, { key: 'partial-live', text: partial }] : list
  return combined.slice(-max)
})

const alignClass = computed(() => {
  switch (state.value.align) {
    case 'left':
      return 'items-start text-left'
    case 'right':
      return 'items-end text-right'
    default:
      return 'items-center text-center'
  }
})

useGoogleFont(computed(() => state.value.fontFamily || undefined))
const customFontCss = computed(() => resolveFontFamilyCss(state.value.fontFamily))
</script>

<template>
  <div
    class="w-full h-full flex flex-col justify-end p-4 select-none overflow-hidden"
    :class="[alignClass, inlineMode ? 'min-h-[140px]' : 'min-h-screen']"
  >
    <TransitionGroup
      name="subtitle-line"
      tag="div"
      class="flex flex-col gap-1.5 max-w-full"
      :class="alignClass"
    >
      <div
        v-for="item in visibleLines"
        :key="item.key"
        class="px-3.5 py-1.5 rounded-lg leading-snug break-words transition-all duration-200 max-w-full"
        :style="{
          fontFamily: customFontCss,
          fontSize: `${state.fontSize || 32}px`,
          fontWeight: state.fontWeight || 700,
          color: state.textColor || '#ffffff',
          backgroundColor: state.bgColor || 'rgba(15, 23, 42, 0.55)',
          textShadow: props.noShadow
            ? 'none'
            : `0 2px 6px ${state.strokeColor || '#000000'}, 0 0 2px ${state.strokeColor || '#000000'}`,
        }"
      >
        {{ item.text }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.subtitle-line-enter-active,
.subtitle-line-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.subtitle-line-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.subtitle-line-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
