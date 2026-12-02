import { Button, SurfaceCard, ToggleGroup, ToggleGroupItem } from '@vtsuru/ui'
import type { EChartsCoreOption } from 'echarts'
import { TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'

import { EChartBox } from '../../../components/EChartBox'
import type { ChartDayPoint } from './analyzeRange'
import { formatCurrency, formatNumber, useIsDarkTheme } from './utils'

type ChartViewType = 'trend' | 'bar'
type MetricPreset = 'all' | 'income' | 'danmaku' | 'audience'
type MetricKey =
  | 'grandTotalIncome'
  | 'income'
  | 'giftIncome'
  | 'scIncome'
  | 'guardIncome'
  | 'offlineIncome'
  | 'danmakuCount'
  | 'interactionCount'
  | 'likeCount'
  | 'interactionUsers'
  | 'payingUsers'
  | 'liveHours'

interface MetricOption {
  label: string
  value: MetricKey
  color: string
  dotClass: string
  unit: string
  isIncome: boolean
}

const CHART_METRICS: MetricOption[] = [
  {
    label: '全盘总收益',
    value: 'grandTotalIncome',
    color: '#eab308',
    dotClass: 'bg-yellow-500',
    unit: '¥',
    isIncome: true,
  },
  {
    label: '直播收益',
    value: 'income',
    color: '#f59e0b',
    dotClass: 'bg-amber-500',
    unit: '¥',
    isIncome: true,
  },
  {
    label: '普通礼物',
    value: 'giftIncome',
    color: '#fbbf24',
    dotClass: 'bg-amber-400',
    unit: '¥',
    isIncome: true,
  },
  {
    label: '醒目留言',
    value: 'scIncome',
    color: '#f97316',
    dotClass: 'bg-orange-500',
    unit: '¥',
    isIncome: true,
  },
  {
    label: '直播舰长',
    value: 'guardIncome',
    color: '#3b82f6',
    dotClass: 'bg-blue-500',
    unit: '¥',
    isIncome: true,
  },
  {
    label: '下播上舰',
    value: 'offlineIncome',
    color: '#10b981',
    dotClass: 'bg-emerald-500',
    unit: '¥',
    isIncome: true,
  },
  {
    label: '弹幕数',
    value: 'danmakuCount',
    color: '#10b981',
    dotClass: 'bg-emerald-500',
    unit: '条',
    isIncome: false,
  },
  {
    label: '互动人次',
    value: 'interactionCount',
    color: '#3b82f6',
    dotClass: 'bg-blue-500',
    unit: '次',
    isIncome: false,
  },
  {
    label: '点赞数',
    value: 'likeCount',
    color: '#f43f5e',
    dotClass: 'bg-rose-500',
    unit: '次',
    isIncome: false,
  },
  {
    label: '互动人数',
    value: 'interactionUsers',
    color: '#06b6d4',
    dotClass: 'bg-cyan-500',
    unit: '人',
    isIncome: false,
  },
  {
    label: '付费人数',
    value: 'payingUsers',
    color: '#8b5cf6',
    dotClass: 'bg-violet-500',
    unit: '人',
    isIncome: false,
  },
  {
    label: '时长(小时)',
    value: 'liveHours',
    color: '#a855f7',
    dotClass: 'bg-purple-500',
    unit: 'h',
    isIncome: false,
  },
]

const METRIC_MAP = new Map<MetricKey, MetricOption>(CHART_METRICS.map((m) => [m.value, m]))

const PRESET_METRICS: Record<MetricPreset, MetricKey[]> = {
  all: ['income', 'danmakuCount', 'interactionUsers', 'payingUsers', 'liveHours'],
  income: ['income', 'giftIncome', 'scIncome', 'guardIncome'],
  danmaku: ['danmakuCount', 'interactionCount', 'likeCount'],
  audience: ['interactionUsers', 'payingUsers', 'danmakuCount'],
}

function getMetricValue(item: ChartDayPoint, key: MetricKey): number {
  if (key === 'liveHours') return Math.round(((item.liveMinutes || 0) / 60) * 10) / 10
  return item[key] ?? 0
}

export function AnalyzeTrendChart({
  chartData,
  titlePrefix,
}: {
  chartData: ChartDayPoint[]
  titlePrefix: string
}) {
  const isDark = useIsDarkTheme()
  const [chartViewType, setChartViewType] = useState<ChartViewType>('trend')
  const [activeMetricPreset, setActiveMetricPreset] = useState<MetricPreset>('income')
  const [selectedMetrics, setSelectedMetrics] = useState<MetricKey[]>([
    'income',
    'giftIncome',
    'scIncome',
    'interactionCount',
    'danmakuCount',
  ])

  const applyMetricPreset = (preset: MetricPreset) => {
    setActiveMetricPreset(preset)
    setSelectedMetrics([...PRESET_METRICS[preset]])
  }

  const toggleMetric = (value: MetricKey) => {
    setSelectedMetrics((prev) => {
      if (prev.includes(value)) {
        return prev.length > 1 ? prev.filter((m) => m !== value) : prev
      }
      return [...prev, value]
    })
  }

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (chartData.length === 0) return null
    const dates = chartData.map((item) => item.date)
    const showRightAxis = selectedMetrics.some((m) => METRIC_MAP.get(m)?.isIncome)
    const showLeftAxis = selectedMetrics.some((m) => !METRIC_MAP.get(m)?.isIncome)

    const textColor = isDark ? '#a1a1aa' : '#52525b'
    const textHeadingColor = isDark ? '#fafafa' : '#18181b'
    const borderColor = isDark ? 'rgba(255, 255, 255, 0.1)' : '#e4e4e7'
    const dividerColor = isDark ? 'rgba(255, 255, 255, 0.05)' : '#f4f4f5'
    const tooltipBg = isDark ? 'rgba(18, 20, 28, 0.96)' : 'rgba(255, 255, 255, 0.96)'
    const isBar = chartViewType === 'bar'

    const series = selectedMetrics
      .map((metricKey) => {
        const cfg = METRIC_MAP.get(metricKey)
        if (!cfg) return null
        return {
          name: cfg.label,
          type: isBar ? 'bar' : 'line',
          data: chartData.map((item) => getMetricValue(item, metricKey)),
          smooth: !isBar,
          yAxisIndex: cfg.isIncome && showLeftAxis ? 1 : 0,
          itemStyle: {
            color: cfg.color,
            borderRadius: isBar ? [3, 3, 0, 0] : 0,
          },
          areaStyle:
            !isBar && metricKey === 'income' ? { opacity: 0.15, color: cfg.color } : undefined,
          barMaxWidth: isBar ? 20 : undefined,
        }
      })
      .filter((s): s is NonNullable<typeof s> => s !== null)

    const yAxis: Array<Record<string, unknown>> = []
    const axisLabel = { color: textColor, fontSize: 11 }
    const axisLine = { show: true, lineStyle: { color: borderColor } }

    if (showLeftAxis) {
      yAxis.push({
        type: 'value',
        position: 'left',
        name: '频次 / 人数 / 条数',
        axisLine,
        axisLabel,
        splitLine: { lineStyle: { color: dividerColor } },
        nameTextStyle: axisLabel,
      })
    } else if (showRightAxis) {
      yAxis.push({
        type: 'value',
        position: 'left',
        name: '金额 (¥)',
        axisLine,
        axisLabel,
        splitLine: { lineStyle: { color: dividerColor } },
        nameTextStyle: axisLabel,
      })
    }

    if (showRightAxis && showLeftAxis) {
      yAxis.push({
        type: 'value',
        position: 'right',
        name: '金额 (¥)',
        axisLine,
        axisLabel,
        splitLine: { show: false },
        nameTextStyle: axisLabel,
      })
    }

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor,
        borderWidth: 1,
        textStyle: { color: textHeadingColor, fontSize: 12 },
        formatter: (rawParams: unknown) => {
          if (!Array.isArray(rawParams) || rawParams.length === 0) return ''
          const params = rawParams as Array<{
            name?: string
            seriesName?: string
            value?: number
            color?: string
          }>
          const dateStr = params[0]?.name ?? ''
          const rawPoint = chartData.find((p) => p.date === dateStr)
          let html = `<div style="font-weight:600;margin-bottom:6px;border-bottom:1px solid ${dividerColor};padding-bottom:4px;">${dateStr}</div>`
          for (const p of params) {
            const cfg = CHART_METRICS.find((m) => m.label === p.seriesName)
            const unit = cfg?.unit ?? ''
            const numericVal = typeof p.value === 'number' ? p.value : 0
            const val =
              unit === '¥' ? formatCurrency(numericVal) : `${formatNumber(numericVal)} ${unit}`
            html += `<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;margin:3px 0;font-size:11.5px;"><span style="display:flex;align-items:center;gap:6px;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color ?? ''};"></span><span style="color:${textColor};">${p.seriesName ?? ''}</span></span><span style="font-weight:600;font-family:monospace;">${val}</span></div>`
          }
          if (rawPoint && rawPoint.liveMinutes > 0) {
            html += `<div style="margin-top:6px;padding-top:4px;border-top:1px dashed ${dividerColor};font-size:11px;color:${textColor};text-align:right;">开播约 ${(rawPoint.liveMinutes / 60).toFixed(1)} 小时</div>`
          }
          return html
        },
      },
      legend: {
        show: true,
        top: 0,
        right: 12,
        textStyle: { color: textColor, fontSize: 11 },
        icon: 'roundRect',
        itemWidth: 12,
        itemHeight: 6,
      },
      grid: {
        left: '3%',
        right: showRightAxis && showLeftAxis ? '4%' : '3%',
        bottom: '14%',
        top: '12%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: borderColor } },
        axisLabel,
      },
      yAxis,
      dataZoom: [
        {
          type: 'slider',
          show: true,
          bottom: 4,
          height: 18,
          borderColor,
          backgroundColor: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)',
          fillerColor: isDark ? 'rgba(245, 158, 11, 0.15)' : 'rgba(245, 158, 11, 0.25)',
          textStyle: { color: textColor, fontSize: 10 },
        },
        { type: 'inside' },
      ],
      series,
    }
  }, [chartData, chartViewType, isDark, selectedMetrics])

  return (
    <SurfaceCard
      padding="md"
      className="space-y-3"
    >
      <div className="flex-between flex-wrap gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <TrendingUp className="size-4 text-brand" />
          <span>{titlePrefix}直播多维演进趋势</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <ToggleGroup
            value={[activeMetricPreset]}
            onValueChange={(vals) => {
              const next = vals[0] as MetricPreset | undefined
              if (next) applyMetricPreset(next)
            }}
          >
            <ToggleGroupItem value="income">收益拆解</ToggleGroupItem>
            <ToggleGroupItem value="danmaku">弹幕互动</ToggleGroupItem>
            <ToggleGroupItem value="audience">观众付费</ToggleGroupItem>
            <ToggleGroupItem value="all">全维概览</ToggleGroupItem>
          </ToggleGroup>

          <ToggleGroup
            value={[chartViewType]}
            onValueChange={(vals) => {
              const next = vals[0] as ChartViewType | undefined
              if (next) setChartViewType(next)
            }}
          >
            <ToggleGroupItem value="trend">折线</ToggleGroupItem>
            <ToggleGroupItem value="bar">柱状</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <div className="flex items-center gap-1.5 p-1.5 rounded-md bg-muted/40 border border-border flex-wrap">
        {CHART_METRICS.map((metric) => {
          const active = selectedMetrics.includes(metric.value)
          return (
            <Button
              key={metric.value}
              size="xs"
              variant={active ? 'secondary' : 'ghost'}
              className={active ? 'font-semibold text-foreground' : 'text-muted-foreground/70'}
              onClick={() => toggleMetric(metric.value)}
            >
              <span className={`size-2 rounded-full ${metric.dotClass}`} />
              {metric.label}
            </Button>
          )
        })}
      </div>

      <EChartBox
        option={option}
        heightClassName="h-80"
        emptyText="暂无趋势图表数据"
      />
    </SurfaceCard>
  )
}
