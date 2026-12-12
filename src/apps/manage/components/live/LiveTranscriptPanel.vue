<script setup lang="ts">
import {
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

import {
  getLiveTranscriptStatus,
  getOfflineTranscriptJob,
  type LiveTranscriptTaskStatusView,
  type OfflineTranscriptJobView,
  submitOfflineTranscriptJob,
} from '@/api/ai-tools'
import { getApiLiveGetTranscriptSegments, getApiLiveGetTranscriptSessions } from '@/api/generated/live/live'
import type { ResponseLiveTranscriptSegmentModel, ResponseLiveTranscriptSessionModel } from '@/api/generated/model'
import { unwrapOk } from '@/api/query'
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
  buildTranscriptTracks,
  formatTranscriptProviderName,
  mergeTrackSegments,
  selectDefaultTranscriptTrack,
  type TranscriptTrack,
} from './transcriptTracks'

const props = defineProps<{
  liveId: string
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
const MAX_OFFLINE_POLL_RETRIES = 3

const serverTask = ref<LiveTranscriptTaskStatusView | null>(null)
let serverTaskPollTimer: number | undefined
let serverTaskAbort: AbortController | null = null
let serverTaskPollRetries = 0
let serverTaskPollGen = 0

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

function scheduleServerTaskPoll(liveId: string, delayMs = 4000) {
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
    const next = await getLiveTranscriptStatus(liveId, abort.signal)
    if (gen !== serverTaskPollGen || props.liveId !== liveId) return
    serverTaskPollRetries = 0
    serverTask.value = next
    emit('task-status-change', next)

    if (next.hasActiveTask) {
      scheduleServerTaskPoll(liveId, 4000)
      return
    }
    if (wasActive && next.status === 'completed') {
      message.success(`语音转写已完成${next.segmentCount > 0 ? `，共识别 ${next.segmentCount} 段` : ''}`)
      await load(next.sessionId ?? undefined, true)
    } else if (wasActive && next.status === 'failed') {
      message.error(`离线转写失败: ${next.error || '未知错误'}`)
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
  stopOfflinePoll()
  offlineUploading.value = true
  offlinePollFailed.value = false
  offlinePollRetries = 0
  offlineJob.value = null
  const abort = new AbortController()
  offlineAbort = abort
  try {
    const job = await submitOfflineTranscriptJob(props.liveId, file, offlineLanguage.value, abort.signal)
    offlineJob.value = job
    message.info('录播文件已提交，后台正在离线转写')
    scheduleOfflinePoll(job.jobId)
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    message.error(`提交离线转写失败: ${err instanceof Error ? err.message : String(err)}`)
  } finally {
    offlineUploading.value = false
  }
}

function scheduleOfflinePoll(jobId: string, delayMs = 2000) {
  offlinePollTimer = window.setTimeout(() => {
    void pollOfflineJob(jobId)
  }, delayMs)
}

function resumeOfflinePoll() {
  if (!offlineJob.value?.jobId) return
  offlinePollFailed.value = false
  offlinePollRetries = 0
  void pollOfflineJob(offlineJob.value.jobId)
}

async function pollOfflineJob(jobId: string) {
  const abort = new AbortController()
  offlineAbort = abort
  try {
    const status = await getOfflineTranscriptJob(jobId, abort.signal)
    offlinePollRetries = 0
    offlinePollFailed.value = false
    offlineJob.value = status
    if (status.status === 'completed') {
      stopOfflinePoll()
      message.success(`离线转写完成，共识别 ${status.segmentCount} 条字幕`)
      await load(status.sessionId ?? undefined, true)
      return
    }
    if (status.status === 'failed') {
      stopOfflinePoll()
      message.error(`离线转写失败: ${status.error || '未知错误'}`)
      return
    }
    scheduleOfflinePoll(jobId)
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    offlinePollRetries++
    if (offlinePollRetries <= MAX_OFFLINE_POLL_RETRIES) {
      scheduleOfflinePoll(jobId, 3000)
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

const tracks = computed(() => buildTranscriptTracks(sessions.value))

const trackOptions = computed(() =>
  tracks.value.map((track) => ({
    label: formatTrackOptionLabel(track),
    value: track.id,
  })),
)

const selectedTrack = computed(() => tracks.value.find((track) => track.id === selectedTrackId.value))

function formatTrackOptionLabel(track: TranscriptTrack) {
  if (track.kind === 'live') {
    return `直播实时转写 · ${formatTranscriptProviderName(track.provider)} (${track.model})`
  }
  return `${formatDateTime(track.startedAt)} · ${formatTranscriptProviderName(track.provider)} (${track.model})`
}

// 说话人列表选项
const speakerOptions = computed(() => {
  const set = new Set<string>()
  for (const s of segments.value) {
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
  let list = segments.value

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

async function load(preferSessionId?: string, force = false) {
  if (!props.liveId || (!force && (loaded.value || loading.value))) return
  if (force) {
    loaded.value = false
  }
  const targetLiveId = props.liveId
  const gen = ++loadGeneration
  loading.value = true
  error.value = undefined
  try {
    const [response, taskStatus] = await Promise.all([
      getApiLiveGetTranscriptSessions({ liveId: targetLiveId }),
      getLiveTranscriptStatus(targetLiveId).catch(() => null),
    ])
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return
    serverTaskPollRetries = 0
    serverTask.value = taskStatus
    emit('task-status-change', taskStatus)
    if (taskStatus?.hasActiveTask) {
      scheduleServerTaskPoll(targetLiveId, 4000)
    } else {
      stopServerTaskPoll()
    }
    sessions.value = unwrapOk(response, '无法获取直播转写会话')
    const defaultTrack = selectDefaultTranscriptTrack(tracks.value, preferSessionId)
    selectedTrackId.value = defaultTrack?.id
    if (defaultTrack) {
      await loadTrackSegments(defaultTrack, gen, targetLiveId)
      if (gen !== loadGeneration || props.liveId !== targetLiveId) return
    } else {
      segments.value = []
    }
    if (!error.value) {
      loaded.value = true
    }
  } catch (loadError) {
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return
    error.value = loadError instanceof Error ? loadError.message : String(loadError)
  } finally {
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

async function loadTrackSegments(track: TranscriptTrack, gen = ++loadGeneration, targetLiveId = props.liveId) {
  loading.value = true
  error.value = undefined
  try {
    const entries = await Promise.all(
      track.sessions.map(async (session) => {
        const list = await fetchSessionSegments(targetLiveId, session.id, gen)
        return [session.id, list] as const
      }),
    )
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return
    const segmentsBySession = new Map<string, ResponseLiveTranscriptSegmentModel[]>()
    for (const [sid, list] of entries) {
      if (list === null) return
      segmentsBySession.set(sid, list)
    }
    segments.value = mergeTrackSegments(track, segmentsBySession)
    if (
      selectedSpeaker.value !== 'all' &&
      !segments.value.some((segment) => segment.speaker?.trim() === selectedSpeaker.value)
    ) {
      selectedSpeaker.value = 'all'
    }
  } catch (loadError) {
    if (gen !== loadGeneration || props.liveId !== targetLiveId) return
    const errMsg = loadError instanceof Error ? loadError.message : String(loadError)
    error.value = errMsg
    message.error(`加载转写字幕失败: ${errMsg}`)
  } finally {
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
  if (target) void loadTrackSegments(target)
}

watch(
  () => props.liveId,
  (nextId, prevId) => {
    if (nextId === prevId) return
    stopOfflinePoll()
    stopServerTaskPoll()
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
    selectedTrackId.value = undefined
    searchKeyword.value = ''
    selectedSpeaker.value = 'all'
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
      v-else-if="!sessions.length && loaded && !showServerTaskCard"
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
      v-else-if="sessions.length > 0"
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
              class="flex items-center gap-2 text-xs"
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
              class="flex items-center gap-2 text-xs"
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
            </div>
          </div>
        </div>

        <div
          class="mt-2.5 pt-2 border-t border-border flex justify-between items-center text-xs text-muted-foreground font-mono"
        >
          <span>
            已加载 <strong class="text-foreground">{{ segments.length.toLocaleString() }}</strong> 条分段
            <template v-if="searchKeyword || selectedSpeaker !== 'all'">
              （匹配到 <strong class="text-foreground">{{ filteredSegments.length.toLocaleString() }}</strong> 条）
            </template>
          </span>
          <span class="text-[11px] text-muted-foreground">支持点击单句末尾图标快捷复制时间戳与字幕</span>
        </div>
      </Card>

      <!-- 数据表格 -->
      <Card class="p-0 overflow-hidden">
        <div
          v-if="filteredSegments.length"
          class="max-h-[580px] overflow-y-auto"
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
          <Empty description="未找到匹配的转写分段" />
        </div>
      </Card>
    </div>
  </div>
</template>
