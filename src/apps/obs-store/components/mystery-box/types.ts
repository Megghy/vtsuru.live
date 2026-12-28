import type { ObsWidgetTheme } from '@/apps/obs-store/components/shared/theme'

export type MysteryBoxViewMode = 'full' | 'compact'
export type MysteryBoxPeriod = 'session' | 'day' | 'week' | 'month' | 'year'

export interface MysteryBoxGiftStat {
  name: string
  count: number
  totalValue: number
}

export interface MysteryBoxUserStat {
  key: string
  uname: string
  uface?: string
  opens: number
  totalCost: number
  totalValue: number
  netProfit: number
  lastPullAt?: number
}

export interface MysteryBoxLastPull {
  id: string
  uname: string
  boxName: string
  giftName: string
  num: number
  cost: number
  value: number
  profit: number
  timestamp: number
}

export interface MysteryBoxQueryResult {
  id: string
  uname: string
  uface?: string
  opens: number
  totalCost: number
  totalValue: number
  netProfit: number
  rank: number
  totalUsers: number
}

export interface MysteryBoxState {
  title: string
  theme: ObsWidgetTheme
  lightBackdrop?: boolean
  accentColor: string
  fontFamily: string
  viewMode: MysteryBoxViewMode
  /** 逗号分隔的盲盒名关键词，留空则追踪所有携带 mystery_box_name 的盲盒礼物 */
  boxKeywords: string
  /** 当礼物未携带 mystery_box_price 时的单盒成本回退值（元） */
  fallbackBoxPrice: number
  /** 弹幕自助查询关键词（逗号分隔） */
  queryKeywords?: string
  /** 高价大爆庆祝阈值（开出价值 >= 此值且盈利时高亮） */
  highValueThresholdYuan?: number
  /** 定时轮播播报欧皇/非酋间隔（秒，0 表示关闭） */
  autoRotateRankSec?: number
  /** 当前统计周期标识 */
  activePeriod?: MysteryBoxPeriod
  showRankings: boolean
  showGiftStats: boolean
  totalOpens: number
  totalCost: number
  totalValue: number
  giftStats: MysteryBoxGiftStat[]
  userStats: MysteryBoxUserStat[]
  lastPull: MysteryBoxLastPull | null
}

export type MysteryBoxAction =
  | { type: 'PULL_FLASH'; pull: MysteryBoxLastPull }
  | { type: 'QUERY_USER_RESULT'; result: MysteryBoxQueryResult }
  | { type: 'BROADCAST_RANK'; title: string; subtitle: string }
  | { type: 'RESET' }

export const DEFAULT_MYSTERY_BOX_STATE: MysteryBoxState = {
  title: '盲盒盈亏统计',
  theme: 'card',
  lightBackdrop: false,
  accentColor: '#f59e0b',
  fontFamily: '',
  viewMode: 'full',
  boxKeywords: '',
  fallbackBoxPrice: 15,
  queryKeywords: '查盲盒,欧非,我的盲盒',
  highValueThresholdYuan: 50,
  autoRotateRankSec: 0,
  activePeriod: 'session',
  showRankings: true,
  showGiftStats: true,
  totalOpens: 0,
  totalCost: 0,
  totalValue: 0,
  giftStats: [],
  userStats: [],
  lastPull: null,
}

export function roundYuan(value: number): number {
  return Math.round(value * 100) / 100
}

export function formatYuan(value: number, signed = false): string {
  const rounded = roundYuan(value)
  const abs = Math.abs(rounded)
  const text = Number.isInteger(abs) ? String(abs) : abs.toFixed(2).replace(/\.?0+$/, '')
  if (signed) {
    if (rounded > 0) return `+¥${text}`
    if (rounded < 0) return `-¥${text}`
    return '¥0'
  }
  return rounded < 0 ? `-¥${text}` : `¥${text}`
}

export const MAX_MYSTERY_BOX_USER_STATS = 200
export const MAX_MYSTERY_BOX_GIFT_STATS = 24
export const MAX_MYSTERY_BOX_STATS_BYTES = 40 * 1024
const KEEP_AVATAR_TOP_COUNT = 12
const textEncoder = new TextEncoder()

function getSerializedBytes(value: unknown): number {
  return textEncoder.encode(JSON.stringify(value)).length
}

function stripUserAvatar(user: MysteryBoxUserStat): MysteryBoxUserStat {
  const { uface: _uface, ...rest } = user
  return rest
}

export function trimMysteryBoxStats(
  giftStats: MysteryBoxGiftStat[],
  userStats: MysteryBoxUserStat[],
  maxBytes = MAX_MYSTERY_BOX_STATS_BYTES,
): { giftStats: MysteryBoxGiftStat[]; userStats: MysteryBoxUserStat[] } {
  const sortedGifts = giftStats
    .toSorted((a, b) => b.totalValue - a.totalValue || b.count - a.count)
    .slice(0, MAX_MYSTERY_BOX_GIFT_STATS)
    .map((g) => ({ ...g }))

  const clonedUsers = userStats.map((u) => ({ ...u }))
  const byLucky = clonedUsers.toSorted((a, b) => b.netProfit - a.netProfit || b.totalValue - a.totalValue)
  const byUnlucky = clonedUsers.toSorted((a, b) => a.netProfit - b.netProfit || b.totalCost - a.totalCost)

  // 优先保留欧皇/非酋前排（先各 6 名共最多 12 名作为头像优先组），再保留其余极值与活跃投入玩家
  const keep = new Map<string, MysteryBoxUserStat>()
  for (const u of byLucky.slice(0, 6)) keep.set(u.key, u)
  for (const u of byUnlucky.slice(0, 6)) keep.set(u.key, u)
  for (const u of byLucky.slice(6, 30)) keep.set(u.key, u)
  for (const u of byUnlucky.slice(6, 30)) keep.set(u.key, u)

  const remaining = clonedUsers.filter((u) => !keep.has(u.key))
  if (remaining.length > 0) {
    const byCost = remaining.toSorted((a, b) => b.totalCost - a.totalCost)
    const byRecent = remaining.toSorted((a, b) => (b.lastPullAt ?? 0) - (a.lastPullAt ?? 0))
    const costRank = new Map<string, number>()
    const recentRank = new Map<string, number>()
    byCost.forEach((u, idx) => costRank.set(u.key, idx))
    byRecent.forEach((u, idx) => recentRank.set(u.key, idx))

    remaining.sort(
      (a, b) =>
        (costRank.get(a.key) ?? 0) +
          (recentRank.get(a.key) ?? 0) -
          ((costRank.get(b.key) ?? 0) + (recentRank.get(b.key) ?? 0)) ||
        b.totalCost - a.totalCost ||
        (b.lastPullAt ?? 0) - (a.lastPullAt ?? 0),
    )

    const room = Math.max(0, MAX_MYSTERY_BOX_USER_STATS - keep.size)
    for (const u of remaining.slice(0, room)) {
      keep.set(u.key, u)
    }
  }

  let result: { giftStats: MysteryBoxGiftStat[]; userStats: MysteryBoxUserStat[] } = {
    giftStats: sortedGifts,
    userStats: [...keep.values()].slice(0, MAX_MYSTERY_BOX_USER_STATS),
  }

  if (getSerializedBytes(result) > maxBytes) {
    result = {
      giftStats: result.giftStats,
      userStats: result.userStats.map((u, idx) => (idx < KEEP_AVATAR_TOP_COUNT ? u : stripUserAvatar(u))),
    }
  }

  if (getSerializedBytes(result) > maxBytes) {
    result = {
      giftStats: result.giftStats,
      userStats: result.userStats.map(stripUserAvatar),
    }
  }

  while (result.userStats.length > 0 && getSerializedBytes(result) > maxBytes) {
    result.userStats.pop()
  }

  while (result.giftStats.length > 0 && getSerializedBytes(result) > maxBytes) {
    result.giftStats.pop()
  }

  return result
}

export function applyMysteryBoxPull(
  prev: MysteryBoxState,
  input: {
    userKey: string
    uname: string
    uface?: string
    boxName: string
    giftName: string
    num: number
    cost: number
    value: number
    timestamp?: number
  },
): { patch: Partial<MysteryBoxState>; pull: MysteryBoxLastPull } {
  const num = Math.max(1, Math.trunc(input.num))
  const cost = Math.max(0, roundYuan(input.cost))
  const value = Math.max(0, roundYuan(input.value))
  const profit = roundYuan(value - cost)
  const timestamp = input.timestamp ?? Date.now()

  const pull: MysteryBoxLastPull = {
    id: `${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
    uname: input.uname.trim() || '神秘观众',
    boxName: input.boxName.trim() || '盲盒',
    giftName: input.giftName.trim() || '未知礼物',
    num,
    cost,
    value,
    profit,
    timestamp,
  }

  const nextGiftStats = prev.giftStats.map((g) => ({ ...g }))
  const existingGift = nextGiftStats.find((g) => g.name === pull.giftName)
  if (existingGift) {
    existingGift.count += num
    existingGift.totalValue = roundYuan(existingGift.totalValue + value)
  } else {
    nextGiftStats.push({
      name: pull.giftName,
      count: num,
      totalValue: value,
    })
  }
  const nextUserStats = prev.userStats.map((u) => ({ ...u }))
  const userKey = input.userKey || pull.uname
  const existingUser = nextUserStats.find((u) => u.key === userKey)
  if (existingUser) {
    existingUser.uname = pull.uname
    if (input.uface) existingUser.uface = input.uface
    existingUser.opens += num
    existingUser.totalCost = roundYuan(existingUser.totalCost + cost)
    existingUser.totalValue = roundYuan(existingUser.totalValue + value)
    existingUser.netProfit = roundYuan(existingUser.totalValue - existingUser.totalCost)
    existingUser.lastPullAt = timestamp
  } else {
    nextUserStats.push({
      key: userKey,
      uname: pull.uname,
      uface: input.uface,
      opens: num,
      totalCost: cost,
      totalValue: value,
      netProfit: profit,
      lastPullAt: timestamp,
    })
  }

  const trimmed = trimMysteryBoxStats(nextGiftStats, nextUserStats)

  return {
    pull,
    patch: {
      totalOpens: prev.totalOpens + num,
      totalCost: roundYuan(prev.totalCost + cost),
      totalValue: roundYuan(prev.totalValue + value),
      giftStats: trimmed.giftStats,
      userStats: trimmed.userStats,
      lastPull: pull,
    },
  }
}
