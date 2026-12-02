import { useQuery } from '@tanstack/react-query'
import type { AnalyzeAllResponse, AnalyzePeriodSummary } from '@vtsuru/api/generated'
import { Badge, Button, Empty, PageHeader, Skeleton, SurfaceCard, toast } from '@vtsuru/ui'
import {
  Clock,
  Loader2,
  MessageSquare,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { DateRangeBar, type DatePresetOption } from '../../../components/DateRangeBar'
import { AnalyzeDailyTable } from './AnalyzeDailyTable'
import { AnalyzeInsightsGrid } from './AnalyzeInsightsGrid'
import {
  computeAreaStatsFromSessions,
  computeDayOfWeekStats,
  computeMilestones,
  computeRangeSummary,
  filterChartDataByRange,
  filterOfflineEventsByRange,
  filterSessionsByRange,
  type AnalyzeRangeSummary,
  type ChartDayPoint,
  type UnifiedSummary,
} from './analyzeRange'
import { AnalyzeTrendChart } from './AnalyzeTrendChart'
import { DEMO_ANALYZE_DATA } from './demoData'
import { EventFetcherStatusBadge, formatDate, formatDateYmd, formatNumber } from './utils'

type RangePreset = '7d' | '30d' | '60d' | 'all' | 'custom'

const ANALYZE_PRESETS: DatePresetOption[] = [
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: '60d', label: '近 60 天' },
  { value: 'all', label: '全部' },
]

function startOfDayMs(date: Date): number {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function endOfDayMs(date: Date): number {
  const d = new Date(date)
  d.setHours(23, 59, 59, 999)
  return d.getTime()
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

function mergeBackendSummary(
  calculated: AnalyzeRangeSummary,
  backend: AnalyzePeriodSummary,
  titlePrefix: string,
): UnifiedSummary {
  return {
    ...calculated,
    totalIncome: backend.totalIncome ?? calculated.totalIncome,
    giftIncome: backend.giftIncome ?? calculated.giftIncome,
    scIncome: backend.scIncome ?? calculated.scIncome,
    guardIncome: backend.guardIncome ?? calculated.guardIncome,
    offlineIncome: backend.offlineIncome ?? calculated.offlineIncome,
    offlineGuardIncome: backend.offlineGuardIncome ?? calculated.offlineGuardIncome,
    offlineScIncome: backend.offlineScIncome ?? calculated.offlineScIncome,
    grandTotalIncome: backend.grandTotalIncome ?? calculated.grandTotalIncome,
    offlineGuardCount: backend.offlineGuardCount ?? 0,
    totalIncomeWithGuard: backend.totalIncomeWithGuard ?? calculated.totalIncomeWithGuard,
    totalInteractions: backend.totalInteractions ?? calculated.totalInteractions,
    totalDanmakuCount: backend.totalDanmakuCount ?? calculated.totalDanmakuCount,
    totalLiveMinutes: backend.totalLiveMinutes ?? calculated.totalLiveMinutes,
    activeLiveDays: backend.activeLiveDays ?? calculated.activeLiveDays,
    interactionUsers: backend.interactionUsers ?? calculated.interactionUsers,
    payingUsers: backend.payingUsers ?? calculated.payingUsers,
    dailyAvgIncome: backend.dailyAvgIncome ?? calculated.dailyAvgIncome,
    dailyAvgDanmaku: backend.dailyAvgDanmaku ?? calculated.dailyAvgDanmaku,
    titlePrefix,
    incomeTrend: backend.incomeTrend,
    interactionTrend: backend.interactionTrend,
    danmakuTrend: backend.danmakuTrend,
  }
}

export function LiveAnalyzeManagePage() {
  const { account, isDemoMode } = useAccount()
  const [activePreset, setActivePreset] = useState<RangePreset>('30d')
  const [startDate, setStartDate] = useState(() => formatDateYmd(addDays(new Date(), -29)))
  const [endDate, setEndDate] = useState(() => formatDateYmd(new Date()))

  const dateRange = useMemo<[number, number] | null>(() => {
    if (activePreset === 'all') return null
    if (!startDate || !endDate) return null
    const start = startOfDayMs(new Date(startDate))
    const end = endOfDayMs(new Date(endDate))
    if (Number.isNaN(start) || Number.isNaN(end)) return null
    return start <= end ? [start, end] : [end, start]
  }, [activePreset, endDate, startDate])

  const analyzeQuery = useQuery({
    queryKey: ['analytics', 'analyze-all', account?.id ?? 0, isDemoMode],
    queryFn: async (): Promise<AnalyzeAllResponse> => {
      if (isDemoMode) return DEMO_ANALYZE_DATA
      return studioGet<AnalyzeAllResponse>('/api/analyze/all')
    },
  })

  const handlePresetChange = (value: string) => {
    const preset = value as RangePreset
    setActivePreset(preset)
    if (preset === 'all') return
    const now = new Date()
    const daysBack = preset === '7d' ? -6 : preset === '30d' ? -29 : -59
    setStartDate(formatDateYmd(addDays(now, daysBack)))
    setEndDate(formatDateYmd(now))
  }

  const handleDateRangeChange = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart)
    setEndDate(nextEnd)
    if (nextStart && nextEnd) setActivePreset('custom')
  }

  const analyzeData = analyzeQuery.data

  const allChartPoints = useMemo<ChartDayPoint[]>(() => {
    if (!analyzeData?.chartData) return []
    return Object.entries(analyzeData.chartData)
      .map(([timestampStr, data]) => {
        const rawTs = Number.parseInt(timestampStr, 10)
        const ts = rawTs < 10_000_000_000 && rawTs > 100_000_000 ? rawTs * 1_000 : rawTs
        return {
          timestamp: ts,
          date: formatDate(ts),
          income: data.income || 0,
          giftIncome: data.giftIncome ?? data.income ?? 0,
          scIncome: data.scIncome ?? 0,
          guardIncome: data.guardIncome ?? 0,
          offlineIncome: data.offlineIncome ?? 0,
          offlineGuardIncome: data.offlineGuardIncome ?? 0,
          offlineScIncome: data.offlineScIncome ?? 0,
          grandTotalIncome: data.grandTotalIncome ?? (data.income || 0) + (data.offlineIncome || 0),
          totalIncomeWithGuard:
            data.totalIncomeWithGuard ?? (data.income || 0) + (data.guardIncome || 0),
          interactionCount: data.interactionCount || 0,
          danmakuCount: data.danmakuCount || 0,
          payingUsers: data.payingUsers || 0,
          interactionUsers: data.interactionUsers || 0,
          liveMinutes: data.liveMinutes || 0,
          likeCount: data.likeCount || 0,
          sessionCount: data.sessionCount || ((data.liveMinutes || 0) > 0 ? 1 : 0),
        }
      })
      .toSorted((a, b) => a.timestamp - b.timestamp)
  }, [analyzeData])

  const filteredChartData = useMemo(() => {
    if (!dateRange) return allChartPoints
    return filterChartDataByRange(allChartPoints, dateRange[0], dateRange[1])
  }, [allChartPoints, dateRange])

  const filteredOfflineEvents = useMemo(() => {
    const all = analyzeData?.offlineEvents ?? []
    if (!dateRange) return all
    return filterOfflineEventsByRange(all, dateRange[0], dateRange[1])
  }, [analyzeData?.offlineEvents, dateRange])

  const currentSummary = useMemo<UnifiedSummary>(() => {
    const calculated = computeRangeSummary(filteredChartData)
    if (activePreset === '7d' && analyzeData?.summary?.last7Days) {
      return mergeBackendSummary(calculated, analyzeData.summary.last7Days, '近 7 天')
    }
    if (activePreset === '30d' && analyzeData?.summary?.last30Days) {
      return mergeBackendSummary(calculated, analyzeData.summary.last30Days, '近 30 天')
    }
    const titlePrefix =
      activePreset === '60d'
        ? '近 60 天'
        : activePreset === 'all'
          ? '历史全量'
          : dateRange
            ? `${formatDate(dateRange[0])} ~ ${formatDate(dateRange[1])}`
            : '所选区间'

    return {
      ...calculated,
      titlePrefix,
      offlineGuardCount: filteredOfflineEvents.filter((e) => e.type === 0).length,
    }
  }, [activePreset, analyzeData, dateRange, filteredChartData, filteredOfflineEvents])

  const milestones = useMemo(() => computeMilestones(filteredChartData), [filteredChartData])

  const filteredSessions = useMemo(() => {
    const all = analyzeData?.sessions ?? []
    if (!dateRange) return all
    return filterSessionsByRange(all, dateRange[0], dateRange[1])
  }, [analyzeData?.sessions, dateRange])

  const areaStats = useMemo(() => {
    if (filteredSessions.length > 0) return computeAreaStatsFromSessions(filteredSessions)
    return analyzeData?.areaStats ?? []
  }, [analyzeData?.areaStats, filteredSessions])

  const dayOfWeekStats = useMemo(
    () => computeDayOfWeekStats(filteredChartData),
    [filteredChartData],
  )
  const hasData = Boolean(analyzeData && allChartPoints.length > 0)

  const handleRefresh = async () => {
    try {
      await analyzeQuery.refetch()
      toast.success('数据已刷新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '刷新数据失败')
    }
  }

  const giftPct =
    currentSummary.grandTotalIncome > 0
      ? (currentSummary.giftIncome / currentSummary.grandTotalIncome) * 100
      : 0
  const scPct =
    currentSummary.grandTotalIncome > 0
      ? (currentSummary.scIncome / currentSummary.grandTotalIncome) * 100
      : 0
  const guardPct =
    currentSummary.grandTotalIncome > 0
      ? (currentSummary.guardIncome / currentSummary.grandTotalIncome) * 100
      : 0

  return (
    <div className="space-y-4 w-full">
      <PageHeader
        title="直播数据罗盘"
        description="沉淀过去 60 天多维全景直播战报，透视收益构成、粉丝互动深度与开播偏好"
        badge={
          <EventFetcherStatusBadge
            account={account}
            isDemoMode={isDemoMode}
          />
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <DateRangeBar
              preset={activePreset === 'custom' ? '' : activePreset}
              presets={ANALYZE_PRESETS}
              startDate={startDate}
              endDate={endDate}
              onPresetChange={handlePresetChange}
              onDateRangeChange={handleDateRangeChange}
            />
            <Button
              variant="outline"
              disabled={analyzeQuery.isFetching}
              onClick={() => void handleRefresh()}
            >
              {analyzeQuery.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              刷新
            </Button>
          </div>
        }
      />

      {analyzeQuery.isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton
                key={i}
                className="h-40 rounded-xl"
              />
            ))}
          </div>
          <Skeleton className="h-96 rounded-xl" />
        </div>
      ) : !hasData ? (
        <SurfaceCard
          padding="lg"
          className="flex-col-center gap-2 py-12"
        >
          <Empty description="暂无直播分析数据" />
          <div className="text-xs text-muted-foreground">
            系统会自动采集并维护你的直播数据，开播后将在此生成全景图表与复盘洞察。
          </div>
        </SurfaceCard>
      ) : (
        <div className="space-y-4">
          {milestones.maxIncomeDay || milestones.maxDanmakuDay ? (
            <SurfaceCard
              padding="sm"
              className="flex items-center gap-2.5 overflow-x-auto text-xs"
            >
              <div className="flex items-center gap-1.5 font-semibold shrink-0 text-foreground">
                <Trophy className="size-4 text-amber-500" />
                <span>{currentSummary.titlePrefix}高光:</span>
              </div>

              {milestones.maxIncomeDay ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted/60 border border-border shrink-0">
                  <span className="text-muted-foreground">单日最高收益</span>
                  <span className="font-bold text-amber-500 font-mono">
                    ¥{formatNumber(milestones.maxIncomeDay.value)}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {milestones.maxIncomeDay.dateStr}
                  </span>
                </div>
              ) : null}

              {milestones.maxDanmakuDay ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted/60 border border-border shrink-0">
                  <span className="text-muted-foreground">单日弹幕狂欢</span>
                  <span className="font-bold text-emerald-500 font-mono">
                    {formatNumber(milestones.maxDanmakuDay.value)} 条
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {milestones.maxDanmakuDay.dateStr}
                  </span>
                </div>
              ) : null}

              {milestones.maxDurationDay ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted/60 border border-border shrink-0">
                  <span className="text-muted-foreground">最长开播</span>
                  <span className="font-bold text-purple-500 font-mono">
                    {(milestones.maxDurationDay.value / 60).toFixed(1)} 小时
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {milestones.maxDurationDay.dateStr}
                  </span>
                </div>
              ) : null}

              {milestones.maxInteractionDay ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted/60 border border-border shrink-0">
                  <span className="text-muted-foreground">互动峰值</span>
                  <span className="font-bold text-cyan-500 font-mono">
                    {formatNumber(milestones.maxInteractionDay.value)} 人
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {milestones.maxInteractionDay.dateStr}
                  </span>
                </div>
              ) : null}
            </SurfaceCard>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <SurfaceCard
              padding="sm"
              className="flex flex-col justify-between gap-2.5"
            >
              <div className="flex-between">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded bg-amber-500/15 text-amber-500 flex-center">
                    <Wallet className="size-3.5" />
                  </div>
                  <span className="text-xs font-semibold">{currentSummary.titlePrefix}总收益</span>
                </div>
                {currentSummary.incomeTrend !== undefined ? (
                  <Badge
                    variant={currentSummary.incomeTrend >= 0 ? 'brand' : 'destructive'}
                    size="xs"
                  >
                    {currentSummary.incomeTrend >= 0 ? <TrendingUp /> : <TrendingDown />}
                    {Math.abs(currentSummary.incomeTrend)}%
                  </Badge>
                ) : null}
              </div>

              <div className="text-2xl font-extrabold font-mono text-foreground flex items-baseline gap-1">
                <span className="text-amber-500 text-lg">¥</span>
                {formatNumber(currentSummary.grandTotalIncome)}
              </div>

              <div className="space-y-1 text-[11px] text-muted-foreground">
                <div className="flex-between">
                  <span>礼物 ¥{formatNumber(currentSummary.giftIncome)}</span>
                  <span>SC ¥{formatNumber(currentSummary.scIncome)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted flex overflow-hidden gap-0.5">
                  <div
                    className="bg-amber-500 h-full"
                    style={{ width: `${giftPct}%` }}
                  />
                  <div
                    className="bg-orange-500 h-full"
                    style={{ width: `${scPct}%` }}
                  />
                  {currentSummary.guardIncome > 0 ? (
                    <div
                      className="bg-blue-500 h-full"
                      style={{ width: `${guardPct}%` }}
                    />
                  ) : null}
                </div>
              </div>

              <div className="pt-2 border-t border-border flex-between text-[11px] text-muted-foreground">
                <span>
                  时薪:{' '}
                  <strong className="text-foreground font-mono">
                    ¥{currentSummary.hourlyIncome.toFixed(1)}
                  </strong>
                </span>
                <span>
                  场均:{' '}
                  <strong className="text-foreground font-mono">
                    ¥{currentSummary.dailyAvgIncome.toFixed(1)}
                  </strong>
                </span>
              </div>
            </SurfaceCard>

            <SurfaceCard
              padding="sm"
              className="flex flex-col justify-between gap-2.5"
            >
              <div className="flex-between">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded bg-emerald-500/15 text-emerald-500 flex-center">
                    <MessageSquare className="size-3.5" />
                  </div>
                  <span className="text-xs font-semibold">{currentSummary.titlePrefix}弹幕数</span>
                </div>
                {currentSummary.danmakuTrend !== undefined ? (
                  <Badge
                    variant={currentSummary.danmakuTrend >= 0 ? 'brand' : 'destructive'}
                    size="xs"
                  >
                    {Math.abs(currentSummary.danmakuTrend)}%
                  </Badge>
                ) : null}
              </div>

              <div className="text-2xl font-extrabold font-mono text-foreground flex items-baseline gap-1">
                {formatNumber(currentSummary.totalDanmakuCount)}
                <span className="text-xs font-normal text-muted-foreground">条</span>
              </div>

              <div className="text-xs text-muted-foreground flex-between">
                <span>观众互动粘性</span>
                <span className="font-semibold text-foreground">
                  {currentSummary.avgDanmakuPerUser.toFixed(1)} 条/人
                </span>
              </div>

              <div className="pt-2 border-t border-border flex-between text-[11px] text-muted-foreground">
                <span>
                  互动:{' '}
                  <strong className="text-foreground font-mono">
                    {formatNumber(currentSummary.totalInteractions)}
                  </strong>
                </span>
                <span>
                  点赞:{' '}
                  <strong className="text-foreground font-mono">
                    {formatNumber(currentSummary.totalLikeCount)}
                  </strong>
                </span>
              </div>
            </SurfaceCard>

            <SurfaceCard
              padding="sm"
              className="flex flex-col justify-between gap-2.5"
            >
              <div className="flex-between">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded bg-cyan-500/15 text-cyan-500 flex-center">
                    <Users className="size-3.5" />
                  </div>
                  <span className="text-xs font-semibold">
                    {currentSummary.titlePrefix}互动人数
                  </span>
                </div>
                <Badge
                  variant="secondary"
                  size="xs"
                >
                  转化率 {currentSummary.payingRate.toFixed(1)}%
                </Badge>
              </div>

              <div className="text-2xl font-extrabold font-mono text-foreground flex items-baseline gap-1">
                {formatNumber(currentSummary.interactionUsers)}
                <span className="text-xs font-normal text-muted-foreground">人</span>
              </div>

              <div className="text-xs text-muted-foreground flex-between">
                <span>
                  付费观众:{' '}
                  <strong className="text-foreground">
                    {formatNumber(currentSummary.payingUsers)} 人
                  </strong>
                </span>
                <span>客单价: ¥{currentSummary.avgIncomePerPayingUser.toFixed(1)}</span>
              </div>

              <div className="pt-2 border-t border-border flex-between text-[11px] text-muted-foreground">
                <span>
                  渗透率:{' '}
                  <strong className="text-foreground font-mono">
                    {currentSummary.payingRate.toFixed(1)}%
                  </strong>
                </span>
                <span>
                  日均:{' '}
                  <strong className="text-foreground font-mono">
                    {currentSummary.dailyAvgInteractions.toFixed(0)} 人
                  </strong>
                </span>
              </div>
            </SurfaceCard>

            <SurfaceCard
              padding="sm"
              className="flex flex-col justify-between gap-2.5"
            >
              <div className="flex-between">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded bg-purple-500/15 text-purple-500 flex-center">
                    <Clock className="size-3.5" />
                  </div>
                  <span className="text-xs font-semibold">
                    {currentSummary.titlePrefix}直播时长
                  </span>
                </div>
                <Badge
                  variant="secondary"
                  size="xs"
                >
                  开播 {currentSummary.activeLiveDays} 天
                </Badge>
              </div>

              <div className="text-2xl font-extrabold font-mono text-foreground flex items-baseline gap-1">
                {(currentSummary.totalLiveMinutes / 60).toFixed(1)}
                <span className="text-xs font-normal text-muted-foreground">小时</span>
              </div>

              <div className="text-xs text-muted-foreground flex-between">
                <span>周期开播率</span>
                <span className="font-semibold text-foreground">
                  {filteredChartData.length > 0
                    ? ((currentSummary.activeLiveDays / filteredChartData.length) * 100).toFixed(0)
                    : 0}
                  %
                </span>
              </div>

              <div className="pt-2 border-t border-border flex-between text-[11px] text-muted-foreground">
                <span>
                  场均:{' '}
                  <strong className="text-foreground font-mono">
                    {(currentSummary.avgLiveMinutesPerSession / 60).toFixed(1)}h
                  </strong>
                </span>
                <span>
                  总场次:{' '}
                  <strong className="text-foreground font-mono">
                    {currentSummary.totalSessions} 场
                  </strong>
                </span>
              </div>
            </SurfaceCard>
          </div>

          <AnalyzeTrendChart
            chartData={filteredChartData}
            titlePrefix={currentSummary.titlePrefix}
          />

          <AnalyzeInsightsGrid
            summary={currentSummary}
            dayOfWeekStats={dayOfWeekStats}
            areaStats={areaStats}
            sessions={filteredSessions}
          />

          <AnalyzeDailyTable
            chartData={filteredChartData}
            titlePrefix={currentSummary.titlePrefix}
          />
        </div>
      )}
    </div>
  )
}
