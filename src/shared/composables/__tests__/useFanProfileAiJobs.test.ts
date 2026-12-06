import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'

import type { FanProfileAiJobStatus } from '@/api/fanProfile'

const { mockAccount, mockRealtimeHandlers, toastMock, broadcastMock, apiMocks } = vi.hoisted(() => ({
  mockAccount: { value: { id: 42, token: 'test-token' } },
  mockRealtimeHandlers: new Map<string, (payload: unknown) => void>(),
  toastMock: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
  broadcastMock: vi.fn(),
  apiMocks: {
    startExtractLiveFactsJob: vi.fn(),
    startFanAiSummarizeJob: vi.fn(),
    getFanAiJob: vi.fn(),
    listFanAiJobs: vi.fn(),
  },
}))

vi.mock('@/api/account', () => ({
  useAccount: () => ref(mockAccount.value),
}))

vi.mock('@/shared/realtime', () => ({
  useRealtimeTopic: () => ({
    on: (eventName: string, handler: (payload: unknown) => void) => {
      mockRealtimeHandlers.set(eventName, handler)
      return () => mockRealtimeHandlers.delete(eventName)
    },
  }),
}))

vi.mock('vue-sonner', () => ({
  toast: toastMock,
}))

vi.mock('@/shared/composables/useFanProfileSync', () => ({
  broadcastFanProfileSync: (...args: unknown[]) => broadcastMock(...args),
}))

vi.mock('@/api/fanProfile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/fanProfile')>()
  return {
    ...actual,
    startExtractLiveFactsJob: (...args: unknown[]) => apiMocks.startExtractLiveFactsJob(...args),
    startFanAiSummarizeJob: (...args: unknown[]) => apiMocks.startFanAiSummarizeJob(...args),
    getFanAiJob: (...args: unknown[]) => apiMocks.getFanAiJob(...args),
    listFanAiJobs: (...args: unknown[]) => apiMocks.listFanAiJobs(...args),
  }
})

import {
  __resetFanProfileAiJobsForTests,
  formatJobElapsed,
  useFanProfileAiJobs,
} from '../useFanProfileAiJobs'

function makeJob(overrides: Partial<FanProfileAiJobStatus> = {}): FanProfileAiJobStatus {
  return {
    jobId: 'job-1',
    kind: 'extract-live',
    targetKey: 'live-1',
    targetLabel: '测试直播',
    status: 'running',
    phaseMessage: 'AI 正在分析（节点 1/4：yxkl-ds）…',
    attempt: 1,
    totalAttempts: 4,
    startedAt: new Date(Date.now() - 5000).toISOString(),
    finishedAt: null,
    elapsedMs: 5000,
    extractResult: null,
    summarizeResult: null,
    error: null,
    ...overrides,
  }
}

describe('useFanProfileAiJobs', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    __resetFanProfileAiJobsForTests()
    mockRealtimeHandlers.clear()
    toastMock.success.mockReset()
    toastMock.info.mockReset()
    toastMock.error.mockReset()
    broadcastMock.mockReset()
    apiMocks.startExtractLiveFactsJob.mockReset()
    apiMocks.startFanAiSummarizeJob.mockReset()
    apiMocks.getFanAiJob.mockReset()
    apiMocks.listFanAiJobs.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('deduplicates active running jobs for the same target', async () => {
    const running = makeJob()
    apiMocks.startExtractLiveFactsJob.mockResolvedValue({ code: 200, message: '', data: running })

    const scope = effectScope()
    const jobs = scope.run(() => useFanProfileAiJobs())!

    const first = await jobs.startExtractLive('live-1')
    expect(first.job?.jobId).toBe('job-1')
    expect(first.deduplicated).toBe(false)
    expect(apiMocks.startExtractLiveFactsJob).toHaveBeenCalledTimes(1)

    const second = await jobs.startExtractLive('live-1')
    expect(second.job?.jobId).toBe('job-1')
    expect(second.deduplicated).toBe(true)
    expect(apiMocks.startExtractLiveFactsJob).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('updates running elapsed seconds and hydrates summarize result on realtime completion', async () => {
    const running = makeJob({
      jobId: 'sum-1',
      kind: 'summarize',
      targetKey: 'ouid-1',
      targetLabel: '白雾',
      elapsedMs: 10000,
    })
    apiMocks.startFanAiSummarizeJob.mockResolvedValue({ code: 200, message: '', data: running })
    apiMocks.getFanAiJob.mockResolvedValue({
      code: 200,
      message: '',
      data: {
        ...running,
        status: 'succeeded',
        phaseMessage: 'AI 分析完成',
        elapsedMs: 14000,
        summarizeResult: {
          profileId: 1,
          canonicalOUId: 'ouid-1',
          aliasOUIds: [],
          isStarred: false,
          relationStage: '',
          nickname: '白雾',
          pronunciation: '',
          anniversaries: [],
          tags: [],
          likes: '',
          taboos: '',
          note: '',
          customFields: [],
          latestKnownName: '白雾',
          nameHistory: [],
          todos: [],
          memories: [],
          exclusiveSongs: [],
          milestones: [],
          aiSummary: '老粉画像',
          aiStyle: '常驻互动',
          aiPersonaTags: [],
          aiSharedMemes: [],
          pendingFacts: [],
          liveCount: 1,
          danmakuCount: 10,
          giftCount: 0,
          scCount: 0,
          guardCount: 0,
          interactCount: 10,
          totalPrice: 0,
          recentLives: [],
          recentDanmakus: [],
          recentOrders: [],
          recentSongRequests: [],
          recentQAs: [],
        },
      },
    })

    const finishedSpy = vi.fn()
    const scope = effectScope()
    const jobs = scope.run(() => {
      const store = useFanProfileAiJobs()
      store.onJobFinished(finishedSpy)
      return store
    })!

    await jobs.startSummarize({ oUId: 'ouid-1', latestKnownName: '白雾' })
    expect(jobs.getElapsedSeconds(jobs.getRunningJobByTarget('summarize', 'ouid-1'))).toBe(10)

    vi.advanceTimersByTime(2000)
    expect(jobs.getElapsedSeconds(jobs.getRunningJobByTarget('summarize', 'ouid-1'))).toBe(12)

    const wsHandler = mockRealtimeHandlers.get('FanProfileAiJobUpdated')
    expect(wsHandler).toBeDefined()
    wsHandler!({
      ...running,
      status: 'succeeded',
      phaseMessage: 'AI 分析完成',
      elapsedMs: 14000,
      summarizeResult: null,
    })

    await vi.waitFor(() => {
      expect(finishedSpy).toHaveBeenCalledTimes(1)
    })

    expect(apiMocks.getFanAiJob).toHaveBeenCalledWith('sum-1')
    expect(finishedSpy.mock.calls[0][0].summarizeResult?.aiSummary).toBe('老粉画像')
    expect(toastMock.success).toHaveBeenCalledTimes(1)
    expect(broadcastMock).toHaveBeenCalledWith('updated', 'ouid-1')

    scope.stop()
  })

  it('formats elapsed seconds cleanly', () => {
    expect(formatJobElapsed(9)).toBe('9s')
    expect(formatJobElapsed(65)).toBe('1m 05s')
  })
})
