<script setup lang="ts">
import { FileText, Loader2, Mic, Pause, Play, Volume2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { formatVoiceDuration } from '@/shared/composables/useVoiceRecorder'
import { Button } from '@/shared/ui/button'

const props = withDefaults(
  defineProps<{
    src: string
    durationSeconds?: number | null
    transcript?: string | null
    transcriptStatus?: string | null
    /** 是否展示转写字幕块（默认有转写或转写中时展示） */
    showTranscript?: boolean
    /** 视觉紧凑尺寸，用于回复卡片或窄列表 */
    compact?: boolean
    /** OBS 展板静态/受控模式：不启用本地点击播放，由外部状态控制播放动效 */
    externalPlaying?: boolean
    externalProgress?: number
    readonly?: boolean
    label?: string
  }>(),
  {
    durationSeconds: null,
    transcript: null,
    transcriptStatus: null,
    showTranscript: true,
    compact: false,
    externalPlaying: false,
    externalProgress: 0,
    readonly: false,
    label: '语音留言',
  },
)

const audioEl = ref<HTMLAudioElement>()
const isPlaying = ref(false)
const currentTime = ref(0)
const loadedDuration = ref(0)
const hasError = ref(false)

const effectivePlaying = computed(() => (props.readonly ? props.externalPlaying : isPlaying.value))
const effectiveDuration = computed(() => {
  if (loadedDuration.value > 0 && Number.isFinite(loadedDuration.value)) return loadedDuration.value
  return props.durationSeconds ?? 0
})
const progressPercent = computed(() => {
  if (props.readonly) return Math.min(100, Math.max(0, props.externalProgress * 100))
  if (!effectiveDuration.value) return 0
  return Math.min(100, Math.max(0, (currentTime.value / effectiveDuration.value) * 100))
})

const hasTranscriptText = computed(() => Boolean(props.transcript?.trim()))
const showTranscriptBlock = computed(
  () =>
    props.showTranscript &&
    (hasTranscriptText.value || props.transcriptStatus === 'pending' || props.transcriptStatus === 'failed'),
)

function stop() {
  if (audioEl.value) {
    audioEl.value.pause()
    audioEl.value.currentTime = 0
  }
  isPlaying.value = false
  currentTime.value = 0
}

function togglePlay() {
  if (props.readonly) return
  const el = audioEl.value
  if (!el || !props.src) return
  hasError.value = false
  if (isPlaying.value) {
    el.pause()
  } else {
    void el.play().catch(() => {
      hasError.value = true
      isPlaying.value = false
    })
  }
}

function seek(event: MouseEvent) {
  if (props.readonly || !audioEl.value || !effectiveDuration.value) return
  const target = event.currentTarget as HTMLElement
  const rect = target.getBoundingClientRect()
  if (rect.width <= 0) return
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  audioEl.value.currentTime = ratio * effectiveDuration.value
  currentTime.value = audioEl.value.currentTime
}

watch(
  () => props.src,
  () => {
    stop()
    loadedDuration.value = 0
    hasError.value = false
  },
)

onBeforeUnmount(stop)

defineExpose({ stop })
</script>

<template>
  <div class="voice-audio-player space-y-1.5">
    <audio
      v-if="!readonly && src"
      ref="audioEl"
      :src="src"
      preload="metadata"
      @play="isPlaying = true"
      @pause="isPlaying = false"
      @ended="
        () => {
          isPlaying = false
          currentTime = 0
        }
      "
      @timeupdate="currentTime = audioEl?.currentTime ?? 0"
      @loadedmetadata="
        () => {
          const d = audioEl?.duration ?? 0
          if (Number.isFinite(d) && d > 0) loadedDuration = d
        }
      "
      @error="hasError = true"
    />

    <div
      class="flex items-center gap-2.5 rounded-lg border border-border/80 bg-muted/35"
      :class="compact ? 'px-2.5 py-1.5' : 'px-3 py-2'"
    >
      <Button
        v-if="!readonly"
        type="button"
        variant="secondary"
        size="icon-xs"
        class="shrink-0 rounded-full"
        :aria-label="effectivePlaying ? `暂停${label}` : `播放${label}`"
        @click.stop="togglePlay"
      >
        <Pause
          v-if="effectivePlaying"
          class="size-3.5"
        />
        <Play
          v-else
          class="size-3.5 translate-x-[0.5px]"
        />
      </Button>
      <span
        v-else
        class="size-7 rounded-full flex-center shrink-0 border border-current/20"
        :class="effectivePlaying ? 'bg-primary text-primary-foreground' : 'bg-current/10'"
      >
        <Volume2
          v-if="effectivePlaying"
          class="size-3.5 animate-pulse"
        />
        <Mic
          v-else
          class="size-3.5"
        />
      </span>

      <div class="flex-1 min-w-0 space-y-1">
        <div class="flex-between gap-2 text-[11px]">
          <span class="inline-flex items-center gap-1 font-medium truncate">
            <Mic
              v-if="!readonly"
              class="size-3 shrink-0 opacity-70"
            />
            <span>{{ hasError ? '语音加载失败' : label }}</span>
          </span>
          <span class="font-mono tabular-nums opacity-75 shrink-0">
            <template v-if="effectivePlaying && !readonly && effectiveDuration">
              {{ formatVoiceDuration(currentTime) }} / {{ formatVoiceDuration(effectiveDuration) }}
            </template>
            <template v-else-if="effectiveDuration">
              {{ formatVoiceDuration(effectiveDuration) }}
            </template>
            <template v-else>--:--</template>
          </span>
        </div>

        <div
          class="h-1.5 rounded-full bg-current/15 overflow-hidden"
          :class="{ 'cursor-pointer': !readonly && effectiveDuration > 0 }"
          @click.stop="seek"
        >
          <div
            class="h-full w-full rounded-full bg-primary origin-left transition-transform duration-100"
            :style="{ transform: `scaleX(${progressPercent / 100})` }"
          />
        </div>
      </div>

      <slot name="actions" />
    </div>

    <div
      v-if="showTranscriptBlock"
      class="flex items-start gap-1.5 rounded-md bg-muted/40 border border-border/60 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground"
    >
      <Loader2
        v-if="transcriptStatus === 'pending' && !hasTranscriptText"
        class="size-3.5 shrink-0 mt-0.5 animate-spin"
      />
      <FileText
        v-else
        class="size-3.5 shrink-0 mt-0.5 opacity-75"
      />
      <span
        v-if="hasTranscriptText"
        class="min-w-0 whitespace-pre-wrap break-words text-foreground/85"
      >
        {{ transcript }}
      </span>
      <span v-else-if="transcriptStatus === 'pending'">语音转写中...</span>
      <span v-else-if="transcriptStatus === 'failed'">语音暂未生成文字预览</span>
    </div>
  </div>
</template>
