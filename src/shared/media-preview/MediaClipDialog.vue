<script lang="ts">
let clipDialogInstanceSeq = 0
</script>
<script setup lang="ts">
import {
  Film,
  Loader2,
  Music2,
  Pause,
  Play,
  Repeat,
  Scissors,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import WaveSurfer from 'wavesurfer.js'
import RegionsPlugin, { type Region } from 'wavesurfer.js/plugins/regions'
import TimelinePlugin from 'wavesurfer.js/plugins/timeline'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { NumberField } from '@/shared/ui/number-field'
import { Progress } from '@/shared/ui/progress'
import { Switch } from '@/shared/ui/switch'
import { toast } from '@/shared/utils'

import {
  clipMediaFile,
  detectMediaKindFromFile,
  extractAudioPeaks,
  extractVideoFilmstrip,
  formatClockTime,
  inspectMediaFile,
  PREVIEW_MAX_BYTES,
  type MediaClipResult,
  type PreviewMediaKind,
} from './mediaClipEngine'
import { claimPreviewPlayback, registerPreviewMediaStopper } from './previewAudioHub'

const props = withDefaults(
  defineProps<{
    file: File | null
    maxBytes?: number
    recommendedMaxSec?: number
  }>(),
  {
    maxBytes: PREVIEW_MAX_BYTES,
    recommendedMaxSec: 60,
  },
)

const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{
  confirm: [result: MediaClipResult]
}>()

const stopperId = `shared-media-clip-dialog-${++clipDialogInstanceSeq}`
const MIN_CLIP_SEC = 1

const kind = ref<PreviewMediaKind>('audio')
const duration = ref(0)
const startSec = ref(0)
const endSec = ref(30)
const currentTime = ref(0)
const isPlaying = ref(false)
const loopSelection = ref(true)
const enableFade = ref(true)
const zoomPxPerSec = ref(0)
const loadingMedia = ref(false)
const exporting = ref(false)
const exportProgress = ref(0)
const objectUrl = ref('')
const filmstrip = ref<string[]>([])

const waveformEl = ref<HTMLElement>()
const timelineEl = ref<HTMLElement>()
const videoEl = ref<HTMLVideoElement>()
const videoTrackEl = ref<HTMLElement>()

let ws: WaveSurfer | null = null
let activeRegion: Region | null = null
let syncingRegion = false
let dragMode: 'start' | 'end' | 'move' | null = null
let dragOriginX = 0
let dragOriginStart = 0
let dragOriginEnd = 0
let loadSeq = 0

const clipDuration = computed(() => Math.max(0, endSec.value - startSec.value))
const canExport = computed(
  () => Boolean(props.file) && !loadingMedia.value && !exporting.value && clipDuration.value >= MIN_CLIP_SEC,
)
const presets = computed(() => [15, 30, 60].filter((sec) => duration.value > sec + 0.5))

const startPct = computed(() => (duration.value > 0 ? `${Math.min(100, (startSec.value / duration.value) * 100)}%` : '0%'))
const endPct = computed(() => (duration.value > 0 ? `${Math.min(100, (endSec.value / duration.value) * 100)}%` : '100%'))
const playheadPct = computed(() =>
  duration.value > 0 ? `${Math.min(100, (currentTime.value / duration.value) * 100)}%` : '0%',
)

function clampRange(nextStart: number, nextEnd: number) {
  const total = Math.max(MIN_CLIP_SEC, duration.value)
  let s = Math.max(0, Math.min(nextStart, total - MIN_CLIP_SEC))
  let e = Math.max(s + MIN_CLIP_SEC, Math.min(nextEnd, total))
  s = Number(s.toFixed(1))
  e = Number(e.toFixed(1))
  startSec.value = s
  endSec.value = e
  syncRegionFromState()
}

function syncRegionFromState() {
  if (!activeRegion || syncingRegion) return
  syncingRegion = true
  try {
    activeRegion.setOptions({ start: startSec.value, end: endSec.value })
  } finally {
    syncingRegion = false
  }
}

function pauseInternal() {
  if (ws && ws.isPlaying()) ws.pause()
  if (videoEl.value && !videoEl.value.paused) videoEl.value.pause()
  isPlaying.value = false
}

const unregisterStopper = registerPreviewMediaStopper(stopperId, pauseInternal)

function cleanupResources() {
  pauseInternal()
  if (ws) {
    ws.destroy()
    ws = null
  }
  activeRegion = null
  if (objectUrl.value) {
    URL.revokeObjectURL(objectUrl.value)
    objectUrl.value = ''
  }
  for (const frame of filmstrip.value) {
    if (frame.startsWith('blob:')) URL.revokeObjectURL(frame)
  }
  filmstrip.value = []
}

async function initAudioWaveSurfer(peaks: number[] | null, url: string, totalSec: number, seq: number) {
  if (!waveformEl.value || !timelineEl.value || seq !== loadSeq) return

  const regions = RegionsPlugin.create()
  const timeline = TimelinePlugin.create({
    container: timelineEl.value,
    height: 18,
    style: {
      fontSize: '10px',
      color: 'var(--muted-foreground)',
    },
  })

  const instance = WaveSurfer.create({
    container: waveformEl.value,
    url,
    peaks: peaks ? [peaks] : undefined,
    duration: totalSec > 0 ? totalSec : undefined,
    height: 92,
    waveColor: 'rgba(128, 128, 148, 0.45)',
    progressColor: 'rgba(236, 72, 153, 0.85)',
    cursorColor: 'rgba(236, 72, 153, 0.95)',
    cursorWidth: 2,
    barWidth: 2,
    barGap: 1.5,
    barRadius: 2,
    normalize: true,
    autoScroll: true,
    autoCenter: true,
    dragToSeek: true,
    plugins: [regions, timeline],
  })

  ws = instance

  const createSelectionRegion = (total: number) => {
    regions.clearRegions()
    const initEnd = Math.min(total, props.recommendedMaxSec)
    startSec.value = 0
    endSec.value = Number(Math.max(MIN_CLIP_SEC, initEnd).toFixed(1))
    activeRegion = regions.addRegion({
      start: startSec.value,
      end: endSec.value,
      color: 'rgba(236, 72, 153, 0.22)',
      drag: true,
      resize: true,
      minLength: MIN_CLIP_SEC,
    })
  }

  instance.on('ready', (d) => {
    if (seq !== loadSeq) return
    if (Number.isFinite(d) && d > 0) duration.value = d
    createSelectionRegion(duration.value)
  })

  instance.on('timeupdate', (t) => {
    currentTime.value = t
    if (instance.isPlaying() && t >= endSec.value) {
      if (loopSelection.value) {
        instance.setTime(startSec.value)
      } else {
        instance.pause()
        instance.setTime(startSec.value)
      }
    }
  })

  instance.on('play', () => {
    claimPreviewPlayback(stopperId)
    isPlaying.value = true
  })

  instance.on('pause', () => {
    isPlaying.value = false
  })

  regions.on('region-updated', (region) => {
    if (syncingRegion) return
    syncingRegion = true
    try {
      startSec.value = Number(Math.max(0, region.start).toFixed(1))
      endSec.value = Number(Math.min(duration.value, Math.max(region.start + MIN_CLIP_SEC, region.end)).toFixed(1))
    } finally {
      syncingRegion = false
    }
  })

  regions.on('region-clicked', (region, e) => {
    e.stopPropagation()
    claimPreviewPlayback(stopperId)
    region.play()
  })
}

async function initMedia(file: File) {
  const seq = ++loadSeq
  cleanupResources()
  loadingMedia.value = true
  zoomPxPerSec.value = 0
  currentTime.value = 0

  try {
    const info = await inspectMediaFile(file)
    if (seq !== loadSeq || !open.value) return
    kind.value = info.kind
    duration.value = Math.max(MIN_CLIP_SEC, info.duration)
    startSec.value = 0
    endSec.value = Number(Math.min(duration.value, props.recommendedMaxSec).toFixed(1))
    objectUrl.value = URL.createObjectURL(file)

    if (info.kind === 'audio') {
      const peaks = await extractAudioPeaks(file, 260)
      if (seq !== loadSeq || !open.value) return
      // 先退出 loading 挂载并展示波形容器，确保 WaveSurfer 初始化时容器有真实宽度
      loadingMedia.value = false
      await nextTick()
      if (seq !== loadSeq || !open.value) return
      await initAudioWaveSurfer(peaks, objectUrl.value, duration.value, seq)
    } else {
      const frames = await extractVideoFilmstrip(file, 10, 56)
      if (seq !== loadSeq || !open.value) {
        for (const frame of frames) {
          if (frame.startsWith('blob:')) URL.revokeObjectURL(frame)
        }
        return
      }
      filmstrip.value = frames
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '加载媒体文件失败')
    open.value = false
  } finally {
    if (seq === loadSeq) loadingMedia.value = false
  }
}

watch(
  () => [open.value, props.file] as const,
  ([isOpen, file]) => {
    if (isOpen && file) {
      kind.value = detectMediaKindFromFile(file) ?? 'audio'
      void initMedia(file)
    } else if (!isOpen) {
      loadSeq++
      cleanupResources()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  loadSeq++
  unregisterStopper()
  cleanupResources()
})

function togglePlaySelection() {
  if (kind.value === 'audio' && ws) {
    if (ws.isPlaying()) {
      ws.pause()
      return
    }
    claimPreviewPlayback(stopperId)
    const now = ws.getCurrentTime()
    if (now < startSec.value || now >= endSec.value - 0.1) {
      ws.setTime(startSec.value)
    }
    void ws.play()
    return
  }

  const video = videoEl.value
  if (!video) return
  if (!video.paused) {
    video.pause()
    return
  }
  claimPreviewPlayback(stopperId)
  if (video.currentTime < startSec.value || video.currentTime >= endSec.value - 0.1) {
    video.currentTime = startSec.value
  }
  void video.play()
}

function seekTo(sec: number) {
  const clamped = Math.max(0, Math.min(duration.value, sec))
  currentTime.value = clamped
  if (kind.value === 'audio' && ws) {
    ws.setTime(clamped)
  } else if (videoEl.value) {
    videoEl.value.currentTime = clamped
  }
}

function applyPresetDuration(lenSec: number) {
  const nextEnd = Math.min(duration.value, startSec.value + lenSec)
  const nextStart = nextEnd - startSec.value < lenSec ? Math.max(0, nextEnd - lenSec) : startSec.value
  clampRange(nextStart, nextEnd)
  seekTo(startSec.value)
}

function markStartHere() {
  const t = Number(currentTime.value.toFixed(1))
  if (t >= endSec.value - MIN_CLIP_SEC) {
    clampRange(t, Math.min(duration.value, t + Math.min(props.recommendedMaxSec, 30)))
  } else {
    clampRange(t, endSec.value)
  }
}

function markEndHere() {
  const t = Number(currentTime.value.toFixed(1))
  if (t <= startSec.value + MIN_CLIP_SEC) {
    clampRange(Math.max(0, t - Math.min(props.recommendedMaxSec, 30)), t)
  } else {
    clampRange(startSec.value, t)
  }
}

function adjustZoom(delta: number) {
  if (!ws || duration.value <= 0) return
  const next = Math.max(0, Math.min(240, zoomPxPerSec.value + delta))
  zoomPxPerSec.value = next
  ws.zoom(next)
}

function onVideoTimeUpdate() {
  const video = videoEl.value
  if (!video) return
  currentTime.value = video.currentTime
  if (!video.paused && video.currentTime >= endSec.value) {
    if (loopSelection.value) {
      video.currentTime = startSec.value
    } else {
      video.pause()
      video.currentTime = startSec.value
    }
  }
}

function onVideoPlay() {
  claimPreviewPlayback(stopperId)
  isPlaying.value = true
}

function onVideoPause() {
  isPlaying.value = false
}

function secFromTrackPointer(e: PointerEvent): number {
  const rect = videoTrackEl.value?.getBoundingClientRect()
  if (!rect || rect.width <= 0 || duration.value <= 0) return 0
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
  return Number((ratio * duration.value).toFixed(1))
}

function startVideoDrag(mode: 'start' | 'end' | 'move', e: PointerEvent) {
  dragMode = mode
  dragOriginX = e.clientX
  dragOriginStart = startSec.value
  dragOriginEnd = endSec.value
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onVideoTrackPointerMove(e: PointerEvent) {
  if (!dragMode || !videoTrackEl.value || duration.value <= 0) return
  if (dragMode === 'start') {
    const t = secFromTrackPointer(e)
    clampRange(Math.min(t, endSec.value - MIN_CLIP_SEC), endSec.value)
    seekTo(startSec.value)
  } else if (dragMode === 'end') {
    const t = secFromTrackPointer(e)
    clampRange(startSec.value, Math.max(t, startSec.value + MIN_CLIP_SEC))
    seekTo(endSec.value)
  } else {
    const rect = videoTrackEl.value.getBoundingClientRect()
    const deltaSec = ((e.clientX - dragOriginX) / Math.max(1, rect.width)) * duration.value
    const len = dragOriginEnd - dragOriginStart
    const nextStart = Math.max(0, Math.min(duration.value - len, dragOriginStart + deltaSec))
    clampRange(nextStart, nextStart + len)
    seekTo(startSec.value)
  }
}

function endVideoDrag() {
  dragMode = null
}

function onVideoTrackClick(e: PointerEvent) {
  if (dragMode) return
  seekTo(secFromTrackPointer(e))
}

async function handleConfirmClip() {
  if (!props.file || !canExport.value) return
  pauseInternal()
  exporting.value = true
  exportProgress.value = 0

  try {
    const result = await clipMediaFile({
      file: props.file,
      kind: kind.value,
      startSec: startSec.value,
      endSec: endSec.value,
      fadeInSec: enableFade.value ? 0.5 : 0,
      fadeOutSec: enableFade.value ? 0.8 : 0,
      maxBytes: props.maxBytes,
      onProgress: (p) => {
        exportProgress.value = Math.round(p * 100)
      },
    })

    if (result.file.size > props.maxBytes) {
      const limitMb = Math.round(props.maxBytes / (1024 * 1024))
      toast.error(`裁剪结果仍超出 ${limitMb}MB 上限，请适当缩短片段时长`)
      return
    }

    emit('confirm', result)
    open.value = false
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '裁剪导出失败')
  } finally {
    exporting.value = false
    exportProgress.value = 0
  }
}
</script>

<template>
  <Dialog
    :open="open"
    @update:open="(val) => !exporting && (open = val)"
  >
    <DialogContent class="sm:max-w-2xl flex flex-col gap-4 p-5">
      <DialogHeader class="space-y-1">
        <DialogTitle class="flex items-center gap-2 text-sm">
          <Scissors class="size-4 text-primary" />
          <span>裁剪{{ kind === 'video' ? '试看视频' : '试听音频' }}片段</span>
          <Badge
            v-if="props.file"
            variant="secondary"
            size="xs"
            class="max-w-60 truncate font-normal"
          >
            <component
              :is="kind === 'video' ? Film : Music2"
              class="size-3 mr-1 shrink-0"
            />
            <span class="truncate">{{ props.file.name }}</span>
          </Badge>
        </DialogTitle>
      </DialogHeader>

      <div
        v-if="loadingMedia"
        class="flex-center flex-col gap-2 py-12 text-xs text-muted-foreground"
      >
        <Loader2 class="size-5 animate-spin text-primary" />
        <span>正在解析媒体波形与帧信息...</span>
      </div>

      <div
        v-else
        class="space-y-4"
      >
        <!-- 视频画面预览 -->
        <div
          v-if="kind === 'video'"
          class="rounded-lg overflow-hidden bg-black/90 border border-border/70 flex-center max-h-64"
        >
          <video
            ref="videoEl"
            :src="objectUrl"
            playsinline
            class="max-h-64 w-full object-contain"
            @timeupdate="onVideoTimeUpdate"
            @play="onVideoPlay"
            @pause="onVideoPause"
          />
        </div>

        <!-- 音频波形时间轴（WaveSurfer v8 + Regions + Timeline） -->
        <div
          v-if="kind === 'audio'"
          class="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2"
        >
          <div class="flex-between text-[11px] text-muted-foreground">
            <span class="font-mono tabular-nums">
              当前 {{ formatClockTime(currentTime, true) }} / {{ formatClockTime(duration, true) }}
            </span>
            <div class="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="缩小波形"
                :disabled="zoomPxPerSec <= 0"
                @click="adjustZoom(-40)"
              >
                <ZoomOut class="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="放大波形"
                :disabled="zoomPxPerSec >= 240"
                @click="adjustZoom(40)"
              >
                <ZoomIn class="size-3.5" />
              </Button>
            </div>
          </div>
          <div
            ref="waveformEl"
            class="w-full overflow-x-auto scrollbar-thin rounded"
          />
          <div
            ref="timelineEl"
            class="w-full"
          />
        </div>

        <!-- 视频胶片时间轴 -->
        <div
          v-else
          class="rounded-lg border border-border/80 bg-muted/20 p-3 space-y-2"
        >
          <div class="flex-between text-[11px] text-muted-foreground font-mono tabular-nums">
            <span>当前 {{ formatClockTime(currentTime, true) }} / {{ formatClockTime(duration, true) }}</span>
            <span>拖拽高亮框或两侧手柄调整片段</span>
          </div>
          <div
            ref="videoTrackEl"
            class="relative h-14 rounded-md overflow-hidden bg-muted select-none touch-none cursor-pointer border border-border/60"
            @click="onVideoTrackClick"
            @pointermove="onVideoTrackPointerMove"
            @pointerup="endVideoDrag"
            @pointercancel="endVideoDrag"
          >
            <!-- 胶片缩略图 -->
            <div class="absolute inset-0 flex">
              <img
                v-for="(src, idx) in filmstrip"
                :key="idx"
                :src="src"
                alt=""
                draggable="false"
                class="h-full flex-1 object-cover pointer-events-none"
              />
            </div>

            <!-- 左右未选中区域暗化 -->
            <div
              class="absolute inset-y-0 left-0 bg-black/55 pointer-events-none"
              :style="{ width: startPct }"
            />
            <div
              class="absolute inset-y-0 right-0 bg-black/55 pointer-events-none"
              :style="{ left: endPct }"
            />

            <!-- 选中区域 -->
            <div
              class="absolute inset-y-0 border-y-2 border-primary bg-primary/15 cursor-grab active:cursor-grabbing"
              :style="{ left: startPct, right: `calc(100% - ${endPct})` }"
              @pointerdown.stop="startVideoDrag('move', $event)"
            />

            <!-- 左手柄 -->
            <button
              type="button"
              aria-label="调整起点"
              class="absolute inset-y-0 w-3 -translate-x-1/2 bg-primary hover:bg-primary/90 cursor-ew-resize flex-center rounded-l"
              :style="{ left: startPct }"
              @pointerdown.stop="startVideoDrag('start', $event)"
            >
              <span class="w-0.5 h-5 rounded-full bg-primary-foreground/90" />
            </button>

            <!-- 右手柄 -->
            <button
              type="button"
              aria-label="调整终点"
              class="absolute inset-y-0 w-3 -translate-x-1/2 bg-primary hover:bg-primary/90 cursor-ew-resize flex-center rounded-r"
              :style="{ left: endPct }"
              @pointerdown.stop="startVideoDrag('end', $event)"
            >
              <span class="w-0.5 h-5 rounded-full bg-primary-foreground/90" />
            </button>

            <!-- 播放头 -->
            <div
              class="absolute inset-y-0 w-0.5 bg-white shadow pointer-events-none"
              :style="{ left: playheadPct }"
            />
          </div>
        </div>

        <!-- 播放与快捷截取工具栏 -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <Button
              type="button"
              variant="secondary"
              @click="togglePlaySelection"
            >
              <Pause
                v-if="isPlaying"
                class="size-3.5 mr-1"
              />
              <Play
                v-else
                class="size-3.5 mr-1"
              />
              {{ isPlaying ? '暂停' : '试听选区' }}
            </Button>

            <Button
              type="button"
              :variant="loopSelection ? 'default' : 'outline'"
              size="icon-sm"
              aria-label="循环试听选区"
              @click="loopSelection = !loopSelection"
            >
              <Repeat class="size-3.5" />
            </Button>

            <Button
              type="button"
              variant="outline"
              @click="markStartHere"
            >
              设为起点
            </Button>
            <Button
              type="button"
              variant="outline"
              @click="markEndHere"
            >
              设为终点
            </Button>
          </div>

          <div
            v-if="presets.length"
            class="flex items-center gap-1"
          >
            <Button
              v-for="sec in presets"
              :key="sec"
              type="button"
              variant="ghost"
              size="xs"
              @click="applyPresetDuration(sec)"
            >
              {{ sec }}s
            </Button>
          </div>
        </div>

        <!-- 精确起止秒数 + 音频淡入淡出 -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end p-3 rounded-lg bg-muted/25 border border-border/60">
          <div class="space-y-1 min-w-0">
            <span class="text-[11px] text-muted-foreground block">开始时间 (秒)</span>
            <NumberField
              :model-value="startSec"
              :min="0"
              :max="Math.max(0, endSec - MIN_CLIP_SEC)"
              :step="0.5"
              @update:model-value="(v) => clampRange(Number(v ?? 0), endSec)"
            />
          </div>
          <div class="space-y-1 min-w-0">
            <span class="text-[11px] text-muted-foreground block">结束时间 (秒)</span>
            <NumberField
              :model-value="endSec"
              :min="Math.min(duration, startSec + MIN_CLIP_SEC)"
              :max="duration"
              :step="0.5"
              @update:model-value="(v) => clampRange(startSec, Number(v ?? duration))"
            />
          </div>
          <div class="flex items-center justify-between gap-2 pb-1">
            <div class="space-y-0.5">
              <span class="text-xs font-medium block">首尾平滑淡入淡出</span>
              <span class="text-[11px] text-muted-foreground block">消除起止点切音爆声</span>
            </div>
            <Switch
              :checked="enableFade"
              @update:checked="enableFade = $event"
            />
          </div>
        </div>

        <div
          v-if="exporting"
          class="space-y-1.5"
        >
          <div class="flex-between text-xs text-muted-foreground">
            <span>正在浏览器本地裁剪并压缩片段...</span>
            <span class="font-mono tabular-nums">{{ exportProgress }}%</span>
          </div>
          <Progress :model-value="exportProgress" />
        </div>
      </div>

      <DialogFooter class="flex-between sm:justify-between border-t border-border/60 pt-3">
        <div class="text-xs text-muted-foreground font-mono tabular-nums">
          已选 {{ formatClockTime(clipDuration, true) }}（建议 ≤ {{ recommendedMaxSec }}s · 上限 {{ Math.round(maxBytes / (1024 * 1024)) }}MB）
        </div>
        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            :disabled="exporting"
            @click="open = false"
          >
            取消
          </Button>
          <Button
            type="button"
            :disabled="!canExport"
            :loading="exporting"
            @click="handleConfirmClip"
          >
            <Scissors class="size-3.5 mr-1" />
            裁剪并上传
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
