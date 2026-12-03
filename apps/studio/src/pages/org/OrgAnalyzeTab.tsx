import { useQuery } from '@tanstack/react-query'
import type { OrgAnalyzeResponse, ResponseOrgLiveInfoModel } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  Tabs,
  TabsList,
  TabsTrigger,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import type { EChartsCoreOption } from 'echarts'
import { Download, Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { EChartBox } from '../../components/EChartBox'
import { orgGetAnalyze, orgGetLives } from './api'
import {
  createDemoAnalyze,
  createDemoLives,
  exportOrgCsv,
  formatMinutes,
  formatOrgDate,
  normalizeTsMs,
  withImageSize,
} from './types'

type SummaryRange = 'last7Days' | 'last30Days'
type RankMetric = 'income' | 'danmaku' | 'interaction'

interface ChartMetricConfig {
  label: string
  value:
    | 'income'
    | 'interactionCount'
    | 'danmakuCount'
    | 'liveMinutes'
    | 'interactionUsers'
    | 'payingUsers'
  color: string
  type: 'line' | 'bar'
}

const ALL_CHART_METRICS: ChartMetricConfig[] = [
  { label: '收入', value: 'income', color: '#f59e0b', type: 'line' },
  { label: '互动数', value: 'interactionCount', color: '#3b82f6', type: 'line' },
  { label: '弹幕数', value: 'danmakuCount', color: '#10b981', type: 'line' },
  { label: '直播时长', value: 'liveMinutes', color: '#06b6d4', type: 'line' },
  { label: '互动人数', value: 'interactionUsers', color: '#8b5cf6', type: 'bar' },
  { label: '付费人数', value: 'payingUsers', color: '#ec4899', type: 'bar' },
]

function normalizeTrend(value: number, trend?: number | null): number | null {
  if (trend == null || Number.isNaN(trend)) return null
  if (value === 0 && trend === 100) return 0
  return Number(trend.toFixed(1))
}

function resolveCssColor(varName: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim()
  return val || fallback
}

interface OrgAnalyzeTabProps {
  orgId: number
  canViewRevenue: boolean
  refreshTick: number
}

export function OrgAnalyzeTab({ orgId, canViewRevenue, refreshTick }: OrgAnalyzeTabProps) {
  const isDemoMode = useAccountDemoMode()
  const [range, setRange] = useState<SummaryRange>('last7Days')
  const [chartDays, setChartDays] = useState<number>(30)
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>(() =>
    canViewRevenue ? ['income', 'interactionCount'] : ['interactionCount', 'danmakuCount'],
  )
  const [rankMetric, setRankMetric] = useState<RankMetric>(
    canViewRevenue ? 'income' : 'interaction',
  )

  const analyzeQuery = useQuery<OrgAnalyzeResponse>({
    queryKey: ['org', orgId, 'analyze', chartDays, refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoAnalyze(chartDays)
      return orgGetAnalyze(orgId, { days: chartDays })
    },
    staleTime: 30_000,
  })

  const livesQuery = useQuery<ResponseOrgLiveInfoModel[]>({
    queryKey: ['org', orgId, 'lives-for-rank', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoLives()
      const nowMs = Date.now()
      return orgGetLives(orgId, { from: nowMs - 30 * 86_400_000, to: nowMs })
    },
    staleTime: 30_000,
  })

  const visibleChartMetrics = useMemo(
    () =>
      canViewRevenue
        ? ALL_CHART_METRICS
        : ALL_CHART_METRICS.filter((m) => m.value !== 'income' && m.value !== 'payingUsers'),
    [canViewRevenue],
  )

  const effectiveSelectedMetrics = useMemo(() => {
    const allowed = new Set(visibleChartMetrics.map((m) => m.value))
    return selectedMetrics.filter((m) => allowed.has(m as ChartMetricConfig['value']))
  }, [selectedMetrics, visibleChartMetrics])

  const effectiveRankMetric: RankMetric =
    !canViewRevenue && rankMetric === 'income' ? 'interaction' : rankMetric

  const summary = analyzeQuery.data?.summary?.[range] ?? null

  const summaryCards = useMemo(() => {
    if (!summary) return []
    const prefix = range === 'last7Days' ? '近7日' : '近30日'
    const cards: Array<{
      label: string
      display: string
      money?: boolean
      trend?: number | null
    }> = []
    if (canViewRevenue) {
      cards.push({
        label: `${prefix}总收入`,
        display: (summary.totalIncome ?? 0).toFixed(2),
        money: true,
        trend: normalizeTrend(summary.totalIncome ?? 0, summary.incomeTrend),
      })
    }
    cards.push(
      {
        label: `${prefix}互动数`,
        display: String(summary.totalInteractions ?? 0),
        trend: normalizeTrend(summary.totalInteractions ?? 0, summary.interactionTrend),
      },
      {
        label: `${prefix}弹幕数`,
        display: String(summary.totalDanmakuCount ?? 0),
        trend: normalizeTrend(summary.totalDanmakuCount ?? 0, summary.danmakuTrend),
      },
      {
        label: `${prefix}直播时长`,
        display: formatMinutes(summary.totalLiveMinutes),
      },
    )
    return cards
  }, [canViewRevenue, range, summary])

  const chartOption = useMemo<EChartsCoreOption | null>(() => {
    const rawChart = analyzeQuery.data?.chartData
    if (!rawChart) return null
    const entries = Object.entries(rawChart)
      .map(([ts, item]) => ({
        timestamp: Number.parseInt(ts, 10),
        date: formatOrgDate(Number.parseInt(ts, 10)),
        ...item,
      }))
      .toSorted((a, b) => a.timestamp - b.timestamp)

    if (entries.length === 0 || effectiveSelectedMetrics.length === 0) return null

    const textColor = resolveCssColor('--muted-foreground', '#71717a')
    const borderColor = resolveCssColor('--border', '#27272a')
    const tooltipBg = resolveCssColor('--popover', '#18181b')
    const tooltipText = resolveCssColor('--popover-foreground', '#fafafa')

    const showRightAxis = effectiveSelectedMetrics.includes('income')
    const showLeftAxis = effectiveSelectedMetrics.some((m) => m !== 'income')

    const yAxis: Record<string, unknown>[] = []
    if (showLeftAxis) {
      yAxis.push({
        type: 'value',
        position: 'left',
        name: '数量 / 时长',
        axisLine: { show: true, lineStyle: { color: borderColor } },
        axisLabel: { color: textColor },
        splitLine: { lineStyle: { color: borderColor, opacity: 0.35 } },
        nameTextStyle: { color: textColor },
      })
    } else if (showRightAxis) {
      yAxis.push({
        type: 'value',
        position: 'left',
        name: '金额 (¥)',
        axisLine: { show: true, lineStyle: { color: borderColor } },
        axisLabel: { color: textColor },
        splitLine: { lineStyle: { color: borderColor, opacity: 0.35 } },
        nameTextStyle: { color: textColor },
      })
    }
    if (showLeftAxis && showRightAxis) {
      yAxis.push({
        type: 'value',
        position: 'right',
        name: '金额 (¥)',
        axisLine: { show: true, lineStyle: { color: borderColor } },
        axisLabel: { color: textColor },
        splitLine: { show: false },
        nameTextStyle: { color: textColor },
      })
    }

    const series = effectiveSelectedMetrics
      .map((metricKey) => {
        const cfg = ALL_CHART_METRICS.find((m) => m.value === metricKey)
        if (!cfg) return null
        return {
          name: cfg.label,
          type: cfg.type,
          data: entries.map((item) => Number(item[cfg.value] ?? 0)),
          smooth: true,
          yAxisIndex: cfg.value === 'income' && showLeftAxis ? 1 : 0,
          itemStyle: { color: cfg.color },
          areaStyle: cfg.type === 'line' ? { opacity: 0.12, color: cfg.color } : undefined,
          barMaxWidth: cfg.type === 'bar' ? '24%' : undefined,
        }
      })
      .filter((s): s is NonNullable<typeof s> => s !== null)

    return {
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor,
        textStyle: { color: tooltipText, fontSize: 12 },
      },
      legend: {
        data: series.map((s) => s.name),
        textStyle: { color: textColor },
      },
      grid: { left: '3%', right: '4%', bottom: '12%', containLabel: true },
      dataZoom: [
        { type: 'inside', start: 0, end: 100 },
        { type: 'slider', start: 0, end: 100, height: 18, bottom: 2, borderColor },
      ],
      xAxis: {
        type: 'category',
        data: entries.map((item) => item.date),
        axisLabel: { color: textColor },
        axisLine: { lineStyle: { color: borderColor } },
      },
      yAxis,
      series,
    }
  }, [analyzeQuery.data?.chartData, effectiveSelectedMetrics])

  const [mountNow] = useState(() => Date.now())
  const rangeDaysNum = range === 'last7Days' ? 7 : 30
  const rankedList = useMemo(() => {
    const refMs = livesQuery.dataUpdatedAt > 0 ? livesQuery.dataUpdatedAt : mountNow
    const cutoffMs = refMs - rangeDaysNum * 86_400_000
    const map = new Map<
      number,
      {
        id: number
        name: string
        faceUrl?: string
        income: number
        danmaku: number
        interaction: number
        liveCount: number
      }
    >()
    for (const { streamer, live } of livesQuery.data ?? []) {
      const startMs = normalizeTsMs(live.startAt)
      if (startMs < cutoffMs) continue
      const cur = map.get(streamer.id) ?? {
        id: streamer.id,
        name: streamer.name,
        faceUrl: streamer.faceUrl ?? undefined,
        income: 0,
        danmaku: 0,
        interaction: 0,
        liveCount: 0,
      }
      cur.income += live.totalIncomeWithGuard
      cur.danmaku += live.danmakusCount
      cur.interaction += live.interactionCount
      cur.liveCount += 1
      map.set(streamer.id, cur)
    }
    return [...map.values()].toSorted((a, b) => b[effectiveRankMetric] - a[effectiveRankMetric])
  }, [effectiveRankMetric, livesQuery.data, livesQuery.dataUpdatedAt, mountNow, rangeDaysNum])

  const topStreamers = useMemo(() => {
    const slice = rankedList.slice(0, 10)
    const maxVal = slice[0]?.[effectiveRankMetric] || 1
    return slice.map((item) => ({
      ...item,
      pct: maxVal > 0 ? Math.min(100, Math.round((item[effectiveRankMetric] / maxVal) * 100)) : 0,
    }))
  }, [effectiveRankMetric, rankedList])

  const handleExportRanking = () => {
    const headers = canViewRevenue
      ? ['主播', 'ID', '收入', '弹幕', '互动', '场次']
      : ['主播', 'ID', '弹幕', '互动', '场次']
    exportOrgCsv(
      `主播排行_近${rangeDaysNum}日_${Date.now()}.csv`,
      headers,
      rankedList.map((s) =>
        canViewRevenue
          ? [s.name, s.id, s.income.toFixed(2), s.danmaku, s.interaction, s.liveCount]
          : [s.name, s.id, s.danmaku, s.interaction, s.liveCount],
      ),
    )
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="flex-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">统计周期</span>
          <Tabs
            value={range}
            onValueChange={(v) => setRange(v as SummaryRange)}
          >
            <TabsList>
              <TabsTrigger value="last7Days">近 7 日</TabsTrigger>
              <TabsTrigger value="last30Days">近 30 日</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">趋势跨度</span>
          <Select
            value={String(chartDays)}
            onValueChange={(v) => {
              if (v) setChartDays(Number(v))
            }}
          >
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="14">近 14 天</SelectItem>
              <SelectItem value="30">近 30 天</SelectItem>
              <SelectItem value="60">近 60 天</SelectItem>
              <SelectItem value="90">近 90 天</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {analyzeQuery.error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex-between gap-2">
            <span>
              {analyzeQuery.error instanceof Error
                ? analyzeQuery.error.message
                : '加载分析数据失败'}
            </span>
            <Button
              variant="outline"
              onClick={() => void analyzeQuery.refetch()}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : analyzeQuery.isLoading && !analyzeQuery.data ? (
        <div className="py-12 flex-center">
          <Spin />
        </div>
      ) : !summary ? (
        <Empty
          description="暂无分析数据"
          className="py-10"
        />
      ) : (
        <>
          <div
            className={`grid grid-cols-2 gap-2.5 ${summaryCards.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}
          >
            {summaryCards.map((card) => (
              <Card key={card.label}>
                <CardContent className="p-3.5 space-y-1">
                  <span className="text-[11px] text-muted-foreground block">{card.label}</span>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    {card.money ? (
                      <span className="text-xs font-semibold text-primary">¥</span>
                    ) : null}
                    <span className="text-base font-semibold font-mono tabular-nums text-foreground">
                      {card.display}
                    </span>
                    {card.trend != null ? (
                      <Badge
                        variant={
                          card.trend > 0 ? 'success' : card.trend < 0 ? 'destructive' : 'secondary'
                        }
                        size="xs"
                        className="ml-auto tabular-nums"
                      >
                        {card.trend > 0 ? (
                          <TrendingUp className="size-3" />
                        ) : card.trend < 0 ? (
                          <TrendingDown className="size-3" />
                        ) : (
                          <Minus className="size-3" />
                        )}
                        {Math.abs(card.trend)}%
                      </Badge>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader className="p-3 border-b border-border/60 flex flex-row items-center justify-between flex-wrap gap-2 space-y-0">
              <CardTitle className="text-xs font-semibold">趋势图表（近 {chartDays} 天）</CardTitle>
              <ToggleGroup
                multiple
                value={effectiveSelectedMetrics}
                onValueChange={(vals) => setSelectedMetrics(vals)}
              >
                {visibleChartMetrics.map((m) => (
                  <ToggleGroupItem
                    key={m.value}
                    value={m.value}
                  >
                    {m.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </CardHeader>
            <CardContent className="p-3">
              <EChartBox
                option={chartOption}
                heightClassName="h-[360px]"
                isLoading={analyzeQuery.isFetching}
                emptyText="请选择至少一项指标或暂无图表数据"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3 border-b border-border/60 flex flex-row items-center justify-between flex-wrap gap-2 space-y-0">
              <CardTitle className="text-xs font-semibold">
                主播排行榜 Top 10（近 {rangeDaysNum} 日）
              </CardTitle>
              <div className="flex items-center gap-2 flex-wrap">
                <Tabs
                  value={effectiveRankMetric}
                  onValueChange={(v) => setRankMetric(v as RankMetric)}
                >
                  <TabsList>
                    {canViewRevenue ? <TabsTrigger value="income">收入</TabsTrigger> : null}
                    <TabsTrigger value="danmaku">弹幕</TabsTrigger>
                    <TabsTrigger value="interaction">互动</TabsTrigger>
                  </TabsList>
                </Tabs>

                <Button
                  variant="outline"
                  disabled={rankedList.length === 0}
                  onClick={handleExportRanking}
                >
                  <Download className="size-3.5" />
                  导出
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-3">
              {topStreamers.length === 0 ? (
                <Empty
                  description="该周期暂无主播开播数据"
                  className="py-8"
                />
              ) : (
                <div className="space-y-2.5">
                  {topStreamers.map((s, idx) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-2.5 text-xs"
                    >
                      <span
                        className={`w-5 text-center font-mono font-semibold tabular-nums shrink-0 ${
                          idx < 3 ? 'text-primary' : 'text-muted-foreground/60'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <Avatar className="size-6 shrink-0">
                        <AvatarImage src={withImageSize(s.faceUrl, '@48w')} />
                        <AvatarFallback>{s.name.slice(0, 1)}</AvatarFallback>
                      </Avatar>
                      <span className="w-28 truncate font-medium text-foreground shrink-0">
                        {s.name}
                      </span>
                      <div className="flex-1 min-w-0">
                        <Progress value={s.pct} />
                      </div>
                      <span className="w-24 text-right font-mono font-semibold tabular-nums text-foreground shrink-0">
                        {effectiveRankMetric === 'income'
                          ? `¥${s.income.toFixed(0)}`
                          : s[effectiveRankMetric]}
                        {effectiveRankMetric !== 'income' ? (
                          <span className="text-[11px] font-normal text-muted-foreground ml-0.5">
                            {effectiveRankMetric === 'danmaku' ? '弹幕' : '互动'}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
