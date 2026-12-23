import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { EventModel } from '@/api/client-types'
import { SongPlatform } from '@/api/generated/model'

import { desktopMusicHostStatus } from '@/shared/rpc/desktopBridge'

import { notifyKaraokePlayStarted, notifyKaraokePlayStopped } from '../audioCoordinator'
import { useMusicRequestProvider, type WaitMusicInfo } from '../useMusicRequest'

const {
  mockAddBiliBlackList,
  mockSaveSetting,
  mockObsPublish,
  mockMusicSearch,
  mockMusicResolve,
  mockMusicLyric,
  mockPlaybackState,
  mockGetLibrary,
  mockUpdateWaiting,
  mockOnEvent,
  mockOffEvent,
  mockMessage,
  mockShowUndoToast,
  mockRefreshDesktopMusicHostStatus,
} = vi.hoisted(() => ({
  mockAddBiliBlackList: vi.fn(async (_ouid: string, _name?: string) => ({ code: 200, data: true })),
  mockSaveSetting: vi.fn(async (_type: any, _data: any) => true),
  mockObsPublish: vi.fn(async () => {}),
  mockMusicSearch: vi.fn(),
  mockMusicResolve: vi.fn(async (_params?: unknown) => ({ code: 200, data: null as any })),
  mockMusicLyric: vi.fn(async (_params?: unknown) => ({ code: 200, data: null as any })),
  mockPlaybackState: vi.fn(async (_body?: unknown) => ({ code: 200, data: true })),
  mockGetLibrary: vi.fn(async () => ({ code: 200, data: [] })),
  mockUpdateWaiting: vi.fn(async (_body?: unknown) => ({ code: 200, data: true })),
  mockOnEvent: vi.fn(),
  mockOffEvent: vi.fn(),
  mockMessage: {
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
  mockShowUndoToast: vi.fn((_msg: string, _undo: () => void) => {}),
  mockRefreshDesktopMusicHostStatus: vi.fn(async (_force?: boolean) => null),
}))

const mockAccount = ref<any>({ id: 1, name: 'Streamer', biliId: 1000, biliBlackList: {}, settings: {} })

vi.mock('@/shared/rpc/desktopBridge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/rpc/desktopBridge')>()
  return {
    ...actual,
    refreshDesktopBridgeAvailability: vi.fn(async () => false),
    refreshDesktopMusicHostStatus: (force?: boolean) => mockRefreshDesktopMusicHostStatus(force),
  }
})

vi.mock('@/api/account', () => ({
  useAccount: () => mockAccount,
  AddBiliBlackList: (...args: [string, string?]) => mockAddBiliBlackList(...args),
  SaveSetting: (...args: [any, any]) => mockSaveSetting(...args),
}))

vi.mock('@/shared/storage/persist', () => ({
  usePersistedStorage: (_key: string, defaultValue: unknown) => ref(structuredClone(defaultValue)),
}))

vi.mock('@/domains/danmaku/useOBSNotification', () => ({
  useOBSNotification: () => ({ publish: mockObsPublish, recordLocal: vi.fn() }),
}))

vi.mock('@/domains/danmaku/useDanmakuClient', () => ({
  useDanmakuClient: () => ({
    onEvent: mockOnEvent,
    offEvent: mockOffEvent,
  }),
}))

vi.mock('@/api/generated/music/music', () => ({
  getApiMusicSearch: (params?: { platform?: SongPlatform; keyword?: string; limit?: number }) =>
    mockMusicSearch(params),
  getApiMusicResolve: (params?: unknown) => mockMusicResolve(params),
  getApiMusicLyric: (params?: unknown) => mockMusicLyric(params),
}))

vi.mock('@/api/generated/live-request/live-request', () => ({
  getApiLiveRequestGetAll: vi.fn(async () => ({ code: 200, data: [] })),
  getApiLiveRequestPlaybackState: vi.fn(async () => ({ code: 200, data: null })),
  postApiLiveRequestPlaybackState: (body?: unknown) => mockPlaybackState(body),
}))

vi.mock('@/shared/realtime', () => ({
  useRealtimeTopic: () => ({
    on: () => () => {},
    status: ref({ connected: false, connecting: false, error: '' }),
    activeTopic: ref(''),
    publish: vi.fn(),
    syncSubscription: vi.fn(),
  }),
  getRealtimeBus: () => ({
    getStatus: () => ref({ connected: false, connecting: false, error: '' }),
    getReconnectedCount: () => ref(0),
  }),
}))

vi.mock('@/api/generated/music-request/music-request', () => ({
  getApiMusicRequestGet: () => mockGetLibrary(),
  postApiMusicRequestUpdateWaiting: (body?: unknown) => mockUpdateWaiting(body),
}))

vi.mock('@/shared/utils', () => ({
  GuidUtils: {
    toOuid: (uid?: number, oid?: string) => (oid ? oid : uid ? String(uid) : ''),
  },
  message: mockMessage,
  showUndoToast: (...args: [string, () => void]) => mockShowUndoToast(...args),
}))

function createMockAudio(paused = true) {
  return {
    paused,
    src: '',
    volume: 0.5,
    currentTime: 0,
    duration: 180,
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
    load: vi.fn(),
  } as unknown as HTMLAudioElement
}

function createWaitItem(id: number, name: string, userName = '观众A', uid = 1001): WaitMusicInfo {
  return {
    from: {
      name: userName,
      uid,
      oid: '',
      guard_level: 0,
      fans_medal_level: 0,
      fans_medal_name: '',
      fans_medal_wearing_status: false,
      face: '',
    },
    music: {
      id,
      key: String(id),
      name,
      author: ['歌手'],
      from: SongPlatform.Netease,
      url: `https://example.com/${id}.mp3`,
      tags: [],
      aliases: [],
      lyricOffsetMs: 0,
      createTime: 0,
      updateTime: 0,
    },
  }
}

function createDanmaku(msg: string, overrides?: Partial<EventModel>): EventModel {
  return {
    msg,
    uname: '测试观众',
    uid: 2001,
    open_id: 'oid-2001',
    uface: '',
    guard_level: 0,
    fans_medal_level: 0,
    fans_medal_name: '',
    fans_medal_wearing_status: false,
    ...overrides,
  } as EventModel
}

describe('useMusicRequestProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    mockAccount.value = { id: 1, name: 'Streamer', biliId: 1000, biliBlackList: {}, settings: {} }
    desktopMusicHostStatus.value = null
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('addWaitingMusic({ queueOnly: true }) 始终排入待播列表；播放中来新歌不覆盖当前曲目', () => {
    const store = useMusicRequestProvider()
    store.attachAudioElement(createMockAudio(true))

    const first = createWaitItem(1, '晴天')
    const second = createWaitItem(2, '夜曲')
    const third = createWaitItem(3, '花海')

    store.addWaitingMusic(first, { queueOnly: true })
    expect(store.waitingMusics).toHaveLength(1)
    expect(store.isPlayingOrderMusic).toBe(false)

    store.playWaitingItemNow(first)
    expect(store.currentOriginMusic?.music.name).toBe('晴天')
    expect(store.isPlayingOrderMusic).toBe(true)

    store.addWaitingMusic(second)
    store.addWaitingMusic(third, { queueOnly: true })
    expect(store.currentOriginMusic?.music.name).toBe('晴天')
    expect(store.waitingMusics.map((w) => w.music.name)).toEqual(['夜曲', '花海'])
  })

  it('真实开始播放(onMusicPlay)才写入已播历史，播放报错跳过不会误记', () => {
    const store = useMusicRequestProvider()
    store.attachAudioElement(createMockAudio(true))

    const broken = createWaitItem(1, '版权失效曲')
    const valid = createWaitItem(2, '正常曲')
    store.waitingMusics = [broken, valid]

    store.playWaitingMusic()
    expect(store.history).toHaveLength(0)

    // 第一首报错自动切到第二首
    store.onMusicError()
    expect(store.history).toHaveLength(0)
    expect(store.currentOriginMusic?.music.name).toBe('正常曲')

    // 第二首成功开始播放后记入历史，且暂停重播不重复记录
    store.onMusicPlay()
    expect(store.history).toHaveLength(1)
    expect(store.history[0].music.name).toBe('正常曲')
    expect(store.history[0].status).toBe('played')

    store.onMusicPause()
    store.onMusicPlay()
    expect(store.history).toHaveLength(1)
  })

  it('playLibrarySong 会清空正在播放的观众点歌状态', () => {
    const store = useMusicRequestProvider()
    store.attachAudioElement(createMockAudio(true))

    store.playWaitingItemNow(createWaitItem(1, '观众点歌'))
    expect(store.isPlayingOrderMusic).toBe(true)
    expect(store.currentOriginMusic).toBeDefined()

    const libSong = createWaitItem(99, '闲置曲目').music
    store.playLibrarySong(libSong)
    expect(store.isPlayingOrderMusic).toBe(false)
    expect(store.currentOriginMusic).toBeUndefined()
    expect(store.currentMusic.title).toBe('闲置曲目')
  })

  it('moveWaiting、pinWaiting 与 reorderWaiting 能正确调整待播顺序', () => {
    const store = useMusicRequestProvider()
    store.waitingMusics = [createWaitItem(1, 'A'), createWaitItem(2, 'B'), createWaitItem(3, 'C')]

    store.moveWaiting(0, 'down')
    expect(store.waitingMusics.map((w) => w.music.name)).toEqual(['B', 'A', 'C'])

    store.pinWaiting(2)
    expect(store.waitingMusics.map((w) => w.music.name)).toEqual(['C', 'B', 'A'])
    expect(store.waitingMusics[0].isPinned).toBe(true)
    expect(store.canMoveWaiting(1, 'up')).toBe(false)

    store.addWaitingMusic(createWaitItem(4, 'D'), { queueOnly: true })
    expect(store.waitingMusics.map((w) => w.music.name)).toEqual(['C', 'B', 'A', 'D'])

    store.pinWaiting(0)
    expect(store.waitingMusics.map((w) => w.music.name)).toEqual(['B', 'A', 'C', 'D'])
    expect(store.waitingMusics.every((w) => !w.isPinned)).toBe(true)

    store.reorderWaiting(3, 0)
    expect(store.waitingMusics.map((w) => w.music.name)).toEqual(['D', 'B', 'A', 'C'])
  })

  it('handleDanmaku 校验前缀、黑名单、粉丝牌门槛、单人上限与平台自动回退', async () => {
    const store = useMusicRequestProvider()
    store.settings.enabled = true
    store.settings.orderPrefix = '点歌'
    store.settings.orderCooldown = 60
    store.settings.blacklist = ['违禁曲']
    store.settings.autoFallbackPlatform = true
    store.attachAudioElement(createMockAudio(true))

    mockMusicSearch.mockImplementation(async (params?: { platform?: SongPlatform }) => {
      if (params?.platform === SongPlatform.Netease) {
        return { code: 200, data: [] }
      }
      if (params?.platform === SongPlatform.Kugou) {
        return {
          code: 200,
          data: [
            {
              id: 777,
              key: '777',
              name: '稻香',
              author: ['周杰伦'],
              from: SongPlatform.Kugou,
              url: 'https://kugou.example/777.mp3',
              tags: [],
            },
          ],
        }
      }
      return { code: 200, data: [] }
    })

    // 1. 黑名单拦截
    await store.handleDanmaku(createDanmaku('点歌 违禁曲remix', { uname: '黑名单测试', uid: 3001 }))
    expect(mockMusicSearch).not.toHaveBeenCalled()
    expect(mockObsPublish).toHaveBeenCalledWith(expect.objectContaining({ Type: 'failed', UserName: '黑名单测试' }))

    // 2. 网易云无结果时自动回退酷狗
    await store.handleDanmaku(createDanmaku('点歌 稻香', { uname: '小鱼干', uid: 3002, open_id: '' }))
    expect(mockMusicSearch).toHaveBeenNthCalledWith(1, {
      platform: SongPlatform.Netease,
      keyword: '稻香',
      limit: 5,
    })
    expect(mockMusicSearch).toHaveBeenNthCalledWith(2, {
      platform: SongPlatform.Kugou,
      keyword: '稻香',
      limit: 5,
    })
    expect(store.currentOriginMusic?.music.url).toBe('https://kugou.example/777.mp3')
    expect(store.cooldownNames['3002']).toBe('小鱼干')

    // 3. 冷却期内再次点歌应被拦截
    mockMusicSearch.mockClear()
    await store.handleDanmaku(createDanmaku('点歌 七里香', { uname: '小鱼干', uid: 3002, open_id: '' }))
    expect(mockMusicSearch).not.toHaveBeenCalled()

    // 4. 开启粉丝牌门槛，未佩戴粉丝牌的非大航海观众应被拦截
    store.settings.requireFansMedal = true
    store.settings.minFansMedalLevel = 5
    await store.handleDanmaku(
      createDanmaku('点歌 晴天', { uname: '路人', uid: 3005, fans_medal_wearing_status: false, fans_medal_level: 0 }),
    )
    expect(mockMusicSearch).not.toHaveBeenCalled()
  })

  it('handleDanmaku 支持大航海免冷却自动置顶、取消点歌与切歌指令', async () => {
    const store = useMusicRequestProvider()
    store.settings.enabled = true
    store.attachAudioElement(createMockAudio(false))
    store.settings.guardIgnoreCooldown = true
    store.settings.guardAutoPin = true
    store.settings.allowCancelCommand = true
    store.settings.allowSkipCommand = true

    store.playWaitingItemNow(createWaitItem(1, '当前播放', '点歌人A', 5001))
    store.addWaitingMusic(createWaitItem(2, '普通排队', '普通人', 5002), { queueOnly: true })

    mockMusicSearch.mockResolvedValue({
      code: 200,
      data: [
        {
          id: 500,
          key: '500',
          name: '舰长曲目',
          author: ['歌手'],
          from: SongPlatform.Netease,
          url: 'https://example.com/500.mp3',
          tags: [],
        },
      ],
    })

    // 大航海点歌自动置顶到最前且不记冷却
    await store.handleDanmaku(createDanmaku('点歌 舰长曲目', { uname: '舰长', uid: 6001, open_id: '', guard_level: 3 }))
    expect(store.waitingMusics[0].music.name).toBe('舰长曲目')
    expect(store.waitingMusics[0].isPinned).toBe(true)
    expect(store.cooldownMap['6001']).toBeUndefined()

    // 观众取消自己刚点的歌
    await store.handleDanmaku(createDanmaku('取消点歌', { uname: '普通人', uid: 5002, open_id: '' }))
    expect(store.waitingMusics.map((w) => w.music.name)).toEqual(['舰长曲目'])

    // 点歌人本人发切歌指令切到下一首
    await store.handleDanmaku(createDanmaku('切歌', { uname: '点歌人A', uid: 5001, open_id: '' }))
    expect(store.currentOriginMusic?.music.name).toBe('舰长曲目')
  })

  it('handleDanmaku 二次复核解析后的真实歌名与歌手，防止别名搜索绕过黑名单', async () => {
    const store = useMusicRequestProvider()
    store.settings.enabled = true
    store.settings.blacklist = ['某违禁歌手']
    mockMusicSearch.mockResolvedValue({
      code: 200,
      data: [
        {
          id: 901,
          key: '901',
          name: '普通歌名',
          author: ['某违禁歌手'],
          from: SongPlatform.Netease,
          url: 'https://example.com/901.mp3',
          tags: [],
        },
      ],
    })

    await store.handleDanmaku(createDanmaku('点歌 搜索别名', { uname: '观众B', uid: 3003 }))
    expect(store.waitingMusics).toHaveLength(0)
    expect(store.currentOriginMusic).toBeUndefined()
    expect(mockObsPublish).toHaveBeenCalledWith(expect.objectContaining({ Type: 'failed' }))
  })

  it('updatePlaybackPreference 会在防抖后静默同步音量与循环模式到云端', async () => {
    const store = useMusicRequestProvider()
    const audio = createMockAudio(true)
    store.attachAudioElement(audio)

    store.updatePlaybackPreference({ volume: 0.35, shuffle: false, repeat: 'repeat-one' })
    expect(store.settings.volume).toBe(0.35)
    expect(audio.volume).toBe(0.35)
    expect(mockSaveSetting).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(900)
    expect(mockSaveSetting).toHaveBeenCalledWith(
      'MusicRequest',
      expect.objectContaining({ volume: 0.35, shuffle: false, repeat: 'repeat-one' }),
    )
  })

  it('saveSettings 失败时回滚配置，blockSongKeyword 同步中止且保留待播项', async () => {
    const store = useMusicRequestProvider()
    store.settings.blacklist = ['已有词']
    const item = createWaitItem(11, '敏感曲目')
    store.waitingMusics = [item]
    mockSaveSetting.mockRejectedValueOnce(new Error('network error'))

    const ok = await store.saveSettings({ orderPrefix: '改前缀' })
    expect(ok).toBe(false)
    expect(store.settings.orderPrefix).toBe('点歌')

    mockSaveSetting.mockRejectedValueOnce(new Error('network error'))
    await store.blockSongKeyword(item)
    expect(store.settings.blacklist).toEqual(['已有词'])
    expect(store.waitingMusics).toHaveLength(1)
  })

  it('nextMusic 与 onMusicEnd 按同步状态机切歌并遵循 playMusicWhenFree', () => {
    const store = useMusicRequestProvider()
    const audio = createMockAudio(false)
    store.attachAudioElement(audio)
    store.originMusics = [createWaitItem(100, '背景1').music, createWaitItem(101, '背景2').music]
    store.settings.shuffle = false
    store.settings.playMusicWhenFree = true

    const req1 = createWaitItem(1, '点播1')
    const req2 = createWaitItem(2, '点播2')
    store.waitingMusics = [req1, req2]

    store.playWaitingMusic()
    expect(store.currentOriginMusic?.music.name).toBe('点播1')
    store.nextMusic()
    expect(store.isPlayingOrderMusic).toBe(true)
    expect(store.currentOriginMusic?.music.name).toBe('点播2')

    store.onMusicEnd()
    expect(store.isPlayingOrderMusic).toBe(false)
    expect(store.currentOriginMusic).toBeUndefined()
    expect(store.currentMusic.title).toBe('背景1')

    // 关闭空闲续播后，点歌播完暂停并清空当前曲目
    store.settings.playMusicWhenFree = false
    store.waitingMusics = [createWaitItem(3, '点播3')]
    store.playWaitingMusic()
    store.onMusicEnd()
    expect(audio.pause).toHaveBeenCalled()
    expect(store.isPlayingOrderMusic).toBe(false)
    expect(store.currentMusic.src).toBe('')
  })

  it('onMusicError 在连续失败达到上限后停止自动切歌，onMusicPlay 重置计数', () => {
    const store = useMusicRequestProvider()
    const audio = createMockAudio(false)
    store.attachAudioElement(audio)
    store.originMusics = [createWaitItem(201, '曲目A').music]
    store.settings.shuffle = false
    store.playMusic(store.originMusics[0])

    store.onMusicError()
    expect(audio.pause).not.toHaveBeenCalled()
    store.onMusicError()
    expect(audio.pause).toHaveBeenCalled()
    expect(mockMessage.error).toHaveBeenCalledWith(expect.stringContaining('已停止自动切歌'))

    ;(audio.pause as ReturnType<typeof vi.fn>).mockClear()
    mockMessage.error.mockClear()
    store.onMusicPlay()
    store.onMusicError()
    expect(audio.pause).not.toHaveBeenCalled()
    expect(mockMessage.error).not.toHaveBeenCalled()
  })

  it('同歌同人的两条待播项可按不同实体精确取消其中一条', () => {
    const store = useMusicRequestProvider()
    const a = createWaitItem(55, '同曲', '观众A', 1001)
    const b = createWaitItem(55, '同曲', '观众A', 1001)
    store.waitingMusics = [a, b]

    store.cancelWaiting(b)
    expect(store.waitingMusics).toHaveLength(1)
    expect(store.waitingMusics[0]).toStrictEqual(a)
  })

  it('播放歌曲时自动拉取同步歌词，并根据进度与偏移切换当前句', async () => {
    mockMusicLyric.mockResolvedValueOnce({
      code: 200,
      data: {
        lrc: '[00:00.00]第一句\n[00:10.00]第二句\n[00:20.00]第三句',
        tlyric: '[00:00.00]Line 1\n[00:10.00]Line 2',
        source: 'netease',
      },
    })

    const store = useMusicRequestProvider()
    store.attachAudioElement(createMockAudio(false))
    store.playLibrarySong(createWaitItem(99, '歌词测试曲').music)

    for (let i = 0; i < 10; i++) {
      await Promise.resolve()
    }

    expect(store.lyricLines).toHaveLength(3)
    expect(store.lyricSource).toBe('netease')
    expect(store.activeLyricIndex).toBe(0)
    expect(store.currentLyricText).toBe('第一句')

    store.onTimeUpdate(12, 180)
    expect(store.activeLyricIndex).toBe(1)
    expect(store.currentLyricText).toBe('第二句')
    expect(store.currentLyricLine?.translation).toBe('Line 2')

    store.adjustLyricOffset(9000)
    expect(store.lyricOffsetMs).toBe(9000)
    expect(store.activeLyricIndex).toBe(2)
    expect(store.currentLyricText).toBe('第三句')

    store.resetLyricOffset()
    expect(store.lyricOffsetMs).toBe(0)
    expect(store.activeLyricIndex).toBe(1)
  })

  it('默认关闭弹幕接单；客户端模式下未启用本机开关时禁止监听与消费弹幕', async () => {
    const store = useMusicRequestProvider()
    const audio = createMockAudio(false)
    store.attachAudioElement(audio)

    expect(store.settings.enabled).toBe(false)
    expect(store.clientHostEnabled).toBe(false)

    // 1. 默认关闭接单时不触发搜歌
    await store.handleDanmaku(createDanmaku('点歌 晴天', { uid: 7001 }))
    expect(mockMusicSearch).not.toHaveBeenCalled()

    // 2. 模拟存量用户云端 enabled 仍为 true，但客户端本机开关默认关闭
    store.settings.enabled = true
    store.setHostContext('client')
    expect(store.canListenDanmaku).toBe(false)

    store.startDanmakuListener()
    expect(store.isDanmakuListening).toBe(false)
    expect(mockOnEvent).not.toHaveBeenCalled()

    await store.handleDanmaku(createDanmaku('点歌 晴天', { uid: 7002 }))
    expect(mockMusicSearch).not.toHaveBeenCalled()

    // 3. 启用本机开关后正常挂载监听，关闭后停止监听并关闭播放器
    store.setClientHostEnabled(true)
    expect(store.canListenDanmaku).toBe(true)
    expect(store.isDanmakuListening).toBe(true)
    expect(mockOnEvent).toHaveBeenCalledWith('danmaku', expect.any(Function))
    const boundHandler = mockOnEvent.mock.calls[0][1]

    store.playLibrarySong(createWaitItem(88, '测试背景曲').music)
    store.setClientHostEnabled(false)
    expect(store.isDanmakuListening).toBe(false)
    expect(mockOffEvent).toHaveBeenCalledWith('danmaku', boundHandler)
    expect(audio.pause).toHaveBeenCalled()
    expect(store.currentMusic.src).toBe('')
  })

  it('网页端检测到桌面客户端启用点歌机时自动停止监听并静音避让，停用后恢复', async () => {
    const store = useMusicRequestProvider()
    const audio = createMockAudio(false)
    store.attachAudioElement(audio)
    store.settings.enabled = true
    store.setHostContext('manage')
    store.startDanmakuListener()
    expect(store.isDanmakuListening).toBe(true)

    // 客户端为其他账号或未登录（无 accountId）时不误避让
    desktopMusicHostStatus.value = { enabled: true, listening: true, isPlaying: false, accountId: 999 }
    await Promise.resolve()
    expect(store.delegatedToClient).toBe(false)
    expect(store.isDanmakuListening).toBe(true)

    desktopMusicHostStatus.value = { enabled: true, listening: false, isPlaying: false }
    await Promise.resolve()
    expect(store.delegatedToClient).toBe(false)
    expect(store.isDanmakuListening).toBe(true)

    // 切换到同账号客户端启用点歌机：网页端立即避让并暂停播放
    store.isPlaying = true
    desktopMusicHostStatus.value = {
      enabled: true,
      listening: true,
      isPlaying: true,
      accountId: 1,
      currentTitle: '夜曲',
    }
    await Promise.resolve()
    expect(store.delegatedToClient).toBe(true)
    expect(store.canListenDanmaku).toBe(false)
    expect(store.isDanmakuListening).toBe(false)
    expect(audio.pause).toHaveBeenCalled()

    // 客户端停用点歌机后，网页端恢复监听能力
    desktopMusicHostStatus.value = { enabled: false, listening: false, isPlaying: false, accountId: 1 }
    await Promise.resolve()
    expect(store.delegatedToClient).toBe(false)
    expect(store.isDanmakuListening).toBe(true)
  })

  it('异步搜歌返回前若客户端开关被关闭，则中止入队且不触发播放；待机停用不推空 OBS 状态', async () => {
    const store = useMusicRequestProvider()
    const audio = createMockAudio(true)
    store.attachAudioElement(audio)
    store.settings.enabled = true
    store.setHostContext('client')
    store.setClientHostEnabled(true)

    let resolveSearch!: (val: unknown) => void
    let markSearchStarted!: () => void
    const searchStarted = new Promise<void>((resolve) => {
      markSearchStarted = resolve
    })
    mockMusicSearch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSearch = resolve
          markSearchStarted()
        }),
    )

    const pendingDanmaku = store.handleDanmaku(createDanmaku('点歌 迟到曲', { uid: 8001 }))
    await searchStarted

    // 搜歌仍在途中时停用客户端点歌机（当前待机无曲目，不应推送空 OBS 播放态）
    mockPlaybackState.mockClear()
    store.setClientHostEnabled(false)
    expect(mockPlaybackState).not.toHaveBeenCalled()

    resolveSearch({
      code: 200,
      data: [
        {
          id: 808,
          key: '808',
          name: '迟到曲',
          author: ['歌手'],
          from: SongPlatform.Netease,
          url: 'https://example.com/808.mp3',
          tags: [],
        },
      ],
    })
    await pendingDanmaku

    expect(store.waitingMusics).toHaveLength(0)
    expect(store.currentOriginMusic).toBeUndefined()
    expect(store.currentMusic.src).toBe('')
  })

  it('点播伴奏占用期间收到新点歌只入队不抢播', async () => {
    const store = useMusicRequestProvider()
    store.setHostContext('manage')
    store.settings.orderMusicFirst = true
    store.settings.pauseOnLiveRequestKaraoke = true

    notifyKaraokePlayStarted()
    try {
      expect(store.isLiveRequestBlocking).toBe(true)

      store.addWaitingMusic({
        from: { uid: 9001, name: '听众A' } as any,
        music: {
          id: 901,
          key: '901',
          name: '插播测试曲',
          author: ['歌手'],
          from: SongPlatform.Custom,
          url: 'https://example.com/901.mp3',
          tags: [],
          aliases: [],
          lyricOffsetMs: 0,
          createTime: 0,
          updateTime: 0,
        },
      })

      expect(store.currentOriginMusic).toBeUndefined()
      expect(store.isPlayingOrderMusic).toBe(false)
      expect(store.waitingMusics).toHaveLength(1)
      expect(store.waitingMusics[0].music.name).toBe('插播测试曲')
    } finally {
      notifyKaraokePlayStopped()
    }
  })
})
