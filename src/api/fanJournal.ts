import { getCurrentAPIUrl } from '@/shared/config'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import type { EventDataTypes } from '@/api/generated/model'
import { QueryGetAPI } from './query'

function fanApi(path: string) {
  return new URL(`/api/fan-profile/${path}`, getCurrentAPIUrl()).toString()
}

function fanCardApi(path: string) {
  return new URL(`/api/fan-card/${path}`, getCurrentAPIUrl()).toString()
}

export interface FanJournalQuoteItem {
  time: number
  message: string
  liveTitle?: string | null
}

export interface FanJournalCalendarDay {
  date: string
  visited: boolean
  gifted: boolean
  guarded: boolean
  danmakuCount: number
  giftPrice: number
}

export interface FanJournalGiftItem {
  time: number
  giftName: string
  num: number
  price: number
  eventType: EventDataTypes
  iconUrl?: string | null
}

export interface FanJournalGiftSummary {
  giftName: string
  count: number
  totalPrice: number
  iconUrl?: string | null
}

export interface FanJournalGuardItem {
  time: number
  guardLevel: number
  guardName: string
  num: number
  price: number
}

export interface FanReviewJournalResponse {
  streamerId: number
  streamerName: string
  streamerAvatar?: string | null
  canonicalOUId: string
  uId?: number | null
  displayName: string
  latestKnownName: string
  avatar?: string | null
  guardLevel: number
  isActiveGuard: boolean
  periodStart: number
  periodEnd: number
  firstSeenAt?: number | null
  periodVisitDays: number
  totalVisitDays: number
  periodDanmakuCount: number
  totalDanmakuCount: number
  periodGiftCount: number
  periodGiftKindCount: number
  periodTotalPrice: number
  totalPrice: number
  firstDanmaku?: FanJournalQuoteItem | null
  calendarDays: FanJournalCalendarDay[]
  majorGifts: FanJournalGiftItem[]
  smallGiftWall: FanJournalGiftSummary[]
  sampleDanmakus: FanJournalQuoteItem[]
  guardRecords: FanJournalGuardItem[]
  aiSharedMemes: string[]
  memoryHighlights: string[]
}

export async function getFanReviewJournal(params: {
  ouid?: string
  uid?: number
  start?: number
  end?: number
  includeGuard?: boolean
  includeSc?: boolean
  minMajorGiftYuan?: number
}): Promise<FanReviewJournalResponse | null> {
  const query: Record<string, string | number | boolean> = {}
  if (params.ouid) query.ouid = params.ouid
  if (params.uid) query.uid = params.uid
  if (params.start !== undefined) query.start = params.start
  if (params.end !== undefined) query.end = params.end
  if (params.includeGuard !== undefined) query.includeGuard = params.includeGuard
  if (params.includeSc !== undefined) query.includeSc = params.includeSc
  if (params.minMajorGiftYuan !== undefined) query.minMajorGiftYuan = params.minMajorGiftYuan
  const res = await QueryGetAPI<FanReviewJournalResponse>(fanApi('review-journal'), query)
  return res.code === 200 && res.data ? res.data : null
}

export async function getViewerReviewJournal(params: {
  streamerId: number
  start?: number
  end?: number
  includeGuard?: boolean
  includeSc?: boolean
  minMajorGiftYuan?: number
}): Promise<FanReviewJournalResponse | null> {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  const query: Record<string, string | number | boolean> = {
    streamerId: params.streamerId,
  }
  if (params.start !== undefined) query.start = params.start
  if (params.end !== undefined) query.end = params.end
  if (params.includeGuard !== undefined) query.includeGuard = params.includeGuard
  if (params.includeSc !== undefined) query.includeSc = params.includeSc
  if (params.minMajorGiftYuan !== undefined) query.minMajorGiftYuan = params.minMajorGiftYuan
  const res = await QueryGetAPI<FanReviewJournalResponse>(fanCardApi('viewer/review-journal'), query, headers)
  return res.code === 200 && res.data ? res.data : null
}
