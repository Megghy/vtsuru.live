<script setup lang="ts">
import { Mic, Pause, Play, RotateCcw, Square, Trash2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { formatVoiceDuration, useVoiceRecorder, type RecordedVoice } from '@/shared/composables/useVoiceRecorder'
import { Button } from '@/shared/ui/button'

const props = withDefaults(
  defineProps<{
    maxDurationSeconds?: number
    disabled?: boolean
    removeDisabled?: boolean
    disabledReason?: string | null
    /** 编辑已有语音时展示占位信息 */
    existingVoiceUrl?: string | null
    existingDurationSeconds?: number | null
    compact?: boolean
    label?: string
  }>(),
  {
    maxDurationSeconds: 60,
    disabled: false,
    removeDisabled: false,
    disabledReason: null,
    existingVoiceUrl: null,
    existingDurationSeconds: null,
    compact: false,
    label: '录制语音',
  },
)

const emit = defineEmits<{
  change: [voice: RecordedVoice | null]
  recordingChange: [recording: boolean]
  removeExisting: []
  error: [message: string]
}>()

const audioEl = ref<HTMLAudioElement>()
const isPlaying = ref(false)
const currentTime = ref(0)
const audioDuration = ref(0)

const recorder = useVoiceRecorder({
  maxDurationSeconds: () => Math.max(5, Math.min(120, props.maxDurationSeconds || 60)),
  onError: (msg) => emit('error', msg),
  onRecorded: (voice) => emit('change', voice),
})

const activeUrl = computed(() => recorder.recorded.value?.url || props.existingVoiceUrl || null)
const activeDuration = computed(() => {
  if (audioDuration.value > 0 && Number.isFinite(audioDuration.value)) return audioDuration.value
  return recorder.recorded.value?.durationSeconds ?? props.existingDurationSeconds ?? 0
})
const hasExistingOnly = computed(() => !recorder.recorded.value && Boolean(props.existingVoiceUrl))
const progressPercent = computed(() => {
  if (!activeDuration.value) return 0
  return Math.min(100, Math.max(0, (currentTime.value / activeDuration.value) * 100))
})

// 9 根实时音量柱，靠中间略高形成自然频谱轮廓
const LEVEL_WEIGHTS = [0.4, 0.65, 0.85, 1, 0.95, 1, 0.8, 0.6, 0.45]

function stopAudio() {
  if (audioEl.value) {
    audioEl.value.pause()
    audioEl.value.currentTime = 0
  }
  isPlaying.value = false
  currentTime.value = 0
}

function togglePlay() {
  const el = audioEl.value
  if (!el || !activeUrl.value) return
  if (isPlaying.value) {
    el.pause()
  } else {
    void el.play().catch(() => {
      emit('error', '语音播放失败')
    })
  }
}

function handleRemove() {
  stopAudio()
  if (recorder.recorded.value) {
    recorder.clearRecorded()
    emit('change', null)
  } else if (props.existingVoiceUrl) {
    emit('removeExisting')
  }
}

async function handleReRecord() {
  stopAudio()
  recorder.clearRecorded()
  emit('change', null)
  await recorder.start()
}

function clear() {
  stopAudio()
  recorder.cancel()
  recorder.clearRecorded()
  emit('change', null)
}

watch(
  () => recorder.isRecording.value || recorder.isStarting.value,
  (active) => emit('recordingChange', active),
)

watch(activeUrl, () => {
  stopAudio()
  audioDuration.value = 0
})

onBeforeUnmount(stopAudio)

const isBusyRecording = computed(() => recorder.isRecording.value || recorder.isStarting.value)

defineExpose({
  clear,
  isRecording: isBusyRecording,
  recorded: recorder.recorded,
})
</script>

<template>
  <div
    class="voice-recorder rounded-lg border border-border/80 bg-muted/25 transition-colors"
    :class="[
      compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
      recorder.isRecording.value ? 'border-rose-500/60 bg-rose-500/[0.04]' : '',
    ]"
  >
    <audio
      v-if="activeUrl"
      ref="audioEl"
      :src="activeUrl"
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
          if (Number.isFinite(d) && d > 0) audioDuration = d
        }
      "
    />

    <!-- 录音中 -->
    <div
      v-if="recorder.isRecording.value"
      class="flex items-center gap-2.5 flex-wrap"
    >
      <span class="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
        <span class="size-2 rounded-full bg-rose-500 animate-pulse" />
        录音中
      </span>

      <div
        class="flex items-center gap-0.5 h-5"
        aria-hidden="true"
      >
        <span
          v-for="(w, idx) in LEVEL_WEIGHTS"
          :key="idx"
          class="w-0.5 rounded-full bg-rose-500/80 transition-all duration-75"
          :style="{ height: `${Math.max(4, Math.round(4 + recorder.level.value * w * 14))}px` }"
        />
      </div>

      <span class="text-xs font-mono tabular-nums text-foreground">
        {{ formatVoiceDuration(recorder.elapsedSeconds.value) }}
        <span class="text-muted-foreground">/ {{ formatVoiceDuration(maxDurationSeconds) }}</span>
      </span>

      <div class="ml-auto flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          @click="recorder.cancel()"
        >
          取消
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="xs"
          class="gap-1"
          @click="recorder.stop()"
        >
          <Square class="size-3 fill-current" />
          完成
        </Button>
      </div>
    </div>

    <!-- 已有录好的语音或历史语音 -->
    <div
      v-else-if="activeUrl"
      class="flex items-center gap-2.5"
    >
      <Button
        type="button"
        variant="secondary"
        size="icon-xs"
        class="shrink-0 rounded-full"
        :aria-label="isPlaying ? '暂停试听' : '播放试听'"
        @click="togglePlay"
      >
        <Pause
          v-if="isPlaying"
          class="size-3.5"
        />
        <Play
          v-else
          class="size-3.5 translate-x-[0.5px]"
        />
      </Button>

      <div class="flex-1 min-w-0 space-y-1">
        <div class="flex-between gap-2 text-[11px]">
          <span class="font-medium text-foreground truncate">
            {{ hasExistingOnly ? '已附语音回复' : '语音已就绪' }}
          </span>
          <span class="font-mono tabular-nums text-muted-foreground shrink-0">
            {{ isPlaying ? formatVoiceDuration(currentTime) : formatVoiceDuration(activeDuration) }}
            <template v-if="isPlaying && activeDuration"> / {{ formatVoiceDuration(activeDuration) }}</template>
          </span>
        </div>
        <div class="h-1.5 rounded-full bg-border/80 overflow-hidden">
          <div
            class="h-full w-full rounded-full bg-primary origin-left transition-transform duration-100"
            :style="{ transform: `scaleX(${progressPercent / 100})` }"
          />
        </div>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          :disabled="disabled || recorder.isStarting.value || !recorder.isSupported.value"
          aria-label="重新录制"
          @click="handleReRecord"
        >
          <RotateCcw class="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          class="text-muted-foreground hover:text-destructive"
          :disabled="removeDisabled"
          aria-label="移除语音"
          @click="handleRemove"
        >
          <Trash2 class="size-3.5" />
        </Button>
      </div>
    </div>

    <!-- 待录音状态 -->
    <div
      v-else
      class="flex items-center justify-between gap-2 flex-wrap"
    >
      <div class="flex items-center gap-2 min-w-0">
        <Button
          type="button"
          variant="outline"
          size="xs"
          class="gap-1.5 shrink-0"
          :disabled="disabled || recorder.isStarting.value || !recorder.isSupported.value"
          @click="recorder.start()"
        >
          <Mic class="size-3.5" />
          {{ label }}
        </Button>
        <span
          v-if="disabledReason"
          class="text-[11px] text-muted-foreground truncate"
        >
          {{ disabledReason }}
        </span>
        <span
          v-else-if="!recorder.isSupported.value"
          class="text-[11px] text-muted-foreground"
        >
          当前浏览器不支持录音
        </span>
      </div>
      <span class="text-[11px] text-muted-foreground tabular-nums shrink-0">
        最长 {{ maxDurationSeconds }} 秒
      </span>
    </div>
  </div>
</template>
