import { info, warn } from '@tauri-apps/plugin-log'

import { isLoggedIn, useAccount } from '@/api/account'
import {
  postClientHistorySync,
  type ClientHistorySyncPayload,
  type ClientPandectPointPayload,
} from '@/api/history'
import { biliGetJson, getMainBiliAuth, type BiliAuthCredential } from '@/apps/client/api/bili-auth-http'
import { fetchAnchorGuardExpireList } from '@/apps/client/api/bili-guard-fans'
import { isTauri } from '@/shared/config'

const STORAGE_LAST_SYNC_PREFIX = 'vtsuru:client:history-sync:last-at'
const STORAGE_LAST_PANDECT_PREFIX = 'vtsuru:client:history-sync:last-pandect-at'
const MIN_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000
const MIN_PANDECT_INTERVAL_MS = 24 * 60 * 60 * 1000
const CHECK_LOOP_INTERVAL_MS = 4 * 60 * 60 * 1000
const INITIAL_DELAY_MS = 25 * 1000
const MAX_GUARD_EXPIRE_PAGES = 10

interface MemberIndexStatData {
  total_click?: number
  total_like?: number
  total_coin?: number
  total_fav?: number
  total_reply?: number
  total_dm?: number
  total_share?: number
}

interface UpstatResponseData {
  archive?: { view?: number }
  article?: { view?: number }
  likes?: number
}

interface ElecMonthResponseData {
  count?: number
  total_count?: number
  total?: number
}

interface FansClubResponseData {
  num?: number
  medal_status?: number
}

interface PandectItem {
  date_key?: number
  total_inc?: number
}

const PANDECT_TYPE_FIELDS: Array<{ type: number; field: keyof Omit<ClientPandectPointPayload, 'dateKey'> }> = [
  { type: 1, field: 'views' },
  { type: 3, field: 'replies' },
  { type: 4, field: 'shares' },
  { type: 5, field: 'coins' },
  { type: 6, field: 'favs' },
  { type: 7, field: 'elec' },
  { type: 8, field: 'likes' },
]

let schedulerTimer: number | null = null
let initialTimer: number | null = null
const runningByUid = new Map<number, Promise<boolean>>()

function syncKey(biliId: number) {
  return `${STORAGE_LAST_SYNC_PREFIX}:${biliId}`
}

function pandectKey(biliId: number) {
  return `${STORAGE_LAST_PANDECT_PREFIX}:${biliId}`
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function readTimestamp(key: string): number {
  try {
    const raw = localStorage.getItem(key)
    const num = Number(raw)
    return Number.isFinite(num) && num > 0 ? num : 0
  } catch {
    return 0
  }
}

function writeTimestamp(key: string, ts: number) {
  try {
    localStorage.setItem(key, String(ts))
  } catch {
    // 忽略存储配额或隐私模式异常
  }
}

export function mergePandectSeries(
  seriesByField: Partial<Record<keyof Omit<ClientPandectPointPayload, 'dateKey'>, PandectItem[]>>,
): ClientPandectPointPayload[] {
  const byDate = new Map<number, ClientPandectPointPayload>()
  for (const { field } of PANDECT_TYPE_FIELDS) {
    const list = seriesByField[field]
    if (!Array.isArray(list)) continue
    for (const item of list) {
      const dateKey = Number(item.date_key)
      const val = Number(item.total_inc)
      if (!Number.isFinite(dateKey) || dateKey <= 0 || !Number.isFinite(val) || val < 0) continue
      const existing = byDate.get(dateKey) ?? { dateKey }
      existing[field] = Math.trunc(val)
      byDate.set(dateKey, existing)
    }
  }
  return Array.from(byDate.values()).toSorted((a, b) => a.dateKey - b.dateKey)
}

export function countGuardExpiring(items: Array<{ daysLeft: number | null }>): {
  expiring7d: number
  expiring30d: number
} {
  let expiring7d = 0
  let expiring30d = 0
  for (const item of items) {
    if (item.daysLeft == null || item.daysLeft < 0) continue
    if (item.daysLeft <= 7) expiring7d++
    if (item.daysLeft <= 30) expiring30d++
  }
  return { expiring7d, expiring30d }
}

async function fetchGuardExpireCounts(roomId: number): Promise<{ expiring7d: number; expiring30d: number } | null> {
  if (!roomId) return null
  const allItems: Array<{ daysLeft: number | null }> = []
  let page = 1
  while (page <= MAX_GUARD_EXPIRE_PAGES) {
    const res = await fetchAnchorGuardExpireList(roomId, page, 30)
    // 超出单次安全分页上限时跳过，避免对超大舰队发大量请求
    if (page === 1 && res.total > MAX_GUARD_EXPIRE_PAGES * 30) {
      return null
    }
    allItems.push(...res.items)
    if (!res.hasMore) break
    page++
    await sleep(350)
  }
  if (allItems.length > 0 && allItems.every((item) => item.daysLeft == null)) {
    return null
  }
  return countGuardExpiring(allItems)
}

async function collectHistorySyncPayload(
  auth: BiliAuthCredential,
  roomId: number,
  includePandect: boolean,
): Promise<ClientHistorySyncPayload> {
  const payload: ClientHistorySyncPayload = { biliUid: auth.uid }

  try {
    const stat = await biliGetJson<MemberIndexStatData>('https://member.bilibili.com/x/web/index/stat', {
      auth,
      referer: 'https://member.bilibili.com/platform/home',
    })
    if (typeof stat?.total_click === 'number') payload.videoViews = stat.total_click
    if (typeof stat?.total_like === 'number') payload.videoLikes = stat.total_like
    if (typeof stat?.total_coin === 'number') payload.videoCoins = stat.total_coin
    if (typeof stat?.total_fav === 'number') payload.videoFavs = stat.total_fav
    if (typeof stat?.total_reply === 'number') payload.videoReplies = stat.total_reply
    if (typeof stat?.total_dm === 'number') payload.videoDanmaku = stat.total_dm
    if (typeof stat?.total_share === 'number') payload.videoShares = stat.total_share
  } catch (err) {
    warn(`[HistorySync] 拉取创作中心概览失败: ${err}`)
  }

  await sleep(350)

  try {
    const upstat = await biliGetJson<UpstatResponseData>('https://api.bilibili.com/x/space/upstat', {
      auth,
      query: { mid: auth.uid },
      referer: `https://space.bilibili.com/${auth.uid}`,
    })
    if (typeof upstat?.archive?.view === 'number' && payload.videoViews == null) {
      payload.videoViews = upstat.archive.view
    }
    if (typeof upstat?.article?.view === 'number') {
      payload.articleViews = upstat.article.view
    }
    if (typeof upstat?.likes === 'number') {
      payload.spaceLikeNum = upstat.likes
    }
  } catch (err) {
    warn(`[HistorySync] 拉取 upstat 失败: ${err}`)
  }

  await sleep(350)

  try {
    const club = await biliGetJson<FansClubResponseData>(
      'https://api.live.bilibili.com/xlive/general-interface/v1/rank/getFansMembersRank',
      {
        auth,
        query: { ruid: auth.uid, page: 1, page_size: 1 },
        referer: 'https://live.bilibili.com/',
      },
    )
    if (typeof club?.num === 'number') {
      payload.fansClubCount = club.num
      payload.fansClubMedalStatus = typeof club.medal_status === 'number' ? club.medal_status : club.num > 0 ? 1 : 0
    }
  } catch (err) {
    warn(`[HistorySync] 拉取粉丝团总数失败: ${err}`)
  }

  await sleep(350)

  try {
    const elec = await biliGetJson<ElecMonthResponseData>('https://api.bilibili.com/x/ugcpay-rank/elec/month/up', {
      auth,
      query: { up_mid: auth.uid },
      referer: `https://space.bilibili.com/${auth.uid}`,
    })
    if (typeof elec?.count === 'number') payload.elecMonthCount = elec.count
    const total = elec?.total_count ?? elec?.total
    if (typeof total === 'number') payload.elecTotalCount = total
  } catch {
    // 未开通充电(88214)等情况静默忽略
  }

  if (roomId > 0) {
    await sleep(350)
    try {
      const expiring = await fetchGuardExpireCounts(roomId)
      if (expiring) {
        payload.guardExpiring7dCount = expiring.expiring7d
        payload.guardExpiring30dCount = expiring.expiring30d
      }
    } catch (err) {
      warn(`[HistorySync] 拉取大航海到期统计失败: ${err}`)
    }
  }

  if (includePandect) {
    const seriesByField: Partial<Record<keyof Omit<ClientPandectPointPayload, 'dateKey'>, PandectItem[]>> = {}
    for (const { type, field } of PANDECT_TYPE_FIELDS) {
      await sleep(300)
      try {
        const list = await biliGetJson<PandectItem[]>('https://member.bilibili.com/x/web/data/pandect', {
          auth,
          query: { type },
          referer: 'https://member.bilibili.com/platform/data-up/index',
        })
        if (Array.isArray(list)) {
          seriesByField[field] = list
        }
      } catch {
        // 单个维度失败不影响其它维度
      }
    }
    const merged = mergePandectSeries(seriesByField)
    if (merged.length > 0) {
      payload.pandect = merged
    }
  }

  return payload
}

export async function runHistoryDailySync(force = false): Promise<boolean> {
  if (!isTauri() || !isLoggedIn.value) return false
  const account = useAccount().value
  if (!account?.isBiliVerified || !account.biliId) return false

  const targetBiliId = account.biliId
  const now = Date.now()
  if (!force && now - readTimestamp(syncKey(targetBiliId)) < MIN_SYNC_INTERVAL_MS) {
    return false
  }
  const existingTask = runningByUid.get(targetBiliId)
  if (existingTask) return existingTask

  const task = (async () => {
    try {
      const auth = await getMainBiliAuth()
      if (!auth.uid || auth.uid !== targetBiliId) {
        return false
      }
      const includePandect = force || now - readTimestamp(pandectKey(targetBiliId)) >= MIN_PANDECT_INTERVAL_MS
      const payload = await collectHistorySyncPayload(auth, account.biliRoomId ?? 0, includePandect)

      const hasAnyMetric =
        payload.videoViews != null ||
        payload.videoLikes != null ||
        payload.spaceLikeNum != null ||
        payload.fansClubCount != null ||
        payload.elecMonthCount != null ||
        payload.guardExpiring7dCount != null ||
        (payload.pandect?.length ?? 0) > 0
      if (!hasAnyMetric) return false

      // 异步抓取耗时长，提交前再次确认登录态与当前绑定主播未发生切换
      const latestAccount = useAccount().value
      if (!isLoggedIn.value || !latestAccount?.isBiliVerified || latestAccount.biliId !== targetBiliId) {
        return false
      }

      const resp = await postClientHistorySync(payload)
      if (resp.code === 200) {
        const doneAt = Date.now()
        writeTimestamp(syncKey(targetBiliId), doneAt)
        if (includePandect && (payload.pandect?.length ?? 0) > 0) {
          writeTimestamp(pandectKey(targetBiliId), doneAt)
        }
        info(`[HistorySync] 创作与账号快照同步完成，更新 ${resp.data ?? 0} 天`)
        return true
      }
      warn(`[HistorySync] 上报失败: ${resp.message}`)
      return false
    } catch (err) {
      warn(`[HistorySync] 同步跳过或失败: ${err}`)
      return false
    } finally {
      runningByUid.delete(targetBiliId)
    }
  })()

  runningByUid.set(targetBiliId, task)
  return task
}

export function startHistoryDailySyncScheduler() {
  if (!isTauri()) return
  stopHistoryDailySyncScheduler()
  initialTimer = window.setTimeout(() => {
    void runHistoryDailySync(false)
  }, INITIAL_DELAY_MS)
  schedulerTimer = window.setInterval(() => {
    void runHistoryDailySync(false)
  }, CHECK_LOOP_INTERVAL_MS)
}

export function stopHistoryDailySyncScheduler() {
  if (initialTimer !== null) {
    clearTimeout(initialTimer)
    initialTimer = null
  }
  if (schedulerTimer !== null) {
    clearInterval(schedulerTimer)
    schedulerTimer = null
  }
}
