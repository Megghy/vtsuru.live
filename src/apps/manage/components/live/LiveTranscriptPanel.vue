<script setup lang="ts">
import {
  ArrowDown,
  Copy as Copy24Regular,
  FileDown as DocumentArrowDown20Regular,
  FileText as DocumentText24Regular,
  Loader2,
  Mic as Mic24Regular,
  Search as Search24Filled,
  Upload,
} from 'lucide-vue-next'
import { useFileDialog } from '@vueuse/core'
import { saveAs } from 'file-saver'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import {
  getLiveTranscriptActiveSegments,
  getLiveTranscriptStatus,
  type LiveTranscriptActiveSegmentItem,
  type LiveTranscriptActiveSegmentsView,
  type LiveTranscriptTaskStatusView,
  type OfflineTranscriptJobView,
  submitOfflineTranscriptJob,
} from '@/api/ai-tools'
import { getApiLiveGetTranscriptSegments, getApiLiveGetTranscriptSessions } from '@/api/generated/live/live'
import type { ResponseLiveTranscriptSegmentModel, ResponseLiveTranscriptSessionModel } from '@/api/generated/model'
import { unwrapOk } from '@/api/query'
import { getRealtimeBus, useRealtimeTopic } from '@/shared/realtime'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Progress } from '@/shared/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Spin } from '@/shared/ui/spin'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tag } from '@/shared/ui/tag'
import { useMessage } from '@/shared/utils'

import {
  ACTIVE_TASK_PREVIEW_TRACK_ID,
  applyTranscriptSegmentCorrections,
  buildTranscriptTracks,
  formatTranscriptProviderName,
  markTranscriptSessionEnded,
  mergeIncrementalSessionSegments,
  mergeTrackSegments,
  selectDefaultTranscriptTrack,
  type TranscriptSegmentCorrectionItem,
  type TranscriptTrack,
  upsertTranscriptSession,
} from './transcriptTracks'

interface TranscriptSegmentsAddedEvent {
  liveId: string
  sessionId: string
  segments: ResponseLiveTranscriptSegmentModel[]
}

interface TranscriptSegmentsCorrectedEvent {
  liveId: string
  sessionId: string
  segments: TranscriptSegmentCorrectionItem[]
}

interface TranscriptSessionEndedEvent {
  liveId: string
  sessionId: string
  endedAt: number
}

const props = defineProps<{
  liveId: string
  isLiveFinished?: boolean
}>()

const emit = defineEmits<{
  'task-status-change': [status: LiveTranscriptTaskStatusView | null]
}>()

const message = useMessage()
const loading = ref(false)
const loaded = ref(false)
const error = ref<string>()
const sessions = ref<ResponseLiveTranscriptSessionModel[]>([])
const segments = ref<ResponseLiveTranscriptSegmentModel[]>([])
const selectedTrackId = ref<string>()
const rawSegmentsBySession = new Map<string, ResponseLiveTranscriptSegmentModel[]>()

// 滚动容器与贴底自动跟随
const scrollContainerRef = ref<HTMLElement | null>(null)
const autoFollow = ref(true)
const AUTO_FOLLOW_THRESHOLD_PX = 48

// 搜索与说话人过滤
const searchKeyword = ref('')
const selectedSpeaker = ref<string>('all')

// 录播离线补转写（手动上传）与服务端后台转写任务（自动回放 / 刷新恢复）
const offlineLanguage = ref('auto')
const offlineUploading = ref(false)
const offlineJob = ref<OfflineTranscriptJobView | null>(null)
const offlinePollFailed = ref(false)
let offlinePollTimer: number | undefined
let offlineAbort: AbortController | null = null
let offlinePollRetries = 0
let offlinePollGen = 0
const MAX_OFFLINE_POLL_RETRIES = 3

const serverTask = ref<LiveTranscriptTaskStatusView | null>(null)
let serverTaskPollTimer: number | undefined
let serverTaskAbort: AbortController | null = null
let serverTaskPollRetries = 0
let serverTaskPollGen = 0

// HTTP 刷新飞行期间的实时事件缓冲，防止旧快照覆盖期间到达的 WS 增量与纠错
type BufferedRealtimeOp =
  | { seq: number; kind: 'session-started'; payload: ResponseLiveTranscriptSessionModel }
  | { seq: number; kind: 'segments-added'; payload: TranscriptSegmentsAddedEvent }
  | { seq: number; kind: 'segments-corrected'; payload: TranscriptSegmentsCorrectedEvent }
  | { seq: number; kind: 'session-ended'; payload: TranscriptSessionEndedEvent }

let inFlightLoadCount = 0
let realtimeOpSeq = 0
let pendingUnknownSessionId: string | null = null
const inFlightRealtimeOps: BufferedRealtimeOp[] = []

function recordInFlightOp(op: BufferedRealtimeOp) {
  if (inFlightLoadCount <= 0) return
  inFlightRealtimeOps.push(op)
  if (inFlightRealtimeOps.length > 500) {
    inFlightRealtimeOps.splice(0, inFlightRealtimeOps.length - 500)
  }
}

function replayInFlightOpsSince(sinceSeq: number) {
  for (const op of inFlightRealtimeOps) {
    if (op.seq <= sinceSeq) continue
    if (op.kind === 'session-started') {
      applySessionStarted(op.payload)
    } else if (op.kind === 'segments-added') {
      const existed = sessions.value.some((s) => s.id === op.payload.sessionId)
      if (!existed) {
        pendingUnknownSessionId = op.payload.sessionId
      } else {
        applySegmentsAdded(op.payload, { allowSilentReload: false })
      }
    } else if (op.kind === 'segments-corrected') {
      applySegmentsCorrected(op.payload)
    } else if (op.kind === 'session-ended') {
      applySessionEnded(op.payload)
    }
  }
}

function beginLoadFlight(): number {
  inFlightLoadCount++
  return realtimeOpSeq
}

function endLoadFlight() {
  inFlightLoadCount = Math.max(0, inFlightLoadCount - 1)
  if (inFlightLoadCount === 0) {
    inFlightRealtimeOps.length = 0
    const unknownSid = pendingUnknownSessionId
    pendingUnknownSessionId = null
    if (unknownSid && props.liveId && !sessions.value.some((s) => s.id === unknownSid)) {
      void load(unknownSid, true, { silent: true })
    }
  }
}

// 后台离线/自动回放转写进行中的增量预览字幕
const activePreviewJobId = ref<string | null>(null)
const activePreviewLastIndex = ref(0)
const activePreviewSegments = ref<ResponseLiveTranscriptSegmentModel[]>([])
const activePreviewStartedAt = ref<number>(Date.now())

// 实时 WebSocket 订阅（支持本人与管理员跨号查看）
const transcriptTopic = computed(() => (props.liveId ? `live:transcript:${props.liveId.toLowerCase()}` : ''))
const { on: onTranscriptEvent, status: realtimeStatus } = useRealtimeTopic(transcriptTopic)
const realtimeBus = getRealtimeBus()

function isSameLiveId(targetId: string | null | undefined): boolean {
  return Boolean(targetId && props.liveId && targetId.toLowerCase() === props.liveId.toLowerCase())
}

function resetActivePreview() {
  activePreviewJobId.value = null
  activePreviewLastIndex.value = 0
  activePreviewSegments.value = []
}

function appendActivePreviewSegments(jobId: string | null | undefined, incoming: LiveTranscriptActiveSegmentItem[], nextLastIndex: number) {
  if (jobId && activePreviewJobId.value !== jobId) {
    activePreviewJobId.value = jobId
    activePreviewSegments.value = []
    activePreviewLastIndex.value = 0
    activePreviewStartedAt.value = Date.now()
  }

  if (nextLastIndex > activePreviewLastIndex.value) {
    activePreviewLastIndex.value = nextLastIndex
  }

  if (!incoming.length) return false

  const mapped: ResponseLiveTranscriptSegmentModel[] = incoming.map((item) => ({
    sessionId: ACTIVE_TASK_PREVIEW_TRACK_ID,
    sequence: item.index,
    startMs: item.startMs,
    endMs: item.endMs,
    text: item.text,
    speaker: null,
  }))
  const prevLen = activePreviewSegments.value.length
  activePreviewSegments.value = mergeIncrementalSessionSegments(activePreviewSegments.value, mapped)

  if (!selectedTrackId.value && activePreviewSegments.value.length > 0) {
    selectedTrackId.value = ACTIVE_TASK_PREVIEW_TRACK_ID
  }

  return activePreviewSegments.value.length > prevLen
}

function toTaskStatusView(res: LiveTranscriptActiveSegmentsView): LiveTranscriptTaskStatusView {
  return {
    liveId: res.liveId,
    hasActiveTask: res.hasActiveTask,
    source: res.source,
    status: res.status,
    jobId: res.jobId,
    model: res.model,
    title: res.title,
    matchedBvid: res.matchedBvid,
    audioDurationMs: res.audioDurationMs,
    processedMs: res.processedMs,
    progress: res.progress,
    segmentCount: res.segmentCount,
    processingMs: res.processingMs,
    sessionId: res.sessionId,
    nextCheckAtMs: res.nextCheckAtMs,
    error: res.error,
  }
}

function isNearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= AUTO_FOLLOW_THRESHOLD_PX
}

function handleTableScroll() {
  const el = scrollContainerRef.value
  if (!el) return
  autoFollow.value = isNearBottom(el)
}

function canAutoScrollNow(): boolean {
  return autoFollow.value && !searchKeyword.value.trim() && selectedSpeaker.value === 'all'
}

async function scrollToBottom(force = false) {
  if (force) {
    autoFollow.value = true
  }
  await nextTick()
  const el = scrollContainerRef.value
  if (!el) return
  if (force || canAutoScrollNow()) {
    el.scrollTop = el.scrollHeight
  }
}

const showServerTaskCard = computed(
  () => Boolean(serverTask.value?.hasActiveTask) && !offlineUploading.value && !offlineJob.value,
)

const serverTaskProgressPercent = computed(() => {
  const task = serverTask.value
  if (!task) return 0
  if (task.status === 'completed') return 100
  if (task.status === 'submitting' || task.status === 'queued') return 5
  return Math.max(5, Math.min(99, Math.round((task.progress || 0) * 100)))
})

const serverTaskLabel = computed(() => {
  const task = serverTask.value
  if (!task) return ''
  const titlePart = task.title ? ` · ${task.title}` : ''
  if (task.status === 'submitting') return `正在拉取官方回放音频${titlePart}`
  if (task.status === 'queued') return `后台转写排队中${titlePart}`
  return `${task.source === 'auto-replay' ? '正在自动转写回放' : '正在离线转写'}${titlePart}`
})

const offlineLanguageOptions = [
  { label: '自动识别', value: 'auto' },
  { label: '中文', value: 'zh' },
  { label: '日语', value: 'ja' },
  { label: '英语', value: 'en' },
  { label: '粤语', value: 'yue' },
  { label: '韩语', value: 'ko' },
]

const offlineBusy = computed(
  () =>
    offlineUploading.value ||
    Boolean(serverTask.value?.hasActiveTask) ||
    (!offlinePollFailed.value &&
      offlineJob.value !== null &&
      (offlineJob.value.status === 'queued' || offlineJob.value.status === 'processing')),
)

const offlineProgressPercent = computed(() => {
  if (!offlineJob.value) return 0
  if (offlineJob.value.status === 'completed') return 100
  return Math.max(5, Math.min(99, Math.round((offlineJob.value.progress || 0) * 100)))
})

const { open: openOfflineFileDialog, onChange: onOfflineFileSelected } = useFileDialog({
  accept: 'audio/*,video/*,.mp4,.mkv,.flv,.webm,.mov,.mp3,.m4a,.wav,.flac,.ogg,.opus',
  multiple: false,
  reset: true,
})

onOfflineFileSelected((files) => {
  const file = files?.[0]
  if (file) void startOfflineTranscription(file)
})

function stopOfflinePoll() {
  offlinePollGen++
  if (offlinePollTimer !== undefined) {
    window.clearTimeout(offlinePollTimer)
    offlinePollTimer = undefined
  }
  offlineAbort?.abort()
  offlineAbort = null
}

function stopServerTaskPoll() {
  serverTaskPollGen++
  if (serverTaskPollTimer !== undefined) {
    window.clearTimeout(serverTaskPollTimer)
    serverTaskPollTimer = undefined
  }
  serverTaskAbort?.abort()
  serverTaskAbort = null
}

async function handleActiveTaskTerminal(params: {
  status: 'completed' | 'failed'
  sessionId?: string | null
  successMessage?: string
  errorMessage?: string
}) {
  const wasViewingPreview = selectedTrackId.value === ACTIVE_TASK_PREVIEW_TRACK_ID
  if (params.status === 'completed') {
    if (params.successMessage) {
      message.success(params.successMessage)
    }
    const preferId = wasViewingPreview || !selectedTrackId.value ? (params.sessionId ?? undefined) : selectedTrackId.value
    const ok = await load(preferId, true, { silent: true })
    if (ok) {
      resetActivePreview()
    }
    return
  }

  if (params.errorMessage) {
    message.error(params.errorMessage)
  }
  resetActivePreview()
  if (wasViewingPreview) {
    const fallbackTrack = selectDefaultTranscriptTrack(tracks.value)
    selectedTrackId.value = fallbackTrack?.id
    if (fallbackTrack) {
      void loadTrackSegments(fallbackTrack)
    } else {
      segments.value = []
    }
  }
}

function scheduleServerTaskPoll(liveId: string, delayMs = 2500) {
  stopServerTaskPoll()
  const gen = serverTaskPollGen
  serverTaskPollTimer = window.setTimeout(() => {
    if (gen !== serverTaskPollGen) return
    void pollServerTask(liveId)
  }, delayMs)
}

async function pollServerTask(liveId: string) {
  if (!liveId || props.liveId !== liveId) return
  stopServerTaskPoll()
  const gen = ++serverTaskPollGen
  const abort = new AbortController()
  serverTaskAbort = abort
  const wasActive = serverTask.value?.hasActiveTask === true
  try {
    const res = await getLiveTranscriptActiveSegments(
      liveId,
      {
        jobId: activePreviewJobId.value ?? serverTask.value?.jobId ?? null,
        sinceIndex: activePreviewLastIndex.value,
      },
      abort.signal,
    )
    if (gen !== serverTaskPollGen || props.liveId !== liveId) return
    serverTaskPollRetries = 0
    const next = toTaskStatusView(res)
    serverTask.value = next
    emit('task-status-change', next)

    if (next.hasActiveTask) {
      const added = appendActivePreviewSegments(res.jobId, res.segments ?? [], res.lastIndex ?? activePreviewLastIndex.value)
      if (added && selectedTrackId.value === ACTIVE_TASK_PREVIEW_TRACK_ID) {
        void scrollToBottom()
      }
      scheduleServerTaskPoll(liveId, next.status === 'processing' ? 2500 : 4000)
      return
    }

    if (wasActive && next.status === 'completed') {
      await handleActiveTaskTerminal({
        status: 'completed',
        sessionId: next.sessionId,
        successMessage: `语音转写已完成${next.segmentCount > 0 ? `，共识别 ${next.segmentCount} 段` : ''}`,
      })
    } else if (wasActive && next.status === 'failed') {
      await handleActiveTaskTerminal({
        status: 'failed',
        errorMessage: `离线转写失败: ${next.error || '未知错误'}`,
      })
    } else {
      resetActivePreview()
    }
  } catch (err) {
    if (gen !== serverTaskPollGen || props.liveId !== liveId) return
    if (err instanceof DOMException && err.name === 'AbortError') return
    serverTaskPollRetries++
    if (serverTaskPollRetries <= MAX_OFFLINE_POLL_RETRIES) {
      scheduleServerTaskPoll(liveId, 6000)
    }
  }
}

async function startOfflineTranscription(file: File) {
  if (file.size > 512 * 1024 * 1024) {
    message.error('录播文件不能超过 512 MB')
    return
  }
  const targetLiveId = props.liveId
  stopOfflinePoll()
  stopServerTaskPoll()
  resetActivePreview()
  const gen = ++offlinePollGen
  offlineUploading.value = true
  offlinePollFailed.value = false
  offlinePollRetries = 0
  offlineJob.value = null
  const abort = new AbortController()
  offlineAbort = abort
  try {
    const job = await submitOfflineTranscriptJob(targetLiveId, file, offlineLanguage.value, abort.signal)
    if (gen !== offlinePollGen || props.liveId !== targetLiveId) return
    offlineJob.value = job
    activePreviewJobId.value = job.jobId
    activePreviewStartedAt.value = Date.now()
    message.info('录播文件已提交，后台正在离线转写')
    scheduleOfflinePoll(targetLiveId, job.jobId, gen)
  } catch (err) {
    if (gen !== offlinePollGen || props.liveId !== targetLiveId) return
    if (err instanceof DOMException && err.name === 'AbortError') return
    message.error(`提交离线转写失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    if (gen === offlinePollGen) {
      offlineUploading.value = false
    }
  }
}

function scheduleOfflinePoll(liveId: string, jobId: string, gen = offlinePollGen, delayMs = 2000) {
  if (offlinePollTimer !== undefined) {
    window.clearTimeout(offlinePollTimer)
    offlinePollTimer = undefined
  }
  offlinePollTimer = window.setTimeout(() => {
    if (gen !== offlinePollGen || props.liveId !== liveId) return
    void pollOfflineJob(liveId, jobId)
  }, delayMs)
}

function resumeOfflinePoll() {
  if (!offlineJob.value?.jobId || !props.liveId) return
  offlinePollFailed.value = false
  offlinePollRetries = 0
  void pollOfflineJob(props.liveId, offlineJob.value.jobId)
}

async function pollOfflineJob(targetLiveId: string, jobId: string) {
  if (!targetLiveId || props.liveId !== targetLiveId) return
  stopOfflinePoll()
  const gen = ++offlinePollGen
  const abort = new AbortController()
  offlineAbort = abort
  try {
    const res = await getLiveTranscriptActiveSegments(
      targetLiveId,
      {
        jobId,
        sinceIndex: activePreviewLastIndex.value,
      },
      abort.signal,
    )
    if (gen !== offlinePollGen || props.liveId !== targetLiveId) return
    offlinePollRetries = 0
    offlinePollFailed.value = false
    offlineJob.value = {
      jobId: res.jobId ?? jobId,
      liveId: res.liveId,
      status: res.status,
      fileName: res.title ?? offlineJob.value?.fileName ?? '',
      language: offlineJob.value?.language ?? offlineLanguage.value,
      audioDurationMs: res.audioDurationMs,
      processedMs: res.processedMs,
      progress: res.progress,
      segmentCount: res.segmentCount,
      processingMs: res.processingMs,
      sessionId: res.sessionId,
      error: res.error,
    }
    if (res.status === 'completed') {
      stopOfflinePoll()
      await handleActiveTaskTerminal({
        status: 'completed',
        sessionId: res.sessionId,
        successMessage: `离线转写完成，共识别 ${res.segmentCount} 条字幕`,
      })
      return
    }
    if (res.status === 'failed') {
      stopOfflinePoll()
      await handleActiveTaskTerminal({
        status: 'failed',
        errorMessage: `离线转写失败: ${res.error || '未知错误'}`,
      })
      return
    }
    const added = appendActivePreviewSegments(res.jobId ?? jobId, res.segments ?? [], res.lastIndex ?? activePreviewLastIndex.value)
    if (added && selectedTrackId.value === ACTIVE_TASK_PREVIEW_TRACK_ID) {
      void scrollToBottom()
    }
    scheduleOfflinePoll(targetLiveId, jobId, gen)
  } catch (err) {
    if (gen !== offlinePollGen || props.liveId !== targetLiveId) return
    if (err instanceof DOMException && err.name === 'AbortError') return
    offlinePollRetries++
    if (offlinePollRetries <= MAX_OFFLINE_POLL_RETRIES) {
      scheduleOfflinePoll(targetLiveId, jobId, gen, 3000)
      return
    }
    stopOfflinePoll()
    offlinePollFailed.value = true
    const errMsg = err instanceof Error ? err.message : String(err)
    message.error(`查询离线转写进度失败: ${errMsg}`)
  }
}

onUnmounted(() => {
  loadGeneration++
  stopOfflinePoll()
  stopServerTaskPoll()
})

const activePreviewTrack = computed<TranscriptTrack | null>(() => {
  if (activePreviewSegments.value.length === 0) {
    return null
  }
  const manualActive =
    !offlinePollFailed.value &&
    offlineJob.value !== null &&
    (offlineJob.value.status === 'queued' || offlineJob.value.status === 'processing')
  const serverActive = Boolean(serverTask.value?.hasActiveTask)
  const holdingForTransition = selectedTrackId.value === ACTIVE_TASK_PREVIEW_TRACK_ID
  if (!manualActive && !serverActive && !holdingForTransition) {
    return null
  }

  const source = manualActive ? 'manual' : (serverTask.value?.source ?? 'auto-replay')
  const model = manualActive ? 'sense-voice' : (serverTask.value?.model || 'sense-voice')
  const language = manualActive ? (offlineJob.value?.language || offlineLanguage.value) : 'auto'
  const count = Math.max(
    activePreviewSegments.value.length,
    manualActive ? (offlineJob.value?.segmentCount ?? 0) : (serverTask.value?.segmentCount ?? 0),
  )

  return {
    id: ACTIVE_TASK_PREVIEW_TRACK_ID,
    kind: 'active-preview',
    sessions: [],
    provider: source === 'auto-replay' ? 'vtsuru-replay-auto' : 'vtsuru-offline',
    model,
    language,
    startedAt: activePreviewStartedAt.value,
    latestStartedAt: activePreviewStartedAt.value,
    utteranceCount: count,
    hasOpenSession: true,
  }
})

const tracks = computed(() => {
  const persisted = buildTranscriptTracks(sessions.value)
  if (activePreviewTrack.value) {
    return [activePreviewTrack.value, ...persisted]
  }
  return persisted
})

const trackOptions = computed(() =>
  tracks.value.map((track) => ({
    label: formatTrackOptionLabel(track),
    value: track.id,
  })),
)

const selectedTrack = computed(() => tracks.value.find((track) => track.id === selectedTrackId.value))

const displayedSegments = computed(() =>
  selectedTrackId.value === ACTIVE_TASK_PREVIEW_TRACK_ID ? activePreviewSegments.value : segments.value,
)

const hasOpenRealtimeSession = computed(() =>
  tracks.value.some((track) => track.kind === 'live' && track.hasOpenSession),
)

const isActivelySyncing = computed(() => {
  const track = selectedTrack.value
  if (!track) return false
  if (track.kind === 'active-preview') return true
  return track.kind === 'live' && (track.hasOpenSession || props.isLiveFinished === false)
})

function formatTrackOptionLabel(track: TranscriptTrack) {
  if (track.kind === 'active-preview') {
    return `识别中实时同步 · ${formatTranscriptProviderName(track.provider)} (${track.model})`
  }
  if (track.kind === 'live') {
    return `直播实时转写 · ${formatTranscriptProviderName(track.provider)} (${track.model})`
  }
  return `${formatDateTime(track.startedAt)} · ${formatTranscriptProviderName(track.provider)} (${track.model})`
}

// 说话人列表选项
const speakerOptions = computed(() => {
  const set = new Set<string>()
  for (const s of displayedSegments.value) {
    if (s.speaker && s.speaker.trim()) {
      set.add(s.speaker.trim())
    }
  }
  const opts = [{ label: '全部说话人', value: 'all' }]
  for (const spk of Array.from(set)) {
    opts.push({ label: spk, value: spk })
  }
  return opts
})

// 过滤后的分段
const filteredSegments = computed(() => {
  let list = displayedSegments.value

  if (selectedSpeaker.value !== 'all') {
    list = list.filter((s) => s.speaker === selectedSpeaker.value)
  }

  const kw = searchKeyword.value.trim().toLowerCase()
  if (kw) {
    list = list.filter(
      (s) => (s.text && s.text.toLowerCase().includes(kw)) || (s.speaker && s.speaker.toLowerCase().includes(kw)),
    )
  }

  return list
})

function copySegment(segment: ResponseLiveTranscriptSegmentModel) {
  const line = `[${formatClock(segment.startMs)}] ${segment.speaker ? `${segment.speaker}: ` : ''}${segment.text}`
  navigator.clipboard.writeText(line).then(() => {
    message.success('已复制单句字幕与时间戳')
  })
}

let loadGeneration = 0

async function load(preferSessionId?: string, force = false, options?: { silent?: boolean }): Promise<boolean> {
  const silent = options?.silent === true
  if (!props.liveId || (!force && (loaded.value || loading.value))) return false
  if (force && !silent) {
    loaded.value = false
  }
  const targetLiveId = props.liveId
  const gen = ++loadGeneration
  const flightStartSeq = beginLoadFlight()
  if (!silent) {
    loading.value = true
    error.value = undefined
  }
  try {
    const [response, taskStatus] = await Promise.all([
      getApiLiveGetTranscriptSessions({ liveId: targetLiveId }),
      getLiveTranscriptStatus(targetLiveId).catch(() => null),
    ])
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return false
    serverTaskPollRetries = 0
    serverTask.value = taskStatus
    emit('task-status-change', taskStatus)
    if (taskStatus?.hasActiveTask && !offlineJob.value) {
      if (taskStatus.status === 'processing' && taskStatus.segmentCount > 0) {
        void pollServerTask(targetLiveId)
      } else {
        scheduleServerTaskPoll(targetLiveId, 4000)
      }
    } else if (!offlineJob.value) {
      stopServerTaskPoll()
    }
    sessions.value = unwrapOk(response, '无法获取直播转写会话')

    const persistedTracks = buildTranscriptTracks(sessions.value)
    if (preferSessionId === ACTIVE_TASK_PREVIEW_TRACK_ID && activePreviewTrack.value) {
      selectedTrackId.value = ACTIVE_TASK_PREVIEW_TRACK_ID
      replayInFlightOpsSince(flightStartSeq)
    } else {
      const defaultTrack = selectDefaultTranscriptTrack(persistedTracks, preferSessionId)
      if (defaultTrack) {
        // 先完成正式字幕加载再原子切换 selectedTrackId，避免预览到正式轨道切换时出现短暂空白或失败丢失预览
        const segOk = await loadTrackSegments(defaultTrack, gen, targetLiveId, {
          silent,
          replayFromSeq: flightStartSeq,
          commitTrackId: defaultTrack.id,
        })
        if (!segOk || gen !== loadGeneration || props.liveId !== targetLiveId) return false
      } else if (activePreviewTrack.value) {
        selectedTrackId.value = ACTIVE_TASK_PREVIEW_TRACK_ID
        replayInFlightOpsSince(flightStartSeq)
      } else {
        selectedTrackId.value = undefined
        segments.value = []
        replayInFlightOpsSince(flightStartSeq)
      }
    }
    if (!error.value) {
      loaded.value = true
    }
    return true
  } catch (loadError) {
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return false
    if (!silent) {
      error.value = loadError instanceof Error ? loadError.message : String(loadError)
    }
    return false
  } finally {
    endLoadFlight()
    if (gen === loadGeneration) {
      loading.value = false
    }
  }
}

async function fetchSessionSegments(
  targetLiveId: string,
  sessionId: string,
  gen: number,
): Promise<ResponseLiveTranscriptSegmentModel[] | null> {
  const result: ResponseLiveTranscriptSegmentModel[] = []
  let page = 1
  let more = true
  while (more) {
    const response = await getApiLiveGetTranscriptSegments({
      liveId: targetLiveId,
      sessionId,
      page,
      pageSize: 1000,
    })
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return null
    const data = unwrapOk(response, '无法获取转写字幕')
    result.push(...data.segments)
    more = data.more
    page++
  }
  return result
}

async function loadTrackSegments(
  track: TranscriptTrack,
  gen = ++loadGeneration,
  targetLiveId = props.liveId,
  options?: { silent?: boolean; replayFromSeq?: number; commitTrackId?: string },
): Promise<boolean> {
  if (track.kind === 'active-preview') return true
  const silent = options?.silent === true
  const ownFlight = options?.replayFromSeq === undefined
  const flightStartSeq = ownFlight ? beginLoadFlight() : options.replayFromSeq!
  if (!silent) {
    loading.value = true
    error.value = undefined
  }
  try {
    const entries = await Promise.all(
      track.sessions.map(async (session) => {
        const list = await fetchSessionSegments(targetLiveId, session.id, gen)
        return [session.id, list] as const
      }),
    )
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return false
    const segmentsBySession = new Map<string, ResponseLiveTranscriptSegmentModel[]>()
    for (const [sid, list] of entries) {
      if (list === null) return false
      segmentsBySession.set(sid, list)
      rawSegmentsBySession.set(sid, list)
    }
    const prevCount = segments.value.length
    if (options?.commitTrackId) {
      selectedTrackId.value = options.commitTrackId
    }
    segments.value = mergeTrackSegments(track, segmentsBySession)
    replayInFlightOpsSince(flightStartSeq)
    if (
      selectedSpeaker.value !== 'all' &&
      !segments.value.some((segment) => segment.speaker?.trim() === selectedSpeaker.value)
    ) {
      selectedSpeaker.value = 'all'
    }
    if (silent && segments.value.length > prevCount && isActivelySyncing.value) {
      void scrollToBottom()
    }
    return true
  } catch (loadError) {
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return false
    if (!silent) {
      const errMsg = loadError instanceof Error ? loadError.message : String(loadError)
      error.value = errMsg
      message.error(`加载转写字幕失败: ${errMsg}`)
    }
    return false
  } finally {
    if (ownFlight) {
      endLoadFlight()
    }
    if (gen === loadGeneration) {
      loading.value = false
    }
  }
}

function handleTrackSelect(val: unknown) {
  const id = String(val ?? '')
  if (!id) return
  selectedTrackId.value = id
  selectedSpeaker.value = 'all'
  const target = tracks.value.find((track) => track.id === id)
  if (target && target.kind !== 'active-preview') {
    void loadTrackSegments(target)
  }
}

function applySessionStarted(payload: ResponseLiveTranscriptSessionModel) {
  const wasWatchingLive = selectedTrack.value?.kind === 'live'
  const hadNoTrack = !selectedTrackId.value
  sessions.value = upsertTranscriptSession(sessions.value, payload)
  if (!rawSegmentsBySession.has(payload.id)) {
    rawSegmentsBySession.set(payload.id, [])
  }
  const liveTrack = tracks.value.find((t) => t.kind === 'live')
  if (liveTrack && (wasWatchingLive || hadNoTrack)) {
    selectedTrackId.value = liveTrack.id
    segments.value = mergeTrackSegments(liveTrack, rawSegmentsBySession)
  }
}

function applySegmentsAdded(payload: TranscriptSegmentsAddedEvent, options?: { allowSilentReload?: boolean }) {
  const sessionExists = sessions.value.some((s) => s.id === payload.sessionId)
  if (!sessionExists) {
    if (options?.allowSilentReload !== false && inFlightLoadCount === 0) {
      void load(payload.sessionId, true, { silent: true })
    }
    return
  }

  const mergedSessionSegs = mergeIncrementalSessionSegments(
    rawSegmentsBySession.get(payload.sessionId),
    payload.segments,
  )
  rawSegmentsBySession.set(payload.sessionId, mergedSessionSegs)

  const targetIdx = sessions.value.findIndex((s) => s.id === payload.sessionId)
  if (targetIdx !== -1) {
    const existing = sessions.value[targetIdx]
    const nextCount = Math.max(existing.utteranceCount ?? 0, mergedSessionSegs.length)
    if (nextCount !== existing.utteranceCount) {
      const nextSessions = [...sessions.value]
      nextSessions[targetIdx] = { ...existing, utteranceCount: nextCount }
      sessions.value = nextSessions
    }
  }

  if (!selectedTrackId.value) {
    const ownerTrack = tracks.value.find((t) => t.sessions.some((s) => s.id === payload.sessionId))
    if (ownerTrack) {
      selectedTrackId.value = ownerTrack.id
    }
  }

  const activeTrack = selectedTrack.value
  if (activeTrack && activeTrack.kind !== 'active-preview' && activeTrack.sessions.some((s) => s.id === payload.sessionId)) {
    const prevCount = segments.value.length
    segments.value = mergeTrackSegments(activeTrack, rawSegmentsBySession)
    if (segments.value.length > prevCount) {
      void scrollToBottom()
    }
  }
}

function applySegmentsCorrected(payload: TranscriptSegmentsCorrectedEvent) {
  const existing = rawSegmentsBySession.get(payload.sessionId)
  if (existing) {
    rawSegmentsBySession.set(
      payload.sessionId,
      applyTranscriptSegmentCorrections(existing, payload.sessionId, payload.segments),
    )
  }
  const activeTrack = selectedTrack.value
  if (activeTrack && activeTrack.kind !== 'active-preview' && activeTrack.sessions.some((s) => s.id === payload.sessionId)) {
    segments.value = applyTranscriptSegmentCorrections(segments.value, payload.sessionId, payload.segments)
  }
}

function applySessionEnded(payload: TranscriptSessionEndedEvent) {
  sessions.value = markTranscriptSessionEnded(sessions.value, payload.sessionId, payload.endedAt)
}

// 实时 WebSocket 事件处理：会话开启、字幕追加、异步纠错更新、会话结束
onTranscriptEvent<ResponseLiveTranscriptSessionModel>('SessionStarted', (payload) => {
  if (!payload || !isSameLiveId(payload.liveId)) return
  recordInFlightOp({ seq: ++realtimeOpSeq, kind: 'session-started', payload })
  applySessionStarted(payload)
})

onTranscriptEvent<TranscriptSegmentsAddedEvent>('SegmentsAdded', (payload) => {
  if (!payload || !isSameLiveId(payload.liveId) || !payload.segments?.length) return
  recordInFlightOp({ seq: ++realtimeOpSeq, kind: 'segments-added', payload })
  applySegmentsAdded(payload)
})

onTranscriptEvent<TranscriptSegmentsCorrectedEvent>('SegmentsCorrected', (payload) => {
  if (!payload || !isSameLiveId(payload.liveId) || !payload.segments?.length) return
  recordInFlightOp({ seq: ++realtimeOpSeq, kind: 'segments-corrected', payload })
  applySegmentsCorrected(payload)
})

onTranscriptEvent<TranscriptSessionEndedEvent>('SessionEnded', (payload) => {
  if (!payload || !isSameLiveId(payload.liveId)) return
  recordInFlightOp({ seq: ++realtimeOpSeq, kind: 'session-ended', payload })
  applySessionEnded(payload)
})

// SignalR 重连后补拉差量，防止断线期间漏句
watch(
  () => realtimeBus.getReconnectedCount().value,
  (count, prev) => {
    if (!count || count === prev || !loaded.value || !props.liveId) return
    if (hasOpenRealtimeSession.value || props.isLiveFinished === false) {
      void load(selectedTrackId.value, true, { silent: true })
    }
  },
)

watch(
  () => props.liveId,
  (nextId, prevId) => {
    if (nextId === prevId) return
    stopOfflinePoll()
    stopServerTaskPoll()
    resetActivePreview()
    offlineJob.value = null
    offlinePollFailed.value = false
    offlinePollRetries = 0
    offlineUploading.value = false
    serverTaskPollRetries = 0
    loadGeneration++
    loaded.value = false
    loading.value = false
    error.value = undefined
    serverTask.value = null
    emit('task-status-change', null)
    sessions.value = []
    segments.value = []
    rawSegmentsBySession.clear()
    inFlightRealtimeOps.length = 0
    pendingUnknownSessionId = null
    selectedTrackId.value = undefined
    searchKeyword.value = ''
    selectedSpeaker.value = 'all'
    autoFollow.value = true
    if (nextId) void load()
  },
)

onMounted(() => {
  if (props.liveId) void load()
})

function providerName(provider: string) {
  return formatTranscriptProviderName(provider)
}

function formatDateTime(startedAtMs: number) {
  return new Date(startedAtMs).toLocaleString()
}

function formatClock(milliseconds: number, srt = false) {
  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const ms = milliseconds % 1000
  const separator = srt ? ',' : '.'
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${String(ms).padStart(3, '0')}`
}

function formatBriefDuration(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function saveText(content: string, extension: 'txt' | 'srt') {
  const track = selectedTrack.value
  if (!track) return
  const filename = `live-${props.liveId}-${new Date(track.startedAt).toISOString().replaceAll(':', '-')}.${extension}`
  saveAs(new Blob([`\uFEFF${content}`], { type: 'text/plain;charset=utf-8' }), filename)
  message.success(`已成功导出 .${extension} 文件`)
}

function downloadTxt() {
  const track = selectedTrack.value
  const source = filteredSegments.value
  if (!track || !source.length) return
  const header = [
    `Provider: ${providerName(track.provider)}`,
    `Model: ${track.model}`,
    `Language: ${track.language}`,
    `Exported: ${new Date().toLocaleString()}`,
    '',
  ]
  const lines = source.map(
    (segment) => `[${formatClock(segment.startMs)}] ${segment.speaker ? `${segment.speaker}: ` : ''}${segment.text}`,
  )
  saveText([...header, ...lines].join('\r\n'), 'txt')
}

function downloadSrt() {
  const track = selectedTrack.value
  const source = filteredSegments.value
  if (!track || !source.length) return
  const content = source
    .map((segment, index) =>
      [
        index + 1,
        `${formatClock(segment.startMs, true)} --> ${formatClock(segment.endMs, true)}`,
        `${segment.speaker ? `${segment.speaker}: ` : ''}${segment.text}`,
        '',
      ].join('\r\n'),
    )
    .join('\r\n')
  saveText(content, 'srt')
}

defineExpose({ load })
</script>

<template>
  <div class="flex flex-col gap-3 w-full">
    <Card
      v-if="showServerTaskCard && serverTask"
      class="p-3.5"
    >
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2 text-xs flex-wrap">
          <div class="flex items-center gap-2 min-w-0">
            <Loader2 class="size-3.5 animate-spin text-brand shrink-0" />
            <span class="font-medium truncate">{{ serverTaskLabel }}</span>
            <Tag
              v-if="serverTask.model"
              variant="secondary"
              class="text-[10px] font-mono h-4.5 px-1.5 shrink-0"
            >
              {{ serverTask.model }}
            </Tag>
          </div>
          <div class="flex items-center gap-2.5 text-muted-foreground font-mono tabular-nums shrink-0">
            <span v-if="serverTask.segmentCount > 0">已识别 {{ serverTask.segmentCount }} 段</span>
            <span v-if="serverTask.audioDurationMs > 0">
              {{ formatBriefDuration(serverTask.processedMs) }} / {{ formatBriefDuration(serverTask.audioDurationMs) }}
            </span>
            <span class="font-medium text-foreground">{{ serverTaskProgressPercent }}%</span>
          </div>
        </div>
        <Progress :model-value="serverTaskProgressPercent" />
      </div>
    </Card>

    <Card
      v-if="offlineUploading || offlineJob"
      class="p-3"
    >
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="font-medium">
            <template v-if="offlineUploading">正在上传录播文件…</template>
            <template v-else-if="offlinePollFailed">
              进度查询中断 · {{ offlineJob?.fileName }}（后台可能仍在转写）
            </template>
            <template v-else-if="offlineJob?.status === 'queued'">离线转写排队中 · {{ offlineJob.fileName }}</template>
            <template v-else-if="offlineJob?.status === 'processing'">
              正在离线转写 · {{ offlineJob.fileName }}（已识别 {{ offlineJob.segmentCount }} 段）
            </template>
            <template v-else-if="offlineJob?.status === 'completed'">
              离线转写已完成 · 共 {{ offlineJob.segmentCount }} 段
            </template>
            <template v-else>
              离线转写失败：{{ offlineJob?.error || '未知错误' }}
            </template>
          </span>
          <div class="flex items-center gap-2">
            <Button
              v-if="offlinePollFailed && offlineJob?.jobId"
              size="xs"
              variant="outline"
              @click="resumeOfflinePoll"
            >
              继续查询
            </Button>
            <span
              v-if="offlineJob && offlineJob.status !== 'failed'"
              class="font-mono text-muted-foreground"
            >
              {{ offlineProgressPercent }}%
            </span>
          </div>
        </div>
        <Progress
          v-if="offlineUploading || (offlineJob && offlineJob.status !== 'failed' && !offlinePollFailed)"
          :model-value="offlineUploading ? 15 : offlineProgressPercent"
        />
      </div>
    </Card>

    <div
      v-if="loading || (!loaded && !error)"
      class="py-12 flex justify-center"
    >
      <Spin />
    </div>

    <div
      v-else-if="error"
      class="py-12 flex-col-center gap-3"
    >
      <Empty :description="`转写获取失败: ${error}`" />
      <Button
        variant="outline"
        @click="load()"
      >
        重试加载
      </Button>
    </div>

    <div
      v-else-if="!tracks.length && loaded && !showServerTaskCard"
      class="py-12 flex-col-center gap-3"
    >
      <component
        :is="Mic24Regular"
        class="size-10 text-muted-foreground"
      />
      <Empty
        :description="
          serverTask?.status === 'pending'
            ? '正在等待 B 站官方回放上传以自动转写'
            : '该场直播未开启语音转写或未采集到音频会话'
        "
      />
      <div class="flex items-center gap-2 mt-1">
        <div class="w-28">
          <Select
            v-model="offlineLanguage"
            :disabled="offlineBusy"
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in offlineLanguageOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button
          :loading="offlineBusy"
          @click="openOfflineFileDialog()"
        >
          <Upload class="size-3.5 mr-1.5" />
          上传录播音视频补转写
        </Button>
      </div>
    </div>

    <div
      v-else-if="tracks.length > 0"
      class="transcript-main flex flex-col gap-3"
    >
      <!-- 转写工具卡片 -->
      <Card class="p-3.5">
        <div class="flex flex-col gap-3">
          <!-- 第一行：版本切换（仅存在多个版本时显示）与导出操作 -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div
              v-if="tracks.length > 1"
              class="flex items-center gap-2 flex-1 min-w-[280px] max-w-[540px]"
            >
              <span class="text-xs text-muted-foreground whitespace-nowrap">转写版本:</span>
              <div class="flex-1">
                <Select
                  :model-value="selectedTrackId ?? ''"
                  @update:model-value="handleTrackSelect"
                >
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      v-for="opt in trackOptions"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div
              v-else-if="selectedTrack"
              class="flex items-center gap-2 text-xs flex-wrap"
            >
              <Tag
                variant="outline"
                class="text-[11px] h-5 px-1.5"
              >
                {{ providerName(selectedTrack.provider) }}
              </Tag>
              <span class="text-muted-foreground">
                模型: {{ selectedTrack.model }} · 语言: {{ selectedTrack.language }}
              </span>
              <span
                v-if="isActivelySyncing"
                class="inline-flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400"
              >
                <span
                  class="size-1.5 rounded-full"
                  :class="selectedTrack.kind === 'active-preview' || realtimeStatus.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'"
                />
                {{ selectedTrack.kind === 'active-preview' ? '识别中同步' : realtimeStatus.connected ? '实时同步中' : '连接同步中' }}
              </span>
            </div>

            <div class="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                :loading="offlineBusy"
                @click="openOfflineFileDialog()"
              >
                <Upload class="size-3.5 mr-1" />
                上传录播补转写
              </Button>
              <Button
                variant="outline"
                :disabled="!filteredSegments.length"
                @click="downloadTxt"
              >
                <component
                  :is="DocumentText24Regular"
                  class="size-3.5 mr-1"
                />
                导出 TXT
              </Button>
              <Button
                :disabled="!filteredSegments.length"
                @click="downloadSrt"
              >
                <component
                  :is="DocumentArrowDown20Regular"
                  class="size-3.5 mr-1"
                />
                导出 SRT 字幕
              </Button>
            </div>
          </div>

          <!-- 第二行：会话元信息与实时搜索/说话人过滤 -->
          <div class="flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex items-center gap-2">
              <div class="relative w-60">
                <component
                  :is="Search24Filled"
                  class="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground"
                />
                <Input
                  v-model="searchKeyword"
                  placeholder="搜索字幕关键词..."
                  class="pl-8"
                />
              </div>

              <div
                v-if="speakerOptions.length > 2"
                class="w-32"
              >
                <Select v-model="selectedSpeaker">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      v-for="opt in speakerOptions"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div
              v-if="tracks.length > 1 && selectedTrack"
              class="flex items-center gap-2 text-xs flex-wrap"
            >
              <Tag
                variant="outline"
                class="text-[11px] h-5 px-1.5"
              >
                {{ providerName(selectedTrack.provider) }}
              </Tag>
              <span class="text-muted-foreground">
                模型: {{ selectedTrack.model }} · 语言: {{ selectedTrack.language }}
              </span>
              <span
                v-if="isActivelySyncing"
                class="inline-flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400"
              >
                <span
                  class="size-1.5 rounded-full"
                  :class="selectedTrack.kind === 'active-preview' || realtimeStatus.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'"
                />
                {{ selectedTrack.kind === 'active-preview' ? '识别中同步' : realtimeStatus.connected ? '实时同步中' : '连接同步中' }}
              </span>
            </div>
          </div>
        </div>

        <div
          class="mt-2.5 pt-2 border-t border-border flex justify-between items-center gap-2 text-xs text-muted-foreground font-mono"
        >
          <span>
            已加载 <strong class="text-foreground">{{ displayedSegments.length.toLocaleString() }}</strong> 条分段
            <template v-if="searchKeyword || selectedSpeaker !== 'all'">
              （匹配到 <strong class="text-foreground">{{ filteredSegments.length.toLocaleString() }}</strong> 条）
            </template>
          </span>
          <div class="flex items-center gap-2">
            <Button
              v-if="isActivelySyncing && !autoFollow && filteredSegments.length > 0"
              size="xs"
              variant="outline"
              @click="scrollToBottom(true)"
            >
              <ArrowDown class="size-3 mr-1" />
              回到底部
            </Button>
            <span class="text-[11px] text-muted-foreground">点击单句末尾图标复制时间戳与字幕</span>
          </div>
        </div>
      </Card>

      <!-- 数据表格 -->
      <Card class="p-0 overflow-hidden">
        <div
          v-if="filteredSegments.length"
          ref="scrollContainerRef"
          class="max-h-[580px] overflow-y-auto"
          @scroll="handleTableScroll"
        >
          <Table class="text-xs">
            <TableHeader class="bg-muted uppercase text-[11px] sticky top-0 z-10">
              <TableRow>
                <TableHead class="w-32">时间轴</TableHead>
                <TableHead class="w-28">说话人</TableHead>
                <TableHead>转写字幕内容</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="(row, idx) in filteredSegments"
                :key="`${row.sessionId ?? ''}-${row.sequence}-${idx}`"
              >
                <TableCell class="font-mono text-muted-foreground whitespace-nowrap">
                  {{ formatClock(row.startMs) }}
                </TableCell>
                <TableCell class="whitespace-nowrap">
                  <Tag
                    v-if="row.speaker"
                    variant="secondary"
                    class="text-[10px] h-4.5 px-1"
                  >
                    {{ row.speaker }}
                  </Tag>
                  <span
                    v-else
                    class="text-muted-foreground"
                    >—</span
                  >
                </TableCell>
                <TableCell>
                  <div class="flex-between gap-2">
                    <span class="leading-relaxed">{{ row.text }}</span>
                    <Button
                      variant="ghost"
                      size="xs"
                      class="size-6 text-muted-foreground shrink-0"
                      aria-label="复制单句"
                      @click="copySegment(row)"
                    >
                      <component
                        :is="Copy24Regular"
                        class="size-3.5"
                      />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
        <div
          v-else
          class="py-12 flex justify-center"
        >
          <Empty
            :description="
              isActivelySyncing && !searchKeyword && selectedSpeaker === 'all'
                ? '正在等待语音识别字幕...'
                : '未找到匹配的转写分段'
            "
          />
        </div>
      </Card>
    </div>
  </div>
</template>
