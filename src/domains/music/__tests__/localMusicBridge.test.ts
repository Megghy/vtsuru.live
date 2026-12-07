import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SongPlatform } from '@/api/generated/model'

const {
  mockDesktopInvokeInternal,
  mockRefreshDesktopBridgeAvailability,
  mockGetApiMusicSearch,
  mockGetApiMusicBilibiliPages,
  mockGetApiSongListGetNeteaseList,
  mockVtsuruMutator,
  bridgeAvailableRef,
  capabilitiesRef,
} = vi.hoisted(() => ({
  mockDesktopInvokeInternal: vi.fn(),
  mockRefreshDesktopBridgeAvailability: vi.fn(),
  mockGetApiMusicSearch: vi.fn(),
  mockGetApiMusicBilibiliPages: vi.fn(),
  mockGetApiSongListGetNeteaseList: vi.fn(),
  mockVtsuruMutator: vi.fn(),
  bridgeAvailableRef: { value: true },
  capabilitiesRef: {
    value: {
      features: ['netease_local_music'],
      internalActions: ['music.netease.status'],
    } as { features: string[]; internalActions: string[] } | null,
  },
}))

vi.mock('@/shared/rpc/desktopBridge', () => ({
  desktopCapabilities: capabilitiesRef,
  isDesktopBridgeAvailable: bridgeAvailableRef,
  desktopInvokeInternal: (...args: unknown[]) => mockDesktopInvokeInternal(...args),
  refreshDesktopBridgeAvailability: (...args: unknown[]) => mockRefreshDesktopBridgeAvailability(...args),
}))

vi.mock('@/api/generated/music/music', () => ({
  getApiMusicSearch: (...args: unknown[]) => mockGetApiMusicSearch(...args),
  getApiMusicBilibiliPages: (...args: unknown[]) => mockGetApiMusicBilibiliPages(...args),
}))

vi.mock('@/api/generated/song-list/song-list', () => ({
  getApiSongListGetNeteaseList: (...args: unknown[]) => mockGetApiSongListGetNeteaseList(...args),
}))

vi.mock('@/api/orval-mutator', () => ({
  vtsuruMutator: (...args: unknown[]) => mockVtsuruMutator(...args),
}))

import {
  fetchNeteaseLyricOnDesktop,
  getBilibiliPagesWithLocalFirst,
  invalidateDesktopNeteaseStatusCache,
  resolveNeteaseAudioOnDesktop,
  searchMusicWithLocalFirst,
} from '@/domains/music/localMusicBridge'

describe('localMusicBridge', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    invalidateDesktopNeteaseStatusCache()
    bridgeAvailableRef.value = true
    capabilitiesRef.value = {
      features: ['netease_local_music'],
      internalActions: ['music.netease.status'],
    }
    mockRefreshDesktopBridgeAvailability.mockResolvedValue(true)
  })

  it('prefers local Netease search when desktop account is logged in and valid', async () => {
    mockDesktopInvokeInternal
      .mockResolvedValueOnce({ loggedIn: true, isValid: true, vipType: 11, redVipLevel: 5 })
      .mockResolvedValueOnce([
        {
          id: 186016,
          sourceId: '186016',
          name: '晴天',
          author: ['周杰伦'],
          cover: 'https://p1.music.126.net/test.jpg',
          durationMs: 269000,
          fee: 1,
          canPlay: true,
          vipOnly: true,
        },
      ])

    const res = await searchMusicWithLocalFirst({
      platform: SongPlatform.Netease,
      keyword: '晴天',
      limit: 5,
    })

    expect(res.source).toBe('local')
    expect(res.data).toHaveLength(1)
    expect(res.data[0].name).toBe('晴天')
    expect(res.data[0].from).toBe(SongPlatform.Netease)
    expect(mockGetApiMusicSearch).not.toHaveBeenCalled()
  })

  it('falls back to server search when Netease is not logged in locally', async () => {
    mockDesktopInvokeInternal.mockResolvedValueOnce({ loggedIn: false, isValid: false, vipType: 0, redVipLevel: 0 })
    mockGetApiMusicSearch.mockResolvedValueOnce({
      code: 200,
      data: [{ id: 1, name: '晴天', from: SongPlatform.Netease, author: ['周杰伦'], key: '1', tags: [], aliases: [], lyricOffsetMs: 0, createTime: 0, updateTime: 0 }],
    })

    const res = await searchMusicWithLocalFirst({
      platform: SongPlatform.Netease,
      keyword: '晴天',
    })

    expect(res.source).toBe('server')
    expect(res.data).toHaveLength(1)
    expect(mockGetApiMusicSearch).toHaveBeenCalledTimes(1)
  })

  it('returns null on trial-only Netease stream so caller can fallback to server unblock', async () => {
    mockDesktopInvokeInternal
      .mockResolvedValueOnce({ loggedIn: true, isValid: true, vipType: 0, redVipLevel: 0 })
      .mockResolvedValueOnce({
        url: 'https://m7.music.126.net/trial.mp3',
        proxyUrl: 'http://127.0.0.1:29304/proxy?id=1',
        br: 128000,
        size: 480000,
        isTrial: true,
      })

    const resolved = await resolveNeteaseAudioOnDesktop(186016, { requireCors: true })
    expect(resolved).toBeNull()
  })

  it('returns proxied URL for full non-trial Netease stream', async () => {
    mockDesktopInvokeInternal
      .mockResolvedValueOnce({ loggedIn: true, isValid: true, vipType: 11, redVipLevel: 5 })
      .mockResolvedValueOnce({
        url: 'https://m7.music.126.net/full.mp3',
        proxyUrl: 'http://127.0.0.1:29304/proxy?id=2',
        br: 320000,
        size: 8_000_000,
        level: 'exhigh',
        isTrial: false,
      })

    const resolved = await resolveNeteaseAudioOnDesktop(186016, { requireCors: true })
    expect(resolved).toEqual({
      url: 'http://127.0.0.1:29304/proxy?id=2',
      corsSafe: true,
      level: 'exhigh',
      br: 320000,
    })
  })

  it('fetches Netease lyric locally and enriches missing Japanese romaji via server endpoint', async () => {
    mockDesktopInvokeInternal
      .mockResolvedValueOnce({ loggedIn: true, isValid: true, vipType: 0, redVipLevel: 0 })
      .mockResolvedValueOnce({
        lrc: '[00:01.00]君の知らない物語',
        tlyric: '[00:01.00]你所不知道的故事',
        romalrc: null,
        source: 'netease-local',
      })
    mockVtsuruMutator.mockResolvedValueOnce({
      code: 200,
      data: { romalrc: '[00:01.00]kimi no shiranai monogatari' },
    })

    const lyric = await fetchNeteaseLyricOnDesktop(12345)
    expect(lyric?.romalrc).toBe('[00:01.00]kimi no shiranai monogatari')
    expect(mockVtsuruMutator).toHaveBeenCalledWith(
      '/api/music/romaji',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('uses local Bilibili pages first and falls back to server on error', async () => {
    mockDesktopInvokeInternal.mockResolvedValueOnce([{ cid: 1001, page: 1, part: 'P1', durationMs: 180000 }])
    const localPages = await getBilibiliPagesWithLocalFirst('BV1xx411c7mD')
    expect(localPages).toHaveLength(1)
    expect(mockGetApiMusicBilibiliPages).not.toHaveBeenCalled()

    mockDesktopInvokeInternal.mockRejectedValueOnce(new Error('not logged in'))
    mockGetApiMusicBilibiliPages.mockResolvedValueOnce({
      code: 200,
      data: [{ cid: 2002, page: 1, part: 'Fallback', durationMs: 120000 }],
    })
    const fallbackPages = await getBilibiliPagesWithLocalFirst('BV1xx411c7mD')
    expect(fallbackPages[0].part).toBe('Fallback')
  })
})
