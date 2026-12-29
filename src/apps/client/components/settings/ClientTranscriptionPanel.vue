<script setup lang="ts">
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open } from '@tauri-apps/plugin-dialog'
import { useClipboard, useDebounceFn } from '@vueuse/core'
import {
  AudioWaveform,
  Copy,
  Download,
  FolderOpen,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-vue-next'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { formatClientError, getClientErrorMessage } from '@/apps/client/utils/clientError'

import { useAccount } from '@/api/account'
import { getApiLiveCurrent } from '@/api/generated/live/live'
import ClientPageHeader from '@/apps/client/components/ClientPageHeader.vue'
import { calcPcm16Level } from '@/apps/client/services/transcription/audio'
import {
  isMicrophoneSupported,
  probeMicrophoneDevices,
  startMicrophoneCapture,
  type MicrophoneAudioJob,
  type MicrophoneDevice,
} from '@/apps/client/services/transcription/microphone'
import { useTranscription } from '@/apps/client/store/useTranscription'
import {
  isTranscriptionProfileConfigured,
  useTranscriptionSettings,
} from '@/apps/client/store/useTranscriptionSettings'
import { useWebFetcher } from '@/domains/danmaku/useWebFetcher'
import { isTauri } from '@/shared/config'
import {
  clientSupportsTranscription,
  clientVersion,
  TRANSCRIPTION_MIN_CLIENT_VERSION,
} from '@/shared/config/clientVersion'
import type { TranscriptionInputSource, TranscriptionProvider } from '@/shared/models/transcription'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Progress } from '@/shared/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Tag } from '@/shared/ui/tag'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'

interface FfmpegStatus {
  available: boolean
  path?: string | null
  source: 'custom' | 'local' | 'system' | 'none'
  version?: string | null
  customPath?: string | null
  canAutoDownload: boolean
  downloading: boolean
}

interface FfmpegDownloadProgress {
  downloaded: number
  total?: number | null
  percent?: number | null
}

const { copy } = useClipboard()
const settingsStore = useTranscriptionSettings()
const transcription = useTranscription()
const account = useAccount()
const webFetcher = useWebFetcher()

const inTauri = isTauri()
const micSupported = isMicrophoneSupported()
const activeProfile = computed(() => settingsStore.activeProfile)
const activeVtsuruProfile = computed(() =>
  settingsStore.activeProfile?.provider === 'vtsuru' ? settingsStore.activeProfile : undefined,
)
const activeOpenAIProfile = computed(() =>
  settingsStore.activeProfile?.provider === 'openai' ? settingsStore.activeProfile : undefined,
)
const activeTencentProfile = computed(() =>
  settingsStore.activeProfile?.provider === 'tencent' ? settingsStore.activeProfile : undefined,
)
const serviceMode = computed<'vtsuru' | 'custom'>(() => (activeVtsuruProfile.value ? 'vtsuru' : 'custom'))
const lastCustomProvider = ref<'tencent' | 'openai'>('tencent')

const inputSource = computed<TranscriptionInputSource>({
  get: () => (settingsStore.settings.inputSource === 'stream' ? 'stream' : 'microphone'),
  set: (value) => {
    settingsStore.settings.inputSource = value
  },
})

const microphoneDeviceId = computed({
  get: () => settingsStore.settings.microphoneDeviceId || 'default',
  set: (value: string) => {
    settingsStore.settings.microphoneDeviceId = value || 'default'
  },
})

const microphoneDevices = ref<MicrophoneDevice[]>([])
const hasAudioInput = ref<boolean | null>(null)
const refreshingMics = ref(false)
const micTesting = ref(false)
const micTestBusy = ref(false)
const micTestLevel = ref(0)
let micTestJob: MicrophoneAudioJob | undefined
let micTestLastAt = -Infinity
let micTestDecayTimer: ReturnType<typeof setTimeout> | undefined
let micTestGen = 0

function resetMicTestLevel() {
  if (micTestDecayTimer) {
    clearTimeout(micTestDecayTimer)
    micTestDecayTimer = undefined
  }
  micTestLastAt = -Infinity
  micTestLevel.value = 0
}

function updateMicTestLevel(chunk: Uint8Array) {
  const now = performance.now()
  if (now - micTestLastAt < 50) return
  micTestLastAt = now
  const raw = calcPcm16Level(chunk)
  const prev = micTestLevel.value
  micTestLevel.value = raw >= prev ? Math.round(prev + (raw - prev) * 0.7) : Math.round(prev + (raw - prev) * 0.35)
  if (micTestDecayTimer) clearTimeout(micTestDecayTimer)
  micTestDecayTimer = setTimeout(() => {
    micTestLevel.value = 0
    micTestDecayTimer = undefined
  }, 500)
}

async function stopMicTest() {
  micTestGen++
  micTesting.value = false
  micTestBusy.value = false
  resetMicTestLevel()
  const current = micTestJob
  micTestJob = undefined
  await current?.stop().catch(() => undefined)
}

async function startMicTest() {
  if (isRunning.value || micTestBusy.value || !micSupported || inputSource.value !== 'microphone') return
  const gen = ++micTestGen
  micTestBusy.value = true
  try {
    const job = await startMicrophoneCapture({
      deviceId: microphoneDeviceId.value,
      sampleRate: 24_000,
      onAudio: (chunk) => {
        if (gen === micTestGen) updateMicTestLevel(chunk)
      },
      onError: (err) => {
        if (gen !== micTestGen) return
        toast.error(getClientErrorMessage(err, '麦克风采集出错，请检查设备权限与连接', 'transcription'))
        void stopMicTest()
      },
      onFallbackToDefault: () => {
        settingsStore.settings.microphoneDeviceId = 'default'
      },
    })
    if (gen !== micTestGen || isRunning.value || inputSource.value !== 'microphone') {
      await job.stop().catch(() => undefined)
      return
    }
    micTestJob = job
    micTesting.value = true
    void refreshMicrophoneDevices()
  } catch (err) {
    if (gen === micTestGen) {
      toast.error(getClientErrorMessage(err, '无法启动麦克风测试，请检查设备权限', 'transcription'))
    }
  } finally {
    if (gen === micTestGen) micTestBusy.value = false
  }
}

async function toggleMicTest() {
  if (micTesting.value || micTestBusy.value) {
    await stopMicTest()
  } else {
    await startMicTest()
  }
}

const microphoneOptions = computed(() => {
  const options = [{ label: '系统默认麦克风', value: 'default' }]
  for (const device of microphoneDevices.value) {
    options.push({ label: device.label, value: device.deviceId })
  }
  const selected = microphoneDeviceId.value
  if (selected !== 'default' && !options.some((opt) => opt.value === selected)) {
    options.push({ label: '已保存麦克风（当前未连接）', value: selected })
  }
  return options
})

async function refreshMicrophoneDevices() {
  if (!micSupported) return
  refreshingMics.value = true
  try {
    const result = await probeMicrophoneDevices()
    microphoneDevices.value = result.devices
    hasAudioInput.value = result.hasAudioInput
  } catch (err) {
    console.warn('[Transcription] 枚举本地麦克风失败:', err)
  } finally {
    refreshingMics.value = false
  }
}

const isRunning = computed(() => transcription.status.running)
const levelActive = computed(() => isRunning.value || micTesting.value)
const displayInputLevel = computed(() => (isRunning.value ? transcription.inputLevel : micTestLevel.value))
const levelBarClass = computed(() => {
  if (!levelActive.value) return 'bg-muted-foreground/25'
  if (displayInputLevel.value >= 80) return 'bg-amber-500'
  return 'bg-emerald-500'
})
const isBusy = computed(() =>
  ['resolving_stream', 'connecting_provider', 'starting_microphone', 'starting_ffmpeg', 'stopping'].includes(
    transcription.status.phase,
  ),
)
const isStreamSupported = computed(() => clientSupportsTranscription())

const autoStartOnLive = computed({
  get: () => settingsStore.settings.autoStartOnLive !== false,
  set: (value: boolean) => {
    settingsStore.settings.autoStartOnLive = value
  },
})

const syncObsSubtitle = computed({
  get: () => Boolean(settingsStore.settings.syncObsSubtitle),
  set: (value: boolean) => {
    settingsStore.settings.syncObsSubtitle = value
  },
})

const ffmpegStatus = ref<FfmpegStatus | null>(null)
const ffmpegLoading = ref(false)
const ffmpegDownloading = ref(false)
const ffmpegProgress = ref<FfmpegDownloadProgress | null>(null)
let unlistenFfmpegProgress: (() => void) | null = null

const ffmpegSourceLabel = computed(() => {
  switch (ffmpegStatus.value?.source) {
    case 'custom':
      return '自定义路径'
    case 'local':
      return '客户端内置'
    case 'system':
      return '系统 PATH'
    default:
      return '未安装'
  }
})

async function refreshFfmpegStatus() {
  if (!inTauri) return
  ffmpegLoading.value = true
  try {
    ffmpegStatus.value = await invoke<FfmpegStatus>('get_ffmpeg_status')
  } catch (err) {
    console.warn('[Transcription] 查询 FFmpeg 状态失败:', err)
  } finally {
    ffmpegLoading.value = false
  }
}

async function handleDownloadFfmpeg() {
  if (!inTauri || ffmpegDownloading.value) return
  ffmpegDownloading.value = true
  ffmpegProgress.value = { downloaded: 0, total: null, percent: 0 }
  try {
    ffmpegStatus.value = await invoke<FfmpegStatus>('download_ffmpeg')
    toast.success('FFmpeg 安装并校验完成')
  } catch (err) {
    toast.error(formatClientError('下载 FFmpeg 失败', err))
  } finally {
    ffmpegDownloading.value = false
    ffmpegProgress.value = null
  }
}

async function handlePickCustomFfmpeg() {
  if (!inTauri) return
  const selected = await open({
    title: '选择 FFmpeg 可执行文件',
    directory: false,
    multiple: false,
    filters: [{ name: 'FFmpeg', extensions: ['exe', 'bin', '*'] }],
  })
  if (typeof selected !== 'string') return

  try {
    ffmpegStatus.value = await invoke<FfmpegStatus>('set_custom_ffmpeg_path', { path: selected })
    settingsStore.settings.customFfmpegPath = selected
    await settingsStore.save()
    toast.success('已配置自定义 FFmpeg 路径')
  } catch (err) {
    toast.error(formatClientError('配置 FFmpeg 路径失败', err, 'file'))
  }
}

async function handleResetCustomFfmpeg() {
  if (!inTauri) return
  try {
    ffmpegStatus.value = await invoke<FfmpegStatus>('set_custom_ffmpeg_path', { path: null })
    settingsStore.settings.customFfmpegPath = undefined
    await settingsStore.save()
    toast.success('已清除自定义 FFmpeg 路径')
  } catch (err) {
    toast.error(formatClientError('清除 FFmpeg 路径失败', err, 'file'))
  }
}

function formatMb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const obsSubtitleUrl = computed(() => {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const channel = settingsStore.settings.obsSubtitleChannel
  return buildObsSourceUrl({
    path: '/obs-store/subtitle',
    host: origin,
    credential: 'public-id',
    userId: account.value.id,
    params: channel && channel !== 'default' ? { channel } : undefined,
  })
})

async function copyObsSubtitleUrl() {
  await copy(obsSubtitleUrl.value)
  toast.success('已复制 OBS 字幕条地址')
}

const transcriptEl = ref<HTMLElement>()
const liveState = ref<'loading' | 'ready' | 'missing' | 'unknown'>('loading')
const liveTitle = ref('')
let liveTimer: ReturnType<typeof setInterval> | undefined

const vtsuruLanguageOptions = [
  { label: '中文', value: 'zh' },
  { label: '自动识别', value: 'auto' },
  { label: '英语', value: 'en' },
  { label: '日语', value: 'ja' },
  { label: '粤语', value: 'yue' },
  { label: '韩语', value: 'ko' },
]

const customLanguageOptions = [
  { label: '中文（普通话）', value: 'zh-CN' },
  { label: '中文', value: 'zh' },
  { label: '英语', value: 'en' },
  { label: '日语', value: 'ja' },
]

const tencentModelOptions = [
  { label: '中文通用 16k', value: '16k_zh' },
  { label: '中文增强 16k', value: '16k_zh_large' },
  { label: '英语 16k', value: '16k_en' },
  { label: '粤语 16k', value: '16k_yue' },
]

const credentialsReady = computed(() => isTranscriptionProfileConfigured(activeProfile.value))

interface ReadinessItem {
  state: 'ok' | 'bad' | 'pending'
  label: string
}

const readiness = computed<ReadinessItem[]>(() => {
  const items: ReadinessItem[] = []
  if (inputSource.value === 'stream') {
    if (!isStreamSupported.value) {
      items.push({
        state: 'bad',
        label: `直播流模式需要客户端 ${TRANSCRIPTION_MIN_CLIENT_VERSION}+（当前 ${clientVersion.value ?? '未知'}）`,
      })
    }
    if (inTauri) {
      items.push(
        !ffmpegStatus.value
          ? { state: 'pending', label: '检测 FFmpeg' }
          : ffmpegStatus.value.available
            ? { state: 'ok', label: 'FFmpeg 就绪' }
            : { state: 'bad', label: '未安装 FFmpeg' },
      )
    }
    items.push({
      state: account.value.biliRoomId ? 'ok' : 'bad',
      label: account.value.biliRoomId ? `直播间 ${account.value.biliRoomId}` : '未绑定直播间',
    })
  } else {
    const streamFallbackReady = isStreamSupported.value && Boolean(account.value.biliRoomId)
    items.push(
      !micSupported
        ? streamFallbackReady
          ? { state: 'pending', label: '不支持本地麦克风（启动时自动回退直播流）' }
          : { state: 'bad', label: '当前环境不支持麦克风采集' }
        : hasAudioInput.value === false
          ? {
              state: 'pending',
              label: streamFallbackReady ? '未检测到本地麦克风（启动时自动回退直播流）' : '未检测到本地麦克风',
            }
          : { state: 'ok', label: '本地麦克风就绪' },
    )
  }

  items.push({
    state: webFetcher.state === 'connected' ? 'ok' : 'bad',
    label: webFetcher.state === 'connected' ? '采集服务已连接' : '采集服务未连接',
  })
  items.push(liveReadiness())
  if (!activeVtsuruProfile.value) {
    items.push({
      state: credentialsReady.value ? 'ok' : 'bad',
      label: credentialsReady.value ? '凭据已填写' : '凭据未填完',
    })
  }
  return items
})

const startBlocked = computed(
  () => liveState.value === 'loading' || readiness.value.some((item) => item.state === 'bad'),
)

const statusMeta = computed(() => {
  switch (transcription.status.phase) {
    case 'resolving_stream':
      return { class: 'border-amber-500/40 text-amber-600 bg-amber-500/10', text: '获取播放流' }
    case 'connecting_provider':
      return { class: 'border-amber-500/40 text-amber-600 bg-amber-500/10', text: '连接转写服务' }
    case 'starting_microphone':
      return { class: 'border-amber-500/40 text-amber-600 bg-amber-500/10', text: '打开麦克风' }
    case 'starting_ffmpeg':
      return { class: 'border-amber-500/40 text-amber-600 bg-amber-500/10', text: '启动音频提取' }
    case 'running':
      return { class: 'border-emerald-500/40 text-emerald-600 bg-emerald-500/10', text: '转写中' }
    case 'reconnecting':
      return { class: 'border-amber-500/40 text-amber-600 bg-amber-500/10', text: '重连中' }
    case 'stopping':
      return { class: 'border-amber-500/40 text-amber-600 bg-amber-500/10', text: '正在停止' }
    case 'error':
      return { class: 'border-destructive/40 text-destructive bg-destructive/10', text: '异常停止' }
    default:
      return { class: 'border-border text-muted-foreground', text: '待机' }
  }
})

const notice = computed(() => {
  if (transcription.status.phase === 'reconnecting') {
    const headline = transcription.status.message || '连接中断，正在重新连接'
    const detail = transcription.runtimeError
    return {
      class: 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400',
      text: detail ? `${headline}：${detail}` : headline,
    }
  }
  if (transcription.runtimeError && transcription.status.phase === 'error') {
    return { class: 'border-destructive/20 bg-destructive/10 text-destructive', text: transcription.runtimeError }
  }
  if (transcription.archivePaused || transcription.uploadError) {
    return {
      class: 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400',
      text: transcription.uploadError || '归档暂停，转写仍在继续',
    }
  }
  if (transcription.status.message) {
    return {
      class: 'border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400',
      text: transcription.status.message,
    }
  }
  return undefined
})

const sourceLabel = computed(() => {
  if (transcription.status.inputSource === 'microphone') {
    return transcription.status.microphoneLabel || '本地麦克风'
  }
  const { sourceProtocol, sourceFormat } = transcription.status
  if (!sourceProtocol && !sourceFormat) return ''
  return [sourceProtocol, sourceFormat].filter(Boolean).join(' · ')
})

const saveSettings = useDebounceFn(() => settingsStore.save(), 300)
watch(() => settingsStore.settings, saveSettings, { deep: true })
watch(
  () => activeProfile.value?.provider,
  (provider) => {
    if (provider === 'tencent' || provider === 'openai') {
      lastCustomProvider.value = provider
    }
  },
  { immediate: true },
)
watch(
  () => [transcription.lines.length, transcription.partialText] as const,
  async () => {
    await nextTick()
    const el = transcriptEl.value
    if (el) el.scrollTop = el.scrollHeight
  },
)

watch(isRunning, (running) => {
  if (running && (micTesting.value || micTestBusy.value)) {
    void stopMicTest()
  }
})
watch(inputSource, (source) => {
  if (source !== 'microphone' && (micTesting.value || micTestBusy.value)) {
    void stopMicTest()
  }
})
watch(microphoneDeviceId, () => {
  if (!micTesting.value || micTestBusy.value) return
  void stopMicTest().then(() => startMicTest())
})

const handleDeviceChange = () => {
  void refreshMicrophoneDevices()
}

onMounted(async () => {
  await settingsStore.init()
  void refreshMicrophoneDevices()
  void refreshFfmpegStatus()
  void refreshLive()
  liveTimer = setInterval(() => void refreshLive(), 15_000)

  if (micSupported && typeof navigator.mediaDevices.addEventListener === 'function') {
    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange)
  }

  if (inTauri) {
    unlistenFfmpegProgress = await listen<FfmpegDownloadProgress>('ffmpeg://download-progress', (event) => {
      ffmpegProgress.value = event.payload
    })
  }
})

onUnmounted(() => {
  void stopMicTest()
  if (liveTimer) clearInterval(liveTimer)
  unlistenFfmpegProgress?.()
  if (micSupported && typeof navigator.mediaDevices.removeEventListener === 'function') {
    navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange)
  }
})

function liveReadiness(): ReadinessItem {
  if (liveState.value === 'loading') return { state: 'pending', label: '确认直播状态' }
  if (liveState.value === 'ready') return { state: 'ok', label: `直播中：${liveTitle.value}` }
  if (liveState.value === 'unknown') return { state: 'pending', label: '直播状态待确认' }
  return { state: 'bad', label: '当前未开播' }
}

async function refreshLive() {
  try {
    const current = await getApiLiveCurrent()
    const live = current.code === 200 ? current.data?.live : undefined
    if (current.code !== 200) {
      liveState.value = 'unknown'
      liveTitle.value = ''
      return
    }
    if (live && !live.isFinish) {
      liveState.value = 'ready'
      liveTitle.value = live.title || '未命名直播'
      return
    }
    liveState.value = 'missing'
    liveTitle.value = ''
  } catch {
    liveState.value = 'unknown'
    liveTitle.value = ''
  }
}

function formatOffset(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function handleInputSourceChange(val: unknown) {
  if (isRunning.value) return
  if (val === 'microphone' || val === 'stream') {
    inputSource.value = val
  }
}

function handleServiceModeChange(val: unknown) {
  if (isRunning.value) return
  if (val === 'vtsuru') {
    settingsStore.selectProvider('vtsuru')
  } else if (val === 'custom') {
    settingsStore.selectProvider(lastCustomProvider.value)
  }
}

function handleCustomProviderChange(val: unknown) {
  if (isRunning.value) return
  if (val === 'tencent' || val === 'openai') {
    lastCustomProvider.value = val
    settingsStore.selectProvider(val as TranscriptionProvider)
  }
}

async function start() {
  try {
    await stopMicTest()
    await settingsStore.save()
    await transcription.start()
    if (inputSource.value === 'microphone') {
      void refreshMicrophoneDevices()
    }
    toast.success('实时转写已启动')
  } catch (error) {
    toast.error(formatClientError('启动转写失败', error, 'transcription'))
  }
}

async function stop() {
  try {
    await transcription.stop()
    toast.success('实时转写已停止')
  } catch (error) {
    toast.error(formatClientError('停止转写失败', error, 'transcription'))
  }
}

const newHotword = ref('')
function addHotword() {
  const val = newHotword.value.trim()
  if (!val || !activeProfile.value) return
  if (!activeProfile.value.hotwords) activeProfile.value.hotwords = []
  if (!activeProfile.value.hotwords.includes(val)) {
    activeProfile.value.hotwords.push(val)
  }
  newHotword.value = ''
}
function removeHotword(index: number) {
  if (!activeProfile.value?.hotwords) return
  activeProfile.value.hotwords.splice(index, 1)
}
</script>

<template>
  <div class="space-y-3">
    <!-- 顶部标题与启停控制 -->
    <Card class="p-3">
      <ClientPageHeader title="语音转写">
        <template #title>
          <div class="flex items-center gap-2">
            <span>语音转写</span>
            <Badge
              variant="outline"
              :class="statusMeta.class"
            >
              {{ statusMeta.text }}
            </Badge>
          </div>
        </template>
        <template #actions>
          <Button
            v-if="!isRunning"
            class="gap-1.5"
            :disabled="startBlocked || isBusy"
            @click="start"
          >
            <Play class="size-3.5" />
            <span>{{ isBusy ? '启动中...' : '开始转写' }}</span>
          </Button>
          <Button
            v-else
            variant="destructive"
            class="gap-1.5"
            :disabled="isBusy"
            @click="stop"
          >
            <Square class="size-3.5" />
            <span>{{ isBusy ? '停止中...' : '停止转写' }}</span>
          </Button>
        </template>
      </ClientPageHeader>
    </Card>

    <!-- 直播流模式且 FFmpeg 缺失时的安装引导 -->
    <Card
      v-if="inputSource === 'stream' && inTauri && ffmpegStatus && !ffmpegStatus.available"
      class="p-3 border-amber-500/40 bg-amber-500/5 space-y-2.5"
    >
      <div class="flex-between gap-3 flex-wrap">
        <div class="space-y-0.5 min-w-0">
          <div class="text-xs font-semibold text-foreground">需要安装音频组件 (FFmpeg)</div>
          <div class="text-[11px] text-muted-foreground">直播流模式需要 FFmpeg 提取音频，或切换为本地麦克风免安装使用。</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <Button
            v-if="ffmpegStatus.canAutoDownload"
            size="xs"
            class="gap-1"
            :disabled="ffmpegDownloading || isRunning"
            @click="handleDownloadFfmpeg"
          >
            <Download class="size-3.5" />
            <span>{{ ffmpegDownloading ? '下载中...' : '一键安装 FFmpeg' }}</span>
          </Button>
          <Button
            size="xs"
            variant="outline"
            class="gap-1"
            :disabled="ffmpegDownloading || isRunning"
            @click="handlePickCustomFfmpeg"
          >
            <FolderOpen class="size-3.5" />
            <span>指定本地路径</span>
          </Button>
          <SimpleTooltip content="重新检测 FFmpeg">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="重新检测 FFmpeg"
              :disabled="ffmpegLoading || ffmpegDownloading"
              @click="refreshFfmpegStatus"
            >
              <RefreshCw
                class="size-3.5"
                :class="{ 'animate-spin': ffmpegLoading }"
              />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div
        v-if="ffmpegDownloading && ffmpegProgress"
        class="space-y-1"
      >
        <Progress :model-value="ffmpegProgress.percent ?? 0" />
        <div class="flex-between text-[11px] text-muted-foreground tabular-nums">
          <span>正在下载并校验 FFmpeg...</span>
          <span>
            {{ formatMb(ffmpegProgress.downloaded) }}
            <template v-if="ffmpegProgress.total"> / {{ formatMb(ffmpegProgress.total) }}</template>
            <template v-if="ffmpegProgress.percent != null"> ({{ Math.round(ffmpegProgress.percent) }}%)</template>
          </span>
        </div>
      </div>
    </Card>

    <!-- 运行期告警或提示 -->
    <Alert
      v-if="notice"
      size="sm"
      :class="notice.class"
    >
      <AlertDescription class="m-0">
        {{ notice.text }}
      </AlertDescription>
    </Alert>

    <!-- 主体双栏布局：左侧实时字幕，右侧精简配置 -->
    <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-3 items-start">
      <!-- 左侧：实时字幕流 -->
      <Card class="overflow-hidden">
        <CardHeader class="p-3 border-b flex flex-row items-center justify-between gap-2 space-y-0">
          <div class="flex items-center gap-2 min-w-0">
            <span
              v-if="isRunning"
              class="size-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
            />
            <CardTitle class="text-xs font-semibold">实时字幕</CardTitle>
            <div
              v-if="isRunning"
              class="flex items-center gap-1.5 pl-1"
              aria-label="当前输入音量"
            >
              <Volume2 class="size-3.5 text-muted-foreground shrink-0" />
              <div class="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  class="h-full w-full rounded-full origin-left transition-transform duration-75"
                  :class="transcription.inputLevel >= 80 ? 'bg-amber-500' : 'bg-emerald-500'"
                  :style="{ transform: `scaleX(${transcription.inputLevel / 100})` }"
                />
              </div>
            </div>
          </div>
          <div class="text-[11px] text-muted-foreground tabular-nums shrink-0 truncate max-w-[260px]">
            已归档 {{ transcription.archivedCount }} 条
            <template v-if="transcription.pendingCount"> · 待上传 {{ transcription.pendingCount }} 条 </template>
            <template v-if="sourceLabel"> · {{ sourceLabel }} </template>
          </div>
        </CardHeader>

        <div
          v-if="!isRunning"
          class="px-3 py-2 border-b bg-muted/20 flex flex-wrap items-center gap-x-4 gap-y-1"
        >
          <div
            v-for="item in readiness"
            :key="item.label"
            class="flex items-center gap-1.5 text-[11px]"
          >
            <span
              class="size-1.5 rounded-full shrink-0"
              :class="item.state === 'ok' ? 'bg-emerald-500' : item.state === 'pending' ? 'bg-amber-500' : 'bg-destructive'"
            />
            <span :class="item.state === 'ok' ? 'text-muted-foreground' : 'text-foreground font-medium'">
              {{ item.label }}
            </span>
          </div>
        </div>

        <CardContent class="p-0">
          <div
            ref="transcriptEl"
            class="h-[420px] overflow-y-auto scrollbar-thin p-3 space-y-1"
          >
            <div
              v-if="!transcription.lines.length && !transcription.partialText"
              class="h-full flex-col-center gap-2 text-muted-foreground text-xs"
            >
              <AudioWaveform class="size-5 opacity-40" />
              <span>
                {{
                  isRunning
                    ? inputSource === 'microphone'
                      ? '正在监听本地麦克风...'
                      : '正在监听直播音频...'
                    : autoStartOnLive
                      ? '开播后自动启动转写，字幕将归档至直播记录'
                      : '开播后点击右上角开始转写'
                }}
              </span>
            </div>

            <div
              v-for="(line, index) in transcription.lines"
              :key="`${line.startMs}-${index}`"
              class="flex gap-2.5 py-0.5 text-xs leading-relaxed"
            >
              <span class="shrink-0 w-11 font-mono text-[11px] text-muted-foreground tabular-nums pt-0.5">
                {{ formatOffset(line.startMs) }}
              </span>
              <span class="text-foreground break-words">
                {{ line.text }}
                <SimpleTooltip
                  v-if="line.originalText && line.originalText !== line.text"
                  :content="`纠错前：${line.originalText}`"
                >
                  <Sparkles class="inline-block size-3 ml-1 text-primary/70 align-middle" />
                </SimpleTooltip>
              </span>
            </div>

            <div
              v-if="transcription.partialText"
              class="flex gap-2.5 py-1 px-2 -mx-2 rounded-md bg-primary/5 text-xs leading-relaxed text-muted-foreground"
            >
              <span class="shrink-0 w-11 font-mono text-[11px] text-primary tabular-nums pt-0.5">识别中</span>
              <span class="break-words">{{ transcription.partialText }}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- 右侧：精简设置 -->
      <div class="space-y-3 min-w-0">
        <!-- 基础开关 -->
        <Card class="p-3 space-y-2">
          <SettingRow
            v-model="autoStartOnLive"
            type="switch"
            variant="line"
            title="开播自动转写"
            class="pt-0"
          />

          <SettingRow
            v-model="syncObsSubtitle"
            type="switch"
            variant="none"
            title="推送 OBS 字幕条"
            class="pt-0.5"
          />

          <Button
            v-if="syncObsSubtitle"
            size="xs"
            variant="outline"
            class="w-full gap-1.5"
            @click="copyObsSubtitleUrl"
          >
            <Copy class="size-3.5" />
            <span>复制 OBS 字幕条地址</span>
          </Button>
        </Card>

        <!-- 音频输入 -->
        <Card class="p-3 space-y-3">
          <div class="text-xs font-semibold text-foreground">音频输入</div>

          <ToggleGroup
            type="single"
            :model-value="inputSource"
            :disabled="isRunning"
            class="w-full grid grid-cols-2"
            @update:model-value="handleInputSourceChange"
          >
            <ToggleGroupItem value="microphone">本地麦克风</ToggleGroupItem>
            <ToggleGroupItem value="stream">直播间音频流</ToggleGroupItem>
          </ToggleGroup>

          <FormField
            v-if="inputSource === 'microphone'"
            label="麦克风设备"
          >
            <div class="flex items-center gap-1.5">
              <Select
                v-model="microphoneDeviceId"
                :disabled="isRunning || !micSupported"
              >
                <SelectTrigger class="w-full flex-1 min-w-0">
                  <SelectValue placeholder="选择麦克风" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in microphoneOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <SimpleTooltip content="刷新麦克风列表">
                <Button
                  size="icon-xs"
                  variant="outline"
                  aria-label="刷新麦克风列表"
                  :disabled="refreshingMics || !micSupported"
                  @click="refreshMicrophoneDevices"
                >
                  <RefreshCw
                    class="size-3.5"
                    :class="{ 'animate-spin': refreshingMics }"
                  />
                </Button>
              </SimpleTooltip>
            </div>
          </FormField>

          <!-- 直播流模式且 FFmpeg 已就绪时的紧凑状态行 -->
          <div
            v-else-if="inTauri && ffmpegStatus?.available"
            class="flex-between gap-2 pt-0.5 text-xs"
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="size-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span class="font-medium text-foreground shrink-0">FFmpeg</span>
              <SimpleTooltip :content="ffmpegStatus.path || ffmpegSourceLabel">
                <Badge
                  variant="secondary"
                  size="xs"
                  class="truncate max-w-[110px]"
                >
                  {{ ffmpegSourceLabel }}
                </Badge>
              </SimpleTooltip>
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <SimpleTooltip content="更改 FFmpeg 路径">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="更改 FFmpeg 路径"
                  :disabled="ffmpegDownloading || isRunning"
                  @click="handlePickCustomFfmpeg"
                >
                  <FolderOpen class="size-3.5" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip
                v-if="ffmpegStatus.customPath"
                content="恢复默认路径"
              >
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="恢复默认 FFmpeg 路径"
                  :disabled="ffmpegDownloading || isRunning"
                  @click="handleResetCustomFfmpeg"
                >
                  <RotateCcw class="size-3.5" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="重新检测">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="重新检测 FFmpeg"
                  :disabled="ffmpegLoading || ffmpegDownloading"
                  @click="refreshFfmpegStatus"
                >
                  <RefreshCw
                    class="size-3.5"
                    :class="{ 'animate-spin': ffmpegLoading }"
                  />
                </Button>
              </SimpleTooltip>
            </div>
          </div>
          <!-- 输入音量指示（转写中实时反馈，待机时支持麦克风试音） -->
          <div class="space-y-1.5 pt-0.5">
            <div class="flex-between gap-2">
              <div class="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Volume2 class="size-3.5 shrink-0" />
                <span>输入音量</span>
                <span class="tabular-nums font-mono text-foreground/80">
                  {{ levelActive ? `${displayInputLevel}%` : '--' }}
                </span>
              </div>
              <Button
                v-if="!isRunning && inputSource === 'microphone' && micSupported"
                size="xs"
                :variant="micTesting ? 'secondary' : 'outline'"
                class="gap-1"
                :disabled="micTestBusy"
                @click="toggleMicTest"
              >
                <MicOff
                  v-if="micTesting"
                  class="size-3"
                />
                <Mic
                  v-else
                  class="size-3"
                />
                <span>{{ micTestBusy ? '打开中...' : micTesting ? '停止测试' : '测试麦克风' }}</span>
              </Button>
            </div>
            <div class="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                class="h-full w-full rounded-full origin-left transition-transform duration-75"
                :class="levelBarClass"
                :style="{ transform: `scaleX(${levelActive ? displayInputLevel / 100 : 0})` }"
              />
            </div>
          </div>
        </Card>

        <!-- 转写服务 -->
        <Card class="p-3 space-y-3">
          <div class="text-xs font-semibold text-foreground">转写服务</div>

          <ToggleGroup
            type="single"
            :model-value="serviceMode"
            :disabled="isRunning"
            class="w-full grid grid-cols-2"
            @update:model-value="handleServiceModeChange"
          >
            <ToggleGroupItem value="vtsuru">本站提供</ToggleGroupItem>
            <ToggleGroupItem value="custom">自定义服务</ToggleGroupItem>
          </ToggleGroup>

          <!-- 本站提供：仅暴露必须的语言选择与纠错热词 -->
          <template v-if="activeVtsuruProfile">
            <FormField
              v-model="activeVtsuruProfile.language"
              label="识别语言"
              type="select"
              :options="vtsuruLanguageOptions"
              :disabled="isRunning"
              control-class="w-full"
            />
          </template>

          <!-- 自定义服务：腾讯云 / OpenAI -->
          <template v-else-if="activeProfile">
            <FormField label="服务商">
              <ToggleGroup
                type="single"
                :model-value="activeProfile.provider"
                :disabled="isRunning"
                class="w-full grid grid-cols-2"
                @update:model-value="handleCustomProviderChange"
              >
                <ToggleGroupItem value="tencent">腾讯云</ToggleGroupItem>
                <ToggleGroupItem value="openai">OpenAI</ToggleGroupItem>
              </ToggleGroup>
            </FormField>

            <FormField
              v-model="activeProfile.language"
              label="识别语言"
              type="select"
              :options="customLanguageOptions"
              :disabled="isRunning"
              control-class="w-full"
            />

            <template v-if="activeTencentProfile">
              <FormField
                v-model="activeTencentProfile.engineModelType"
                label="引擎模型"
                type="select"
                :options="tencentModelOptions"
                :disabled="isRunning"
                control-class="w-full"
              />
              <FormField
                v-model="activeTencentProfile.appId"
                label="App ID"
                type="text"
                :disabled="isRunning"
                control-class="w-full"
              />
              <FormField
                v-model="activeTencentProfile.secretId"
                label="Secret ID"
                type="password"
                :disabled="isRunning"
                control-class="w-full"
              />
              <FormField
                v-model="activeTencentProfile.secretKey"
                label="Secret Key"
                type="password"
                :disabled="isRunning"
                control-class="w-full"
              />
            </template>

            <template v-else-if="activeOpenAIProfile">
              <FormField
                v-model="activeOpenAIProfile.model"
                label="模型"
                type="text"
                placeholder="gpt-live-transcribe"
                :disabled="isRunning"
                control-class="w-full"
              />
              <FormField
                v-model="activeOpenAIProfile.baseUrl"
                label="API 地址"
                type="text"
                placeholder="wss://api.openai.com/v1/realtime"
                :disabled="isRunning"
                control-class="w-full"
              />
              <FormField
                v-model="activeOpenAIProfile.apiKey"
                label="API Key"
                type="password"
                :disabled="isRunning"
                control-class="w-full"
              />
            </template>
          </template>

          <FormField v-if="activeProfile" label="热词">
            <div class="space-y-2">
              <div
                v-if="activeProfile.hotwords?.length"
                class="flex flex-wrap gap-1.5"
              >
                <Tag
                  v-for="(word, wIdx) in activeProfile.hotwords"
                  :key="`${word}-${wIdx}`"
                  variant="secondary"
                  :closable="!isRunning"
                  :disabled="isRunning"
                  @close="removeHotword(wIdx)"
                >
                  {{ word }}
                </Tag>
              </div>
              <div class="flex items-center gap-1.5">
                <Input
                  v-model="newHotword"
                  :disabled="isRunning"
                  placeholder="新增热词"
                  size="xs"
                  class="flex-1 min-w-0"
                  @keyup.enter="addHotword"
                />
                <Button
                  size="xs"
                  variant="outline"
                  :disabled="isRunning || !newHotword.trim()"
                  @click="addHotword"
                >
                  添加
                </Button>
              </div>
            </div>
          </FormField>
        </Card>
      </div>
    </div>
  </div>
</template>
