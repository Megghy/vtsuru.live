import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ResponseAllHistoryModel, ResponseHistoryModel } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  PageHeader,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Separator,
  SurfaceCard,
} from '@vtsuru/ui'
import type { EChartsCoreOption } from 'echarts'
import { Info, Loader2, RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { DateRangeBar, type DatePresetOption } from '../../../components/DateRangeBar'
import { EChartBox } from '../../../components/EChartBox'
import { DEMO_HISTORY_DATA } from './demoData'
import { formatDateYmd, formatRelativeTime, useIsDarkTheme } from './utils'

type HistoryPreset = '7d' | '30d' | '90d' | 'all' | 'custom'

const HISTORY_PRESETS: DatePresetOption[] = [
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: '90d', label: '近 90 天' },
  { value: 'all', label: '全部' },
]

const STATISTIC_START_DATE = new Date(2023, 10, 4)
const STATISTIC_START_MS = STATISTIC_START_DATE.getTime()

function startOfDay(date: Date): Date {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

function endOfDay(date: Date): Date {
  const next = new Date(date)
  next.setHours(23, 59, 59, 999)
  return next
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function generateTimeSeries(
  historyData: ResponseHistoryModel[],
  startTime: Date,
  endTime: Date,
  initialTimeIndex: number,
  initialCount: number,
) {
  const timeSeries: Array<{ time: Date; count: number; change: boolean; exist: boolean }> = []
  let lastDayCount = initialCount
  let lastTimeIndex = Math.max(0, initialTimeIndex)
  let currentTime = startTime

  while (currentTime <= endTime) {
    const dayEndTime = endOfDay(currentTime).getTime()
    let dayExist = false

    while (true) {
      const data = historyData[lastTimeIndex]
      if (!data) break
      if ((historyData[lastTimeIndex + 1]?.time ?? Number.MAX_VALUE) > dayEndTime) {
        lastDayCount = data.count
        dayExist = true
        break
      }
      lastTimeIndex++
    }

    const prevCount = timeSeries[timeSeries.length - 1]?.count ?? initialCount
    timeSeries.push({
      time: currentTime,
      count: lastDayCount,
      change: lastDayCount !== prevCount,
      exist: dayExist,
    })

    currentTime = addDays(currentTime, 1)
  }

  return timeSeries
}

function createBaseOptions(isDark: boolean): EChartsCoreOption {
  const textColor = isDark ? '#a1a1aa' : '#52525b'
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.1)' : '#e4e4e7'

  return {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'cross',
        crossStyle: { color: textColor },
      },
    },
    textStyle: { color: textColor },
    toolbox: {
      feature: {
        dataView: { show: true, readOnly: false },
        magicType: { show: true, type: ['line', 'bar'] },
        restore: { show: true },
        saveAsImage: { show: true },
      },
    },
    legend: {
      textStyle: { color: textColor },
    },
    dataZoom: [
      {
        show: true,
        realtime: true,
        start: 0,
        end: 100,
        xAxisIndex: [0, 1],
        borderColor,
      },
      { type: 'inside', xAxisIndex: [0, 1] },
    ],
  }
}

export function HistoryManagePage() {
  const navigate = useNavigate()
  const { account, isDemoMode } = useAccount()
  const isDark = useIsDarkTheme()
  const isVerified = Boolean(account?.isBiliVerified || isDemoMode)

  const [activePreset, setActivePreset] = useState<HistoryPreset>('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())

  const dateRange = useMemo<[number, number] | null>(() => {
    if (activePreset === 'all') return null
    if (!startDate || !endDate) return null
    const start = startOfDay(new Date(startDate)).getTime()
    const end = endOfDay(new Date(endDate)).getTime()
    if (Number.isNaN(start) || Number.isNaN(end)) return null
    return start <= end ? [start, end] : [end, start]
  }, [activePreset, endDate, startDate])

  const historyQuery = useQuery({
    queryKey: ['analytics', 'history', account?.id ?? 0, isDemoMode],
    enabled: isVerified,
    queryFn: async () => {
      setNowMs(Date.now())
      if (isDemoMode) return DEMO_HISTORY_DATA
      return studioGet<ResponseAllHistoryModel>('/api/history/get-all')
    },
  })

  const historyData = historyQuery.data
  const fansRecords = useMemo(() => historyData?.fan?.records ?? [], [historyData?.fan?.records])
  const guardRecords = useMemo(
    () => historyData?.guard?.records ?? [],
    [historyData?.guard?.records],
  )
  const fansUpdateAt = historyData?.fan?.updateAt ?? 0
  const guardUpdateAt = historyData?.guard?.updateAt ?? 0

  const handlePresetChange = (value: string) => {
    const preset = value as HistoryPreset
    setActivePreset(preset)
    if (preset === 'all') {
      setStartDate('')
      setEndDate('')
      return
    }
    const now = new Date()
    const offsetDays = preset === '7d' ? -6 : preset === '30d' ? -29 : -89
    setStartDate(formatDateYmd(addDays(now, offsetDays)))
    setEndDate(formatDateYmd(now))
  }

  const handleDateRangeChange = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart)
    setEndDate(nextEnd)
    if (nextStart && nextEnd) {
      setActivePreset('custom')
    }
  }

  const fansOption = useMemo<EChartsCoreOption | null>(() => {
    if (fansRecords.length === 0) return null
    const earliestTime = fansRecords[0]?.time ?? nowMs
    let startTimeBase = new Date(account?.createAt ?? earliestTime)
    if (startTimeBase < STATISTIC_START_DATE) startTimeBase = STATISTIC_START_DATE
    const startTime = startOfDay(dateRange ? new Date(dateRange[0]) : startTimeBase)
    const endTime = dateRange ? new Date(dateRange[1]) : new Date(nowMs)
    if (startTime > endTime) return null

    const initialIndex = fansRecords.findIndex((entry) => entry.time >= STATISTIC_START_MS)
    const initialCount =
      initialIndex >= 0 ? (fansRecords[initialIndex]?.count ?? 0) : (fansRecords[0]?.count ?? 0)
    const seriesList = generateTimeSeries(
      fansRecords,
      startTime,
      endTime,
      initialIndex,
      initialCount,
    )

    const increments: number[] = []
    let prevCount = seriesList[0]?.count ?? 0
    seriesList.forEach((entry, index) => {
      if (index > 0) {
        increments.push(entry.count - prevCount)
      }
      prevCount = entry.count
    })

    const xAxisData = seriesList.map((entry) => formatDateYmd(entry.time))
    const mutedColor = isDark ? '#71717a' : '#a1a1aa'
    const base = createBaseOptions(isDark)

    return {
      ...base,
      tooltip: {
        ...(base.tooltip as Record<string, unknown>),
        formatter: (rawParams: unknown) => {
          if (!Array.isArray(rawParams) || rawParams.length === 0) return ''
          const params = rawParams as Array<{
            name?: string
            seriesName?: string
            dataIndex?: number
            marker?: string
            data?: number
          }>
          const title = `${params[0]?.name ?? ''}<br>`
          let body = ''
          for (const p of params) {
            const idx = p.dataIndex ?? 0
            const exist = seriesList[idx]?.exist ?? true
            const status =
              p.seriesName === '粉丝数' && !exist
                ? ` <span style="color:${mutedColor}">(未获取)</span>`
                : ''
            body += `${p.marker ?? ''}${p.seriesName ?? ''}：${p.data ?? 0}${status}<br>`
          }
          return title + body
        },
      },
      yAxis: [
        { type: 'value', name: '粉丝数', min: 'dataMin' },
        { type: 'value', name: '每日增量' },
      ],
      xAxis: [
        { type: 'category', data: xAxisData },
        { type: 'category', data: xAxisData.slice(1) },
      ],
      series: [
        {
          name: '粉丝数',
          type: 'line',
          data: seriesList.map((entry) => entry.count),
          itemStyle: {
            color: (param: { dataIndex: number }) => {
              const item = seriesList[param.dataIndex]
              if (!item || !item.exist) return mutedColor
              return item.change ? '#10b981' : '#3b82f6'
            },
          },
        },
        {
          name: '增量 /日',
          type: 'bar',
          yAxisIndex: 1,
          xAxisIndex: 1,
          data: increments,
          itemStyle: {
            color: (param: { value: number }) => (param.value < 0 ? '#ef4444' : '#06b6d4'),
          },
        },
      ],
    }
  }, [account?.createAt, dateRange, fansRecords, isDark, nowMs])

  const guardsOption = useMemo<EChartsCoreOption | null>(() => {
    if (guardRecords.length === 0) return null
    const earliestTime = guardRecords[0]?.time ?? nowMs
    let startTimeBase = new Date(account?.createAt ?? earliestTime)
    if (startTimeBase < STATISTIC_START_DATE) startTimeBase = STATISTIC_START_DATE
    const startTime = startOfDay(dateRange ? new Date(dateRange[0]) : startTimeBase)
    const endTime = dateRange ? new Date(dateRange[1]) : new Date(nowMs)
    if (startTime > endTime) return null

    const initialIndex = guardRecords.findIndex((entry) => entry.time >= startTime.getTime())
    const initialCount =
      initialIndex >= 0 ? (guardRecords[initialIndex]?.count ?? 0) : (guardRecords[0]?.count ?? 0)
    const seriesList = generateTimeSeries(
      guardRecords,
      startTime,
      endTime,
      initialIndex,
      initialCount,
    )

    const increments: number[] = []
    let prevCount = seriesList[0]?.count ?? 0
    seriesList.forEach((entry, index) => {
      if (index > 0) {
        increments.push(entry.count - prevCount)
      }
      prevCount = entry.count
    })

    const xAxisData = seriesList.map((entry) => formatDateYmd(entry.time))
    const mutedColor = isDark ? '#71717a' : '#a1a1aa'
    const base = createBaseOptions(isDark)

    return {
      ...base,
      yAxis: [
        { type: 'value', name: '舰长数', min: 'dataMin' },
        { type: 'value', name: '日增' },
      ],
      xAxis: [
        { type: 'category', data: xAxisData },
        { type: 'category', data: xAxisData.slice(1) },
      ],
      series: [
        {
          name: '舰长数',
          type: 'line',
          step: 'middle',
          data: seriesList.map((item) => item.count),
          itemStyle: {
            color: (param: { dataIndex: number }) =>
              seriesList[param.dataIndex]?.exist ? '#3b82f6' : mutedColor,
          },
        },
        {
          name: '日增',
          type: 'bar',
          yAxisIndex: 1,
          xAxisIndex: 1,
          data: increments,
          itemStyle: {
            color: (param: { value: number }) => (param.value < 0 ? '#ef4444' : '#06b6d4'),
          },
        },
      ],
    }
  }, [account?.createAt, dateRange, guardRecords, isDark, nowMs])

  return (
    <div className="space-y-4 w-full">
      <PageHeader
        title="历史趋势"
        description="粉丝与舰长成长轨迹，需 VTsuruEventFetcher 持续采集"
        actions={
          isVerified ? (
            <Button
              variant="outline"
              disabled={historyQuery.isFetching}
              onClick={() => void historyQuery.refetch()}
            >
              {historyQuery.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              刷新数据
            </Button>
          ) : null
        }
      />

      {!isVerified ? (
        <Alert>
          <AlertTitle>尚未进行 Bilibili 认证</AlertTitle>
          <AlertDescription>
            尚未绑定认证 Bilibili 账号，无法加载历史数据。请前往总览面板完成认证。
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-4">
          <Alert>
            <AlertDescription className="flex-between flex-wrap gap-2">
              <span>
                由于 B 站收紧风控策略，平台已无法直接抓取公开数据。请主播安装 1.0.6.4 及以上版本的
                EventFetcher 本地采集端同步。
              </span>
              <Button
                variant="link"
                className="px-0 text-brand font-semibold shrink-0"
                onClick={() => void navigate({ to: '/download' })}
              >
                下载桌面客户端 / EventFetcher →
              </Button>
            </AlertDescription>
          </Alert>

          <SurfaceCard
            padding="md"
            className="space-y-4"
          >
            <div className="flex-between flex-wrap gap-2.5">
              <DateRangeBar
                preset={activePreset === 'custom' ? '' : activePreset}
                presets={HISTORY_PRESETS}
                startDate={startDate}
                endDate={endDate}
                onPresetChange={handlePresetChange}
                onDateRangeChange={handleDateRangeChange}
              />

              <Popover>
                <PopoverTrigger
                  render={
                    <Button variant="outline">
                      <Info className="text-muted-foreground" />
                      关于更新频次
                    </Button>
                  }
                />
                <PopoverContent className="w-80 space-y-2">
                  <div className="text-xs font-semibold text-foreground">数据采集更新规则</div>
                  <Separator />
                  <div className="space-y-1 text-muted-foreground text-[11px] leading-relaxed">
                    <div>• 当前所有数据均调整为由本地 EventFetcher 每日汇总更新一次。</div>
                    <div className="line-through opacity-60">
                      • 历史规则：粉丝数按梯度 1~72 小时轮询，舰长数 6~24 小时更新。
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2 pt-3 border-t border-border">
              <div className="flex-between">
                <div className="text-xs font-semibold flex items-center gap-2">
                  <span className="size-2 rounded-full bg-blue-500" />
                  <span>粉丝总量与每日增量</span>
                </div>
                {fansUpdateAt > 0 ? (
                  <span className="text-[11px] text-muted-foreground">
                    更新于 {formatRelativeTime(fansUpdateAt)}
                  </span>
                ) : null}
              </div>

              <EChartBox
                option={fansOption}
                heightClassName="h-64 md:h-80"
                isLoading={historyQuery.isLoading}
                emptyText="暂无粉丝历史数据"
              />
            </div>

            <div className="space-y-2 pt-4 border-t border-border">
              <div className="flex-between">
                <div className="text-xs font-semibold flex items-center gap-2">
                  <span className="size-2 rounded-full bg-cyan-500" />
                  <span>舰长在籍总量与增减</span>
                </div>
                {guardUpdateAt > 0 ? (
                  <span className="text-[11px] text-muted-foreground">
                    更新于 {formatRelativeTime(guardUpdateAt)}
                  </span>
                ) : null}
              </div>

              <EChartBox
                option={guardsOption}
                heightClassName="h-64 md:h-80"
                isLoading={historyQuery.isLoading}
                emptyText="暂无舰长历史数据"
              />
            </div>
          </SurfaceCard>
        </div>
      )}
    </div>
  )
}
