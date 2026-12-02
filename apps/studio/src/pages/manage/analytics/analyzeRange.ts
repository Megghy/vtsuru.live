import type {
  AnalyzeAreaStat,
  AnalyzeOfflineEvent,
  AnalyzeSessionItem,
} from '@vtsuru/api/generated'

export interface AnalyzeDayPoint {
  timestamp: number
  income: number
  giftIncome: number
  scIncome: number
  guardIncome: number
  offlineIncome: number
  offlineGuardIncome: number
  offlineScIncome: number
  grandTotalIncome: number
  totalIncomeWithGuard: number
  interactionCount: number
  danmakuCount: number
  payingUsers: number
  interactionUsers: number
  liveMinutes: number
  likeCount: number
  sessionCount: number
}

export interface ChartDayPoint extends AnalyzeDayPoint {
  date: string
}

export interface AnalyzeRangeSummary {
  totalIncome: number
  giftIncome: number
  scIncome: number
  guardIncome: number
  offlineIncome: number
  offlineGuardIncome: number
  offlineScIncome: number
  grandTotalIncome: number
  totalIncomeWithGuard: number
  totalInteractions: number
  totalDanmakuCount: number
  totalLikeCount: number
  totalLiveMinutes: number
  activeLiveDays: number
  totalSessions: number
  interactionUsers: number
  payingUsers: number
  dailyAvgIncome: number
  dailyAvgDanmaku: number
  dailyAvgInteractions: number
  payingRate: number
  avgDanmakuPerUser: number
  hourlyIncome: number
  avgLiveMinutesPerSession: number
  avgIncomePerPayingUser: number
}

export interface UnifiedSummary extends AnalyzeRangeSummary {
  titlePrefix: string
  incomeTrend?: number
  interactionTrend?: number
  danmakuTrend?: number
  offlineGuardCount?: number
}

export interface AnalyzeDayOfWeekStat {
  dayOfWeek: number
  dayName: string
  liveDaysCount: number
  totalIncome: number
  totalDanmaku: number
  totalMinutes: number
  avgIncome: number
  avgDanmaku: number
  avgMinutes: number
}

interface AnalyzeMilestoneEntry {
  dateStr: string
  timestamp: number
  value: number
}

export interface AnalyzeMilestones {
  maxIncomeDay: AnalyzeMilestoneEntry | null
  maxDanmakuDay: AnalyzeMilestoneEntry | null
  maxDurationDay: AnalyzeMilestoneEntry | null
  maxInteractionDay: AnalyzeMilestoneEntry | null
  maxPayingRateDay: AnalyzeMilestoneEntry | null
}

const DAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function normalizeMs(rawTs: number): number {
  return rawTs < 10_000_000_000 && rawTs > 100_000_000 ? rawTs * 1_000 : rawTs
}

export function filterChartDataByRange(
  points: ChartDayPoint[],
  startMs: number,
  endMs: number,
): ChartDayPoint[] {
  const start = Math.min(startMs, endMs)
  const end = Math.max(startMs, endMs)
  return points.filter((p) => {
    const ts = normalizeMs(p.timestamp)
    return ts >= start && ts <= end
  })
}

export function filterSessionsByRange(
  sessions: AnalyzeSessionItem[],
  startMs: number,
  endMs: number,
): AnalyzeSessionItem[] {
  const start = Math.min(startMs, endMs)
  const end = Math.max(startMs, endMs)
  return sessions.filter((s) => {
    const ts = normalizeMs(s.startTime)
    return ts >= start && ts <= end
  })
}

export function filterOfflineEventsByRange(
  events: AnalyzeOfflineEvent[],
  startMs: number,
  endMs: number,
): AnalyzeOfflineEvent[] {
  const start = Math.min(startMs, endMs)
  const end = Math.max(startMs, endMs)
  return events.filter((e) => {
    const ts = normalizeMs(e.time)
    return ts >= start && ts <= end
  })
}

export function computeRangeSummary(points: AnalyzeDayPoint[]): AnalyzeRangeSummary {
  const totalIncome = points.reduce((s, p) => s + (p.income || 0), 0)
  const giftIncome = points.reduce((s, p) => s + (p.giftIncome ?? p.income ?? 0), 0)
  const scIncome = points.reduce((s, p) => s + (p.scIncome ?? 0), 0)
  const guardIncome = points.reduce((s, p) => s + (p.guardIncome ?? 0), 0)
  const offlineIncome = points.reduce((s, p) => s + (p.offlineIncome || 0), 0)
  const offlineGuardIncome = points.reduce((s, p) => s + (p.offlineGuardIncome || 0), 0)
  const offlineScIncome = points.reduce((s, p) => s + (p.offlineScIncome || 0), 0)
  const grandTotalIncome = points.reduce(
    (s, p) => s + (p.grandTotalIncome ?? (p.income || 0) + (p.offlineIncome || 0)),
    0,
  )
  const totalIncomeWithGuard = points.reduce(
    (s, p) => s + (p.totalIncomeWithGuard ?? (p.income || 0) + (p.guardIncome || 0)),
    0,
  )
  const totalInteractions = points.reduce((s, p) => s + (p.interactionCount || 0), 0)
  const totalDanmakuCount = points.reduce((s, p) => s + (p.danmakuCount || 0), 0)
  const totalLikeCount = points.reduce((s, p) => s + (p.likeCount || 0), 0)
  const totalLiveMinutes = points.reduce((s, p) => s + (p.liveMinutes || 0), 0)
  const interactionUsers = points.reduce((s, p) => s + (p.interactionUsers || 0), 0)
  const payingUsers = points.reduce((s, p) => s + (p.payingUsers || 0), 0)
  const activeLiveDays = points.filter((p) => (p.liveMinutes || 0) > 0).length
  const totalSessions = points.reduce(
    (s, p) => s + (p.sessionCount || ((p.liveMinutes || 0) > 0 ? 1 : 0)),
    0,
  )

  const safeActiveDays = activeLiveDays > 0 ? activeLiveDays : points.length > 0 ? points.length : 1
  const liveHours = totalLiveMinutes / 60
  const safeSessionCount = totalSessions > 0 ? totalSessions : safeActiveDays

  return {
    totalIncome,
    giftIncome,
    scIncome,
    guardIncome,
    offlineIncome,
    offlineGuardIncome,
    offlineScIncome,
    grandTotalIncome,
    totalIncomeWithGuard,
    totalInteractions,
    totalDanmakuCount,
    totalLikeCount,
    totalLiveMinutes,
    activeLiveDays,
    totalSessions,
    interactionUsers,
    payingUsers,
    dailyAvgIncome: totalIncome / safeActiveDays,
    dailyAvgDanmaku: totalDanmakuCount / safeActiveDays,
    dailyAvgInteractions: totalInteractions / safeActiveDays,
    payingRate: interactionUsers > 0 ? (payingUsers / interactionUsers) * 100 : 0,
    avgDanmakuPerUser: interactionUsers > 0 ? totalDanmakuCount / interactionUsers : 0,
    hourlyIncome: liveHours > 0 ? totalIncome / liveHours : 0,
    avgLiveMinutesPerSession: totalLiveMinutes / safeSessionCount,
    avgIncomePerPayingUser: payingUsers > 0 ? totalIncome / payingUsers : 0,
  }
}

export function computeDayOfWeekStats(points: AnalyzeDayPoint[]): AnalyzeDayOfWeekStat[] {
  const buckets = Array.from({ length: 7 }, () => ({
    liveDays: 0,
    totalIncome: 0,
    totalDanmaku: 0,
    totalMinutes: 0,
  }))

  for (const p of points) {
    if (!p.timestamp) continue
    const day = new Date(p.timestamp).getDay()
    const bucket = buckets[day]
    if (!bucket) continue
    const isLive = (p.liveMinutes || 0) > 0 || (p.income || 0) > 0 || (p.danmakuCount || 0) > 0
    if (isLive) bucket.liveDays += 1
    bucket.totalIncome += p.income || 0
    bucket.totalDanmaku += p.danmakuCount || 0
    bucket.totalMinutes += p.liveMinutes || 0
  }

  const orderedDays = [1, 2, 3, 4, 5, 6, 0]
  return orderedDays.map((d) => {
    const b = buckets[d]!
    const active = b.liveDays > 0 ? b.liveDays : 1
    return {
      dayOfWeek: d,
      dayName: DAY_NAMES[d] ?? '',
      liveDaysCount: b.liveDays,
      totalIncome: b.totalIncome,
      totalDanmaku: b.totalDanmaku,
      totalMinutes: b.totalMinutes,
      avgIncome: b.liveDays > 0 ? b.totalIncome / active : 0,
      avgDanmaku: b.liveDays > 0 ? b.totalDanmaku / active : 0,
      avgMinutes: b.liveDays > 0 ? b.totalMinutes / active : 0,
    }
  })
}

export function computeMilestones(points: AnalyzeDayPoint[]): AnalyzeMilestones {
  let maxIncomeDay: AnalyzeMilestoneEntry | null = null
  let maxDanmakuDay: AnalyzeMilestoneEntry | null = null
  let maxDurationDay: AnalyzeMilestoneEntry | null = null
  let maxInteractionDay: AnalyzeMilestoneEntry | null = null
  let maxPayingRateDay: AnalyzeMilestoneEntry | null = null

  for (const p of points) {
    const d = new Date(p.timestamp)
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

    if ((p.income || 0) > 0 && (!maxIncomeDay || p.income > maxIncomeDay.value)) {
      maxIncomeDay = { dateStr, timestamp: p.timestamp, value: p.income }
    }
    if ((p.danmakuCount || 0) > 0 && (!maxDanmakuDay || p.danmakuCount > maxDanmakuDay.value)) {
      maxDanmakuDay = { dateStr, timestamp: p.timestamp, value: p.danmakuCount }
    }
    if ((p.liveMinutes || 0) > 0 && (!maxDurationDay || p.liveMinutes > maxDurationDay.value)) {
      maxDurationDay = { dateStr, timestamp: p.timestamp, value: p.liveMinutes }
    }
    if (
      (p.interactionUsers || 0) > 0 &&
      (!maxInteractionDay || p.interactionUsers > maxInteractionDay.value)
    ) {
      maxInteractionDay = { dateStr, timestamp: p.timestamp, value: p.interactionUsers }
    }
    if ((p.interactionUsers || 0) >= 3 && (p.payingUsers || 0) > 0) {
      const rate = (p.payingUsers / p.interactionUsers) * 100
      if (!maxPayingRateDay || rate > maxPayingRateDay.value) {
        maxPayingRateDay = { dateStr, timestamp: p.timestamp, value: rate }
      }
    }
  }

  return {
    maxIncomeDay,
    maxDanmakuDay,
    maxDurationDay,
    maxInteractionDay,
    maxPayingRateDay,
  }
}

export function computeAreaStatsFromSessions(sessions: AnalyzeSessionItem[]): AnalyzeAreaStat[] {
  const map = new Map<
    string,
    {
      parentArea: string
      area: string
      sessionCount: number
      totalLiveMinutes: number
      totalIncome: number
      totalDanmakuCount: number
      totalInteractions: number
    }
  >()

  for (const s of sessions) {
    const parentArea = s.parentArea || '其他'
    const area = s.area || '默认'
    const key = `${parentArea}::${area}`
    const existing = map.get(key) ?? {
      parentArea,
      area,
      sessionCount: 0,
      totalLiveMinutes: 0,
      totalIncome: 0,
      totalDanmakuCount: 0,
      totalInteractions: 0,
    }
    existing.sessionCount += 1
    existing.totalLiveMinutes += s.liveMinutes || 0
    existing.totalIncome += s.totalIncome || 0
    existing.totalDanmakuCount += s.danmakuCount || 0
    existing.totalInteractions += s.interactionCount || 0
    map.set(key, existing)
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      avgIncome: item.sessionCount > 0 ? item.totalIncome / item.sessionCount : 0,
      avgDanmaku: item.sessionCount > 0 ? item.totalDanmakuCount / item.sessionCount : 0,
      avgMinutes: item.sessionCount > 0 ? item.totalLiveMinutes / item.sessionCount : 0,
    }))
    .toSorted((a, b) => b.totalIncome - a.totalIncome)
}
