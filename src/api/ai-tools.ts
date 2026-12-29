import { cookie } from '@/api/auth'
import { getCurrentAPIUrl } from '@/shared/config/api'
import { getUserErrorMessage, isSafeUserErrorMessage } from '@/shared/utils/userError'

export class ServerToolError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly recoverable: boolean,
  ) {
    super(message)
    this.name = 'ServerToolError'
  }
}

export function hasServerAuth(): boolean {
  return Boolean(cookie.value?.cookie)
}

function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path.slice(1) : path
  return new URL(normalized, getCurrentAPIUrl()).toString()
}

function buildHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra)
  const token = cookie.value?.cookie
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  return headers
}

async function readErrorMessage(resp: Response, fallback: string): Promise<string> {
  try {
    const text = await resp.text()
    if (!text) return fallback
    const parsed = JSON.parse(text) as { message?: string; detail?: string }
    if (parsed.message && isSafeUserErrorMessage(parsed.message)) return parsed.message.trim()
    if (parsed.detail && isSafeUserErrorMessage(parsed.detail)) return parsed.detail.trim()
    return fallback
  } catch {
    return fallback
  }
}

function isRecoverableStatus(status: number): boolean {
  return status === 401 || status === 403 || status === 404 || status >= 500
}

async function fetchBinary(path: string, formData: FormData, fallbackError: string, signal?: AbortSignal): Promise<Blob> {
  let resp: Response
  try {
    resp = await fetch(buildApiUrl(path), {
      method: 'POST',
      headers: buildHeaders(),
      body: formData,
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ServerToolError('服务暂时不可用，请稍后重试', 0, true)
  }

  if (!resp.ok) {
    const msg = await readErrorMessage(resp, fallbackError)
    throw new ServerToolError(msg, resp.status, isRecoverableStatus(resp.status))
  }

  let blob: Blob
  try {
    blob = await resp.blob()
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ServerToolError('读取服务端处理结果中断', 0, true)
  }
  if (!blob.size) {
    throw new ServerToolError('服务端返回空结果', 502, true)
  }
  return blob
}

interface ApiEnvelope<T> {
  code: number
  message?: string
  data: T
}

async function fetchEnvelope<T>(path: string, init: RequestInit, fallbackError: string): Promise<T> {
  let resp: Response
  try {
    resp = await fetch(buildApiUrl(path), {
      ...init,
      headers: buildHeaders(init.headers),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ServerToolError('网络请求失败', 0, true)
  }

  if (!resp.ok) {
    const msg = await readErrorMessage(resp, fallbackError)
    throw new ServerToolError(msg, resp.status, isRecoverableStatus(resp.status))
  }

  let envelope: ApiEnvelope<T>
  try {
    envelope = (await resp.json()) as ApiEnvelope<T>
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ServerToolError('读取服务端响应失败', 0, true)
  }
  if (envelope.code !== 200) {
    throw new ServerToolError(
      getUserErrorMessage(envelope.message, fallbackError),
      envelope.code,
      isRecoverableStatus(envelope.code),
    )
  }
  return envelope.data
}

export interface ServerRemoveBgParams {
  model: 'anime' | 'general'
  mode: 'remove-bg' | 'remove-fg' | 'mask'
  format: 'png' | 'webp' | 'jpeg'
  quality: number
}

export function removeBgServer(
  input: Blob,
  params: ServerRemoveBgParams,
  signal?: AbortSignal,
): Promise<Blob> {
  const form = new FormData()
  const filename = input instanceof File && input.name ? input.name : 'image.png'
  form.append('file', input, filename)
  form.append('model', params.model)
  form.append('mode', params.mode)
  form.append('format', params.format)
  form.append('quality', String(Math.min(100, Math.max(1, Math.round(params.quality)))))
  return fetchBinary('/api/tools/remove-bg', form, '服务端抠图失败', signal)
}

export interface ServerTranscodeVideoParams {
  format: 'mp4' | 'webm' | 'webp'
  maxWidth: number
  maxFps: number
  crf: number
  stripAudio: boolean
}

export function transcodeVideoServer(
  file: File,
  params: ServerTranscodeVideoParams,
  signal?: AbortSignal,
): Promise<Blob> {
  const form = new FormData()
  form.append('file', file, file.name)
  form.append('format', params.format)
  form.append('maxWidth', String(params.maxWidth))
  form.append('maxFps', String(params.maxFps))
  form.append('crf', String(params.crf))
  form.append('stripAudio', params.stripAudio ? 'true' : 'false')
  return fetchBinary('/api/tools/media/transcode', form, '服务端转码失败', signal)
}

export interface OfflineTranscriptJobView {
  jobId: string
  liveId: string
  status: 'queued' | 'processing' | 'completed' | 'failed' | string
  fileName: string
  language: string
  audioDurationMs: number
  processedMs: number
  progress: number
  segmentCount: number
  processingMs: number | null
  sessionId: string | null
  error: string | null
}

export function submitOfflineTranscriptJob(
  liveId: string,
  file: File,
  language = 'zh',
  signal?: AbortSignal,
): Promise<OfflineTranscriptJobView> {
  const form = new FormData()
  form.append('liveId', liveId)
  form.append('file', file, file.name)
  form.append('language', language)
  return fetchEnvelope<OfflineTranscriptJobView>(
    '/api/live/transcript/offline-job',
    { method: 'POST', body: form, signal },
    '提交离线转写任务失败',
  )
}

export function getOfflineTranscriptJob(
  jobId: string,
  signal?: AbortSignal,
): Promise<OfflineTranscriptJobView> {
  return fetchEnvelope<OfflineTranscriptJobView>(
    `/api/live/transcript/offline-job/${encodeURIComponent(jobId)}`,
    { method: 'GET', signal },
    '查询离线转写任务失败',
  )
}

export interface LiveTranscriptTaskStatusView {
  liveId: string
  hasActiveTask: boolean
  source: 'none' | 'manual' | 'auto-replay' | string
  status: 'idle' | 'pending' | 'submitting' | 'queued' | 'processing' | 'completed' | 'failed' | string
  jobId: string | null
  model: string | null
  title: string | null
  matchedBvid: string | null
  audioDurationMs: number
  processedMs: number
  progress: number
  segmentCount: number
  processingMs: number | null
  sessionId: string | null
  nextCheckAtMs: number | null
  error: string | null
}

export function getLiveTranscriptStatus(
  liveId: string,
  signal?: AbortSignal,
): Promise<LiveTranscriptTaskStatusView> {
  const qs = new URLSearchParams({ liveId })
  return fetchEnvelope<LiveTranscriptTaskStatusView>(
    `/api/live/transcript/status?${qs.toString()}`,
    { method: 'GET', signal },
    '查询转写任务状态失败',
  )
}

export interface LiveTranscriptActiveSegmentItem {
  index: number
  startMs: number
  endMs: number
  text: string
  language: string | null
}

export interface LiveTranscriptActiveSegmentsView extends LiveTranscriptTaskStatusView {
  lastIndex: number
  segments: LiveTranscriptActiveSegmentItem[]
}

export function getLiveTranscriptActiveSegments(
  liveId: string,
  options?: { jobId?: string | null; sinceIndex?: number },
  signal?: AbortSignal,
): Promise<LiveTranscriptActiveSegmentsView> {
  const qs = new URLSearchParams({ liveId })
  if (options?.jobId) {
    qs.set('jobId', options.jobId)
  }
  if (options?.sinceIndex && options.sinceIndex > 0) {
    qs.set('sinceIndex', String(Math.floor(options.sinceIndex)))
  }
  return fetchEnvelope<LiveTranscriptActiveSegmentsView>(
    `/api/live/transcript/active-segments?${qs.toString()}`,
    { method: 'GET', signal },
    '获取转写增量字幕失败',
  )
}

export interface SentimentSummary {
  positive: number
  neutral: number
  negative: number
  positiveRatio: number
  neutralRatio: number
  negativeRatio: number
  avgPolarity: number
}

export interface SentimentBucket {
  startAt: number
  endAt: number
  label: string
  count: number
  positive: number
  neutral: number
  negative: number
  avgPolarity: number
}

export interface SentimentHighlight {
  timeMs: number
  senderName: string
  text: string
  label: string
  polarity: number
}

export interface LiveDanmakuSentimentReport {
  liveId: string
  totalDanmaku: number
  analyzedCount: number
  summary: SentimentSummary
  buckets: SentimentBucket[]
  positiveHighlights: SentimentHighlight[]
  negativeHighlights: SentimentHighlight[]
  elapsedMs: number
}

export function getLiveDanmakuSentiment(
  liveId: string,
  signal?: AbortSignal,
): Promise<LiveDanmakuSentimentReport> {
  return fetchEnvelope<LiveDanmakuSentimentReport>(
    `/api/live/danmaku-sentiment?liveId=${encodeURIComponent(liveId)}`,
    { method: 'GET', signal },
    '获取弹幕情绪分析失败',
  )
}
