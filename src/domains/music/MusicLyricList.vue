<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'
import { nextTick, ref, watch } from 'vue'

import type { SyncedLyricLine } from '@/domains/music/lyric'

const props = withDefaults(
  defineProps<{
    lines: readonly SyncedLyricLine[]
    activeIndex: number
    isLoading?: boolean
    showTranslation?: boolean
    showRomaji?: boolean
    lyricOffsetMs?: number
    active?: boolean
    heightClass?: string
    interactive?: boolean
  }>(),
  {
    isLoading: false,
    showTranslation: true,
    showRomaji: false,
    lyricOffsetMs: 0,
    active: true,
    heightClass: 'h-44',
    interactive: true,
  },
)

const emit = defineEmits<{
  (e: 'seek', seconds: number): void
}>()

const containerRef = ref<HTMLElement | null>(null)

function scrollActiveIntoView(behavior: ScrollBehavior = 'smooth') {
  const idx = props.activeIndex
  const container = containerRef.value
  if (!props.active || idx < 0 || !container) return
  const targetEl = container.querySelector<HTMLElement>(`[data-lyric-idx="${idx}"]`)
  if (!targetEl) return
  const containerRect = container.getBoundingClientRect()
  const targetRect = targetEl.getBoundingClientRect()
  const delta = targetRect.top - containerRect.top - container.clientHeight / 2 + targetRect.height / 2
  container.scrollTo({ top: Math.max(0, container.scrollTop + delta), behavior })
}

watch(
  () => props.activeIndex,
  () => {
    void nextTick(() => scrollActiveIntoView('smooth'))
  },
)

watch(
  [() => props.active, () => props.lines.length],
  ([isActive]) => {
    if (!isActive) return
    void nextTick(() => scrollActiveIntoView('auto'))
  },
  { immediate: true },
)

function handleLineClick(line: SyncedLyricLine) {
  if (!props.interactive) return
  const targetSec = Math.max(0, (line.timeMs - props.lyricOffsetMs) / 1000)
  emit('seek', targetSec)
}
</script>

<template>
  <div
    ref="containerRef"
    :class="props.heightClass"
    class="relative overflow-y-auto scrollbar-thin p-2 space-y-1 text-center"
  >
    <div
      v-if="props.isLoading"
      class="h-full min-h-24 flex-center gap-1.5 text-xs text-muted-foreground"
    >
      <Loader2 class="size-3.5 animate-spin" />
      <span>正在匹配同步歌词...</span>
    </div>

    <template v-else-if="props.lines.length > 0">
      <button
        v-for="(line, idx) in props.lines"
        :key="`${idx}-${line.timeMs}`"
        :data-lyric-idx="idx"
        type="button"
        class="w-full rounded px-2 py-1 transition-colors text-center block"
        :class="[
          props.interactive ? 'cursor-pointer' : 'cursor-default',
          idx === props.activeIndex
            ? 'bg-brand-soft text-foreground font-semibold text-xs'
            : idx < props.activeIndex
              ? 'text-muted-foreground/60 text-[11px] hover:bg-muted/50'
              : 'text-muted-foreground text-[11px] hover:bg-muted/50',
        ]"
        @click="handleLineClick(line)"
      >
        <div
          v-if="props.showRomaji && line.romaji"
          class="text-[10px] font-normal tracking-wide leading-tight mb-0.5 break-words"
          :class="idx === props.activeIndex ? 'text-brand' : 'opacity-75'"
        >
          {{ line.romaji }}
        </div>
        <div class="break-words leading-snug">{{ line.text }}</div>
        <div
          v-if="props.showTranslation && line.translation"
          class="text-[10px] font-normal opacity-80 mt-0.5 break-words leading-snug"
        >
          {{ line.translation }}
        </div>
      </button>
    </template>

    <div
      v-else
      class="h-full min-h-24 flex-center text-xs text-muted-foreground"
    >
      暂未匹配到同步歌词
    </div>
  </div>
</template>
