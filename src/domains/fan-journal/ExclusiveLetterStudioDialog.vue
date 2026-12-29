<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import { format } from 'date-fns'
import { saveAs } from 'file-saver'
import {
  Check,
  Download,
  ImagePlus,
  Loader2,
  MailOpen,
  Maximize2,
  Mic,
  Pause,
  Pipette,
  Play,
  RotateCcw,
  SkipForward,
  Video,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, reactive, ref, toRaw, watch } from 'vue'

import { useAccount } from '@/api/account'
import { ensureThankYouTemplateFonts, waitForThankYouFonts } from '@/domains/thank-you/fonts'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Progress } from '@/shared/ui/progress'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { toast } from '@/shared/utils'

import { getUserErrorMessage } from '@/shared/utils/userError'
import { extractPaletteFromImage } from './colorExtract'
import { renderLetterFrame, type LetterRenderAssets } from './letterRenderer'
import {
  AVATAR_FRAMES,
  getLetterAspectSpec,
  getLetterSkin,
  LETTER_ASPECT_SPECS,
  LETTER_IDENTITY_OPTIONS,
  LETTER_SKINS,
  WAX_SEALS,
  type AvatarFrameId,
  type ExclusiveLetterConfig,
  type LetterAspectRatio,
  type LetterIdentityBadge,
  type LetterSkinId,
  type WaxSealId,
} from './types'
import {
  JOURNAL_FONT_FAMILIES,
  loadImageElement,
  readFileAsDataUrl,
  resolveExportableImage,
  sanitizeFileName,
} from './utils'

const props = withDefaults(
  defineProps<{
    initialRecipientName?: string
    initialAvatarUrl?: string | null
    initialGuardLevel?: number
    initialMessage?: string
  }>(),
  {
    initialRecipientName: '',
    initialAvatarUrl: null,
    initialGuardLevel: 0,
    initialMessage: '',
  },
)

const open = defineModel<boolean>('open', { default: false })
const account = useAccount()

const persisted = useLocalStorage<{
  skinId: LetterSkinId
  sealId: WaxSealId
  frameId: AvatarFrameId
  aspectRatio: LetterAspectRatio
  serialNumber: number
  sealColor: string
}>('vtsuru:exclusive-letter:v1', {
  skinId: 'cream-cotton',
  sealId: 'crown',
  frameId: 'gold-circle',
  aspectRatio: '9:16',
  serialNumber: 1,
  sealColor: '#a6323c',
})

function mapGuardToIdentity(level: number): LetterIdentityBadge {
  if (level === 1) return 'governor'
  if (level === 2) return 'admiral'
  if (level === 3) return 'captain'
  return 'vip'
}

const DEFAULT_LETTER_MESSAGE = '谢谢你一直以来的温柔陪伴，往后的每一段旅程，都希望能与你继续同行。'
const AUDIO_START_DELAY_SEC = 2.0
const AUDIO_TAIL_PAD_SEC = 1.2

function computeLetterDuration(audioSec: number): number {
  return audioSec > 0 ? Math.max(10, Math.ceil(AUDIO_START_DELAY_SEC + audioSec + AUDIO_TAIL_PAD_SEC)) : 10
}

const config = reactive<ExclusiveLetterConfig>({
  recipientName: '',
  identity: 'captain',
  serialNumber: persisted.value.serialNumber || 1,
  senderName: '',
  title: 'EXCLUSIVE LETTER',
  message: DEFAULT_LETTER_MESSAGE,
  dateText: format(new Date(), 'yyyy.MM.dd'),
  skinId: persisted.value.skinId,
  sealId: persisted.value.sealId,
  frameId: persisted.value.frameId,
  aspectRatio: persisted.value.aspectRatio,
  useCustomAccent: false,
  customAccent: getLetterSkin(persisted.value.skinId).accent,
  sealColor: persisted.value.sealColor || '#a6323c',
})

watch(
  () => [config.skinId, config.sealId, config.frameId, config.aspectRatio, config.serialNumber, config.sealColor] as const,
  ([skinId, sealId, frameId, aspectRatio, serialNumber, sealColor]) => {
    persisted.value = { skinId, sealId, frameId, aspectRatio, serialNumber, sealColor }
  },
)

const activeTab = ref<'content' | 'style'>('content')
const previewCanvasRef = ref<HTMLCanvasElement | null>(null)
const obsCanvasRef = ref<HTMLCanvasElement | null>(null)

// 本地媒体资源
const recipientAvatarSrc = ref('')
const streamerPortraitSrc = ref('')
const recipientAvatarImg = ref<HTMLImageElement | null>(null)
const streamerPortraitImg = ref<HTMLImageElement | null>(null)

const audioFile = ref<File | null>(null)
const audioUrl = ref('')
const audioDurationSec = ref(0)
const audioEl = ref<HTMLAudioElement | null>(null)

const totalDuration = computed(() => computeLetterDuration(audioDurationSec.value))

const aspectSpec = computed(() => getLetterAspectSpec(config.aspectRatio))
const currentTime = ref(8.8)
const isPlaying = ref(false)
const obsMode = ref(false)

const actLabel = computed(() => {
  if (currentTime.value < 2.5) return '第一幕 · 火漆破封'
  if (currentTime.value < 4.5) return '第二幕 · 信笺展开'
  return '第三幕 · 读信寄语'
})

const currentAssets = (): LetterRenderAssets => ({
  recipientAvatar: recipientAvatarImg.value,
  streamerPortrait: streamerPortraitImg.value,
  hasAudio: Boolean(audioUrl.value),
})

function drawOnCanvas(canvas: HTMLCanvasElement | null, t: number) {
  if (!canvas) return
  const spec = aspectSpec.value
  if (canvas.width !== spec.width || canvas.height !== spec.height) {
    canvas.width = spec.width
    canvas.height = spec.height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  renderLetterFrame(ctx, config, currentAssets(), t, totalDuration.value)
}

function redrawPreview() {
  drawOnCanvas(obsMode.value ? obsCanvasRef.value : previewCanvasRef.value, currentTime.value)
}

let rafId = 0
let lastWallTime = 0

function stopPlayback() {
  isPlaying.value = false
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (audioEl.value) {
    audioEl.value.pause()
  }
}

function syncAudioTime(t: number) {
  const el = audioEl.value
  if (!el || !audioUrl.value) return
  const audioOffset = Math.max(0, t - AUDIO_START_DELAY_SEC)
  if (audioOffset < (el.duration || Infinity)) {
    if (Math.abs(el.currentTime - audioOffset) > 0.25) {
      el.currentTime = audioOffset
    }
    if (isPlaying.value && t >= AUDIO_START_DELAY_SEC && el.paused) {
      void el.play().catch(() => {})
    }
  } else if (!el.paused) {
    el.pause()
  }
}

function tickPlayback(now: number) {
  if (!isPlaying.value) return
  const dt = Math.min(0.1, (now - lastWallTime) / 1000)
  lastWallTime = now
  const next = currentTime.value + dt
  if (next >= totalDuration.value) {
    if (obsMode.value) {
      currentTime.value = 0
      if (audioEl.value) {
        audioEl.value.pause()
        audioEl.value.currentTime = 0
      }
      redrawPreview()
      rafId = requestAnimationFrame(tickPlayback)
      return
    }
    currentTime.value = totalDuration.value
    redrawPreview()
    stopPlayback()
    return
  }
  currentTime.value = next
  syncAudioTime(next)
  redrawPreview()
  rafId = requestAnimationFrame(tickPlayback)
}

function startPlayback(fromStart = false) {
  stopPlayback()
  if (fromStart || currentTime.value >= totalDuration.value - 0.05) {
    currentTime.value = 0
    if (audioEl.value) {
      audioEl.value.currentTime = 0
    }
  }
  isPlaying.value = true
  lastWallTime = performance.now()
  if (audioEl.value && currentTime.value >= AUDIO_START_DELAY_SEC) {
    void audioEl.value.play().catch(() => {})
  }
  rafId = requestAnimationFrame(tickPlayback)
}

function togglePlayback() {
  if (isPlaying.value) stopPlayback()
  else startPlayback(false)
}

function handleScrub(vals: number[] | undefined) {
  if (!vals || vals.length === 0) return
  currentTime.value = vals[0]
  if (audioEl.value && audioUrl.value) {
    const off = Math.max(0, vals[0] - AUDIO_START_DELAY_SEC)
    if (off < (audioEl.value.duration || Infinity)) {
      audioEl.value.currentTime = off
    }
  }
  redrawPreview()
}

// 监听配置变化与画布挂载即时重绘
watch(
  () => ({ ...config, totalDuration: totalDuration.value }),
  () => {
    if (open.value) redrawPreview()
  },
  { deep: true },
)

watch(
  [previewCanvasRef, obsCanvasRef, obsMode],
  () => {
    if (open.value) {
      void nextTick(() => {
        redrawPreview()
      })
    }
  },
  { flush: 'post' },
)

let openSeq = 0
let avatarUploadSeq = 0
let avatarEditedByUser = false

async function initOnOpen() {
  const seq = ++openSeq
  avatarUploadSeq++
  avatarEditedByUser = false
  cancelVideoExport()
  stopPlayback()
  clearAudio()
  config.recipientName = props.initialRecipientName || ''
  config.identity = mapGuardToIdentity(props.initialGuardLevel || 0)
  config.senderName = account.value.biliUserAuthInfo?.name || account.value.name || 'VTsuru 主播'
  config.dateText = format(new Date(), 'yyyy.MM.dd')
  config.message = props.initialMessage || DEFAULT_LETTER_MESSAGE
  recipientAvatarSrc.value = props.initialAvatarUrl || ''
  recipientAvatarImg.value = null
  currentTime.value = Math.min(8.8, totalDuration.value)
  await nextTick()
  if (seq !== openSeq || !open.value) return
  redrawPreview()
  if (props.initialAvatarUrl) {
    const safeUrl = await resolveExportableImage(props.initialAvatarUrl)
    if (seq !== openSeq || !open.value || avatarEditedByUser) return
    if (safeUrl) {
      const img = await loadImageElement(safeUrl)
      if (seq !== openSeq || !open.value || avatarEditedByUser) return
      recipientAvatarSrc.value = safeUrl
      recipientAvatarImg.value = img
      redrawPreview()
    }
  }
  await ensureThankYouTemplateFonts(JOURNAL_FONT_FAMILIES)
  await waitForThankYouFonts()
  await nextTick()
  if (seq !== openSeq || !open.value) return
  requestAnimationFrame(() => {
    if (seq === openSeq && open.value) redrawPreview()
  })
}

watch(open, (isOpen) => {
  if (isOpen) {
    void initOnOpen()
  } else {
    openSeq++
    avatarUploadSeq++
    stopPlayback()
    clearAudio()
    obsMode.value = false
    cancelVideoExport()
  }
})

watch(
  () => [props.initialRecipientName, props.initialAvatarUrl, props.initialGuardLevel, props.initialMessage] as const,
  () => {
    if (open.value) {
      void initOnOpen()
    }
  },
)

function handleNextRecipient() {
  openSeq++
  avatarUploadSeq++
  avatarEditedByUser = false
  cancelVideoExport()
  config.serialNumber = Math.max(1, config.serialNumber) + 1
  config.recipientName = ''
  config.message = DEFAULT_LETTER_MESSAGE
  recipientAvatarSrc.value = ''
  recipientAvatarImg.value = null
  clearAudio()
  currentTime.value = 0
  redrawPreview()
  toast.success(`已准备下一位信函（NO. ${String(config.serialNumber).padStart(3, '0')}）`)
}

// 本地图片 / 音频上传
const avatarInputRef = ref<HTMLInputElement | null>(null)
const portraitInputRef = ref<HTMLInputElement | null>(null)
const audioInputRef = ref<HTMLInputElement | null>(null)
const extracting = ref(false)

async function handleImageUpload(evt: Event, kind: 'avatar' | 'portrait') {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !file.type.startsWith('image/')) return
  const expectedOpenSeq = openSeq
  const myAvatarSeq = kind === 'avatar' ? ++avatarUploadSeq : avatarUploadSeq
  if (kind === 'avatar') {
    avatarEditedByUser = true
  }
  const isStale = () =>
    !open.value ||
    openSeq !== expectedOpenSeq ||
    (kind === 'avatar' && myAvatarSeq !== avatarUploadSeq)
  try {
    const dataUrl = await readFileAsDataUrl(file)
    if (isStale()) return
    const img = await loadImageElement(dataUrl)
    if (isStale()) return
    if (kind === 'avatar') {
      recipientAvatarSrc.value = dataUrl
      recipientAvatarImg.value = img
    } else {
      streamerPortraitSrc.value = dataUrl
      streamerPortraitImg.value = img
      void extractAccentFromPortrait(dataUrl, true)
    }
    redrawPreview()
  } catch (err) {
    if (!isStale()) {
      toast.error(getUserErrorMessage(err, '读取图片失败'))
    }
  }
}

async function extractAccentFromPortrait(src?: string, silent = false) {
  const target = src || streamerPortraitSrc.value
  if (!target) {
    if (!silent) toast.info('请先上传主播立绘')
    return
  }
  extracting.value = true
  try {
    const res = await extractPaletteFromImage(target)
    if (!res) {
      if (!silent) toast.error('未能提取主色调')
      return
    }
    config.customAccent = res.primary
    config.useCustomAccent = true
    redrawPreview()
    toast.success('已从立绘提取主题强调色')
  } finally {
    extracting.value = false
  }
}

function clearAudio() {
  if (audioEl.value) {
    audioEl.value.pause()
    audioEl.value = null
  }
  if (audioUrl.value) {
    URL.revokeObjectURL(audioUrl.value)
    audioUrl.value = ''
  }
  audioFile.value = null
  audioDurationSec.value = 0
}

function handleAudioUpload(evt: Event) {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  clearAudio()
  const url = URL.createObjectURL(file)
  const el = new Audio(url)
  el.preload = 'metadata'
  el.onloadedmetadata = () => {
    if (audioEl.value !== el) return
    audioDurationSec.value = Number.isFinite(el.duration) ? el.duration : 0
    toast.success(`已载入语音祝福（${Math.round(audioDurationSec.value)} 秒），片长已自动适配`)
  }
  el.onerror = () => {
    if (audioEl.value !== el) return
    clearAudio()
    toast.error('无法解析该音频文件，请尝试 mp3 / wav / ogg / m4a')
  }
  audioFile.value = file
  audioUrl.value = url
  audioEl.value = el
}

function selectSkin(id: LetterSkinId) {
  config.skinId = id
  config.useCustomAccent = false
  config.customAccent = getLetterSkin(id).accent
  redrawPreview()
}

function selectSeal(id: WaxSealId) {
  config.sealId = id
  const meta = WAX_SEALS.find((w) => w.id === id)
  if (meta) config.sealColor = meta.defaultColor
  redrawPreview()
}

// OBS 全屏读信模式
async function enterObsMode() {
  stopPlayback()
  obsMode.value = true
  await nextTick()
  currentTime.value = 0
  redrawPreview()
  startPlayback(true)
}

function exitObsMode() {
  stopPlayback()
  obsMode.value = false
  nextTick(() => redrawPreview())
}

function handleGlobalKeydown(evt: KeyboardEvent) {
  if (evt.key === 'Escape' && obsMode.value) {
    evt.preventDefault()
    evt.stopPropagation()
    exitObsMode()
  }
}

watch(obsMode, (active) => {
  if (active) window.addEventListener('keydown', handleGlobalKeydown, true)
  else window.removeEventListener('keydown', handleGlobalKeydown, true)
})

// 导出 2x PNG（展开完成态静帧）
const exportingPng = ref(false)
async function handleExportPng() {
  if (exportingPng.value) return
  exportingPng.value = true
  try {
    await ensureThankYouTemplateFonts(JOURNAL_FONT_FAMILIES)
    await waitForThankYouFonts()
    const spec = aspectSpec.value
    const offscreen = document.createElement('canvas')
    offscreen.width = spec.width * 2
    offscreen.height = spec.height * 2
    const ctx = offscreen.getContext('2d')
    if (!ctx) throw new Error('无法创建导出画布')
    ctx.scale(2, 2)
    renderLetterFrame(ctx, config, currentAssets(), totalDuration.value, totalDuration.value)

    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob((b) => resolve(b), 'image/png'),
    )
    if (!blob) throw new Error('生成 PNG 失败')
    const name = sanitizeFileName(config.recipientName || 'vip')
    const serial = String(config.serialNumber).padStart(3, '0')
    saveAs(blob, `专属感谢信_${serial}_${name}.png`)
    toast.success(`已导出 2x 高清 PNG（${offscreen.width}×${offscreen.height}）`)
  } catch (err) {
    console.error('[exclusive-letter] png export failed', err)
    toast.error('导出 PNG 失败')
  } finally {
    exportingPng.value = false
  }
}

// 导出真实 1080p 视频（Canvas captureStream(30) + 可选语音混流）
interface VideoExportTask {
  cancelled: boolean
  rafId: number
  recorder: MediaRecorder | null
  audioCtx: AudioContext | null
  audioSource: AudioBufferSourceNode | null
  videoStream: MediaStream | null
  audioStream: MediaStream | null
  combinedStream: MediaStream | null
  resolveWait: (() => void) | null
}

const exportingVideo = ref(false)
const videoProgress = ref(0)
let activeVideoTask: VideoExportTask | null = null

function pickVideoMimeType(): { mimeType: string; ext: string } {
  const candidates: Array<{ mimeType: string; ext: string }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ]
  if (typeof MediaRecorder === 'undefined') return { mimeType: '', ext: 'webm' }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c
  }
  return { mimeType: '', ext: 'webm' }
}

function stopStreamTracks(streams: Array<MediaStream | null>) {
  const seen = new Set<MediaStreamTrack>()
  for (const stream of streams) {
    if (!stream) continue
    for (const track of stream.getTracks()) {
      if (seen.has(track)) continue
      seen.add(track)
      try {
        track.stop()
      } catch {
        // ignore
      }
    }
  }
}

function cleanupVideoTaskResources(task: VideoExportTask) {
  if (task.rafId) {
    cancelAnimationFrame(task.rafId)
    task.rafId = 0
  }
  if (task.audioSource) {
    try {
      task.audioSource.stop()
    } catch {
      // ignore
    }
    task.audioSource = null
  }
  stopStreamTracks([task.videoStream, task.audioStream, task.combinedStream])
  task.videoStream = null
  task.audioStream = null
  task.combinedStream = null
  if (task.audioCtx) {
    const ctxToClose = task.audioCtx
    task.audioCtx = null
    if (ctxToClose.state !== 'closed') {
      void ctxToClose.close().catch(() => {})
    }
  }
  task.recorder = null
}

function wakeVideoTaskWait(task: VideoExportTask) {
  if (task.resolveWait) {
    const resolve = task.resolveWait
    task.resolveWait = null
    resolve()
  }
}

function cancelVideoExport() {
  const task = activeVideoTask
  if (!task) {
    exportingVideo.value = false
    videoProgress.value = 0
    return
  }
  task.cancelled = true
  if (task.rafId) {
    cancelAnimationFrame(task.rafId)
    task.rafId = 0
  }
  wakeVideoTaskWait(task)
  if (task.recorder && task.recorder.state !== 'inactive') {
    try {
      task.recorder.stop()
    } catch {
      // ignore
    }
  }
  cleanupVideoTaskResources(task)
  if (activeVideoTask === task) {
    activeVideoTask = null
  }
  exportingVideo.value = false
  videoProgress.value = 0
}

async function handleExportVideo() {
  if (exportingVideo.value || activeVideoTask) return
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    toast.error('当前浏览器不支持 Canvas 视频录制，请使用最新版 Chrome / Edge')
    return
  }

  stopPlayback()
  const configSnapshot: ExclusiveLetterConfig = Object.freeze({ ...toRaw(config) })
  const selectedAudio = audioFile.value
  const assetsSnapshot: LetterRenderAssets = Object.freeze({
    recipientAvatar: recipientAvatarImg.value,
    streamerPortrait: streamerPortraitImg.value,
    hasAudio: Boolean(selectedAudio),
  })
  const spec = getLetterAspectSpec(configSnapshot.aspectRatio)
  let duration = computeLetterDuration(selectedAudio ? audioDurationSec.value : 0)

  const task: VideoExportTask = {
    cancelled: false,
    rafId: 0,
    recorder: null,
    audioCtx: null,
    audioSource: null,
    videoStream: null,
    audioStream: null,
    combinedStream: null,
    resolveWait: null,
  }
  activeVideoTask = task
  exportingVideo.value = true
  videoProgress.value = 0

  try {
    await ensureThankYouTemplateFonts(JOURNAL_FONT_FAMILIES)
    if (task.cancelled) return
    await waitForThankYouFonts()
    if (task.cancelled) return

    const recordCanvas = document.createElement('canvas')
    recordCanvas.width = spec.width
    recordCanvas.height = spec.height
    const ctx = recordCanvas.getContext('2d')
    if (!ctx) throw new Error('无法初始化录制画布')

    const videoStream = recordCanvas.captureStream(30)
    task.videoStream = videoStream
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()]

    // 若上传了语音祝福，经 Web Audio API 混入录制音轨并用解码时长对齐总片长
    if (selectedAudio) {
      const arrayBuf = await selectedAudio.arrayBuffer()
      if (task.cancelled) return
      const audioCtx = new AudioContext()
      task.audioCtx = audioCtx
      const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0))
      if (task.cancelled) return
      if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
        duration = computeLetterDuration(decoded.duration)
      }
      const dest = audioCtx.createMediaStreamDestination()
      const src = audioCtx.createBufferSource()
      src.buffer = decoded
      src.connect(dest)
      task.audioSource = src
      task.audioStream = dest.stream
      for (const track of dest.stream.getAudioTracks()) {
        combinedTracks.push(track)
      }
    }

    renderLetterFrame(ctx, configSnapshot, assetsSnapshot, 0, duration)

    const combinedStream = new MediaStream(combinedTracks)
    task.combinedStream = combinedStream
    const { mimeType, ext } = pickVideoMimeType()
    const chunks: BlobPart[] = []
    const recorder = new MediaRecorder(combinedStream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 6_500_000,
    })
    task.recorder = recorder

    let recorderError: Error | null = null
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data)
      }
      recorder.onerror = () => {
        if (task.rafId) {
          cancelAnimationFrame(task.rafId)
          task.rafId = 0
        }
        recorderError = new Error('视频编码器错误')
        wakeVideoTaskWait(task)
        if (task.cancelled) resolve()
        else reject(recorderError)
      }
      recorder.onstop = () => resolve()
    })
    // 防止取消路径触发 onerror 时出现未处理 rejection
    stopped.catch(() => {})

    recorder.start(250)
    const startWall = performance.now()
    if (task.audioCtx && task.audioSource) {
      task.audioSource.start(task.audioCtx.currentTime + AUDIO_START_DELAY_SEC)
    }

    await new Promise<void>((resolve) => {
      task.resolveWait = resolve
      const step = (now: number) => {
        if (task.cancelled || recorderError) {
          wakeVideoTaskWait(task)
          return
        }
        const elapsed = (now - startWall) / 1000
        const t = Math.min(duration, elapsed)
        renderLetterFrame(ctx, configSnapshot, assetsSnapshot, t, duration)
        if (activeVideoTask === task) {
          videoProgress.value = Math.min(99, Math.round((t / duration) * 100))
        }
        if (elapsed >= duration) {
          wakeVideoTaskWait(task)
          return
        }
        task.rafId = requestAnimationFrame(step)
      }
      task.rafId = requestAnimationFrame(step)
    })

    if (task.cancelled) return
    if (recorderError) throw recorderError

    renderLetterFrame(ctx, configSnapshot, assetsSnapshot, duration, duration)
    if (recorder.state !== 'inactive') {
      recorder.stop()
    }
    await stopped
    if (task.cancelled) return

    const blob = new Blob(chunks, { type: mimeType || `video/${ext}` })
    const name = sanitizeFileName(configSnapshot.recipientName || 'vip')
    const serial = String(configSnapshot.serialNumber).padStart(3, '0')
    saveAs(blob, `专属动态信函_${serial}_${name}_${configSnapshot.aspectRatio.replace(':', 'x')}.${ext}`)
    videoProgress.value = 100
    toast.success(`已导出 1080p 视频（.${ext.toUpperCase()}）`)
  } catch (err) {
    if (!task.cancelled) {
      console.error('[exclusive-letter] video export failed', err)
      toast.error('导出视频失败，可尝试改用导出 2x PNG 或更换浏览器')
    }
  } finally {
    cleanupVideoTaskResources(task)
    if (activeVideoTask === task) {
      activeVideoTask = null
      exportingVideo.value = false
      videoProgress.value = 0
    }
  }
}

onBeforeUnmount(() => {
  stopPlayback()
  cancelVideoExport()
  clearAudio()
  window.removeEventListener('keydown', handleGlobalKeydown, true)
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-[1280px] w-[calc(100vw-2rem)] h-[90dvh] p-0 gap-0 overflow-hidden flex flex-col">
      <!-- 顶部栏 -->
      <DialogHeader class="px-5 py-3 pr-14 border-b border-border shrink-0 flex flex-row items-center justify-between gap-3 space-y-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <MailOpen class="size-4 text-primary shrink-0" />
          <DialogTitle class="text-sm font-semibold truncate">
            专属动态感谢信函
          </DialogTitle>
          <Badge
            variant="secondary"
            size="xs"
            class="font-mono tabular-nums"
          >
            NO. {{ String(config.serialNumber).padStart(3, '0') }}
          </Badge>
          <DialogDescription class="sr-only">
            纯浏览器离线渲染火漆拆信动效、OBS 读信全屏播放及 1080p 视频导出。
          </DialogDescription>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            :disabled="exportingVideo"
            @click="handleNextRecipient"
          >
            <SkipForward class="size-3.5 mr-1.5" />
            下一位收信人
          </Button>

          <Button
            variant="outline"
            :disabled="exportingVideo"
            @click="enterObsMode"
          >
            <Maximize2 class="size-3.5 mr-1.5" />
            OBS 全屏读信
          </Button>

          <Button
            variant="outline"
            :disabled="exportingPng || exportingVideo"
            @click="handleExportPng"
          >
            <Loader2
              v-if="exportingPng"
              class="size-3.5 mr-1.5 animate-spin"
            />
            <Download
              v-else
              class="size-3.5 mr-1.5"
            />
            2x PNG
          </Button>

          <Button
            :disabled="exportingVideo"
            @click="handleExportVideo"
          >
            <Loader2
              v-if="exportingVideo"
              class="size-3.5 mr-1.5 animate-spin"
            />
            <Video
              v-else
              class="size-3.5 mr-1.5"
            />
            {{ exportingVideo ? `录制 ${videoProgress}%` : '导出 1080p 视频' }}
          </Button>
        </div>
      </DialogHeader>

      <!-- 主体双栏 -->
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <!-- 左侧配置栏 -->
        <aside class="w-full lg:w-[360px] shrink-0 border-b lg:border-b-0 lg:border-r border-border bg-card/60 flex flex-col max-h-[42dvh] lg:max-h-none">
          <Tabs
            v-model="activeTab"
            class="flex-1 min-h-0 flex flex-col"
          >
            <div class="px-3.5 pt-3 pb-2 border-b border-border shrink-0">
              <TabsList class="w-full grid grid-cols-2">
                <TabsTrigger value="content">信函内容</TabsTrigger>
                <TabsTrigger value="style">皮肤与印章</TabsTrigger>
              </TabsList>
            </div>

            <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
              <!-- Tab 1: 内容与媒体 -->
              <TabsContent
                value="content"
                class="mt-0 p-4 space-y-4"
              >
                <div class="grid grid-cols-[1fr_92px] gap-2">
                  <FormField
                    v-model="config.recipientName"
                    label="收信人昵称"
                    placeholder="例如：阿白"
                    class="min-w-0"
                    :maxlength="24"
                  />
                  <FormField label="编号" class="min-w-0">
                    <NumberField
                      :model-value="config.serialNumber"
                      :min="1"
                      :max="9999"
                      :show-buttons="false"
                      @update:model-value="config.serialNumber = Math.max(1, Number($event) || 1)"
                    />
                  </FormField>
                </div>

                <FormField label="身份徽章">
                  <Select
                    :model-value="config.identity"
                    @update:model-value="config.identity = $event as LetterIdentityBadge"
                  >
                    <SelectTrigger class="w-full">
                      <SelectValue placeholder="选择身份徽章" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="opt in LETTER_IDENTITY_OPTIONS"
                        :key="opt.value"
                        :value="opt.value"
                      >
                        {{ opt.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  v-model="config.message"
                  label="信笺寄语"
                  type="textarea"
                  :rows="5"
                  :maxlength="300"
                  placeholder="写下想读给 TA 听的话…"
                />

                <div class="grid grid-cols-2 gap-2">
                  <FormField
                    v-model="config.senderName"
                    label="署名"
                    class="min-w-0"
                    :maxlength="20"
                  />
                  <FormField
                    v-model="config.dateText"
                    label="日期"
                    class="min-w-0"
                    :maxlength="20"
                  />
                </div>

                <Separator />

                <section class="space-y-2.5">
                  <span class="text-xs font-semibold text-foreground block">本地素材（零上传）</span>

                  <input
                    ref="avatarInputRef"
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="handleImageUpload($event, 'avatar')"
                  />
                  <input
                    ref="portraitInputRef"
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="handleImageUpload($event, 'portrait')"
                  />
                  <input
                    ref="audioInputRef"
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,.mp3,.wav,.ogg,.m4a"
                    class="hidden"
                    @change="handleAudioUpload"
                  />

                  <div class="flex items-center gap-2">
                    <Button
                      variant="outline"
                      class="flex-1 justify-start"
                      @click="avatarInputRef?.click()"
                    >
                      <ImagePlus class="size-3.5 mr-1.5" />
                      {{ recipientAvatarSrc ? '更换收信人头像' : '上传收信人头像' }}
                    </Button>
                    <Button
                      v-if="recipientAvatarSrc"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="移除收信人头像"
                      @click="avatarEditedByUser = true; recipientAvatarSrc = ''; recipientAvatarImg = null; redrawPreview()"
                    >
                      <X class="size-3.5" />
                    </Button>
                  </div>

                  <div class="flex items-center gap-2">
                    <Button
                      variant="outline"
                      class="flex-1 justify-start"
                      @click="portraitInputRef?.click()"
                    >
                      <ImagePlus class="size-3.5 mr-1.5" />
                      {{ streamerPortraitSrc ? '更换主播立绘' : '上传主播立绘' }}
                    </Button>
                    <Button
                      v-if="streamerPortraitSrc"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="移除主播立绘"
                      @click="streamerPortraitSrc = ''; streamerPortraitImg = null; redrawPreview()"
                    >
                      <X class="size-3.5" />
                    </Button>
                  </div>

                  <div class="flex items-center gap-2">
                    <Button
                      variant="outline"
                      class="flex-1 justify-start"
                      @click="audioInputRef?.click()"
                    >
                      <Mic class="size-3.5 mr-1.5" />
                      {{ audioFile ? audioFile.name : '导入语音祝福（mp3/wav/ogg/m4a）' }}
                    </Button>
                    <Button
                      v-if="audioFile"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="移除语音祝福"
                      @click="clearAudio(); redrawPreview()"
                    >
                      <X class="size-3.5" />
                    </Button>
                  </div>
                </section>
              </TabsContent>

              <!-- Tab 2: 视觉皮肤与印章 -->
              <TabsContent
                value="style"
                class="mt-0 p-4 space-y-4"
              >
                <FormField label="画幅比例">
                  <ToggleGroup
                    :model-value="config.aspectRatio"
                    type="single"
                    class="w-full grid grid-cols-3"
                    @update:model-value="$event && (config.aspectRatio = $event as LetterAspectRatio)"
                  >
                    <ToggleGroupItem
                      v-for="spec in LETTER_ASPECT_SPECS"
                      :key="spec.id"
                      :value="spec.id"
                    >
                      {{ spec.label }}
                    </ToggleGroupItem>
                  </ToggleGroup>
                </FormField>

                <Separator />

                <section class="space-y-2">
                  <span class="text-xs font-semibold text-foreground block">信笺皮肤（6 套）</span>
                  <div class="grid grid-cols-2 gap-1.5">
                    <button
                      v-for="skin in LETTER_SKINS"
                      :key="skin.id"
                      type="button"
                      class="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer"
                      :class="
                        config.skinId === skin.id
                          ? 'border-primary bg-primary/8 text-foreground'
                          : 'border-border hover:bg-muted/40 text-foreground'
                      "
                      @click="selectSkin(skin.id)"
                    >
                      <span
                        class="size-5 rounded-full border border-black/15 shrink-0"
                        :style="{ background: `linear-gradient(135deg, ${skin.bgStart}, ${skin.accent})` }"
                      />
                      <span class="text-xs font-medium truncate flex-1">{{ skin.name }}</span>
                      <Check
                        v-if="config.skinId === skin.id"
                        class="size-3 text-primary shrink-0"
                      />
                    </button>
                  </div>
                </section>

                <Separator />

                <section class="space-y-2">
                  <div class="flex-between">
                    <span class="text-xs font-semibold text-foreground">浮雕火漆印章（8 款）</span>
                  </div>
                  <div class="grid grid-cols-4 gap-1.5">
                    <button
                      v-for="seal in WAX_SEALS"
                      :key="seal.id"
                      type="button"
                      class="flex flex-col items-center gap-1 rounded-md border py-2 px-1 transition-colors cursor-pointer"
                      :class="
                        config.sealId === seal.id
                          ? 'border-primary bg-primary/8 text-foreground'
                          : 'border-border hover:bg-muted/40 text-muted-foreground'
                      "
                      @click="selectSeal(seal.id)"
                    >
                      <span
                        class="size-4 rounded-full border border-black/15"
                        :style="{ backgroundColor: seal.defaultColor }"
                      />
                      <span class="text-[11px] font-medium">{{ seal.name }}</span>
                    </button>
                  </div>
                  <FormField label="火漆蜡色">
                    <ColorPicker
                      v-model="config.sealColor"
                      :show-alpha="false"
                    />
                  </FormField>
                </section>

                <Separator />

                <FormField label="头像画框（5 种）">
                  <div class="grid grid-cols-3 gap-1.5">
                    <Button
                      v-for="fr in AVATAR_FRAMES"
                      :key="fr.id"
                      :variant="config.frameId === fr.id ? 'default' : 'outline'"
                      size="xs"
                      @click="config.frameId = fr.id"
                    >
                      {{ fr.name }}
                    </Button>
                  </div>
                </FormField>

                <Separator />

                <section class="space-y-2.5">
                  <div class="flex-between">
                    <span class="text-xs font-semibold text-foreground">主题强调色</span>
                    <Button
                      variant="outline"
                      size="xs"
                      :disabled="extracting || !streamerPortraitSrc"
                      @click="extractAccentFromPortrait()"
                    >
                      <Loader2
                        v-if="extracting"
                        class="size-3 mr-1 animate-spin"
                      />
                      <Pipette
                        v-else
                        class="size-3 mr-1"
                      />
                      立绘取色
                    </Button>
                  </div>
                  <SettingRow
                    v-model="config.useCustomAccent"
                    title="覆盖皮肤默认强调色"
                    type="switch"
                    variant="compact"
                  />
                  <ColorPicker
                    v-if="config.useCustomAccent"
                    v-model="config.customAccent"
                    :show-alpha="false"
                  />
                </section>
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </aside>

        <!-- 右侧动态预览舞台 + 时间轴 -->
        <main class="flex-1 min-w-0 min-h-0 flex flex-col bg-muted/40 overflow-hidden">
          <div class="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
            <canvas
              ref="previewCanvasRef"
              class="max-w-full max-h-full rounded-lg shadow-2xl border border-black/10"
              :style="{ aspectRatio: `${aspectSpec.width} / ${aspectSpec.height}` }"
            />
          </div>

          <!-- 录制进度提示条 -->
          <div
            v-if="exportingVideo"
            class="px-5 py-2 border-t border-border bg-card flex items-center gap-3"
          >
            <Loader2 class="size-3.5 animate-spin text-primary shrink-0" />
            <Progress
              :model-value="videoProgress"
              class="flex-1"
            />
            <span class="text-xs font-mono tabular-nums text-muted-foreground w-10 text-right">
              {{ videoProgress }}%
            </span>
            <Button
              variant="ghost"
              size="xs"
              @click="cancelVideoExport"
            >
              取消
            </Button>
          </div>

          <!-- 底部时间轴控制条 -->
          <div class="px-5 py-3 border-t border-border bg-card/90 flex items-center gap-3 shrink-0">
            <Button
              variant="outline"
              size="icon-sm"
              :aria-label="isPlaying ? '暂停预览' : '播放动画'"
              @click="togglePlayback"
            >
              <Pause
                v-if="isPlaying"
                class="size-3.5"
              />
              <Play
                v-else
                class="size-3.5"
              />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="重头播放"
              @click="startPlayback(true)"
            >
              <RotateCcw class="size-3.5" />
            </Button>

            <span class="text-[11px] font-mono tabular-nums text-muted-foreground w-20 shrink-0">
              {{ currentTime.toFixed(1) }}s / {{ totalDuration }}s
            </span>

            <Slider
              :model-value="[currentTime]"
              :min="0"
              :max="totalDuration"
              :step="0.05"
              class="flex-1 min-w-[120px]"
              @update:model-value="handleScrub"
            />

            <Badge
              variant="outline"
              size="xs"
              class="hidden sm:inline-flex shrink-0"
            >
              {{ actLabel }}
            </Badge>
          </div>
        </main>
      </div>
    </DialogContent>
  </Dialog>

  <!-- OBS 现场全屏无边框读信模式 -->
  <Teleport to="body">
    <div
      v-if="obsMode"
      class="fixed inset-0 z-[200] bg-black flex items-center justify-center group"
    >
      <canvas
        ref="obsCanvasRef"
        class="max-w-full max-h-full"
        :style="{ aspectRatio: `${aspectSpec.width} / ${aspectSpec.height}` }"
      />
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label="退出全屏读信模式"
        class="fixed top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity"
        @click="exitObsMode"
      >
        <X class="size-4" />
      </Button>
    </div>
  </Teleport>
</template>
