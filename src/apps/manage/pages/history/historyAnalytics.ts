import { addDays, endOfDay, format, startOfDay } from 'date-fns'

import type {
  DailySnapshotRecord,
  HistoryLiveEvent,
  HistoryRecordItem,
  HistoryUpstatItem,
} from '@/api/history'

export interface DailySeriesPoint {
  dateKey: string
  time: Date
  count: number
  delta: number
  hasDeltaBaseline: boolean
  change: boolean
  exist: boolean
}

export interface DayLiveSummary {
  count: number
  totalMinutes: number
  titles: string[]
  totalIncome: number
}

export interface LiveVsOffDayFanStats {
  liveDayCount: number
  offDayCount: number
  liveDayAvgDelta: number | null
  offDayAvgDelta: number | null
}

export interface MilestoneBadge {
  kind: 'fan' | 'guard'
  label: string
  threshold: number
  dateKey: string
}

export interface GuardStructureSummary {
  total: number
  governor: number
  admiral: number
  captain: number
  avgAccompanyDays: number | null
  expiring7d: number | null
  expiring30d: number | null
  hasTierData: boolean
}

export interface PeriodSummaryKpi {
  latestFans: number | null
  fansDelta: number | null
  prevFansDelta: number | null
  latestGuards: number | null
  guardsDelta: number | null
  prevGuardsDelta: number | null
  guardStructure: GuardStructureSummary | null
  latestFansClub: number | null
  fansClubDelta: number | null
  fansClubRatio: number | null
  latestElecMonth: number | null
  latestElecTotal: number | null
  latestVideoViews: number | null
  latestLikeNum: number | null
  latestArchiveCount: number | null
  liveVsOff: LiveVsOffDayFanStats
}

const FAN_MILESTONES = [100, 500, 1_000, 5_000, 10_000, 50_000, 100_000, 500_000, 1_000_000]
const GUARD_MILESTONES = [10, 50, 100, 300, 500, 1_000]

export function toDateKey(date: Date | number): string {
  return format(typeof date === 'number' ? new Date(date) : date, 'yyyy-MM-dd')
}

export function buildDateKeys(startDate: Date, endDate: Date): { dateKey: string; date: Date }[] {
  const result: { dateKey: string; date: Date }[] = []
  let cursor = startOfDay(startDate)
  const end = startOfDay(endDate)
  while (cursor <= end) {
    result.push({ dateKey: format(cursor, 'yyyy-MM-dd'), date: cursor })
    cursor = addDays(cursor, 1)
  }
  return result
}

/**
 * 将稀疏打点序列补齐为按日连续序列：
 * - 每日取 <= 当日 23:59:59.999 的最后一条记录；
 * - 无新记录日沿用前一日数值并标记 exist=false；
 * - 若区间开始前已有记录，继承前值避免区间首日出现虚假暴涨。
 */
export function generateDailySeries(
  records: HistoryRecordItem[],
  startTime: Date,
  endTime: Date,
): DailySeriesPoint[] {
  if (!records || records.length === 0) return []
  const sorted = records.toSorted((a, b) => a.time - b.time)
  const start = startOfDay(startTime)
  const end = startOfDay(endTime)
  if (start > end) return []

  let cursorIdx = 0
  let carryCount = 0
  let hasCarry = false

  const startMs = start.getTime()
  while (cursorIdx < sorted.length && sorted[cursorIdx].time < startMs) {
    carryCount = sorted[cursorIdx].count
    hasCarry = true
    cursorIdx++
  }

  const preRangeBaseline = hasCarry ? carryCount : null
  const series: DailySeriesPoint[] = []
  let current = start

  while (current <= end) {
    const dayEndMs = endOfDay(current).getTime()
    let dayExist = false

    while (cursorIdx < sorted.length && sorted[cursorIdx].time <= dayEndMs) {
      carryCount = sorted[cursorIdx].count
      hasCarry = true
      dayExist = true
      cursorIdx++
    }

    const prevCount = series.length > 0 ? series[series.length - 1].count : (preRangeBaseline ?? carryCount)
    const hasDeltaBaseline = series.length > 0 || preRangeBaseline !== null
    const count = hasCarry ? carryCount : 0
    const delta = hasDeltaBaseline ? count - prevCount : 0

    series.push({
      dateKey: format(current, 'yyyy-MM-dd'),
      time: current,
      count,
      delta,
      hasDeltaBaseline,
      change: hasDeltaBaseline && count !== prevCount,
      exist: dayExist,
    })

    current = addDays(current, 1)
  }

  return series
}

export function groupLiveEventsByDay(liveEvents: HistoryLiveEvent[]): Map<string, DayLiveSummary> {
  const map = new Map<string, DayLiveSummary>()
  for (const ev of liveEvents) {
    if (!ev.startTime) continue
    const key = toDateKey(ev.startTime)
    const entry = map.get(key) ?? { count: 0, totalMinutes: 0, titles: [], totalIncome: 0 }
    entry.count++
    entry.totalMinutes += Math.max(0, ev.durationMinutes || 0)
    if (ev.title && entry.titles.length < 3) {
      entry.titles.push(ev.title)
    }
    entry.totalIncome += Number(ev.totalIncome || 0)
    map.set(key, entry)
  }
  return map
}

export function computeLiveVsOffDayFanStats(
  fanSeries: DailySeriesPoint[],
  liveByDay: Map<string, DayLiveSummary>,
): LiveVsOffDayFanStats {
  let liveSum = 0
  let liveDays = 0
  let offSum = 0
  let offDays = 0

  for (let i = 0; i < fanSeries.length; i++) {
    const point = fanSeries[i]
    // 仅统计有基线且实际采到样本的日期，跳过断采日避免均值失真
    if (!point.exist || !point.hasDeltaBaseline) continue
    if (liveByDay.has(point.dateKey)) {
      liveSum += point.delta
      liveDays++
    } else {
      offSum += point.delta
      offDays++
    }
  }

  return {
    liveDayCount: liveDays,
    offDayCount: offDays,
    liveDayAvgDelta: liveDays > 0 ? Math.round((liveSum / liveDays) * 10) / 10 : null,
    offDayAvgDelta: offDays > 0 ? Math.round((offSum / offDays) * 10) / 10 : null,
  }
}

export function detectMilestones(
  fanRecords: HistoryRecordItem[],
  guardRecords: HistoryRecordItem[],
  maxCount = 6,
): MilestoneBadge[] {
  const found: MilestoneBadge[] = []

  const scan = (
    records: HistoryRecordItem[],
    thresholds: number[],
    kind: 'fan' | 'guard',
    fmt: (n: number) => string,
  ) => {
    if (records.length === 0) return
    const sorted = records.toSorted((a, b) => a.time - b.time)
    const firstCount = sorted[0].count
    for (const threshold of thresholds) {
      // 初始记录已超过的不算过程里程碑，除非它是第一个达到的最高档位
      if (firstCount >= threshold) continue
      const hit = sorted.find((r) => r.count >= threshold)
      if (hit) {
        found.push({
          kind,
          threshold,
          label: fmt(threshold),
          dateKey: toDateKey(hit.time),
        })
      }
    }
  }

  scan(fanRecords, FAN_MILESTONES, 'fan', (n) => (n >= 10_000 ? `${n / 10_000}万粉` : `${n.toLocaleString()}粉`))
  scan(guardRecords, GUARD_MILESTONES, 'guard', (n) => `${n}舰`)

  return found.toSorted((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, maxCount)
}

export function buildSnapshotMap(snapshots: DailySnapshotRecord[]): Map<string, DailySnapshotRecord> {
  const map = new Map<string, DailySnapshotRecord>()
  for (const s of snapshots) {
    if (!s.time) continue
    map.set(toDateKey(s.time), s)
  }
  return map
}

export function findLatestValue<T>(
  snapshots: DailySnapshotRecord[],
  getter: (s: DailySnapshotRecord) => T | null | undefined,
): T | null {
  for (let i = snapshots.length - 1; i >= 0; i--) {
    const val = getter(snapshots[i])
    if (val !== null && val !== undefined) return val
  }
  return null
}

function computeSeriesRangeDelta(
  records: HistoryRecordItem[],
  startTime: Date,
  endTime: Date,
): { current: number | null; delta: number | null; prevDelta: number | null } {
  const series = generateDailySeries(records, startTime, endTime)
  if (series.length === 0) return { current: null, delta: null, prevDelta: null }

  const latest = series[series.length - 1].count
  const firstPoint = series[0]
  const baseline = firstPoint.hasDeltaBaseline ? firstPoint.count - firstPoint.delta : firstPoint.count
  const delta = series.length > 1 || firstPoint.hasDeltaBaseline ? latest - baseline : 0

  const spanDays = Math.max(1, series.length)
  const prevEnd = addDays(startOfDay(startTime), -1)
  const prevStart = addDays(prevEnd, -(spanDays - 1))
  const prevSeries = generateDailySeries(records, prevStart, prevEnd)
  const hasPrevActual = prevSeries.some((p) => p.exist)
  const prevFirst = prevSeries[0]
  const prevBaseline = prevFirst ? (prevFirst.hasDeltaBaseline ? prevFirst.count - prevFirst.delta : prevFirst.count) : 0
  const prevDelta =
    hasPrevActual && prevSeries.length > 0 && (prevSeries.length > 1 || prevFirst.hasDeltaBaseline)
      ? prevSeries[prevSeries.length - 1].count - prevBaseline
      : null

  return { current: latest, delta, prevDelta }
}

export function computePeriodSummaryKpi(params: {
  fanRecords: HistoryRecordItem[]
  guardRecords: HistoryRecordItem[]
  upstatRecords: HistoryUpstatItem[]
  likeRecords: HistoryRecordItem[]
  snapshots: DailySnapshotRecord[]
  liveEvents: HistoryLiveEvent[]
  startTime: Date
  endTime: Date
}): PeriodSummaryKpi {
  const { fanRecords, guardRecords, upstatRecords, likeRecords, snapshots, liveEvents, startTime, endTime } = params
  const sortedSnaps = snapshots.toSorted((a, b) => a.time - b.time)
  const startMs = startOfDay(startTime).getTime()
  const endMs = endOfDay(endTime).getTime()
  const rangeSnaps = sortedSnaps.filter((s) => s.time >= startMs && s.time <= endMs)

  const fanStats = computeSeriesRangeDelta(fanRecords, startTime, endTime)
  const guardStats = computeSeriesRangeDelta(guardRecords, startTime, endTime)

  const fanSeries = generateDailySeries(fanRecords, startTime, endTime)
  const liveByDay = groupLiveEventsByDay(liveEvents)
  const liveVsOff = computeLiveVsOffDayFanStats(fanSeries, liveByDay)

  // 最新大航海分档快照
  const latestTierSnap = sortedSnaps
    .toReversed()
    .find((s) => s.governorCount != null || s.admiralCount != null || s.captainCount != null)
  const latestExpireSnap = sortedSnaps
    .toReversed()
    .find((s) => s.guardExpiring7dCount != null || s.guardExpiring30dCount != null)
  const guardStructure: GuardStructureSummary | null =
    latestTierSnap || guardStats.current != null
      ? {
          total: latestTierSnap?.guardTotal ?? guardStats.current ?? 0,
          governor: latestTierSnap?.governorCount ?? 0,
          admiral: latestTierSnap?.admiralCount ?? 0,
          captain: latestTierSnap?.captainCount ?? 0,
          avgAccompanyDays: latestTierSnap?.guardAvgAccompanyDays ?? null,
          expiring7d: latestExpireSnap?.guardExpiring7dCount ?? null,
          expiring30d: latestExpireSnap?.guardExpiring30dCount ?? null,
          hasTierData: Boolean(latestTierSnap),
        }
      : null

  // 粉丝团
  const latestFansClub = findLatestValue(sortedSnaps, (s) => s.fansClubCount)
  const rangeClubPoints = rangeSnaps.filter((s) => s.fansClubCount != null)
  const fansClubDelta =
    rangeClubPoints.length >= 2
      ? (rangeClubPoints[rangeClubPoints.length - 1].fansClubCount ?? 0) - (rangeClubPoints[0].fansClubCount ?? 0)
      : null
  const fansClubRatio =
    latestFansClub != null && fanStats.current && fanStats.current > 0
      ? Math.round((latestFansClub / fanStats.current) * 1000) / 10
      : null

  // 充电 / 播放 / 获赞 / 投稿
  const latestElecMonth = findLatestValue(sortedSnaps, (s) => s.elecMonthCount)
  const latestElecTotal = findLatestValue(sortedSnaps, (s) => s.elecTotalCount)
  const latestSnapViews = findLatestValue(sortedSnaps, (s) => s.videoViews)
  const latestLegacyViews =
    upstatRecords.length > 0 ? upstatRecords.toSorted((a, b) => a.time - b.time).at(-1)?.stats.views ?? null : null
  const latestVideoViews = latestSnapViews ?? latestLegacyViews

  const latestSnapLikes = findLatestValue(sortedSnaps, (s) => s.likeNum)
  const latestLegacyLikes =
    likeRecords.length > 0 ? likeRecords.toSorted((a, b) => a.time - b.time).at(-1)?.count ?? null : null
  const latestLikeNum = latestSnapLikes ?? latestLegacyLikes
  const latestArchiveCount = findLatestValue(sortedSnaps, (s) => s.archiveCount)

  return {
    latestFans: fanStats.current,
    fansDelta: fanStats.delta,
    prevFansDelta: fanStats.prevDelta,
    latestGuards: guardStats.current,
    guardsDelta: guardStats.delta,
    prevGuardsDelta: guardStats.prevDelta,
    guardStructure,
    latestFansClub,
    fansClubDelta,
    fansClubRatio,
    latestElecMonth,
    latestElecTotal,
    latestVideoViews,
    latestLikeNum,
    latestArchiveCount,
    liveVsOff,
  }
}

export function formatDurationCompact(minutes: number): string {
  if (!minutes || minutes <= 0) return '不足1分钟'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h <= 0) return `${m}m`
  return m > 0 ? `${h}h${m}m` : `${h}h`
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  if (abs >= 100_000_000) return `${(value / 100_000_000).toFixed(2)}亿`
  if (abs >= 10_000) return `${(value / 10_000).toFixed(1)}万`
  return value.toLocaleString('zh-CN')
}

export function formatSignedNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  if (value > 0) return `+${value.toLocaleString('zh-CN')}`
  return value.toLocaleString('zh-CN')
}
