import type { APIRoot } from '@/api/client-types'
import { vtsuruMutator } from '@/api/orval-mutator'

export interface HistoryRecordItem {
  time: number
  count: number
}

export interface HistoryUpstatItem {
  time: number
  stats: {
    views: number
    likes: number
  }
}

export interface HistorySingleSeries {
  records: HistoryRecordItem[]
  updateAt: number
}

export interface HistoryUpstatSeries {
  records: HistoryUpstatItem[]
  updateAt: number
}

export interface DailySnapshotRecord {
  time: number
  likeNum?: number | null
  archiveCount?: number | null
  articleCount?: number | null
  guardTotal?: number | null
  governorCount?: number | null
  admiralCount?: number | null
  captainCount?: number | null
  guardJoinedCount?: number | null
  guardLeftCount?: number | null
  guardAvgAccompanyDays?: number | null
  guardExpiring7dCount?: number | null
  guardExpiring30dCount?: number | null
  fansClubCount?: number | null
  fansClubMedalStatus?: number | null
  elecMonthCount?: number | null
  elecTotalCount?: number | null
  videoViews?: number | null
  articleViews?: number | null
  videoLikes?: number | null
  videoCoins?: number | null
  videoFavs?: number | null
  videoReplies?: number | null
  videoDanmaku?: number | null
  videoShares?: number | null
  creatorIncrViews?: number | null
  creatorIncrLikes?: number | null
  creatorIncrCoins?: number | null
  creatorIncrFavs?: number | null
  creatorIncrReplies?: number | null
  creatorIncrShares?: number | null
  creatorIncrElec?: number | null
}

export interface HistoryLiveEvent {
  id: string
  startTime: number
  stopTime?: number | null
  title: string
  area: string
  durationMinutes: number
  danmakuCount: number
  totalIncome: number
}

export interface ReservationPoint {
  time: number
  total: number
}

export interface ReservationTrend {
  sid: number
  title: string
  planStart: number
  points: ReservationPoint[]
}

export interface HistoryAllResponse {
  fan: HistorySingleSeries
  guard: HistorySingleSeries
  upstat: HistoryUpstatSeries
  like: HistorySingleSeries
  dailySnapshots?: DailySnapshotRecord[]
  liveEvents?: HistoryLiveEvent[]
  reservations?: ReservationTrend[]
  dailySnapshotUpdateAt?: number
  creatorSyncAt?: number
}

export interface ClientPandectPointPayload {
  dateKey: number
  views?: number
  likes?: number
  coins?: number
  favs?: number
  replies?: number
  shares?: number
  elec?: number
}

export interface ClientHistorySyncPayload {
  biliUid?: number
  videoViews?: number
  articleViews?: number
  videoLikes?: number
  spaceLikeNum?: number
  videoCoins?: number
  videoFavs?: number
  videoReplies?: number
  videoDanmaku?: number
  videoShares?: number
  elecMonthCount?: number
  elecTotalCount?: number
  fansClubCount?: number
  fansClubMedalStatus?: number
  guardExpiring7dCount?: number
  guardExpiring30dCount?: number
  pandect?: ClientPandectPointPayload[]
}

export async function fetchHistoryAll() {
  return vtsuruMutator<APIRoot<HistoryAllResponse>>('/api/history/get-all', {
    method: 'GET',
  })
}

export async function postClientHistorySync(payload: ClientHistorySyncPayload) {
  return vtsuruMutator<APIRoot<number>>('/api/history/client-sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}
