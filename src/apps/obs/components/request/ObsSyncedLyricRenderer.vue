<script lang="ts">
import type { SyncedLyricLine } from '@/domains/music/lyric'

export interface ObsLyricSongInfo {
  songName: string
  authorText: string
  requester: string
  durationMs: number
  currentMs: number
  nextSongName: string
}

export const OBS_DEMO_LYRIC_LINES: SyncedLyricLine[] = [
  { timeMs: 0, text: '嗚呼、憧れを抱きしめて', romaji: 'aa akogare wo dakishimete', translation: '啊啊 怀抱着心中的憧憬' },
  { timeMs: 4200, text: '好きなことを続けること', romaji: 'suki na koto wo tsuzukeru koto', translation: '将热爱的事情一直坚持下去' },
  { timeMs: 8500, text: 'それは「楽しい」だけじゃない', romaji: 'sore wa tanoshii dake ja nai', translation: '那绝不仅仅是“快乐”而已' },
  {
    timeMs: 13200,
    text: '本当にできる？不安になるけど',
    romaji: 'hontou ni dekiru fuan ni naru kedo',
    translation: '真的能做到吗 虽然也会感到不安',
  },
]
</script>

<script setup lang="ts">
import { Music2 } from 'lucide-vue-next'
import { computed } from 'vue'

import ObsSurfaceShell from '@/apps/obs/components/shared/ObsSurfaceShell.vue'
import type { ObsLyricContentConfig, ObsWidgetAppearance } from '@/apps/obs/core/obsWidgetConfig'

const props = withDefaults(
  defineProps<{
    appearance: ObsWidgetAppearance
    content: ObsLyricContentConfig
    lines: readonly SyncedLyricLine[]
    elapsedMs: number
    isLoading?: boolean
    showTranslation: boolean
    showRomaji: boolean
    visibleLines: number
    songInfo: ObsLyricSongInfo | null
    emptyText?: string
    fallbackPlayingText?: string
    hidden?: boolean
  }>(),
  {
    isLoading: false,
    emptyText: '当前暂无正在演唱曲目',
    fallbackPlayingText: '正在演唱中',
    hidden: false,
  },
)

const activeLineIndex = computed(() => {
  const lines = props.lines
  if (lines.length === 0) return -1
  const current = props.elapsedMs
  let idx = 0
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeMs <= current) idx = i
    else break
  }
  return idx
})

const isInterludeWaiting = computed(() => {
  if (!props.content.showInterludeHint) return false
  const lines = props.lines
  if (lines.length === 0) return false
  const curIdx = activeLineIndex.value
  if (curIdx < 0) return lines[0].timeMs - props.elapsedMs > 5000
  const nextLine = lines[curIdx + 1]
  if (!nextLine) return false
  const gap = nextLine.timeMs - lines[curIdx].timeMs
  return gap > 10000 && props.elapsedMs - lines[curIdx].timeMs > 5500
})

const displayLines = computed(() => {
  const lines = props.lines
  if (lines.length === 0) return []
  const count = props.visibleLines
  const currentIdx = Math.max(0, activeLineIndex.value)
  const before = Math.floor((count - 1) / 2)
  let start = currentIdx - before
  if (start < 0) start = 0
  if (start + count > lines.length) start = Math.max(0, lines.length - count)
  return lines.slice(start, start + count).map((line, offset) => ({
    ...line,
    index: start + offset,
    isCurrent: start + offset === currentIdx,
    isPast: start + offset < currentIdx,
  }))
})

const progressRatio = computed(() => {
  const info = props.songInfo
  if (!info || info.durationMs <= 0) return 0
  return Math.min(1, Math.max(0, info.currentMs / info.durationMs))
})

function formatTime(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
}

const isBare = computed(() => props.appearance.surface.mode === 'bare')
const align = computed(() => props.appearance.layout.align)
const alignJustifyClass = computed(() =>
  align.value === 'center' ? 'justify-center' : align.value === 'right' ? 'justify-end' : 'justify-start',
)
</script>

<template>
  <ObsSurfaceShell
    :appearance="appearance"
    :hidden="hidden"
  >
    <div class="w-full h-full flex flex-col justify-center gap-2 select-none">
      <template v-if="songInfo">
        <!-- 顶部曲目与进度条 -->
        <div
          v-if="content.showSongInfo"
          class="w-full space-y-1.5 pb-1.5"
          :class="!isBare ? 'border-b border-current/12' : ''"
        >
          <div
            class="flex items-center gap-2 min-w-0 flex-wrap"
            :class="align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-between'"
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <Music2 class="size-[0.9em] text-[var(--obs-accent)] shrink-0" />
              <span class="font-bold text-[0.95em] truncate">{{ songInfo.songName }}</span>
              <span
                v-if="songInfo.authorText"
                class="text-[0.82em] text-[var(--obs-muted)] truncate"
              >
                - {{ songInfo.authorText }}
              </span>
            </div>
            <span
              v-if="content.showRequester && songInfo.requester"
              class="text-[0.76em] text-[var(--obs-muted)] shrink-0"
            >
              点歌：{{ songInfo.requester }}
            </span>
          </div>

          <div
            v-if="content.showProgress && songInfo.durationMs > 0"
            class="flex items-center gap-2 text-[0.72em] text-[var(--obs-muted)]"
          >
            <span>{{ formatTime(songInfo.currentMs) }}</span>
            <div class="flex-1 h-1 rounded-full bg-current/15 overflow-hidden">
              <div
                class="h-full rounded-full bg-[var(--obs-accent)] transition-all duration-200"
                :style="{ width: `${(progressRatio * 100).toFixed(1)}%` }"
              />
            </div>
            <span>{{ formatTime(songInfo.durationMs) }}</span>
          </div>
        </div>

        <!-- 同步歌词主区域 -->
        <div
          v-if="displayLines.length > 0"
          class="w-full space-y-2 py-0.5"
        >
          <div
            v-if="isInterludeWaiting"
            class="flex items-center gap-1.5 text-[0.75em] text-[var(--obs-accent)]"
            :class="alignJustifyClass"
          >
            <span class="size-1.5 rounded-full bg-current animate-bounce" />
            <span class="size-1.5 rounded-full bg-current animate-bounce [animation-delay:120ms]" />
            <span class="size-1.5 rounded-full bg-current animate-bounce [animation-delay:240ms]" />
            <span class="ml-1 opacity-85">间奏中</span>
          </div>

          <div
            v-for="line in displayLines"
            :key="`${line.timeMs}-${line.index}`"
            class="transition-all duration-200"
            :style="{
              fontSize: line.isCurrent ? `${content.currentScale}em` : '0.88em',
              opacity: line.isCurrent ? 1 : line.isPast ? 0.45 : 0.72,
              fontWeight: line.isCurrent ? 700 : 500,
            }"
          >
            <div
              v-if="showRomaji && line.romaji"
              class="font-normal tracking-wide leading-tight mb-0.5 text-[var(--obs-accent)] break-words opacity-90"
              :style="{ fontSize: `${content.romajiScale}em` }"
            >
              {{ line.romaji }}
            </div>
            <div class="break-words leading-snug">{{ line.text }}</div>
            <div
              v-if="showTranslation && line.translation"
              class="font-normal mt-0.5 text-[var(--obs-muted)] break-words leading-snug"
              :style="{ fontSize: `${content.translationScale}em` }"
            >
              {{ line.translation }}
            </div>
          </div>
        </div>

        <!-- 无同步歌词降级 -->
        <div
          v-else
          class="py-2 text-[0.86em] text-[var(--obs-muted)]"
        >
          <template v-if="isLoading">正在加载同步歌词…</template>
          <template v-else>
            {{ fallbackPlayingText
            }}{{
              content.showNextSongPreview && songInfo.nextSongName
                ? ` · 下一首：${songInfo.nextSongName}`
                : ''
            }}
          </template>
        </div>
      </template>

      <div
        v-else-if="content.showEmptyState"
        class="py-2 text-[0.88em] text-[var(--obs-muted)] flex items-center gap-1.5"
        :class="alignJustifyClass"
      >
        <Music2 class="size-[0.95em] shrink-0" />
        <span>{{ emptyText }}</span>
      </div>
    </div>
  </ObsSurfaceShell>
</template>
