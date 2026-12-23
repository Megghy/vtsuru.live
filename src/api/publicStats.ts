import { getApiBaseUrl } from '@/shared/config'

import { QueryGetAPI, unwrapOk } from './query'

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export interface PublicStatsDailyItem {
  date: string
  sessions: number
  durationMinutes: number
  danmakuCount: number
  income?: number | null
}

export interface PublicLiveStatsOverview {
  enabled: boolean
  incomeEnabled: boolean
  days: number
  totalSessions: number
  totalDurationMinutes: number
  totalDanmaku: number
  totalIncome?: number | null
  daily: PublicStatsDailyItem[]
}

export interface PublicGuardItem {
  uId: number
  name: string
  guardLevel: number
  accompanyDays: number
}

export interface PublicGuardListResult {
  enabled: boolean
  totalCount: number
  zongduCount: number
  tiduCount: number
  jianzhangCount: number
  items: PublicGuardItem[]
}

export type PublicRankingType = 'danmaku' | 'medal' | 'song_request'

export interface PublicRankingEntry {
  rank: number
  key: string
  name: string
  subLabel?: string | null
  value: number
  extraNumber?: number | null
}

export interface PublicRankingsResult {
  enabled: boolean
  type: PublicRankingType
  days: number
  items: PublicRankingEntry[]
}

export interface PublicRecentLiveItem {
  id: string
  title: string
  coverUrl?: string | null
  area?: string | null
  parentArea?: string | null
  startAt: number
  stopAt?: number | null
  durationMinutes: number
  isLive: boolean
}

export interface PublicChannelProfile {
  fansCount?: number | null
  likeCount?: number | null
  archiveCount?: number | null
  guardsCount?: number | null
  governorCount?: number | null
  admiralCount?: number | null
  captainCount?: number | null
  fansClubCount?: number | null
  recentLives: PublicRecentLiveItem[]
}

export async function fetchPublicChannelProfile(
  routeId: string | number,
  recentLivesLimit = 6,
  signal?: AbortSignal,
): Promise<PublicChannelProfile> {
  const resp = await QueryGetAPI<PublicChannelProfile>(
    api('public-stats/channel-profile'),
    { id: String(routeId), recentLivesLimit },
    undefined,
    signal ? { signal } : undefined,
  )
  return unwrapOk(resp, '无法获取频道公开概况')
}

export async function fetchPublicLiveStatsOverview(
  routeId: string | number,
  days = 30,
  signal?: AbortSignal,
): Promise<PublicLiveStatsOverview> {
  const resp = await QueryGetAPI<PublicLiveStatsOverview>(
    api('public-stats/overview'),
    { id: String(routeId), days },
    undefined,
    signal ? { signal } : undefined,
  )
  return unwrapOk(resp, '无法获取直播统计概览')
}

export async function fetchPublicGuardList(
  routeId: string | number,
  limit = 50,
  signal?: AbortSignal,
): Promise<PublicGuardListResult> {
  const resp = await QueryGetAPI<PublicGuardListResult>(
    api('public-stats/guards'),
    { id: String(routeId), limit },
    undefined,
    signal ? { signal } : undefined,
  )
  return unwrapOk(resp, '无法获取在舰名单')
}

export async function fetchPublicRankings(
  routeId: string | number,
  type: PublicRankingType,
  options?: { days?: number; limit?: number; signal?: AbortSignal },
): Promise<PublicRankingsResult> {
  const resp = await QueryGetAPI<PublicRankingsResult>(
    api('public-stats/rankings'),
    {
      id: String(routeId),
      type,
      days: options?.days ?? 30,
      limit: options?.limit ?? 20,
    },
    undefined,
    options?.signal ? { signal: options.signal } : undefined,
  )
  return unwrapOk(resp, '无法获取公开榜单')
}
