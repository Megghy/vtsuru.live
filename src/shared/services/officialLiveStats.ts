import md5 from 'md5'
import { ref } from 'vue'

import { getApiBiliRoomStats } from '@/api/generated/bili/bili'
import { isTauri, tauriFetch } from '@/shared/platform'

const BILI_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36'

const WBI_MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38,
  41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36,
  20, 34, 44, 52,
]

const WBI_KEY_TTL_MS = 60 * 60 * 1000

interface WbiKeyPair {
  imgKey: string
  subKey: string
  fetchedAt: number
}

let cachedWbiKeys: WbiKeyPair | null = null
let pendingWbiKeys: Promise<WbiKeyPair> | null = null

function createBiliHeaders(context: 'live' | 'main'): Record<string, string> {
  const origin = context === 'live' ? 'https://live.bilibili.com' : 'https://www.bilibili.com'
  return {
    'User-Agent': BILI_CHROME_UA,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Sec-Ch-Ua': '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-site',
    Origin: origin,
    Referer: `${origin}/`,
  }
}

async function getAnonymousWbiKeys(): Promise<WbiKeyPair> {
  const now = Date.now()
  if (cachedWbiKeys && now - cachedWbiKeys.fetchedAt < WBI_KEY_TTL_MS) {
    return cachedWbiKeys
  }
  if (pendingWbiKeys) {
    return pendingWbiKeys
  }

  pendingWbiKeys = (async () => {
    const resp = await tauriFetch('https://api.bilibili.com/x/web-interface/nav', {
      method: 'GET',
      headers: createBiliHeaders('main'),
    })
    if (!resp.ok) {
      throw new Error(`nav HTTP ${resp.status}`)
    }
    const json = (await resp.json()) as {
      data?: { wbi_img?: { img_url?: string; sub_url?: string } }
    }
    const imgUrl = json.data?.wbi_img?.img_url
    const subUrl = json.data?.wbi_img?.sub_url
    if (!imgUrl || !subUrl) {
      throw new Error('nav 缺少 wbi_img')
    }
    const extractKey = (url: string) => url.slice(url.lastIndexOf('/') + 1, url.lastIndexOf('.'))
    const pair: WbiKeyPair = {
      imgKey: extractKey(imgUrl),
      subKey: extractKey(subUrl),
      fetchedAt: Date.now(),
    }
    cachedWbiKeys = pair
    return pair
  })()

  try {
    return await pendingWbiKeys
  } finally {
    pendingWbiKeys = null
  }
}

async function signWbiQuery(params: Record<string, string | number>): Promise<string> {
  const { imgKey, subKey } = await getAnonymousWbiKeys()
  const orig = imgKey + subKey
  const mixinKey = WBI_MIXIN_KEY_ENC_TAB.map((i) => orig[i]).join('').slice(0, 32)
  const signedParams: Record<string, string> = {
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    wts: String(Math.floor(Date.now() / 1000)),
  }
  const chrFilter = /[!'()*]/g
  const query = Object.keys(signedParams)
    .toSorted()
    .map((key) => {
      const value = signedParams[key].replace(chrFilter, '')
      return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
    })
    .join('&')
  const wRid = md5(query + mixinKey)
  return `${query}&w_rid=${wRid}`
}

export function resetOfficialLiveStatsWbiCacheForTests() {
  cachedWbiKeys = null
  pendingWbiKeys = null
  lastFetchedRoomId = null
}

export interface OfficialLiveStats {
  /** 官方在线人数 (高能用户数/真实在线观众) */
  onlineRank: number | null
  onlineRankText: string | null
  /** 官方人气值 (热度) */
  popularity: number | null
  /** 官方本场累计点赞总数 */
  totalLikes: number | null
  /** 官方累计看过人数 (观看人次) */
  watchedCount: number | null
  watchedText: string | null
  /** 最近更新时间戳 (毫秒) */
  updatedAt: number | null
  /** 当前统计所属房间号 */
  roomId?: number | null
  /** 最近一次拉取是否至少有一项上游接口成功 */
  lastFetchOk?: boolean
}

export interface ResponseLiveRoomStats {
  onlineRank?: number | null
  onlineRankText?: string | null
  popularity?: number | null
  totalLikes?: number | null
  watchedCount?: number | null
  watchedText?: string | null
}

export const officialLiveStats = ref<OfficialLiveStats>({
  onlineRank: null,
  onlineRankText: null,
  popularity: null,
  totalLikes: null,
  watchedCount: null,
  watchedText: null,
  updatedAt: null,
})

export function updateOfficialStats(partial: Partial<OfficialLiveStats>) {
  let changed = false
  for (const key of Object.keys(partial) as (keyof OfficialLiveStats)[]) {
    const val = partial[key]
    if (val !== undefined && val !== null && officialLiveStats.value[key] !== val) {
      ;(officialLiveStats.value[key] as any) = val
      changed = true
    }
  }
  if (changed) {
    officialLiveStats.value.updatedAt = Date.now()
  }
}

let isFetching = false
let lastFetchedRoomId: number | null = null

function resetOfficialStatsForRoom(roomId: number) {
  officialLiveStats.value = {
    onlineRank: null,
    onlineRankText: null,
    popularity: null,
    totalLikes: null,
    watchedCount: null,
    watchedText: null,
    updatedAt: null,
    roomId,
    lastFetchOk: false,
  }
  lastFetchedRoomId = roomId
}

async function fetchOfficialLiveStatsLocally(roomId: number, uid?: number): Promise<boolean> {
  const liveHeaders = createBiliHeaders('live')
  let targetUid = uid && uid > 0 ? uid : 0

  if (targetUid <= 0) {
    try {
      const initResp = await tauriFetch(
        `https://api.live.bilibili.com/room/v1/Room/room_init?id=${roomId}`,
        { method: 'GET', headers: liveHeaders },
      )
      const initJson = (await initResp.json()) as { code: number; data?: { uid?: number } }
      if (initJson.code === 0 && initJson.data?.uid) {
        targetUid = initJson.data.uid
      }
    } catch (e) {
      console.warn('[OfficialLiveStats] 客户端直连 room_init 失败', e)
    }
  }

  let anyOk = false
  const partial: Partial<OfficialLiveStats> = {}
  const promises: Promise<void>[] = []

  if (targetUid > 0) {
    promises.push(
      (async () => {
        try {
          const r = await tauriFetch(
            `https://api.live.bilibili.com/xlive/general-interface/v1/rank/getOnlineGoldRank?ruid=${targetUid}&roomId=${roomId}&page=1&pageSize=1`,
            { method: 'GET', headers: liveHeaders },
          )
          const json = (await r.json()) as {
            code: number
            data?: { onlineNum?: number; onlineNumText?: string }
          }
          if (json.code === 0 && json.data) {
            anyOk = true
            if (typeof json.data.onlineNum === 'number') partial.onlineRank = json.data.onlineNum
            if (typeof json.data.onlineNumText === 'string') partial.onlineRankText = json.data.onlineNumText
          }
        } catch (e) {
          console.warn('[OfficialLiveStats] 客户端直连 getOnlineGoldRank 失败', e)
        }
      })(),
    )
  }

  promises.push(
    (async () => {
      let infoOk = false
      try {
        const signed = await signWbiQuery({ room_id: roomId })
        const r = await tauriFetch(
          `https://api.live.bilibili.com/xlive/web-room/v1/index/getInfoByRoom?${signed}`,
          { method: 'GET', headers: liveHeaders },
        )
        const json = (await r.json()) as {
          code: number
          data?: {
            like_info_v3?: { total_likes?: number }
            watched_show?: { num?: number; text_large?: string; text_small?: string }
            room_info?: { online?: number }
          }
        }
        if (json.code === 0 && json.data) {
          infoOk = true
          anyOk = true
          if (typeof json.data.like_info_v3?.total_likes === 'number') {
            partial.totalLikes = json.data.like_info_v3.total_likes
          }
          if (typeof json.data.watched_show?.num === 'number') {
            partial.watchedCount = json.data.watched_show.num
          }
          const watchedText = json.data.watched_show?.text_large ?? json.data.watched_show?.text_small
          if (typeof watchedText === 'string') {
            partial.watchedText = watchedText
          }
          if (typeof json.data.room_info?.online === 'number') {
            partial.popularity = json.data.room_info.online
          }
        } else if (json.code === -352) {
          cachedWbiKeys = null
        }
      } catch (e) {
        console.warn('[OfficialLiveStats] 客户端直连 getInfoByRoom 失败', e)
      }

      if (!infoOk) {
        try {
          const r = await tauriFetch(
            `https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${roomId}`,
            { method: 'GET', headers: liveHeaders },
          )
          const json = (await r.json()) as { code: number; data?: { online?: number } }
          if (json.code === 0 && typeof json.data?.online === 'number') {
            anyOk = true
            partial.popularity = json.data.online
          }
        } catch (e) {
          console.warn('[OfficialLiveStats] 客户端直连 get_info 失败', e)
        }
      }
    })(),
  )

  await Promise.allSettled(promises)
  if (anyOk) {
    updateOfficialStats(partial)
  }
  return anyOk
}

/**
 * 获取官方直播间实时统计数据
 * Tauri 桌面端直接在本机匿名调用 B 站接口（不经服务端）；网页端/OBS 受 CORS 限制走后端聚合接口
 */
export async function fetchOfficialLiveStats(roomId: number, uid?: number): Promise<OfficialLiveStats> {
  if (!roomId) {
    return {
      onlineRank: null,
      onlineRankText: null,
      popularity: null,
      totalLikes: null,
      watchedCount: null,
      watchedText: null,
      updatedAt: null,
      roomId: null,
      lastFetchOk: false,
    }
  }
  if (isFetching) {
    if (lastFetchedRoomId !== roomId) {
      return {
        onlineRank: null,
        onlineRankText: null,
        popularity: null,
        totalLikes: null,
        watchedCount: null,
        watchedText: null,
        updatedAt: null,
        roomId,
        lastFetchOk: false,
      }
    }
    return { ...officialLiveStats.value, lastFetchOk: false }
  }

  // 切换房间时先清空旧房间缓存，避免失败或部分缺字段时串入旧数据
  if (lastFetchedRoomId !== roomId) {
    resetOfficialStatsForRoom(roomId)
  }

  isFetching = true
  let ok = false

  try {
    if (isTauri()) {
      ok = await fetchOfficialLiveStatsLocally(roomId, uid)
      officialLiveStats.value.roomId = roomId
      officialLiveStats.value.lastFetchOk = ok
      return officialLiveStats.value
    }

    const res = await getApiBiliRoomStats({
      roomId,
      uid: uid || 0,
    })

    if (res.code === 200 && res.data) {
      ok = true
      updateOfficialStats({
        onlineRank: res.data.onlineRank ?? null,
        onlineRankText: res.data.onlineRankText ?? null,
        popularity: res.data.popularity ?? null,
        totalLikes: res.data.totalLikes ?? null,
        watchedCount: res.data.watchedCount ?? null,
        watchedText: res.data.watchedText ?? null,
      })
    }
  } catch (err) {
    console.warn('[OfficialLiveStats] 后端 room-stats 请求异常', err)
  } finally {
    officialLiveStats.value.roomId = roomId
    officialLiveStats.value.lastFetchOk = ok
    isFetching = false
  }

  return officialLiveStats.value
}
