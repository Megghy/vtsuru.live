import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as query from '@/api/query'
import * as platform from '@/shared/platform'

import {
  fetchOfficialLiveStats,
  officialLiveStats,
  resetOfficialLiveStatsWbiCacheForTests,
  updateOfficialStats,
} from '../officialLiveStats'

function jsonResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response
}

describe('officialLiveStats service', () => {
  beforeEach(() => {
    officialLiveStats.value = {
      onlineRank: null,
      onlineRankText: null,
      popularity: null,
      totalLikes: null,
      watchedCount: null,
      watchedText: null,
      updatedAt: null,
    }
    resetOfficialLiveStatsWbiCacheForTests()
    vi.restoreAllMocks()
  })

  it('updates partial stats and stamps updatedAt', () => {
    expect(officialLiveStats.value.onlineRank).toBeNull()

    updateOfficialStats({
      onlineRank: 42,
      onlineRankText: '42',
      totalLikes: 1000,
    })

    expect(officialLiveStats.value.onlineRank).toBe(42)
    expect(officialLiveStats.value.onlineRankText).toBe('42')
    expect(officialLiveStats.value.totalLikes).toBe(1000)
    expect(officialLiveStats.value.updatedAt).toBeGreaterThan(0)
  })

  it('fetches stats from backend api on web and updates state', async () => {
    vi.spyOn(platform, 'isTauri').mockReturnValue(false)
    vi.spyOn(query, 'QueryGetAPI').mockResolvedValue({
      code: 200,
      data: {
        onlineRank: 128,
        onlineRankText: '128',
        popularity: 54321,
        totalLikes: 9999,
        watchedCount: 3000,
        watchedText: '3000人看过',
      },
    } as any)

    const stats = await fetchOfficialLiveStats(12345, 67890)

    expect(stats.onlineRank).toBe(128)
    expect(stats.onlineRankText).toBe('128')
    expect(stats.popularity).toBe(54321)
    expect(stats.totalLikes).toBe(9999)
    expect(stats.watchedCount).toBe(3000)
    expect(stats.watchedText).toBe('3000人看过')
  })

  it('calls bilibili apis directly on tauri without hitting backend room-stats', async () => {
    vi.spyOn(platform, 'isTauri').mockReturnValue(true)
    const backendSpy = vi.spyOn(query, 'QueryGetAPI')
    const calledUrls: string[] = []

    vi.spyOn(platform, 'tauriFetch').mockImplementation(async (input) => {
      const url = String(input)
      calledUrls.push(url)
      if (url.includes('/x/web-interface/nav')) {
        return jsonResponse({
          code: 0,
          data: {
            wbi_img: {
              img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
              sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
            },
          },
        })
      }
      if (url.includes('/rank/getOnlineGoldRank')) {
        return jsonResponse({
          code: 0,
          data: { onlineNum: 88, onlineNumText: '88' },
        })
      }
      if (url.includes('/index/getInfoByRoom')) {
        return jsonResponse({
          code: 0,
          data: {
            like_info_v3: { total_likes: 4321 },
            watched_show: { num: 1200, text_large: '1200人看过' },
            room_info: { online: 7654 },
          },
        })
      }
      throw new Error(`unexpected url: ${url}`)
    })

    const stats = await fetchOfficialLiveStats(1847876412, 67890)

    expect(backendSpy).not.toHaveBeenCalled()
    expect(calledUrls.some((u) => u.includes('/index/getInfoByRoom') && u.includes('w_rid='))).toBe(true)
    expect(calledUrls.some((u) => u.includes('/rank/getOnlineGoldRank'))).toBe(true)
    expect(stats.onlineRank).toBe(88)
    expect(stats.onlineRankText).toBe('88')
    expect(stats.totalLikes).toBe(4321)
    expect(stats.watchedCount).toBe(1200)
    expect(stats.watchedText).toBe('1200人看过')
    expect(stats.popularity).toBe(7654)
  })

  it('resolves uid via room_init and falls back to get_info when getInfoByRoom fails on tauri', async () => {
    vi.spyOn(platform, 'isTauri').mockReturnValue(true)
    const backendSpy = vi.spyOn(query, 'QueryGetAPI')

    vi.spyOn(platform, 'tauriFetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/Room/room_init')) {
        return jsonResponse({ code: 0, data: { uid: 998877 } })
      }
      if (url.includes('/x/web-interface/nav')) {
        return jsonResponse({
          code: 0,
          data: {
            wbi_img: {
              img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
              sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
            },
          },
        })
      }
      if (url.includes('/rank/getOnlineGoldRank')) {
        return jsonResponse({ code: 0, data: { onlineNum: 12, onlineNumText: '12' } })
      }
      if (url.includes('/index/getInfoByRoom')) {
        return jsonResponse({ code: -352, message: '-352' })
      }
      if (url.includes('/Room/get_info')) {
        return jsonResponse({ code: 0, data: { online: 3456 } })
      }
      throw new Error(`unexpected url: ${url}`)
    })

    const stats = await fetchOfficialLiveStats(8643223)

    expect(backendSpy).not.toHaveBeenCalled()
    expect(stats.onlineRank).toBe(12)
    expect(stats.popularity).toBe(3456)
    expect(stats.totalLikes).toBeNull()
  })
})
