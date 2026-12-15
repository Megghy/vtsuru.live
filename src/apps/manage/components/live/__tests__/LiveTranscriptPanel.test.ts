import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'

import { buildTranscriptTracks, mergeTrackSegments } from '@/apps/manage/components/live/transcriptTracks'

const mocks = vi.hoisted(() => {
  const listeners = new Map<string, Set<(payload: any) => void>>()
  const reconnectedCount = { value: 0 }
  return {
    getSessionsMock: vi.fn(),
    getSegmentsMock: vi.fn(),
    getLiveTranscriptStatusMock: vi.fn(),
    getLiveTranscriptActiveSegmentsMock: vi.fn(),
    submitOfflineTranscriptJobMock: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    toastInfo: vi.fn(),
    realtimeStatus: { connected: true, connecting: false, error: '' },
    reconnectedCount,
    subscribedTopics: [] as string[],
    listeners,
    emitTopicEvent(eventName: string, payload: unknown) {
      listeners.get(eventName)?.forEach((fn) => fn(payload))
    },
    resetRealtime() {
      listeners.clear()
      this.subscribedTopics.length = 0
      reconnectedCount.value = 0
    },
  }
})

vi.mock('@/api/generated/live/live', () => ({
  getApiLiveGetTranscriptSessions: mocks.getSessionsMock,
  getApiLiveGetTranscriptSegments: mocks.getSegmentsMock,
}))

vi.mock('@/api/ai-tools', () => ({
  submitOfflineTranscriptJob: mocks.submitOfflineTranscriptJobMock,
  getOfflineTranscriptJob: vi.fn(),
  getLiveTranscriptStatus: mocks.getLiveTranscriptStatusMock,
  getLiveTranscriptActiveSegments: mocks.getLiveTranscriptActiveSegmentsMock,
}))

vi.mock('@/shared/realtime', () => {
  const reconnectedRef = ref(0)
  return {
    useRealtimeTopic: (topicRef: any) => {
      const topic = typeof topicRef === 'function' ? topicRef() : topicRef?.value
      if (topic) mocks.subscribedTopics.push(topic)
      return {
        status: ref(mocks.realtimeStatus),
        activeTopic: ref(topic ?? ''),
        on: (eventName: string, handler: (payload: any) => void) => {
          if (!mocks.listeners.has(eventName)) {
            mocks.listeners.set(eventName, new Set())
          }
          mocks.listeners.get(eventName)!.add(handler)
          return () => {
            mocks.listeners.get(eventName)?.delete(handler)
          }
        },
        publish: vi.fn(),
        syncSubscription: vi.fn(),
      }
    },
    getRealtimeBus: () => ({
      getReconnectedCount: () => reconnectedRef,
    }),
    __triggerReconnect: () => {
      reconnectedRef.value++
    },
  }
})

vi.mock('@/shared/utils', () => ({
  useMessage: () => ({
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: mocks.toastInfo,
  }),
}))

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

import LiveTranscriptPanel from '../LiveTranscriptPanel.vue'

describe('LiveTranscriptPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.resetRealtime()
    mocks.getLiveTranscriptStatusMock.mockResolvedValue({
      liveId: 'test',
      hasActiveTask: false,
      source: 'none',
      status: 'idle',
      jobId: null,
      model: null,
      title: null,
      matchedBvid: null,
      audioDurationMs: 0,
      processedMs: 0,
      progress: 0,
      segmentCount: 0,
      processingMs: null,
      sessionId: null,
      nextCheckAtMs: null,
      error: null,
    })
    mocks.getLiveTranscriptActiveSegmentsMock.mockResolvedValue({
      liveId: 'test',
      hasActiveTask: false,
      source: 'none',
      status: 'idle',
      jobId: null,
      model: null,
      title: null,
      matchedBvid: null,
      audioDurationMs: 0,
      processedMs: 0,
      progress: 0,
      segmentCount: 0,
      processingMs: null,
      sessionId: null,
      nextCheckAtMs: null,
      lastIndex: 0,
      segments: [],
      error: null,
    })
  })

  it('automatically loads sessions and segments when lazily mounted inside TabsContent', async () => {
    const liveId = 'a7eb7b2e-c6c0-45f8-a253-f31cec7d5e4a'
    const sessionId = '46b3cf69-696f-44fb-810f-8db636666a85'

    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [
        {
          id: sessionId,
          liveId,
          provider: 'vtsuru-replay-auto',
          model: 'sense-voice',
          language: 'auto',
          startedAt: 1796949055000,
          endedAt: 1796963580034,
          connectedDurationMs: 0,
          audioDurationMs: 14525034,
          speechDurationMs: 0,
          utteranceCount: 1,
        },
      ],
    })
    mocks.getSegmentsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        segments: [
          {
            sessionId,
            sequence: 1,
            startMs: 1200,
            endMs: 3600,
            text: '大家好，欢迎来到直播间。',
            speaker: null,
          },
        ],
        page: 1,
        pageSize: 1000,
        total: 1,
        more: false,
      },
    })

    const Host = defineComponent({
      components: { Tabs, TabsList, TabsTrigger, TabsContent, LiveTranscriptPanel },
      setup() {
        const activeTab = ref<'overview' | 'transcript'>('overview')
        return { activeTab, liveId }
      },
      template: `
        <Tabs v-model="activeTab">
          <TabsList>
            <TabsTrigger value="overview">概览</TabsTrigger>
            <TabsTrigger value="transcript">语音转写</TabsTrigger>
          </TabsList>
          <TabsContent value="overview"><div>overview</div></TabsContent>
          <TabsContent value="transcript">
            <LiveTranscriptPanel :live-id="liveId" />
          </TabsContent>
        </Tabs>
      `,
    })

    const wrapper = mount(Host)
    await flushPromises()

    // 处于其他 Tab 时不提前请求
    expect(mocks.getSessionsMock).not.toHaveBeenCalled()

    // 切换到语音转写 Tab 后，经 Reka UI Presence 挂载应自动拉取会话与字幕
    ;(wrapper.vm as { activeTab: 'overview' | 'transcript' }).activeTab = 'transcript'
    await nextTick()
    await nextTick()
    await flushPromises()

    await vi.waitFor(() => {
      expect(mocks.getSessionsMock).toHaveBeenCalledWith({ liveId })
      expect(mocks.getSegmentsMock).toHaveBeenCalledWith({
        liveId,
        sessionId,
        page: 1,
        pageSize: 1000,
      })
    })
    expect(wrapper.text()).toContain('大家好，欢迎来到直播间。')
  })

  it('reloads sessions when liveId prop changes', async () => {
    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [],
    })

    const wrapper = mount(LiveTranscriptPanel, {
      props: { liveId: 'live-1' },
    })
    await flushPromises()
    expect(mocks.getSessionsMock).toHaveBeenCalledWith({ liveId: 'live-1' })

    await wrapper.setProps({ liveId: 'live-2' })
    await flushPromises()
    expect(mocks.getSessionsMock).toHaveBeenCalledWith({ liveId: 'live-2' })
    expect(mocks.getSessionsMock).toHaveBeenCalledTimes(2)
  })

  it('displays live transcription progress card and suppresses empty state when active task exists', async () => {
    const liveId = '0ee49cd8-8418-4178-a32f-390ace56297c'
    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [],
    })
    mocks.getLiveTranscriptStatusMock.mockResolvedValue({
      liveId,
      hasActiveTask: true,
      source: 'auto-replay',
      status: 'processing',
      jobId: 'job_live_01',
      model: 'qwen3-1.7b',
      title: '【直播回放】测试场次',
      matchedBvid: 'BV1TestReplay1',
      audioDurationMs: 3600000,
      processedMs: 1512000,
      progress: 0.42,
      segmentCount: 310,
      processingMs: 480000,
      sessionId: null,
      nextCheckAtMs: null,
      error: null,
    })

    mocks.getLiveTranscriptActiveSegmentsMock.mockResolvedValue({
      liveId,
      hasActiveTask: true,
      source: 'auto-replay',
      status: 'processing',
      jobId: 'job_live_01',
      model: 'qwen3-1.7b',
      title: '【直播回放】测试场次',
      matchedBvid: 'BV1TestReplay1',
      audioDurationMs: 3600000,
      processedMs: 1512000,
      progress: 0.42,
      segmentCount: 310,
      processingMs: 480000,
      sessionId: null,
      nextCheckAtMs: null,
      lastIndex: 0,
      segments: [],
      error: null,
    })

    const wrapper = mount(LiveTranscriptPanel, {
      props: { liveId },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('正在自动转写回放')
    expect(wrapper.text()).toContain('qwen3-1.7b')
    expect(wrapper.text()).toContain('310')
    expect(wrapper.text()).toContain('42%')
    expect(wrapper.text()).not.toContain('未开启语音转写')
    expect(wrapper.emitted('task-status-change')?.[0]?.[0]).toMatchObject({
      hasActiveTask: true,
      progress: 0.42,
    })
    wrapper.unmount()
  })

  it('prefers a non-empty transcript session over a newer zero-utterance session by default', async () => {
    const liveId = '46bd135f-1684-4166-8875-78f80b45fd06'
    const replaySessionId = '9350837e-ee64-4dbd-954a-a9ba4d63d17c'
    const emptyLiveSessionId = 'eb06c7a9-ed74-4063-8464-62def9fb687b'

    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [
        {
          id: replaySessionId,
          liveId,
          provider: 'vtsuru-replay-auto',
          model: 'qwen3-1.7b',
          language: 'zh',
          startedAt: 1796962908000,
          endedAt: 1796980569439,
          connectedDurationMs: 17661439,
          audioDurationMs: 17661439,
          speechDurationMs: 8244536,
          utteranceCount: 1669,
        },
        {
          id: emptyLiveSessionId,
          liveId,
          provider: 'vtsuru',
          model: 'dual',
          language: 'zh',
          startedAt: 1796974490809,
          endedAt: 1796980565007,
          connectedDurationMs: 0,
          audioDurationMs: 0,
          speechDurationMs: 0,
          utteranceCount: 0,
        },
      ],
    })
    mocks.getSegmentsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        total: 1,
        segments: [
          {
            id: 1,
            sequence: 0,
            startMs: 1000,
            endMs: 3200,
            text: '克系小鸟测试字幕',
            originalText: null,
            speaker: null,
            confidence: null,
          },
        ],
      },
    })

    mocks.getLiveTranscriptActiveSegmentsMock.mockResolvedValue({
      liveId,
      hasActiveTask: true,
      source: 'auto-replay',
      status: 'processing',
      jobId: 'job_live_01',
      model: 'qwen3-1.7b',
      title: '【直播回放】测试场次',
      matchedBvid: 'BV1TestReplay1',
      audioDurationMs: 3600000,
      processedMs: 1512000,
      progress: 0.42,
      segmentCount: 310,
      processingMs: 480000,
      sessionId: null,
      nextCheckAtMs: null,
      lastIndex: 0,
      segments: [],
      error: null,
    })

    const wrapper = mount(LiveTranscriptPanel, {
      props: { liveId },
    })
    await flushPromises()

    expect(mocks.getSegmentsMock).toHaveBeenCalledWith({
      liveId,
      sessionId: replaySessionId,
      page: 1,
      pageSize: 1000,
    })
    expect(wrapper.text()).toContain('克系小鸟测试字幕')
    wrapper.unmount()
  })

  it('merges split realtime sessions of the same live into one unified timeline without redundant selector', async () => {
    const liveId = 'f1aa0d22-d8f4-4039-b28f-297999909fbf'
    const s1 = 'f24767b5-31f5-4573-bfd0-15218cae19a6'
    const s2 = '6a8ba2a6-898a-4718-873e-ffdb5c593feb'
    const baseAt = 1797026719000

    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [
        {
          id: s1,
          liveId,
          provider: 'vtsuru',
          model: 'dual',
          language: 'zh',
          startedAt: baseAt,
          endedAt: baseAt + 333_000,
          connectedDurationMs: 212_000,
          audioDurationMs: 212_000,
          speechDurationMs: 62_000,
          utteranceCount: 1,
        },
        {
          id: s2,
          liveId,
          provider: 'vtsuru',
          model: 'dual',
          language: 'zh',
          startedAt: baseAt + 333_000,
          endedAt: null,
          connectedDurationMs: 366_000,
          audioDurationMs: 345_000,
          speechDurationMs: 155_000,
          utteranceCount: 2,
        },
      ],
    })

    mocks.getSegmentsMock.mockImplementation(async ({ sessionId }: { sessionId: string }) => {
      if (sessionId === s1) {
        return {
          code: 200,
          message: 'ok',
          data: {
            total: 1,
            more: false,
            segments: [{ sessionId: s1, sequence: 0, startMs: 1000, endMs: 3000, text: '第一段开场', speaker: null }],
          },
        }
      }
      // 模拟 s2 内存在历史 WS 重连导致的时钟归零（333000ms -> 2000ms）
      return {
        code: 200,
        message: 'ok',
        data: {
          total: 2,
          more: false,
          segments: [
            { sessionId: s2, sequence: 0, startMs: 330_000, endMs: 335_000, text: '第二段重连前', speaker: null },
            { sessionId: s2, sequence: 1, startMs: 2_000, endMs: 5_000, text: '第二段重连后', speaker: null },
          ],
        },
      }
    })

    mocks.getLiveTranscriptActiveSegmentsMock.mockResolvedValue({
      liveId,
      hasActiveTask: true,
      source: 'auto-replay',
      status: 'processing',
      jobId: 'job_live_01',
      model: 'qwen3-1.7b',
      title: '【直播回放】测试场次',
      matchedBvid: 'BV1TestReplay1',
      audioDurationMs: 3600000,
      processedMs: 1512000,
      progress: 0.42,
      segmentCount: 310,
      processingMs: 480000,
      sessionId: null,
      nextCheckAtMs: null,
      lastIndex: 0,
      segments: [],
      error: null,
    })

    const wrapper = mount(LiveTranscriptPanel, {
      props: { liveId },
    })
    await flushPromises()

    // 两段实时转写被合并为单一视图，不显示「转写版本:」下拉切换器
    expect(wrapper.text()).not.toContain('转写版本:')
    expect(wrapper.text()).toContain('第一段开场')
    expect(wrapper.text()).toContain('第二段重连前')
    expect(wrapper.text()).toContain('第二段重连后')

    // 检查合并且单调对齐后的时间戳：00:00:01 -> 00:11:03 (333s+330s=663s) -> 00:11:10 (333s+335s+2s=670s)
    const cells = wrapper.findAll('tbody tr td:first-child').map((td) => td.text().trim())
    expect(cells).toEqual(['00:00:01.000', '00:11:03.000', '00:11:10.000'])
    wrapper.unmount()
  })

  it('shows track selector only when distinct transcript versions exist alongside realtime transcript', async () => {
    const liveId = '89ac1825-db2b-466b-9d7b-41eed3e9069b'
    const liveSid = '11111111-1111-1111-1111-111111111111'
    const offlineSid = '22222222-2222-2222-2222-222222222222'

    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [
        {
          id: liveSid,
          liveId,
          provider: 'vtsuru',
          model: 'dual',
          language: 'zh',
          startedAt: 1797000000000,
          endedAt: 1797003600000,
          connectedDurationMs: 3600000,
          audioDurationMs: 3600000,
          speechDurationMs: 1200000,
          utteranceCount: 10,
        },
        {
          id: offlineSid,
          liveId,
          provider: 'vtsuru-offline',
          model: 'sense-voice',
          language: 'auto',
          startedAt: 1797004000000,
          endedAt: 1797007600000,
          connectedDurationMs: 3600000,
          audioDurationMs: 3600000,
          speechDurationMs: 1300000,
          utteranceCount: 12,
        },
      ],
    })
    mocks.getSegmentsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: {
        total: 1,
        more: false,
        segments: [{ sessionId: offlineSid, sequence: 1, startMs: 1000, endMs: 3000, text: '离线补转写字幕', speaker: null }],
      },
    })

    mocks.getLiveTranscriptActiveSegmentsMock.mockResolvedValue({
      liveId,
      hasActiveTask: true,
      source: 'auto-replay',
      status: 'processing',
      jobId: 'job_live_01',
      model: 'qwen3-1.7b',
      title: '【直播回放】测试场次',
      matchedBvid: 'BV1TestReplay1',
      audioDurationMs: 3600000,
      processedMs: 1512000,
      progress: 0.42,
      segmentCount: 310,
      processingMs: 480000,
      sessionId: null,
      nextCheckAtMs: null,
      lastIndex: 0,
      segments: [],
      error: null,
    })

    const wrapper = mount(LiveTranscriptPanel, {
      props: { liveId },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('转写版本:')
    expect(wrapper.text()).toContain('离线补转写字幕')
    wrapper.unmount()
  })

  it('preserves overlapping timestamps while smoothing short realtime reconnect resets', () => {
    const liveId = '89ac1825-db2b-466b-9d7b-41eed3e9069b'
    const sid = '33333333-3333-3333-3333-333333333333'
    const [track] = buildTranscriptTracks([
      {
        id: sid,
        liveId,
        provider: 'vtsuru',
        model: 'dual',
        language: 'zh',
        startedAt: 1797000000000,
        endedAt: 1797001000000,
        connectedDurationMs: 1000000,
        audioDurationMs: 1000000,
        speechDurationMs: 500000,
        utteranceCount: 4,
      },
    ])

    const merged = mergeTrackSegments(
      track,
      new Map([
        [
          sid,
          [
            { sessionId: sid, sequence: 0, startMs: 0, endMs: 10_000, text: '长句', speaker: null },
            { sessionId: sid, sequence: 1, startMs: 3_000, endMs: 4_000, text: '重叠短句', speaker: null },
            { sessionId: sid, sequence: 2, startMs: 0, endMs: 1_000, text: '短时间重连归零', speaker: null },
            { sessionId: sid, sequence: 3, startMs: 1_500, endMs: 2_500, text: '重连后继续', speaker: null },
          ],
        ],
      ]),
    )

    expect(merged.map((s) => [s.startMs, s.endMs])).toEqual([
      [0, 10_000],
      [3_000, 4_000],
      [10_000, 11_000],
      [11_500, 12_500],
    ])
  })

  it('syncs realtime session start, incremental segments, async LLM corrections, and session end via SignalR topic', async () => {
    const liveId = '217f573c-c9e4-48b6-8b8a-28c28ae2bff1'
    const sessionId = '0065d90b-ecf5-44c7-b5d3-da5c74d16a2d'

    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [],
    })

    const wrapper = mount(LiveTranscriptPanel, {
      props: { liveId, isLiveFinished: false },
    })
    await flushPromises()

    expect(mocks.subscribedTopics).toContain(`live:transcript:${liveId}`)
    expect(wrapper.text()).toContain('未开启语音转写')

    // 1. 收到 SessionStarted：从空态切入实时转写视图
    mocks.emitTopicEvent('SessionStarted', {
      id: sessionId,
      liveId,
      provider: 'vtsuru',
      model: 'dual',
      language: 'zh',
      startedAt: 1797249630000,
      endedAt: null,
      connectedDurationMs: 0,
      audioDurationMs: 0,
      speechDurationMs: 0,
      utteranceCount: 0,
    })
    await nextTick()
    expect(wrapper.text()).toContain('实时同步中')
    expect(wrapper.text()).toContain('正在等待语音识别字幕')

    // 2. 收到 SegmentsAdded：原地追加新识别的字幕
    mocks.emitTopicEvent('SegmentsAdded', {
      liveId,
      sessionId,
      segments: [
        { sessionId, sequence: 0, startMs: 1000, endMs: 3200, text: '欢迎来到实之笛直播间', speaker: null },
        { sessionId, sequence: 1, startMs: 4000, endMs: 6500, text: '先去爬神庙', speaker: null },
      ],
    })
    await nextTick()
    expect(wrapper.text()).toContain('欢迎来到实之笛直播间')
    expect(wrapper.text()).toContain('先去爬神庙')

    // 3. 收到 SegmentsCorrected：原地替换纠错文本，不重复插入行
    mocks.emitTopicEvent('SegmentsCorrected', {
      liveId,
      sessionId,
      segments: [{ sequence: 0, text: '欢迎来到时之笛直播间' }],
    })
    await nextTick()
    expect(wrapper.text()).toContain('欢迎来到时之笛直播间')
    expect(wrapper.text()).not.toContain('欢迎来到实之笛直播间')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)

    // 4. 收到 SessionEnded：实时会话结束
    mocks.emitTopicEvent('SessionEnded', {
      liveId,
      sessionId,
      endedAt: 1797253230000,
    })
    await nextTick()
    wrapper.unmount()
  })

  it('streams incremental segments during active auto-replay task and switches to persisted session on completion', async () => {
    vi.useFakeTimers()
    try {
      const liveId = 'c0e9f76b-2f7b-4f7c-8a5c-0123456789ab'
      const finalSessionId = 'f4e3d2c1-0000-4000-8000-111111111111'

      mocks.getSessionsMock
        .mockResolvedValueOnce({ code: 200, message: 'ok', data: [] })
        .mockResolvedValueOnce({
          code: 200,
          message: 'ok',
          data: [
            {
              id: finalSessionId,
              liveId,
              provider: 'vtsuru-replay-auto',
              model: 'qwen3-1.7b',
              language: 'zh',
              startedAt: 1797250000000,
              endedAt: 1797253600000,
              connectedDurationMs: 3600000,
              audioDurationMs: 3600000,
              speechDurationMs: 1200000,
              utteranceCount: 2,
            },
          ],
        })

      mocks.getLiveTranscriptStatusMock
        .mockResolvedValueOnce({
          liveId,
          hasActiveTask: true,
          source: 'auto-replay',
          status: 'processing',
          jobId: 'job_inc_1',
          model: 'qwen3-1.7b',
          title: '自动回放测试',
          matchedBvid: 'BV1Inc1',
          audioDurationMs: 3600000,
          processedMs: 600000,
          progress: 0.2,
          segmentCount: 1,
          processingMs: 12000,
          sessionId: null,
          nextCheckAtMs: null,
          error: null,
        })
        .mockResolvedValueOnce({
          liveId,
          hasActiveTask: false,
          source: 'auto-replay',
          status: 'completed',
          jobId: 'job_inc_1',
          model: 'qwen3-1.7b',
          title: '自动回放测试',
          matchedBvid: 'BV1Inc1',
          audioDurationMs: 3600000,
          processedMs: 3600000,
          progress: 1,
          segmentCount: 2,
          processingMs: 25000,
          sessionId: finalSessionId,
          nextCheckAtMs: null,
          error: null,
        })

      mocks.getLiveTranscriptActiveSegmentsMock
        .mockResolvedValueOnce({
          liveId,
          hasActiveTask: true,
          source: 'auto-replay',
          status: 'processing',
          jobId: 'job_inc_1',
          model: 'qwen3-1.7b',
          title: '自动回放测试',
          matchedBvid: 'BV1Inc1',
          audioDurationMs: 3600000,
          processedMs: 600000,
          progress: 0.2,
          segmentCount: 1,
          processingMs: 12000,
          sessionId: null,
          nextCheckAtMs: null,
          lastIndex: 1,
          segments: [{ index: 1, startMs: 1000, endMs: 3500, text: '回放第一段实时预览', language: 'zh' }],
          error: null,
        })
        .mockResolvedValueOnce({
          liveId,
          hasActiveTask: true,
          source: 'auto-replay',
          status: 'processing',
          jobId: 'job_inc_1',
          model: 'qwen3-1.7b',
          title: '自动回放测试',
          matchedBvid: 'BV1Inc1',
          audioDurationMs: 3600000,
          processedMs: 1800000,
          progress: 0.5,
          segmentCount: 2,
          processingMs: 18000,
          sessionId: null,
          nextCheckAtMs: null,
          lastIndex: 2,
          segments: [{ index: 2, startMs: 4000, endMs: 7000, text: '回放第二段增量追加', language: 'zh' }],
          error: null,
        })
        .mockResolvedValueOnce({
          liveId,
          hasActiveTask: false,
          source: 'auto-replay',
          status: 'completed',
          jobId: 'job_inc_1',
          model: 'qwen3-1.7b',
          title: '自动回放测试',
          matchedBvid: 'BV1Inc1',
          audioDurationMs: 3600000,
          processedMs: 3600000,
          progress: 1,
          segmentCount: 2,
          processingMs: 25000,
          sessionId: finalSessionId,
          nextCheckAtMs: null,
          lastIndex: 2,
          segments: [],
          error: null,
        })

      mocks.getSegmentsMock.mockResolvedValue({
        code: 200,
        message: 'ok',
        data: {
          total: 2,
          more: false,
          segments: [
            { sessionId: finalSessionId, sequence: 1, startMs: 1000, endMs: 3500, text: '正式落库第一段', speaker: null },
            { sessionId: finalSessionId, sequence: 2, startMs: 4000, endMs: 7000, text: '正式落库第二段', speaker: null },
          ],
        },
      })

      const wrapper = mount(LiveTranscriptPanel, {
        props: { liveId },
      })
      await flushPromises()

      // 首轮即展示识别中实时字幕
      expect(wrapper.text()).toContain('回放第一段实时预览')
      expect(wrapper.text()).toContain('识别中同步')

      // 第二次轮询携带 sinceIndex=1 并增量追加第二段
      await vi.advanceTimersByTimeAsync(2600)
      await flushPromises()
      expect(mocks.getLiveTranscriptActiveSegmentsMock).toHaveBeenNthCalledWith(
        2,
        liveId,
        { jobId: 'job_inc_1', sinceIndex: 1 },
        expect.any(AbortSignal),
      )
      expect(wrapper.text()).toContain('回放第一段实时预览')
      expect(wrapper.text()).toContain('回放第二段增量追加')

      // 第三次轮询完成，无缝切至正式落库会话
      await vi.advanceTimersByTimeAsync(2600)
      await flushPromises()
      expect(wrapper.text()).toContain('正式落库第一段')
      expect(wrapper.text()).toContain('正式落库第二段')
      expect(wrapper.text()).not.toContain('识别中同步')

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('replays realtime segments and corrections arriving while initial HTTP segments request is in flight', async () => {
    const liveId = '77777777-1111-2222-3333-444444444444'
    const sessionId = '88888888-1111-2222-3333-444444444444'

    mocks.getSessionsMock.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: [
        {
          id: sessionId,
          liveId,
          provider: 'vtsuru',
          model: 'dual',
          language: 'zh',
          startedAt: 1797250000000,
          endedAt: null,
          connectedDurationMs: 0,
          audioDurationMs: 0,
          speechDurationMs: 0,
          utteranceCount: 1,
        },
      ],
    })

    let resolveSegments!: (val: unknown) => void
    mocks.getSegmentsMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSegments = resolve
        }),
    )

    const wrapper = mount(LiveTranscriptPanel, {
      props: { liveId, isLiveFinished: false },
    })
    await flushPromises()

    // 在 HTTP 分页请求返回前，实时 WS 已经推送了第 2 句以及对第 1 句的纠错
    mocks.emitTopicEvent('SegmentsAdded', {
      liveId,
      sessionId,
      segments: [{ sessionId, sequence: 1, startMs: 3000, endMs: 5000, text: '飞行期间新到字幕', speaker: null }],
    })
    mocks.emitTopicEvent('SegmentsCorrected', {
      liveId,
      sessionId,
      segments: [{ sequence: 0, text: '首句纠错后文本' }],
    })

    // 随后旧 HTTP 快照返回（仍包含纠错前的首句，不含第 2 句）
    resolveSegments({
      code: 200,
      message: 'ok',
      data: {
        total: 1,
        more: false,
        segments: [{ sessionId, sequence: 0, startMs: 0, endMs: 2000, text: '首句原始错字', speaker: null }],
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('首句纠错后文本')
    expect(wrapper.text()).not.toContain('首句原始错字')
    expect(wrapper.text()).toContain('飞行期间新到字幕')
    wrapper.unmount()
  })
})
