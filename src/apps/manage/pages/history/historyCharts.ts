import { format } from 'date-fns'

import type {
  DailySnapshotRecord,
  HistoryRecordItem,
  HistoryUpstatItem,
  ReservationTrend,
} from '@/api/history'
import {
  buildDateKeys,
  buildSnapshotMap,
  formatDurationCompact,
  generateDailySeries,
  toDateKey,
  type DayLiveSummary,
} from './historyAnalytics'

export type GuardChartMode = 'total' | 'tiers' | 'churn'
export type ContentChartMode = 'total' | 'daily-views'
export type EngagementChartMode = 'likes' | 'interactions'

interface ChartTheme {
  text: string
  muted: string
  border: string
  splitLine: string
}

function getTheme(isDark: boolean): ChartTheme {
  return {
    text: isDark ? '#a1a1aa' : '#52525b',
    muted: isDark ? '#71717a' : '#a1a1aa',
    border: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e4e4e7',
    splitLine: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)',
  }
}

function getBaseOptions(isDark: boolean, includeDataZoom = true) {
  const theme = getTheme(isDark)
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'cross',
        crossStyle: { color: theme.text },
      },
    },
    grid: {
      left: 16,
      right: 16,
      top: 56,
      bottom: includeDataZoom ? 56 : 24,
      containLabel: true,
    },
    textStyle: { color: theme.text },
    toolbox: {
      top: 0,
      right: 4,
      itemSize: 13,
      feature: {
        dataView: { show: true, readOnly: true },
        restore: { show: true },
        saveAsImage: { show: true },
      },
    },
    legend: {
      top: 2,
      textStyle: { color: theme.text },
    },
    ...(includeDataZoom
      ? {
          dataZoom: [
            {
              show: true,
              realtime: true,
              start: 0,
              end: 100,
              borderColor: theme.border,
              height: 22,
              bottom: 8,
            },
          ],
        }
      : {}),
  }
}

function formatLiveTooltipBlock(live: DayLiveSummary | undefined, mutedColor: string): string {
  if (!live) return ''
  const titleText = live.titles.length > 0 ? live.titles.join(' / ') : '直播'
  return `<div style="margin-top:4px;padding-top:4px;border-top:1px solid rgba(128,128,128,0.2);color:${mutedColor};font-size:11px;">开播 ${live.count} 场 · ${formatDurationCompact(live.totalMinutes)}<br/>${titleText}</div>`
}

export function buildFansChartOption(params: {
  records: HistoryRecordItem[]
  startTime: Date
  endTime: Date
  liveByDay: Map<string, DayLiveSummary>
  showLiveMarkers: boolean
  isDark: boolean
}) {
  const { records, startTime, endTime, liveByDay, showLiveMarkers, isDark } = params
  const series = generateDailySeries(records, startTime, endTime)
  if (series.length === 0) return null

  const theme = getTheme(isDark)
  const xAxisData = series.map((p) => p.dateKey)
  const countData = series.map((p) => p.count)
  const deltaData = series.map((p) => (p.hasDeltaBaseline ? p.delta : null))

  const liveMarkPoints = showLiveMarkers
    ? series
        .filter((p) => liveByDay.has(p.dateKey))
        .map((p) => ({
          name: '开播',
          coord: [p.dateKey, p.count],
          symbol: 'circle',
          symbolSize: 7,
          itemStyle: { color: '#f59e0b', borderColor: '#ffffff', borderWidth: 1.5 },
        }))
    : []

  const base = getBaseOptions(isDark, true)
  return {
    ...base,
    tooltip: {
      ...base.tooltip,
      formatter: (items: Array<{ name: string; seriesName: string; marker: string; data: number | null; dataIndex: number }>) => {
        if (!items || items.length === 0) return ''
        const dateKey = items[0].name
        const point = series[items[0].dataIndex]
        let html = `<div style="font-weight:600;margin-bottom:4px;">${dateKey}</div>`
        for (const item of items) {
          if (item.data === null || item.data === undefined) continue
          const suffix =
            item.seriesName === '粉丝数' && point && !point.exist
              ? `&nbsp;<span style="color:${theme.muted}">(未获取)</span>`
              : ''
          html += `${item.marker}${item.seriesName}：<b>${Number(item.data).toLocaleString('zh-CN')}</b>${suffix}<br/>`
        }
        html += formatLiveTooltipBlock(liveByDay.get(dateKey), theme.muted)
        return html
      },
    },
    xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
    yAxis: [
      { type: 'value', name: '粉丝数', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } },
      { type: 'value', name: '日增', minInterval: 1, nameGap: 14, splitLine: { show: false } },
    ],
    series: [
      {
        name: '粉丝数',
        type: 'line',
        smooth: false,
        data: countData,
        itemStyle: {
          color: (p: { dataIndex: number }) => {
            const item = series[p.dataIndex]
            return !item?.exist ? theme.muted : item.change ? '#10b981' : '#3b82f6'
          },
        },
        lineStyle: { color: '#3b82f6', width: 2 },
        markPoint: liveMarkPoints.length > 0 ? { data: liveMarkPoints, label: { show: false } } : undefined,
      },
      {
        name: '日增',
        type: 'bar',
        color: '#06b6d4',
        yAxisIndex: 1,
        barMaxWidth: 18,
        data: deltaData,
        itemStyle: {
          color: (p: { value: number | null }) => ((p.value ?? 0) < 0 ? '#ef4444' : '#06b6d4'),
        },
      },
    ],
  }
}

export function buildGuardChartOption(params: {
  mode: GuardChartMode
  guardRecords: HistoryRecordItem[]
  snapshots: DailySnapshotRecord[]
  startTime: Date
  endTime: Date
  liveByDay: Map<string, DayLiveSummary>
  showLiveMarkers: boolean
  isDark: boolean
}) {
  const { mode, guardRecords, snapshots, startTime, endTime, liveByDay, showLiveMarkers, isDark } = params
  const theme = getTheme(isDark)
  const base = getBaseOptions(isDark, true)

  if (mode === 'total') {
    const series = generateDailySeries(guardRecords, startTime, endTime)
    if (series.length === 0) return null
    const xAxisData = series.map((p) => p.dateKey)
    const liveMarkPoints = showLiveMarkers
      ? series
          .filter((p) => liveByDay.has(p.dateKey))
          .map((p) => ({
            name: '开播',
            coord: [p.dateKey, p.count],
            symbol: 'circle',
            symbolSize: 7,
            itemStyle: { color: '#f59e0b', borderColor: '#ffffff', borderWidth: 1.5 },
          }))
      : []

    return {
      ...base,
      tooltip: {
        ...base.tooltip,
        formatter: (items: Array<{ name: string; seriesName: string; marker: string; data: number | null; dataIndex: number }>) => {
          if (!items || items.length === 0) return ''
          const dateKey = items[0].name
          const point = series[items[0].dataIndex]
          let html = `<div style="font-weight:600;margin-bottom:4px;">${dateKey}</div>`
          for (const item of items) {
            if (item.data === null || item.data === undefined) continue
            const suffix =
              item.seriesName === '在籍总数' && point && !point.exist
                ? `&nbsp;<span style="color:${theme.muted}">(未获取)</span>`
                : ''
            html += `${item.marker}${item.seriesName}：<b>${Number(item.data).toLocaleString('zh-CN')}</b>${suffix}<br/>`
          }
          html += formatLiveTooltipBlock(liveByDay.get(dateKey), theme.muted)
          return html
        },
      },
      xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
      yAxis: [
        { type: 'value', name: '在籍数', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } },
        { type: 'value', name: '日增', minInterval: 1, nameGap: 14, splitLine: { show: false } },
      ],
      series: [
        {
          name: '在籍总数',
          type: 'line',
          step: 'middle',
          data: series.map((p) => p.count),
          itemStyle: {
            color: (p: { dataIndex: number }) => (series[p.dataIndex]?.exist ? '#3b82f6' : theme.muted),
          },
          lineStyle: { color: '#3b82f6', width: 2 },
          markPoint: liveMarkPoints.length > 0 ? { data: liveMarkPoints, label: { show: false } } : undefined,
        },
        {
          name: '日增',
          type: 'bar',
          color: '#06b6d4',
          yAxisIndex: 1,
          barMaxWidth: 18,
          data: series.map((p) => (p.hasDeltaBaseline ? p.delta : null)),
          itemStyle: {
            color: (p: { value: number | null }) => ((p.value ?? 0) < 0 ? '#ef4444' : '#06b6d4'),
          },
        },
      ],
    }
  }

  const snapMap = buildSnapshotMap(snapshots)
  const days = buildDateKeys(startTime, endTime)

  if (mode === 'tiers') {
    const hasAny = days.some(({ dateKey }) => {
      const s = snapMap.get(dateKey)
      return s && (s.governorCount != null || s.admiralCount != null || s.captainCount != null)
    })
    if (!hasAny) return null

    const xAxisData = days.map((d) => d.dateKey)
    return {
      ...base,
      xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
      yAxis: [{ type: 'value', name: '人数', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } }],
      series: [
        {
          name: '舰长',
          type: 'bar',
          stack: 'guard-tier',
          barMaxWidth: 20,
          itemStyle: { color: '#3b82f6' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.captainCount ?? null),
        },
        {
          name: '提督',
          type: 'bar',
          stack: 'guard-tier',
          barMaxWidth: 20,
          itemStyle: { color: '#a855f7' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.admiralCount ?? null),
        },
        {
          name: '总督',
          type: 'bar',
          stack: 'guard-tier',
          barMaxWidth: 20,
          itemStyle: { color: '#f59e0b' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.governorCount ?? null),
        },
      ],
    }
  }

  // churn 模式：每日新增 vs 到期流失（负向柱）
  const hasAnyChurn = days.some(({ dateKey }) => {
    const s = snapMap.get(dateKey)
    return s && (s.guardJoinedCount != null || s.guardLeftCount != null)
  })
  if (!hasAnyChurn) return null

  const xAxisData = days.map((d) => d.dateKey)
  return {
    ...base,
    xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
    yAxis: [{ type: 'value', name: '变动人数', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } }],
    series: [
      {
        name: '新上/回归',
        type: 'bar',
        stack: 'guard-churn',
        barMaxWidth: 20,
        itemStyle: { color: '#10b981' },
        data: days.map(({ dateKey }) => snapMap.get(dateKey)?.guardJoinedCount ?? null),
      },
      {
        name: '到期流失',
        type: 'bar',
        stack: 'guard-churn',
        barMaxWidth: 20,
        itemStyle: { color: '#ef4444' },
        data: days.map(({ dateKey }) => {
          const left = snapMap.get(dateKey)?.guardLeftCount
          return left != null ? -Math.abs(left) : null
        }),
      },
    ],
  }
}

export function buildFansClubChartOption(params: {
  snapshots: DailySnapshotRecord[]
  fanRecords: HistoryRecordItem[]
  startTime: Date
  endTime: Date
  isDark: boolean
}) {
  const { snapshots, fanRecords, startTime, endTime, isDark } = params
  const snapMap = buildSnapshotMap(snapshots)
  const days = buildDateKeys(startTime, endTime)
  const hasData = days.some(({ dateKey }) => snapMap.get(dateKey)?.fansClubCount != null)
  if (!hasData) return null

  const fanSeries = generateDailySeries(fanRecords, startTime, endTime)
  const fanByDay = new Map(fanSeries.map((p) => [p.dateKey, p.count]))

  const theme = getTheme(isDark)
  const base = getBaseOptions(isDark, false)
  const xAxisData = days.map((d) => d.dateKey)
  const clubCounts = days.map(({ dateKey }) => snapMap.get(dateKey)?.fansClubCount ?? null)
  const ratioData = days.map(({ dateKey }) => {
    const club = snapMap.get(dateKey)?.fansClubCount
    const fan = fanByDay.get(dateKey)
    if (club == null || !fan || fan <= 0) return null
    return Math.round((club / fan) * 1000) / 10
  })

  return {
    ...base,
    xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
    yAxis: [
      { type: 'value', name: '人数', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } },
      { type: 'value', name: '占粉丝%', nameGap: 14, splitLine: { show: false }, axisLabel: { formatter: '{value}%' } },
    ],
    series: [
      {
        name: '粉丝团人数',
        type: 'line',
        connectNulls: true,
        data: clubCounts,
        itemStyle: { color: '#ec4899' },
        lineStyle: { color: '#ec4899', width: 2 },
      },
      {
        name: '核心粉占比',
        type: 'line',
        yAxisIndex: 1,
        connectNulls: true,
        data: ratioData,
        itemStyle: { color: '#8b5cf6' },
        lineStyle: { color: '#8b5cf6', width: 1.5, type: 'dashed' },
      },
    ],
  }
}

export function buildElecChartOption(params: {
  snapshots: DailySnapshotRecord[]
  startTime: Date
  endTime: Date
  isDark: boolean
}) {
  const { snapshots, startTime, endTime, isDark } = params
  const snapMap = buildSnapshotMap(snapshots)
  const days = buildDateKeys(startTime, endTime)
  const hasData = days.some(({ dateKey }) => {
    const s = snapMap.get(dateKey)
    return s && (s.elecMonthCount != null || s.elecTotalCount != null)
  })
  if (!hasData) return null

  const theme = getTheme(isDark)
  const base = getBaseOptions(isDark, false)
  const xAxisData = days.map((d) => d.dateKey)

  return {
    ...base,
    xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
    yAxis: [
      { type: 'value', name: '本月人数', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } },
      { type: 'value', name: '累计人次', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { show: false } },
    ],
    series: [
      {
        name: '本月充电人数',
        type: 'bar',
        barMaxWidth: 20,
        data: days.map(({ dateKey }) => snapMap.get(dateKey)?.elecMonthCount ?? null),
        itemStyle: { color: '#f59e0b' },
      },
      {
        name: '累计充电人次',
        type: 'line',
        yAxisIndex: 1,
        connectNulls: true,
        data: days.map(({ dateKey }) => snapMap.get(dateKey)?.elecTotalCount ?? null),
        itemStyle: { color: '#fb7185' },
        lineStyle: { color: '#fb7185', width: 2 },
      },
    ],
  }
}

export function buildContentChartOption(params: {
  mode: ContentChartMode
  snapshots: DailySnapshotRecord[]
  upstatRecords: HistoryUpstatItem[]
  startTime: Date
  endTime: Date
  isDark: boolean
}) {
  const { mode, snapshots, upstatRecords, startTime, endTime, isDark } = params
  const snapMap = buildSnapshotMap(snapshots)
  const days = buildDateKeys(startTime, endTime)
  const theme = getTheme(isDark)
  const base = getBaseOptions(isDark, false)
  const xAxisData = days.map((d) => d.dateKey)

  if (mode === 'daily-views') {
    const hasDaily = days.some(({ dateKey }) => snapMap.get(dateKey)?.creatorIncrViews != null)
    if (!hasDaily) return null

    return {
      ...base,
      xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
      yAxis: [{ type: 'value', name: '日增播放', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } }],
      series: [
        {
          name: '每日播放增量',
          type: 'bar',
          barMaxWidth: 20,
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.creatorIncrViews ?? null),
          itemStyle: { color: '#0ea5e9' },
        },
      ],
    }
  }

  // 合并旧 upstat 与新 dailySnapshots
  const legacyViewsByDay = new Map<string, number>()
  for (const item of upstatRecords) {
    legacyViewsByDay.set(toDateKey(item.time), item.stats.views)
  }

  const viewsData = days.map(({ dateKey }) => snapMap.get(dateKey)?.videoViews ?? legacyViewsByDay.get(dateKey) ?? null)
  const archiveData = days.map(({ dateKey }) => snapMap.get(dateKey)?.archiveCount ?? null)
  const hasAny = viewsData.some((v) => v != null) || archiveData.some((v) => v != null)
  if (!hasAny) return null

  return {
    ...base,
    xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
    yAxis: [
      { type: 'value', name: '累计播放', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } },
      { type: 'value', name: '投稿数', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { show: false } },
    ],
    series: [
      {
        name: '累计视频播放',
        type: 'line',
        connectNulls: true,
        data: viewsData,
        itemStyle: { color: '#0ea5e9' },
        lineStyle: { color: '#0ea5e9', width: 2 },
      },
      {
        name: '投稿总数',
        type: 'line',
        step: 'end',
        yAxisIndex: 1,
        connectNulls: true,
        data: archiveData,
        itemStyle: { color: '#14b8a6' },
        lineStyle: { color: '#14b8a6', width: 1.5 },
      },
    ],
  }
}

export function buildEngagementChartOption(params: {
  mode: EngagementChartMode
  snapshots: DailySnapshotRecord[]
  likeRecords: HistoryRecordItem[]
  startTime: Date
  endTime: Date
  isDark: boolean
}) {
  const { mode, snapshots, likeRecords, startTime, endTime, isDark } = params
  const snapMap = buildSnapshotMap(snapshots)
  const days = buildDateKeys(startTime, endTime)
  const theme = getTheme(isDark)
  const base = getBaseOptions(isDark, false)
  const xAxisData = days.map((d) => d.dateKey)

  if (mode === 'interactions') {
    const hasAny = days.some(({ dateKey }) => {
      const s = snapMap.get(dateKey)
      return (
        s &&
        (s.creatorIncrLikes != null ||
          s.creatorIncrCoins != null ||
          s.creatorIncrFavs != null ||
          s.creatorIncrReplies != null ||
          s.creatorIncrShares != null)
      )
    })
    if (!hasAny) return null

    return {
      ...base,
      xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
      yAxis: [{ type: 'value', name: '日增量', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } }],
      series: [
        {
          name: '点赞',
          type: 'bar',
          stack: 'engage',
          barMaxWidth: 18,
          itemStyle: { color: '#fb7185' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.creatorIncrLikes ?? null),
        },
        {
          name: '投币',
          type: 'bar',
          stack: 'engage',
          barMaxWidth: 18,
          itemStyle: { color: '#f59e0b' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.creatorIncrCoins ?? null),
        },
        {
          name: '收藏',
          type: 'bar',
          stack: 'engage',
          barMaxWidth: 18,
          itemStyle: { color: '#3b82f6' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.creatorIncrFavs ?? null),
        },
        {
          name: '评论',
          type: 'bar',
          stack: 'engage',
          barMaxWidth: 18,
          itemStyle: { color: '#10b981' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.creatorIncrReplies ?? null),
        },
        {
          name: '分享',
          type: 'bar',
          stack: 'engage',
          barMaxWidth: 18,
          itemStyle: { color: '#8b5cf6' },
          data: days.map(({ dateKey }) => snapMap.get(dateKey)?.creatorIncrShares ?? null),
        },
      ],
    }
  }

  const legacyLikeByDay = new Map<string, number>()
  for (const item of likeRecords) {
    legacyLikeByDay.set(toDateKey(item.time), item.count)
  }

  const likeValues = days.map(({ dateKey }) => snapMap.get(dateKey)?.likeNum ?? legacyLikeByDay.get(dateKey) ?? null)
  if (!likeValues.some((v) => v != null)) return null

  const dailyDeltas: Array<number | null> = []
  let prevVal: number | null = null
  for (const val of likeValues) {
    if (val != null && prevVal != null) {
      dailyDeltas.push(val - prevVal)
    } else {
      dailyDeltas.push(null)
    }
    if (val != null) prevVal = val
  }

  return {
    ...base,
    xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
    yAxis: [
      { type: 'value', name: '全站获赞', min: 'dataMin', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } },
      { type: 'value', name: '日增', minInterval: 1, nameGap: 14, splitLine: { show: false } },
    ],
    series: [
      {
        name: '全站获赞',
        type: 'line',
        connectNulls: true,
        data: likeValues,
        itemStyle: { color: '#f43f5e' },
        lineStyle: { color: '#f43f5e', width: 2 },
      },
      {
        name: '日增获赞',
        type: 'bar',
        yAxisIndex: 1,
        barMaxWidth: 18,
        data: dailyDeltas,
        itemStyle: { color: '#fda4af' },
      },
    ],
  }
}

export function buildReservationChartOption(params: {
  reservations: ReservationTrend[]
  isDark: boolean
}) {
  const { reservations, isDark } = params
  if (!reservations || reservations.length === 0) return null

  const theme = getTheme(isDark)
  const base = getBaseOptions(isDark, false)
  const allDatesSet = new Set<string>()
  for (const res of reservations) {
    for (const pt of res.points) {
      allDatesSet.add(toDateKey(pt.time))
    }
  }
  const xAxisData = Array.from(allDatesSet).toSorted()
  if (xAxisData.length === 0) return null

  const palette = ['#fb7185', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4']
  const series = reservations.slice(0, 6).map((res, idx) => {
    const pointMap = new Map(res.points.map((pt) => [toDateKey(pt.time), pt.total]))
    const planLabel = res.planStart > 0 ? format(new Date(res.planStart * 1000), 'MM-dd') : ''
    const shortTitle = res.title.length > 16 ? `${res.title.slice(0, 16)}…` : res.title
    const name = planLabel ? `${shortTitle} (${planLabel})` : shortTitle
    const color = palette[idx % palette.length]
    return {
      name,
      type: 'line',
      connectNulls: true,
      data: xAxisData.map((d) => pointMap.get(d) ?? null),
      itemStyle: { color },
      lineStyle: { color, width: 2 },
    }
  })

  return {
    ...base,
    xAxis: [{ type: 'category', data: xAxisData, axisLabel: { hideOverlap: true, margin: 10 } }],
    yAxis: [{ type: 'value', name: '预约人数', minInterval: 1, nameGap: 14, splitLine: { lineStyle: { color: theme.splitLine } } }],
    series,
  }
}
