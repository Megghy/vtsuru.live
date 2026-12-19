<script setup lang="ts">
import { AlertCircle, ChevronDown, RotateCcw, Timer, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Slider } from '@/shared/ui/slider'
import { formatVideoDuration, parseVideoStartTimeInput } from '@/shared/utils/videoCollect'

const MAX_START_SECONDS = 86400

const props = withDefaults(
  defineProps<{
    modelValue?: number
    /** 解析到的视频总时长（秒），> 1 时展示时间轴拖动条 */
    duration?: number
    error?: string | null
  }>(),
  {
    modelValue: undefined,
    duration: 0,
    error: null,
  },
)

const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  'update:modelValue': [value: number | undefined]
  touch: []
  inputError: [error: string | null]
}>()

const inputText = ref('')
const isEditingInput = ref(false)
const localInputError = ref<string | null>(null)

const currentSeconds = computed(() => Math.max(0, Math.floor(props.modelValue ?? 0)))
const safeDuration = computed(() => Math.max(0, Math.floor(props.duration ?? 0)))
const canUseSlider = computed(() => safeDuration.value > 1)
const maxSliderSeconds = computed(() => Math.max(0, safeDuration.value - 1))
const stepUpperBound = computed(() => (canUseSlider.value ? maxSliderSeconds.value : MAX_START_SECONDS))
const clampedSliderValue = computed(() => Math.min(currentSeconds.value, maxSliderSeconds.value))
const displayError = computed(() => localInputError.value ?? props.error ?? null)

function syncInputFromSeconds(sec: number) {
  inputText.value = sec > 0 ? formatVideoDuration(sec) : ''
}

function setInputError(msg: string | null) {
  if (localInputError.value === msg) return
  localInputError.value = msg
  emit('inputError', msg)
}

watch(
  currentSeconds,
  (sec) => {
    if (!isEditingInput.value) {
      syncInputFromSeconds(sec)
    }
  },
  { immediate: true },
)

watch(
  () => props.error,
  (err) => {
    if (err) open.value = true
  },
)

function applySeconds(nextSec: number) {
  const safe = Math.max(0, Math.min(MAX_START_SECONDS, Math.floor(nextSec)))
  setInputError(null)
  emit('touch')
  emit('update:modelValue', safe > 0 ? safe : undefined)
  syncInputFromSeconds(safe)
}

function onSliderUpdate(values?: number[]) {
  if (!values?.length) return
  applySeconds(Math.min(maxSliderSeconds.value, values[0]))
}

function stepSeconds(delta: number) {
  const next = Math.max(0, Math.min(stepUpperBound.value, currentSeconds.value + delta))
  applySeconds(next)
}

function clearStartTime() {
  isEditingInput.value = false
  applySeconds(0)
}

function onTextInput(val: string | number) {
  const raw = String(val)
  inputText.value = raw
  emit('touch')
  const parsed = parseVideoStartTimeInput(raw)
  if (parsed === null) {
    setInputError('时间格式无效，示例：01:30 或 90')
    return
  }
  setInputError(null)
  emit('update:modelValue', parsed > 0 ? parsed : undefined)
}

function commitTextInput() {
  isEditingInput.value = false
  const parsed = parseVideoStartTimeInput(inputText.value)
  if (parsed === null) {
    return
  }
  setInputError(null)
  syncInputFromSeconds(parsed)
}

function reset() {
  isEditingInput.value = false
  setInputError(null)
  inputText.value = ''
}

defineExpose({ reset })

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    const step = event.shiftKey ? 10 : 1
    stepSeconds(event.key === 'ArrowUp' ? step : -step)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    commitTextInput()
  }
}
</script>

<template>
  <div
    class="rounded-lg border transition-colors"
    :class="
      displayError
        ? 'border-destructive/50 bg-destructive/5'
        : open || currentSeconds > 0
          ? 'border-border bg-muted/20'
          : 'border-border/70 bg-muted/10'
    "
  >
    <div class="flex items-center gap-1 pr-1.5">
      <button
        type="button"
        class="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-foreground/90 hover:text-foreground transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        :aria-expanded="open"
        @click="open = !open"
      >
        <span class="flex items-center gap-1.5 min-w-0">
          <Timer class="size-3.5 text-muted-foreground shrink-0" />
          <span class="truncate">指定开始时间</span>
          <Badge
            v-if="currentSeconds > 0 && !open"
            variant="secondary"
            size="xs"
            class="font-mono tabular-nums shrink-0"
          >
            {{ formatVideoDuration(currentSeconds) }}
          </Badge>
        </span>
        <ChevronDown
          class="size-3.5 text-muted-foreground shrink-0 transition-transform duration-150"
          :class="open ? 'rotate-180' : ''"
        />
      </button>

      <Button
        v-if="currentSeconds > 0 && !open"
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label="清空开始时间"
        class="shrink-0 text-muted-foreground hover:text-foreground"
        @click="clearStartTime"
      >
        <X class="size-3.5" />
      </Button>
    </div>

    <div
      v-if="open"
      class="px-3 pb-3 pt-2.5 space-y-3 border-t border-border/50"
    >
      <template v-if="canUseSlider">
        <div class="space-y-1.5">
          <div class="flex-between gap-2 text-xs">
            <div class="flex items-baseline gap-1.5 font-mono tabular-nums">
              <span
                class="text-sm font-semibold"
                :class="currentSeconds > 0 ? 'text-primary' : 'text-foreground'"
              >
                {{ formatVideoDuration(currentSeconds) }}
              </span>
              <span class="text-[11px] text-muted-foreground">/ {{ formatVideoDuration(safeDuration) }}</span>
            </div>

            <Button
              v-if="currentSeconds > 0"
              type="button"
              variant="ghost"
              size="xs"
              class="gap-1 text-muted-foreground hover:text-foreground"
              @click="clearStartTime"
            >
              <RotateCcw class="size-3" />
              从头播放
            </Button>
            <span
              v-else
              class="text-[11px] text-muted-foreground"
            >
              默认从头播放
            </span>
          </div>

          <Slider
            :model-value="[clampedSliderValue]"
            :min="0"
            :max="maxSliderSeconds"
            :step="1"
            aria-label="指定开始时间进度条"
            class="py-1.5"
            @update:model-value="onSliderUpdate"
          />

          <div class="flex-between text-[11px] font-mono tabular-nums text-muted-foreground">
            <span>00:00</span>
            <span>{{ formatVideoDuration(safeDuration) }}</span>
          </div>
        </div>
      </template>

      <div class="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          class="font-mono tabular-nums shrink-0"
          :disabled="currentSeconds <= 0"
          @click="stepSeconds(-5)"
        >
          -5s
        </Button>

        <Input
          :model-value="inputText"
          placeholder="00:00"
          aria-label="精确开始时间"
          class="flex-1 min-w-0 text-center font-mono tabular-nums"
          @focus="isEditingInput = true"
          @blur="commitTextInput"
          @keydown="onInputKeydown"
          @update:model-value="onTextInput"
        />

        <Button
          type="button"
          variant="outline"
          size="xs"
          class="font-mono tabular-nums shrink-0"
          :disabled="currentSeconds >= stepUpperBound"
          @click="stepSeconds(5)"
        >
          +5s
        </Button>

        <Button
          v-if="!canUseSlider && (currentSeconds > 0 || inputText.length > 0)"
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="清空开始时间"
          class="shrink-0 text-muted-foreground hover:text-foreground"
          @click="clearStartTime"
        >
          <X class="size-3.5" />
        </Button>
      </div>

      <p
        v-if="!canUseSlider && !displayError"
        class="text-[11px] text-muted-foreground"
      >
        解析视频链接后可拖动时间轴定位，也可直接输入如 01:30 或秒数。
      </p>

      <div
        v-if="displayError"
        class="flex items-start gap-1.5 text-[11px] text-destructive"
      >
        <AlertCircle class="size-3.5 shrink-0 mt-0.5" />
        <span>{{ displayError }}</span>
      </div>
    </div>
  </div>
</template>
