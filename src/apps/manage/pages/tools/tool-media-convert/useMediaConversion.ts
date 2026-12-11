import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile } from '@ffmpeg/util'
import { useDropZone, useFileDialog } from '@vueuse/core'
import { saveAs } from 'file-saver'
import JSZip from 'jszip'
import { ConversionCanceledError } from 'mediabunny'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'

import { hasServerAuth, ServerToolError, transcodeVideoServer } from '@/api/ai-tools'
import { formatDuration } from '@/apps/manage/composables/formatters'
import { trackManageToolSuccess } from '@/shared/services/analytics'
import { useMessage } from '@/shared/utils'

import { buildCommands, canStreamCopy, type ConvertSettings, defaultSettings, formatMap, positive, presets } from '../mediaConvert'
import {
  type AccelerationCapability,
  type ConvertEngine,
  detectAccelerationCapability,
  getWebCodecsFallbackReason,
  startWebCodecsConvert,
  type WebCodecsTask,
} from '../webcodecsConvert'

export function useMediaConversion() {
  const message = useMessage()
  const ffmpeg = new FFmpeg()
  const ffmpegCoreVersion = '0.12.10'
  const ffmpegCoreBaseURL = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${ffmpegCoreVersion}/dist/esm`
  const ffmpegCoreURLs = {
    coreURL: `${ffmpegCoreBaseURL}/ffmpeg-core.js`,
    wasmURL: `${ffmpegCoreBaseURL}/ffmpeg-core.wasm`,
  }

  type ProcessStatus = 'pending' | 'processing' | 'done' | 'error'

  interface MediaItem {
    id: string
    file: File
    isVideo: boolean
    srcUrl: string
    poster: string
    width: number | null
    height: number | null
    duration: number | null
    trimStart: number | null
    trimEnd: number | null
    expanded: boolean
    progress: number
    status: ProcessStatus
    outputBlob: Blob | null
    outputKind: string | null
    outputName: string
    outputSize: number
    outputUrl: string
    engine: ConvertEngine | null
    elapsedMs: number | null
    error: string
  }

  const mediaFilePattern = /\.(?:aac|aiff|alac|ape|flac|m4a|m4v|mkv|mov|mp3|mp4|mpeg|oga|ogg|opus|wav|webm|wma)$/i
  const videoFilePattern = /\.(?:m4v|mkv|mov|mp4|mpeg|webm)$/i

  const MAX_SERVER_VIDEO_BYTES = 100 * 1024 * 1024
  const PROCESS_MODE_KEY = 'media-convert-process-mode'
  type ProcessMode = 'server' | 'local'

  function loadProcessMode(): ProcessMode {
    try {
      const saved = localStorage.getItem(PROCESS_MODE_KEY)
      if (saved === 'local' || saved === 'server') return saved
    } catch {
      // ignore storage errors
    }
    return 'server'
  }

  let nextItemId = 0

  const items = ref<MediaItem[]>([])
  const settings = reactive(defaultSettings())
  const processMode = ref<ProcessMode>(loadProcessMode())
  const activePreset = ref<string | null>(null)
  const loadingCore = ref(false)
  const processing = ref(false)
  const currentItem = ref<MediaItem | null>(null)
  const processedCount = ref(0)
  const lastLog = ref('')
  const acceleration = ref<AccelerationCapability>('none')

  let canceled = false
  let activeWebCodecsTask: WebCodecsTask | null = null
  let activeServerAbort: AbortController | null = null

  function setProcessMode(mode: ProcessMode) {
    processMode.value = mode
    try {
      localStorage.setItem(PROCESS_MODE_KEY, mode)
    } catch {
      // ignore storage errors
    }
  }

  function getServerSkipReason(item: MediaItem, s: ConvertSettings): string | null {
    if (!hasServerAuth()) return '未登录'
    if (!item.isVideo) return '纯音频本地处理更快'
    if (s.format !== 'mp4' && s.format !== 'webm') return '该格式由本地处理'
    if (item.file.size > MAX_SERVER_VIDEO_BYTES) return '超过服务端 100MB 限制'
    if (s.streamCopy) return '无损流拷贝本地直出'
    if (item.trimStart != null || item.trimEnd != null) return '片段截取由本地处理'
    if (s.videoCodec !== 'h264' || s.rateMode !== 'crf') return '高级编码参数由本地处理'
    if (s.videoMaxWidth === null && (item.width === null || item.width > 3840)) {
      return '保持超高分辨率由本地处理'
    }
    if (s.sampleRate !== null || s.channelMode !== 'keep' || (s.audioBitrate > 0 && s.audioBitrate !== 128)) {
      return '自定义音频参数由本地处理'
    }
    if (s.keepMetadata) return '保留元数据由本地处理'
    if (
      s.rotate !== 0 ||
      s.flipH ||
      s.flipV ||
      s.speed !== 1 ||
      s.brightness !== 0 ||
      s.contrast !== 1 ||
      s.saturation !== 1 ||
      s.sharpen ||
      s.deinterlace ||
      s.videoFadeIn > 0 ||
      s.videoFadeOut > 0 ||
      s.loudnorm ||
      s.volume !== 100 ||
      s.audioFadeIn > 0 ||
      s.audioFadeOut > 0 ||
      s.highpass !== null ||
      s.lowpass !== null
    ) {
      return '滤镜与音频处理由本地执行'
    }
    return null
  }

  onMounted(() => {
    void detectAccelerationCapability().then((cap) => {
      acceleration.value = cap
    })
  })

  const dropZoneRef = ref<HTMLElement>()
  const { isOverDropZone } = useDropZone(dropZoneRef, { onDrop: (files) => files && addFiles(files) })
  const { open: openFilePicker, onChange } = useFileDialog({
    accept: 'audio/*,video/*,.mkv,.flac,.opus,.ogg,.webm',
    multiple: true,
    reset: true,
  })
  onChange((files) => files && addFiles(Array.from(files)))

  const selectedFormat = computed(() => formatMap.get(settings.format)!)
  const hasVideoSource = computed(() => items.value.some((i) => i.isVideo))
  const doneItems = computed(() => items.value.filter((i) => i.outputBlob))
  const pendingItems = computed(() => items.value.filter((i) => i.status === 'pending' || i.status === 'error'))
  const totalOriginalSize = computed(() => items.value.reduce((s, i) => s + i.file.size, 0))
  const totalOutputSize = computed(() => doneItems.value.reduce((s, i) => s + i.outputSize, 0))
  const needsVideoSource = computed(() => selectedFormat.value.kind !== 'audio')
  const invalidItems = computed(() => (needsVideoSource.value ? items.value.filter((i) => !i.isVideo) : []))
  const canProcess = computed(() => pendingItems.value.length > 0 && !processing.value && !loadingCore.value)

  const isStreamCopyActive = computed(() => canStreamCopy(settings))
  const webCodecsFallbackReason = computed(() => getWebCodecsFallbackReason(settings))

  const accelerationLabel = computed(() => {
    if (acceleration.value === 'hardware') return 'GPU 硬件加速'
    if (acceleration.value === 'software') return 'WebCodecs 原生加速'
    return 'FFmpeg 软解'
  })

  const statusText = computed(() => {
    if (loadingCore.value) return '正在按需加载 FFmpeg 软解核心，首次使用会稍慢'
    if (processing.value && currentItem.value) return `正在处理：${currentItem.value.file.name}`
    if (isStreamCopyActive.value) return '无损流拷贝模式：不重新编码，秒速出片'
    if (processMode.value === 'server') {
      return '优先使用服务端转码加速，不支持的参数或离线时自动回退本地处理'
    }
    if (webCodecsFallbackReason.value) return `${webCodecsFallbackReason.value}，所有处理均在本地完成`
    if (acceleration.value === 'hardware') return '优先使用浏览器 WebCodecs GPU 硬件加速，不支持时自动回退 FFmpeg'
    return '所有处理都在浏览器本地完成，不会上传文件'
  })

  ffmpeg.on('progress', ({ progress }) => {
    if (currentItem.value) currentItem.value.progress = Math.max(1, Math.min(99, Math.round(progress * 100)))
  })
  ffmpeg.on('log', ({ message: msg }) => {
    lastLog.value = msg
  })

  function isMediaFile(file: File) {
    return file.type.startsWith('audio/') || file.type.startsWith('video/') || mediaFilePattern.test(file.name)
  }
  function isVideoFile(file: File) {
    return file.type.startsWith('video/') || videoFilePattern.test(file.name)
  }

  function addFiles(files: File[]) {
    const mediaFiles = files.filter(isMediaFile)
    if (!mediaFiles.length) {
      message.warning('未检测到可处理的音视频文件')
      return
    }
    for (const file of mediaFiles) {
      const isVideo = isVideoFile(file)
      const item: MediaItem = {
        id: `${Date.now()}-${++nextItemId}`,
        file,
        isVideo,
        srcUrl: URL.createObjectURL(file),
        poster: '',
        width: null,
        height: null,
        duration: null,
        trimStart: null,
        trimEnd: null,
        expanded: false,
        progress: 0,
        status: 'pending',
        outputBlob: null,
        outputKind: null,
        outputName: '',
        outputSize: 0,
        outputUrl: '',
        engine: null,
        elapsedMs: null,
        error: '',
      }
      items.value.push(item)
      readMediaInfo(item)
    }
    if (!hasVideoSource.value && needsVideoSource.value) settings.format = 'mp3'
  }

  function readMediaInfo(item: MediaItem) {
    const el = item.isVideo ? document.createElement('video') : document.createElement('audio')
    el.preload = 'metadata'
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration)) item.duration = el.duration
      if (item.isVideo) {
        const v = el as HTMLVideoElement
        item.width = v.videoWidth || null
        item.height = v.videoHeight || null
        capturePoster(item, v)
      }
    }
    el.src = item.srcUrl
  }

  function capturePoster(item: MediaItem, video: HTMLVideoElement) {
    video.muted = true
    video.currentTime = Math.min(1, (item.duration ?? 2) / 2)
    video.onseeked = () => {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 320 / (video.videoWidth || 320))
      canvas.width = (video.videoWidth || 320) * scale
      canvas.height = (video.videoHeight || 180) * scale
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      item.poster = canvas.toDataURL('image/jpeg', 0.6)
      video.onseeked = null
    }
  }

  function applyPreset(key: string) {
    const preset = presets.find((p) => p.key === key)!
    if (preset.videoOnly && items.value.length && !hasVideoSource.value) {
      message.warning('当前没有视频源文件，无法使用该预设')
      return
    }
    Object.assign(settings, preset.patch)
    activePreset.value = key
  }

  async function loadCore() {
    if (ffmpeg.loaded) return
    loadingCore.value = true
    try {
      await ffmpeg.load(ffmpegCoreURLs)
    } finally {
      loadingCore.value = false
    }
  }

  async function processAll() {
    const queue = pendingItems.value
    if (!queue.length) {
      message.warning('没有待处理的文件')
      return
    }
    if (invalidItems.value.length) {
      message.warning('当前输出为视频/GIF，只支持视频源文件；音频文件请选择音频输出格式')
      return
    }

    canceled = false
    processing.value = true
    processedCount.value = 0
    lastLog.value = ''
    try {
      for (const item of queue) {
        if (canceled) break
        await processOne(item)
        processedCount.value++
      }
      if (canceled) {
        message.info('已取消处理')
      } else {
        const failed = queue.filter((i) => i.status === 'error').length
        const succeeded = queue.filter((i) => i.status === 'done').length
        if (succeeded > 0) {
          trackManageToolSuccess('MediaConvert', 'process', {
            format: settings.format,
            count: succeeded,
          })
        }
        message[failed ? 'warning' : 'success'](failed ? `处理完成，${failed} 个文件失败` : '全部处理完成')
      }
    } catch (error) {
      if (!canceled) message.error(`处理失败：${error instanceof Error ? error.message : error}`)
    } finally {
      processing.value = false
      currentItem.value = null
    }
  }

  async function cancelAll() {
    canceled = true
    if (currentItem.value) {
      currentItem.value.status = 'pending'
      currentItem.value.progress = 0
    }
    activeServerAbort?.abort()
    activeServerAbort = null
    const task = activeWebCodecsTask
    activeWebCodecsTask = null
    await task?.cancel().catch(() => undefined)
    if (ffmpeg.loaded) ffmpeg.terminate()
  }

  function finalizeItem(item: MediaItem, blob: Blob, engine: ConvertEngine, startedAt: number) {
    item.outputBlob = blob
    item.outputKind = selectedFormat.value.kind
    item.outputName = `${baseName(item.file.name)}.${settings.format}`
    item.outputSize = blob.size
    item.outputUrl = URL.createObjectURL(blob)
    item.engine = engine
    item.elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    item.progress = 100
    item.status = 'done'
  }

  async function processWithFfmpeg(item: MediaItem, startedAt: number) {
    await loadCore()
    if (canceled) return

    const ext = fileExtension(item.file.name)
    const inputName = `input-${item.id}.${ext}`
    const outputName = `output-${item.id}.${settings.format}`
    const written: string[] = [inputName]

    try {
      await ffmpeg.writeFile(inputName, await fetchFile(item.file))
      const steps = buildCommands(
        inputName,
        outputName,
        settings,
        { start: item.trimStart, end: item.trimEnd },
        item.duration ?? 0,
      )
      for (const step of steps) {
        if (canceled) return
        const code = await ffmpeg.exec(step.args)
        if (code !== 0) throw new Error(`ffmpeg exited with code ${code}`)
      }
      if (settings.format === 'gif') written.push('palette.png')
      written.push(outputName)

      const data = (await ffmpeg.readFile(outputName)) as Uint8Array
      const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
      const blob = new Blob([buffer], { type: selectedFormat.value.mime })
      finalizeItem(item, blob, 'ffmpeg', startedAt)
    } finally {
      if (!canceled) for (const path of written) await ffmpeg.deleteFile(path).catch(() => undefined)
    }
  }

  async function processOne(item: MediaItem) {
    resetOutput(item)
    item.status = 'processing'
    item.progress = 1
    item.error = ''
    currentItem.value = item
    const startedAt = performance.now()

    try {
      if (processMode.value === 'server') {
        const skipReason = getServerSkipReason(item, settings)
        if (!skipReason) {
          lastLog.value = '正在使用服务端转码加速…'
          item.progress = 20
          const abort = new AbortController()
          activeServerAbort = abort
          try {
            const blob = await transcodeVideoServer(
              item.file,
              {
                format: settings.format as 'mp4' | 'webm',
                maxWidth: settings.videoMaxWidth ?? Math.max(128, item.width ?? 1920),
                maxFps: settings.videoFps ?? 120,
                crf: settings.videoCrf,
                stripAudio: settings.audioBitrate <= 0,
              },
              abort.signal,
            )
            activeServerAbort = null
            if (canceled) return
            finalizeItem(item, blob, 'server', startedAt)
            return
          } catch (serverErr) {
            activeServerAbort = null
            if (canceled || (serverErr instanceof DOMException && serverErr.name === 'AbortError')) return
            if (serverErr instanceof ServerToolError && serverErr.recoverable) {
              console.warn('[useMediaConversion] 服务端转码不可用，回退本地处理:', serverErr.message)
              lastLog.value = '服务端暂不可用，自动回退本地处理…'
            } else {
              throw serverErr
            }
          }
        }
      }

      lastLog.value = webCodecsFallbackReason.value ? '使用 FFmpeg 处理中…' : '正在使用 WebCodecs 加速处理…'
      const task = startWebCodecsConvert({
        file: item.file,
        settings: { ...settings },
        trim: { start: item.trimStart, end: item.trimEnd },
        srcDuration: item.duration ?? 0,
        onProgress: (p) => {
          item.progress = Math.max(1, Math.min(99, Math.round(p * 100)))
        },
      })
      activeWebCodecsTask = task
      const fastResult = await task.promise
      activeWebCodecsTask = null

      if (canceled) return
      if (fastResult) {
        finalizeItem(item, fastResult.blob, fastResult.engine, startedAt)
        return
      }

      lastLog.value = '回退到 FFmpeg 软解处理…'
      await processWithFfmpeg(item, startedAt)
    } catch (error) {
      activeWebCodecsTask = null
      if (canceled || error instanceof ConversionCanceledError) return
      item.status = 'error'
      item.error = error instanceof Error ? error.message : String(error)
    }
  }

  function downloadOne(item: MediaItem) {
    if (item.outputBlob) saveAs(item.outputBlob, item.outputName)
  }

  async function downloadAll() {
    if (!doneItems.value.length) {
      message.warning('没有可下载的文件')
      return
    }
    const zip = new JSZip()
    for (const item of doneItems.value) zip.file(item.outputName, item.outputBlob!)
    saveAs(await zip.generateAsync({ type: 'blob' }), 'converted_media.zip')
  }

  function removeItem(index: number) {
    const item = items.value[index]
    if (item.srcUrl) URL.revokeObjectURL(item.srcUrl)
    resetOutput(item)
    items.value.splice(index, 1)
  }

  function clearAll() {
    for (const item of items.value) {
      if (item.srcUrl) URL.revokeObjectURL(item.srcUrl)
      resetOutput(item)
    }
    items.value = []
  }

  function resetOutput(item: MediaItem) {
    if (item.outputUrl) URL.revokeObjectURL(item.outputUrl)
    item.outputBlob = null
    item.outputKind = null
    item.outputName = ''
    item.outputSize = 0
    item.outputUrl = ''
    item.engine = null
    item.elapsedMs = null
  }

  function fileExtension(name: string) {
    return name.match(/\.([^.]+)$/)?.[1] ?? 'media'
  }
  function baseName(name: string) {
    return name.replace(/\.[^.]+$/, '')
  }
  function formattedDuration(d: number | null) {
    return d ? formatDuration(d) : '--:--'
  }
  function trimmedHint(item: MediaItem) {
    if (item.trimStart == null && item.trimEnd == null) return ''
    const a = formatDuration(positive(item.trimStart))
    const b = item.trimEnd ? formatDuration(item.trimEnd) : '结尾'
    return `截取 ${a}-${b}`
  }
  function savingText(item: MediaItem) {
    const percent = Math.round((1 - item.outputSize / item.file.size) * 100)
    return `${percent >= 0 ? '-' : '+'}${Math.abs(percent)}%`
  }
  function savingVariant(item: MediaItem): 'secondary' | 'destructive' {
    return item.outputSize <= item.file.size ? 'secondary' : 'destructive'
  }
  function statusVariant(item: MediaItem): 'secondary' | 'destructive' | 'default' | 'outline' {
    if (item.status === 'done') return 'secondary'
    if (item.status === 'error') return 'destructive'
    if (item.status === 'processing') return 'default'
    return 'outline'
  }
  function statusLabel(item: MediaItem) {
    return { done: '完成', error: '失败', processing: '处理中', pending: '待处理' }[item.status]
  }
  function engineLabel(engine: ConvertEngine) {
    return {
      server: '服务端加速',
      'webcodecs-hw': 'GPU 硬件加速',
      'webcodecs-sw': 'WebCodecs 原生',
      'webcodecs-copy': '无损直出',
      ffmpeg: 'FFmpeg 软解',
    }[engine]
  }
  function formattedElapsed(ms: number | null) {
    if (ms == null) return ''
    return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`
  }

  onBeforeUnmount(() => {
    canceled = true
    activeServerAbort?.abort()
    activeServerAbort = null
    void activeWebCodecsTask?.cancel().catch(() => undefined)
    clearAll()
    if (ffmpeg.loaded) ffmpeg.terminate()
  })

  return {
    items,
    settings,
    processMode,
    setProcessMode,
    activePreset,
    loadingCore,
    processing,
    processedCount,
    lastLog,
    acceleration,
    dropZoneRef,
    isOverDropZone,
    openFilePicker,
    doneItems,
    pendingItems,
    totalOriginalSize,
    totalOutputSize,
    invalidItems,
    canProcess,
    statusText,
    accelerationLabel,
    applyPreset,
    processAll,
    cancelAll,
    downloadOne,
    downloadAll,
    removeItem,
    clearAll,
    formattedDuration,
    trimmedHint,
    savingText,
    savingVariant,
    statusVariant,
    statusLabel,
    engineLabel,
    formattedElapsed,
  }
}
