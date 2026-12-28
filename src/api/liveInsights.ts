import { getApiBaseUrl } from '@/shared/config'
import { QueryGetAPI } from './query'
import type { EventDataTypes } from '@/api/generated/model'

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export interface LiveGuardHighlightItem {
  time: number
  uname: string
  guardLevel: number
  price: number
}

export interface LiveMajorGiftHighlightItem {
  time: number
  uname: string
  giftName: string
  price: number
  type: EventDataTypes
}

export interface LiveSessionInsightsResponse {
  liveId: string
  uniqueInteractors: number
  uniqueChatters: number
  uniquePayers: number
  payRate: number
  arppu: number
  maxOnline: number | null
  newAudienceCount: number | null
  returningAudienceCount: number | null
  guardHighlights: LiveGuardHighlightItem[]
  majorGiftHighlights: LiveMajorGiftHighlightItem[]
}

export type MysteryBoxPeriod = 'session' | 'day' | 'week' | 'month' | 'year'

export interface MysteryBoxPeriodGiftStat {
  name: string
  count: number
  totalValue: number
}

export interface MysteryBoxPeriodUserStat {
  key: string
  uname: string
  uface?: string | null
  opens: number
  totalCost: number
  totalValue: number
  netProfit: number
  lastPullAt?: number
}

export interface MysteryBoxPeriodSummaryResponse {
  periodStart: number
  periodEnd: number
  sessionCount: number
  totalOpens: number
  totalCost: number
  totalValue: number
  netProfit: number
  giftStats: MysteryBoxPeriodGiftStat[]
  userStats: MysteryBoxPeriodUserStat[]
}

export async function getLiveSessionInsights(liveId: string): Promise<LiveSessionInsightsResponse | null> {
  const res = await QueryGetAPI<LiveSessionInsightsResponse>(api('live/session-insights'), { liveId })
  return res.code === 200 && res.data ? res.data : null
}

export async function getMysteryBoxPeriodSummary(params: {
  period?: MysteryBoxPeriod
  liveId?: string
  start?: number
  end?: number
  boxKeywords?: string
  fallbackBoxPrice?: number
}): Promise<MysteryBoxPeriodSummaryResponse | null> {
  const query: Record<string, string | number> = {}
  if (params.period) query.period = params.period
  if (params.liveId) query.liveId = params.liveId
  if (params.start !== undefined) query.start = params.start
  if (params.end !== undefined) query.end = params.end
  if (params.boxKeywords) query.boxKeywords = params.boxKeywords
  if (params.fallbackBoxPrice !== undefined) query.fallbackBoxPrice = params.fallbackBoxPrice
  const res = await QueryGetAPI<MysteryBoxPeriodSummaryResponse>(api('live/mystery-box-summary'), query)
  return res.code === 200 && res.data ? res.data : null
}
