import { computed, effectScope, getCurrentScope, onScopeDispose, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import {
  type FanProfileAiJobStatus,
  getFanAiJob,
  listFanAiJobs,
  normalizeFanAiJobStatus,
  startExtractLiveFactsJob,
  startFanAiSummarizeJob,
} from '@/api/fanProfile'
import { broadcastFanProfileSync } from '@/shared/composables/useFanProfileSync'
import { useRealtimeTopic } from '@/shared/realtime'
import { getUserErrorMessage } from '@/shared/utils/userError'

export type FanProfileAiJobKind = FanProfileAiJobStatus['kind']

type JobFinishedHandler = (job: FanProfileAiJobStatus) => void

const POLL_INTERVAL_MS = 3000
const TICK_INTERVAL_MS = 1000

const jobsById = reactive<Record<string, FanProfileAiJobStatus>>({})
const nowMs = ref(Date.now())
const elapsedAnchorById = new Map<string, number>()
const knownRunningIds = new Set<string>()
const notifiedFinishedIds = new Set<string>()
const hydratingIds = new Set<string>()
const finishedHandlers = new Set<JobFinishedHandler>()

let activeConsumers = 0
let sharedScope: ReturnType<typeof effectScope> | null = null
let tickTimer: ReturnType<typeof setInterval> | undefined
let pollTimer: ReturnType<typeof setInterval> | undefined
let pollingInFlight = false

function makeTargetCompoundKey(kind: FanProfileAiJobKind, targetKey: string) {
  return `${kind}:${targetKey.toLowerCase()}`
}

function getAllJobsSorted(): FanProfileAiJobStatus[] {
  return Object.values(jobsById).toSorted(
    (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt),
  )
}

const runningJobs = computed(() =>
  getAllJobsSorted().filter((job) => job.status === 'running'),
)

function ensureTimers() {
  if (runningJobs.value.length > 0) {
    if (tickTimer === undefined) {
      nowMs.value = Date.now()
      tickTimer = setInterval(() => {
        nowMs.value = Date.now()
      }, TICK_INTERVAL_MS)
    }
    if (pollTimer === undefined) {
      pollTimer = setInterval(() => {
        void pollRunningJobs()
      }, POLL_INTERVAL_MS)
    }
  } else {
    if (tickTimer !== undefined) {
      clearInterval(tickTimer)
      tickTimer = undefined
    }
    if (pollTimer !== undefined) {
      clearInterval(pollTimer)
      pollTimer = undefined
    }
  }
}

function initSharedScope() {
  if (sharedScope) return

  const scope = effectScope(true)
  sharedScope = scope
  scope.run(() => {
    const account = useAccount()
    const userEventsTopic = computed(() => {
      if (account.value.id <= 0) return ''
      if (activeConsumers <= 0 && runningJobs.value.length === 0) return ''
      return `user:events:${account.value.id}`
    })

    const { on: onUserEvent } = useRealtimeTopic(userEventsTopic)
    onUserEvent<FanProfileAiJobStatus>('FanProfileAiJobUpdated', (payload) => {
      if (!payload?.jobId) return
      void applyIncomingJob(normalizeFanAiJobStatus(payload), true)
    })
  })
}

function emitFinishedToast(job: FanProfileAiJobStatus) {
  if (job.status === 'failed') {
    toast.error(getUserErrorMessage(job.error, 'AI 分析失败，请稍后重试'))
    return
  }

  if (job.kind === 'extract-live' && job.extractResult) {
    if (job.extractResult.newFactsCount > 0) {
      toast.success(
        `「${job.targetLabel || '直播'}」挖掘出 ${job.extractResult.newFactsCount} 条粉丝情报线索`,
      )
    } else {
      toast.info(
        `「${job.targetLabel || '直播'}」已扫描 ${job.extractResult.scannedMessages} 条互动，暂无新情报`,
      )
    }
    return
  }

  if (job.kind === 'summarize') {
    toast.success(`「${job.targetLabel || '粉丝'}」AI 画像已更新并保存`)
  }
}

function notifyFinishedOnce(job: FanProfileAiJobStatus, shouldToast: boolean) {
  if (notifiedFinishedIds.has(job.jobId)) return
  notifiedFinishedIds.add(job.jobId)

  const ouid = job.kind === 'summarize'
    ? job.summarizeResult?.canonicalOUId || job.targetKey
    : undefined
  broadcastFanProfileSync('updated', ouid)

  if (shouldToast) {
    emitFinishedToast(job)
  }

  for (const handler of Array.from(finishedHandlers)) {
    try {
      handler(job)
    } catch (err) {
      console.error('[useFanProfileAiJobs] finished handler error:', err)
    }
  }
}

async function hydrateFullResultIfNeeded(job: FanProfileAiJobStatus): Promise<FanProfileAiJobStatus> {
  if (job.status !== 'succeeded' || job.kind !== 'summarize' || job.summarizeResult) {
    return job
  }
  if (hydratingIds.has(job.jobId)) {
    return jobsById[job.jobId] ?? job
  }

  hydratingIds.add(job.jobId)
  try {
    const res = await getFanAiJob(job.jobId)
    if (res.code === 200 && res.data) {
      jobsById[job.jobId] = res.data
      return res.data
    }
  } catch (err) {
    console.warn('[useFanProfileAiJobs] hydrate job failed:', err)
  } finally {
    hydratingIds.delete(job.jobId)
  }
  return job
}

async function applyIncomingJob(job: FanProfileAiJobStatus, fromLiveUpdate: boolean): Promise<FanProfileAiJobStatus> {
  const prev = jobsById[job.jobId]
  const merged: FanProfileAiJobStatus = {
    ...job,
    extractResult: job.extractResult ?? prev?.extractResult ?? null,
    summarizeResult: job.summarizeResult ?? prev?.summarizeResult ?? null,
  }

  if (merged.status === 'running') {
    knownRunningIds.add(merged.jobId)
    if (!elapsedAnchorById.has(merged.jobId)) {
      elapsedAnchorById.set(merged.jobId, Date.now() - Math.max(0, merged.elapsedMs || 0))
    }
    jobsById[merged.jobId] = merged
    ensureTimers()
    return merged
  }

  elapsedAnchorById.delete(merged.jobId)
  jobsById[merged.jobId] = merged
  ensureTimers()

  const wasRunning = prev?.status === 'running' || knownRunningIds.has(merged.jobId)
  knownRunningIds.delete(merged.jobId)

  const resolved = await hydrateFullResultIfNeeded(merged)

  if (wasRunning || (fromLiveUpdate && !prev)) {
    notifyFinishedOnce(resolved, true)
  }

  return resolved
}

async function pollRunningJobs() {
  if (pollingInFlight || runningJobs.value.length === 0) return
  pollingInFlight = true
  try {
    const res = await listFanAiJobs({ includeFinished: true })
    if (res.code === 200 && Array.isArray(res.data)) {
      for (const job of res.data) {
        if (job.status === 'running' || knownRunningIds.has(job.jobId) || jobsById[job.jobId]?.status === 'running') {
          await applyIncomingJob(job, true)
        }
      }
    }
  } catch (err) {
    console.warn('[useFanProfileAiJobs] fallback poll failed:', err)
  } finally {
    pollingInFlight = false
    ensureTimers()
  }
}

export function getJobElapsedSeconds(job: FanProfileAiJobStatus | null | undefined, currentMs = nowMs.value): number {
  if (!job) return 0
  if (job.status !== 'running') {
    return Math.max(0, Math.round((job.elapsedMs || 0) / 1000))
  }
  const anchor = elapsedAnchorById.get(job.jobId)
  if (anchor !== undefined) {
    return Math.max(0, Math.floor((currentMs - anchor) / 1000))
  }
  return Math.max(0, Math.floor((job.elapsedMs || 0) / 1000))
}

export function formatJobElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}m ${rem.toString().padStart(2, '0')}s`
}

export function useFanProfileAiJobs() {
  initSharedScope()
  activeConsumers++

  const localHandlers = new Set<JobFinishedHandler>()

  if (getCurrentScope()) {
    onScopeDispose(() => {
      activeConsumers = Math.max(0, activeConsumers - 1)
      for (const h of localHandlers) {
        finishedHandlers.delete(h)
      }
      localHandlers.clear()
    })
  }

  function onJobFinished(handler: JobFinishedHandler) {
    finishedHandlers.add(handler)
    localHandlers.add(handler)
    return () => {
      finishedHandlers.delete(handler)
      localHandlers.delete(handler)
    }
  }

  async function syncJobs(kind?: FanProfileAiJobKind, targetKey?: string): Promise<FanProfileAiJobStatus[]> {
    const res = await listFanAiJobs({ kind, targetKey, includeFinished: true })
    if (res.code !== 200 || !Array.isArray(res.data)) {
      return []
    }

    const synced: FanProfileAiJobStatus[] = []
    for (const job of res.data) {
      synced.push(await applyIncomingJob(job, false))
    }
    return synced
  }

  async function startExtractLive(liveId: string): Promise<{ job: FanProfileAiJobStatus | null; deduplicated: boolean; error?: string }> {
    const existing = getRunningJobByTarget('extract-live', liveId)
    if (existing) {
      return { job: existing, deduplicated: true }
    }

    const res = await startExtractLiveFactsJob(liveId)
    if (res.code !== 200 || !res.data) {
      return { job: null, deduplicated: false, error: res.message || '启动情报挖掘失败' }
    }

    const hadJob = Boolean(jobsById[res.data.jobId])
    const resolved = await applyIncomingJob(res.data, false)
    if (resolved.status !== 'running' && !hadJob) {
      notifyFinishedOnce(resolved, false)
    }
    return { job: resolved, deduplicated: hadJob && resolved.status === 'running' }
  }

  async function startSummarize(body: {
    oUId?: string
    uId?: number
    latestKnownName?: string
  }): Promise<{ job: FanProfileAiJobStatus | null; deduplicated: boolean; error?: string }> {
    const existing = body.oUId ? getRunningJobByTarget('summarize', body.oUId) : null
    if (existing) {
      return { job: existing, deduplicated: true }
    }

    const res = await startFanAiSummarizeJob(body)
    if (res.code !== 200 || !res.data) {
      return { job: null, deduplicated: false, error: res.message || '启动 AI 画像生成失败' }
    }

    const hadJob = Boolean(jobsById[res.data.jobId])
    const resolved = await applyIncomingJob(res.data, false)
    if (resolved.status !== 'running' && !hadJob) {
      notifyFinishedOnce(resolved, false)
    }
    return { job: resolved, deduplicated: hadJob && resolved.status === 'running' }
  }

  function getJobByTarget(kind: FanProfileAiJobKind, targetKey?: string | null): FanProfileAiJobStatus | null {
    if (!targetKey) return null
    const compound = makeTargetCompoundKey(kind, targetKey)
    for (const job of getAllJobsSorted()) {
      if (makeTargetCompoundKey(job.kind, job.targetKey) === compound) {
        return job
      }
    }
    return null
  }

  function getRunningJobByTarget(kind: FanProfileAiJobKind, targetKey?: string | null): FanProfileAiJobStatus | null {
    if (!targetKey) return null
    const compound = makeTargetCompoundKey(kind, targetKey)
    for (const job of runningJobs.value) {
      if (makeTargetCompoundKey(job.kind, job.targetKey) === compound) {
        return job
      }
    }
    return null
  }

  return {
    jobsById,
    runningJobs,
    nowMs,
    syncJobs,
    startExtractLive,
    startSummarize,
    getJobByTarget,
    getRunningJobByTarget,
    getElapsedSeconds: (job: FanProfileAiJobStatus | null | undefined) => getJobElapsedSeconds(job, nowMs.value),
    formatElapsed: (job: FanProfileAiJobStatus | null | undefined) => formatJobElapsed(getJobElapsedSeconds(job, nowMs.value)),
    onJobFinished,
  }
}

export function __resetFanProfileAiJobsForTests() {
  for (const key of Object.keys(jobsById)) {
    delete jobsById[key]
  }
  elapsedAnchorById.clear()
  knownRunningIds.clear()
  notifiedFinishedIds.clear()
  hydratingIds.clear()
  finishedHandlers.clear()
  activeConsumers = 0
  sharedScope?.stop()
  sharedScope = null
  if (tickTimer !== undefined) {
    clearInterval(tickTimer)
    tickTimer = undefined
  }
  if (pollTimer !== undefined) {
    clearInterval(pollTimer)
    pollTimer = undefined
  }
  pollingInFlight = false
}
