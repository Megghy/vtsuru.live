// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'

import { type PlaybackSyncState, type ResponseSongModel, SongPlatform, SongRequestStatus } from '@/api/generated/model'

import {
  notifyKaraokePlayStarted,
  notifyKaraokePlayStopped,
  notifyLiveRequestSingingChanged,
} from '../audioCoordinator'
import { detectDanmakuPrefixConflicts } from '../musicRequestHelpers'
import { createMusicRequestLiveSync, isKaraokeSnapshotActive } from '../musicRequestLiveSync'
import { createDefaultMusicRequestSettings, createEmptyMusic, type WaitMusicInfo } from '../useMusicRequest'

const { mockGetLiveRequestAll, mockGetPlaybackState, realtimeHandlers } = vi.hoisted(() => ({
  mockGetLiveRequestAll: vi.fn(async () => ({ code: 200, data: [] as Array<{ status: SongRequestStatus }> })),
  mockGetPlaybackState: vi.fn(async () => ({ code: 200, data: null as PlaybackSyncState | null })),
  realtimeHandlers: new Map<string, Set<(payload: any) => void>>(),
}))

const reconnectedCount = ref(0)

vi.mock('@/api/generated/live-request/live-request', () => ({
  getApiLiveRequestGetAll: () => mockGetLiveRequestAll(),
  getApiLiveRequestPlaybackState: () => mockGetPlaybackState(),
}))

vi.mock('@/shared/realtime', () => ({
  useRealtimeTopic: () => ({
    on: (eventName: string, handler: (payload: any) => void) => {
      if (!realtimeHandlers.has(eventName)) {
        realtimeHandlers.set(eventName, new Set())
      }
      realtimeHandlers.get(eventName)!.add(handler)
      return () => {
        realtimeHandlers.get(eventName)?.delete(handler)
      }
    },
    status: ref({ connected: true, connecting: false, error: '' }),
    activeTopic: ref('obs:display:live-request:1'),
  }),
  getRealtimeBus: () => ({
    getStatus: () => ref({ connected: true, connecting: false, error: '' }),
    getReconnectedCount: () => reconnectedCount,
  }),
}))

function emitRealtime(eventName: string, payload: unknown) {
  for (const fn of realtimeHandlers.get(eventName) ?? []) {
    fn(payload)
  }
}

function makeSong(id: number, name: string): ResponseSongModel {
  return {
    id,
    key: String(id),
    name,
    author: ['歌手'],
    from: SongPlatform.Custom,
    url: `https://example.com/${id}.mp3`,
    tags: [],
    aliases: [],
    lyricOffsetMs: 0,
    createTime: 0,
    updateTime: 0,
  }
}

function createHarness(overrides?: {
  initiallyPlaying?: boolean
  currentSrc?: string
  originMusics?: ResponseSongModel[]
  waitingMusics?: WaitMusicInfo[]
  isActiveAudioHost?: boolean
  enableRealtime?: boolean
}) {
  const accountId = ref(1)
  const isLoggedIn = ref(true)
  const activeHostFlag = ref(overrides?.isActiveAudioHost ?? true)
  const isActiveAudioHost = computed(() => activeHostFlag.value)
  const settings = ref(createDefaultMusicRequestSettings())
  const isPlaying = ref(overrides?.initiallyPlaying ?? false)
  const fakeAudio = { paused: !(overrides?.initiallyPlaying ?? false), volume: 0.5 }
  const audioEl = ref<HTMLAudioElement | null>(fakeAudio as unknown as HTMLAudioElement)
  const currentMusic = ref({
    ...createEmptyMusic(),
    src: overrides?.currentSrc ?? (overrides?.initiallyPlaying ? 'https://example.com/cur.mp3' : ''),
    title: overrides?.initiallyPlaying ? '当前曲' : '',
  })
  const waitingMusics = ref<WaitMusicInfo[]>(overrides?.waitingMusics ?? [])
  const originMusics = ref<ResponseSongModel[]>(overrides?.originMusics ?? [makeSong(1, '闲置曲1')])
  const isPlayerDismissed = ref(false)

  const loadLibrary = vi.fn(async () => originMusics.value)
  const fadeOutAndPause = vi.fn(async () => {
    fakeAudio.paused = true
    isPlaying.value = false
  })
  const resumeWithFadeIn = vi.fn(async () => {
    fakeAudio.paused = false
    isPlaying.value = true
  })
  const startPlayback = vi.fn(() => {
    fakeAudio.paused = false
    isPlaying.value = true
  })

  const sync = createMusicRequestLiveSync({
    accountId,
    isLoggedIn,
    isActiveAudioHost,
    settings,
    isPlaying,
    audioEl,
    currentMusic,
    waitingMusics,
    originMusics,
    isPlayerDismissed,
    loadLibrary,
    fadeOutAndPause,
    resumeWithFadeIn,
    startPlayback,
    enableRealtime: overrides?.enableRealtime ?? false,
  })

  return {
    sync,
    settings,
    isPlaying,
    fakeAudio,
    currentMusic,
    waitingMusics,
    originMusics,
    isPlayerDismissed,
    activeHostFlag,
    loadLibrary,
    fadeOutAndPause,
    resumeWithFadeIn,
    startPlayback,
  }
}

describe('isKaraokeSnapshotActive', () => {
  it('有效播放中快照返回 true，非播放或陈旧快照返回 false', () => {
    const now = 1_700_000_000_000
    const baseSnap = {
      source: 'karaoke',
      title: '测试曲',
      lyricOffsetMs: 0,
      keyShiftSemitones: 0,
    }
    expect(
      isKaraokeSnapshotActive(
        {
          ...baseSnap,
          isPlaying: true,
          positionMs: 30_000,
          durationMs: 240_000,
          syncedAtUnixMs: now - 5_000,
        },
        now,
      ),
    ).toBe(true)

    expect(
      isKaraokeSnapshotActive(
        {
          ...baseSnap,
          isPlaying: false,
          positionMs: 30_000,
          durationMs: 240_000,
          syncedAtUnixMs: now - 1_000,
        },
        now,
      ),
    ).toBe(false)

    // 预估进度已超出曲长 + 15s 宽限期，判定已自然结束避免死锁
    expect(
      isKaraokeSnapshotActive(
        {
          ...baseSnap,
          isPlaying: true,
          positionMs: 230_000,
          durationMs: 240_000,
          syncedAtUnixMs: now - 30_000,
        },
        now,
      ),
    ).toBe(false)

    // 同步时间超过 12 小时视为过期
    expect(
      isKaraokeSnapshotActive(
        {
          ...baseSnap,
          isPlaying: true,
          positionMs: 10_000,
          durationMs: 0,
          syncedAtUnixMs: now - 13 * 60 * 60 * 1000,
        },
        now,
      ),
    ).toBe(false)
  })
})

describe('detectDanmakuPrefixConflicts', () => {
  it('能检测精确相同与前缀重叠冲突，并忽略未启用指令', () => {
    const same = detectDanmakuPrefixConflicts({
      musicOrderPrefix: '点歌',
      songOrderPrefix: '点歌',
    })
    expect(same).toHaveLength(1)
    expect(same[0].reason).toBe('identical')

    const overlap = detectDanmakuPrefixConflicts({
      musicOrderPrefix: '点歌机',
      songOrderPrefix: '点歌',
    })
    expect(overlap).toHaveLength(1)
    expect(overlap[0].reason).toBe('prefix-overlap')

    const exactHit = detectDanmakuPrefixConflicts({
      musicOrderPrefix: '放歌',
      allowCancelCommand: true,
      musicCancelPrefix: '点播取消',
      songOrderPrefix: '点播',
    })
    expect(exactHit).toHaveLength(1)
    expect(exactHit[0].musicLabel).toBe('点歌机取消指令')

    const clean = detectDanmakuPrefixConflicts({
      musicOrderPrefix: '点歌',
      allowSkipCommand: false,
      musicSkipPrefix: '点播',
      songOrderPrefix: '点播',
    })
    expect(clean).toHaveLength(0)
  })
})

describe('createMusicRequestLiveSync', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    realtimeHandlers.clear()
    notifyKaraokePlayStopped()
    notifyLiveRequestSingingChanged(false)
  })

  afterEach(() => {
    notifyKaraokePlayStopped()
    notifyLiveRequestSingingChanged(false)
    vi.useRealTimers()
  })

  it('none 模式：伴奏起播时淡出暂停，结束后不自动恢复', async () => {
    const h = createHarness({ initiallyPlaying: true })
    h.settings.value.liveRequestIdleAction = 'none'
    h.settings.value.liveRequestFadeMs = 400

    notifyKaraokePlayStarted()
    await nextTick()
    expect(h.fadeOutAndPause).toHaveBeenCalledWith(400)
    expect(h.sync.isPausedByLiveRequest.value).toBe(true)

    notifyKaraokePlayStopped()
    await nextTick()
    vi.advanceTimersByTime(10_000)
    expect(h.resumeWithFadeIn).not.toHaveBeenCalled()
    expect(h.startPlayback).not.toHaveBeenCalled()
    expect(h.sync.isPausedByLiveRequest.value).toBe(false)
    h.sync.dispose()
  })

  it('resume-only 模式：伴奏结束等待延迟后淡入恢复，期间再次起播会取消恢复', async () => {
    const h = createHarness({ initiallyPlaying: true })
    h.settings.value.liveRequestIdleAction = 'resume-only'
    h.settings.value.liveRequestResumeDelaySec = 4
    h.settings.value.liveRequestFadeMs = 500

    notifyKaraokePlayStarted()
    await nextTick()
    expect(h.fadeOutAndPause).toHaveBeenCalledWith(500)

    // 伴奏暂停，进入 4 秒等待
    notifyKaraokePlayStopped()
    await nextTick()
    expect(h.sync.isResumePending.value).toBe(true)

    // 2 秒后主播换伴奏再次起播 -> 取消恢复
    vi.advanceTimersByTime(2000)
    notifyKaraokePlayStarted()
    await nextTick()
    expect(h.sync.isResumePending.value).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(h.resumeWithFadeIn).not.toHaveBeenCalled()

    // 真正唱完停播 -> 等待 4 秒后淡入恢复原曲
    notifyKaraokePlayStopped()
    await nextTick()
    vi.advanceTimersByTime(3999)
    expect(h.resumeWithFadeIn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    await nextTick()
    expect(h.resumeWithFadeIn).toHaveBeenCalledWith(500)
    h.sync.dispose()
  })

  it('resume-or-idle 模式：原本未播放时点播结束自动拉起闲置曲目，但尊重手动暂停/关闭', async () => {
    const h = createHarness({ initiallyPlaying: false, currentSrc: '' })
    h.settings.value.liveRequestIdleAction = 'resume-or-idle'
    h.settings.value.liveRequestResumeDelaySec = 3
    h.settings.value.liveRequestFadeMs = 300

    notifyKaraokePlayStarted()
    await nextTick()
    expect(h.fadeOutAndPause).not.toHaveBeenCalled()

    notifyKaraokePlayStopped()
    await nextTick()
    vi.advanceTimersByTime(3000)
    await nextTick()
    expect(h.startPlayback).toHaveBeenCalledWith({ fadeInMs: 300, silentWhenEmpty: true })

    // 模拟主播手动暂停点歌机后，再次经过点播周期也不应强行自动出声
    h.startPlayback.mockClear()
    h.isPlaying.value = false
    h.fakeAudio.paused = true
    h.sync.markManualPause()

    notifyKaraokePlayStarted()
    await nextTick()
    notifyKaraokePlayStopped()
    await nextTick()
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(h.startPlayback).not.toHaveBeenCalled()
    h.sync.dispose()
  })

  it('开启正在演唱状态联动且通过跨端 SignalR 收到事件时可自动暂停并恢复', async () => {
    const h = createHarness({ initiallyPlaying: true, enableRealtime: true })
    h.settings.value.pauseOnLiveRequestSinging = true
    h.settings.value.liveRequestIdleAction = 'resume-only'
    h.settings.value.liveRequestResumeDelaySec = 2
    h.settings.value.liveRequestFadeMs = 200

    emitRealtime('Changed', { updatedAt: Date.now() + 10, hasSinging: true })
    await nextTick()
    expect(h.sync.isLiveRequestBlocking.value).toBe(true)
    expect(h.fadeOutAndPause).toHaveBeenCalledWith(200)

    emitRealtime('Changed', { updatedAt: Date.now() + 20, hasSinging: false })
    await nextTick()
    vi.advanceTimersByTime(2000)
    await nextTick()
    expect(h.resumeWithFadeIn).toHaveBeenCalledWith(200)
    h.sync.dispose()
  })

  it('非活跃音频宿主（如已托管给桌面客户端）不执行暂停或自动恢复', async () => {
    const h = createHarness({ initiallyPlaying: true, isActiveAudioHost: false })
    h.settings.value.liveRequestIdleAction = 'resume-or-idle'
    h.settings.value.liveRequestResumeDelaySec = 1

    notifyKaraokePlayStarted()
    await nextTick()
    expect(h.fadeOutAndPause).not.toHaveBeenCalled()

    notifyKaraokePlayStopped()
    await nextTick()
    vi.advanceTimersByTime(2000)
    expect(h.resumeWithFadeIn).not.toHaveBeenCalled()
    expect(h.startPlayback).not.toHaveBeenCalled()
    h.sync.dispose()
  })

  it('多窗口伴奏：窗口 B 停止不会解除窗口 A 仍在播放的占用', async () => {
    const h = createHarness({ initiallyPlaying: true })
    h.settings.value.liveRequestIdleAction = 'resume-only'
    h.settings.value.liveRequestResumeDelaySec = 1

    notifyKaraokePlayStarted('tab-a')
    await nextTick()
    expect(h.sync.isLiveRequestBlocking.value).toBe(true)

    // 窗口 B 发停止，窗口 A 仍在播，不应解除占用
    notifyKaraokePlayStopped('tab-b')
    await nextTick()
    expect(h.sync.isLiveRequestBlocking.value).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(h.resumeWithFadeIn).not.toHaveBeenCalled()

    // 窗口 A 停止后才真正解除并按延迟恢复
    notifyKaraokePlayStopped('tab-a')
    await nextTick()
    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(h.resumeWithFadeIn).toHaveBeenCalledTimes(1)
    h.sync.dispose()
  })

  it('恢复延迟为 0 且点歌机仍在淡出途中时，取消淡出并直接恢复音量', async () => {
    const cancelFadeOutAndRestore = vi.fn(async () => {})
    let fadingOut = false
    const accountId = ref(1)
    const isLoggedIn = ref(true)
    const isActiveAudioHost = computed(() => true)
    const settings = ref(createDefaultMusicRequestSettings())
    settings.value.liveRequestIdleAction = 'resume-only'
    settings.value.liveRequestResumeDelaySec = 0
    settings.value.liveRequestFadeMs = 400
    const isPlaying = ref(true)
    const fakeAudio = { paused: false, volume: 0.5 }
    const audioEl = ref<HTMLAudioElement | null>(fakeAudio as unknown as HTMLAudioElement)
    const currentMusic = ref({ ...createEmptyMusic(), src: 'https://example.com/1.mp3', title: '曲1' })
    const sync = createMusicRequestLiveSync({
      accountId,
      isLoggedIn,
      isActiveAudioHost,
      settings,
      isPlaying,
      audioEl,
      currentMusic,
      waitingMusics: ref([]),
      originMusics: ref([]),
      isPlayerDismissed: ref(false),
      loadLibrary: vi.fn(async () => []),
      isFadingOut: () => fadingOut,
      fadeOutAndPause: vi.fn(async () => {
        fadingOut = true
      }),
      cancelFadeOutAndRestore,
      resumeWithFadeIn: vi.fn(async () => {}),
      startPlayback: vi.fn(),
      enableRealtime: false,
    })

    notifyKaraokePlayStarted('fade-race')
    await nextTick()
    expect(fadingOut).toBe(true)

    notifyKaraokePlayStopped('fade-race')
    await nextTick()
    expect(cancelFadeOutAndRestore).toHaveBeenCalledWith(400)
    expect(sync.isPausedByLiveRequest.value).toBe(false)
    sync.dispose()
  })

  it('跨端播放快照到期后自动复核并解除陈旧占用', async () => {
    const h = createHarness({ initiallyPlaying: true, enableRealtime: true })
    h.settings.value.liveRequestIdleAction = 'resume-only'
    h.settings.value.liveRequestResumeDelaySec = 0
    h.settings.value.liveRequestFadeMs = 0

    const now = Date.now()
    mockGetPlaybackState.mockResolvedValue({
      code: 200,
      data: {
        source: 'karaoke',
        title: '远端曲',
        isPlaying: true,
        positionMs: 9_000,
        durationMs: 10_000,
        lyricOffsetMs: 0,
        keyShiftSemitones: 0,
        syncedAtUnixMs: now,
      },
    })

    emitRealtime('PlaybackState', {
      source: 'karaoke',
      title: '远端曲',
      isPlaying: true,
      positionMs: 9_000,
      durationMs: 10_000,
      lyricOffsetMs: 0,
      keyShiftSemitones: 0,
      syncedAtUnixMs: now,
    })
    await nextTick()
    expect(h.sync.isLiveRequestBlocking.value).toBe(true)

    // 超过剩余 1s + 15s 宽限期后，自动复核发现快照已过期并解除占用
    await vi.advanceTimersByTimeAsync(16_500)
    await nextTick()
    expect(h.sync.isLiveRequestBlocking.value).toBe(false)
    expect(h.resumeWithFadeIn).toHaveBeenCalledTimes(1)
    h.sync.dispose()
  })
})
