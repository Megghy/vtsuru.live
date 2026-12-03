import { useQuery } from '@tanstack/react-query'
import type { GetApiLiveRankingParams } from '@vtsuru/api/generated'
import {
  EventDataTypes,
  type DanmakuModel,
  type ResponseLiveInfoModel,
  type ResponseLiveRankingEntryModel,
} from '@vtsuru/api/generated'
import { loadPersistedMarkersBetween, type DashboardMarker } from '@vtsuru/live-dashboard'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Checkbox,
  Empty,
  NumberField,
  Progress,
  Skeleton,
  StatMetric,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import type { EChartsCoreOption } from 'echarts'
import {
  BookmarkPlus,
  Clock,
  Copy,
  Download,
  Hand,
  MessageSquare,
  TrendingUp,
  Trophy,
  User,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet } from '../../../auth/account'
import { EChartBox } from '../../../components/EChartBox'
import { DEMO_LIVE_RANKING } from './demoData'
import {
  buildHighlightCommentText,
  buildHighlightSrtText,
  detectAutoHighlights,
  type HighlightEntry,
} from './liveHighlights'
import {
  copyTextWithToast,
  downloadTextFile,
  formatBiliOffset,
  formatDurationText,
  formatTimeHHmm,
  useIsDarkTheme,
} from './utils'

export interface LiveOverviewPanelProps {
  live: ResponseLiveInfoModel
  danmakus: DanmakuModel[]
  isDemoMode: boolean
}

interface TimeBucket {
  label: string
  timeRange: string
  danmakuCount: number
  income: number
}

function getRankBadgeClass(index: number): string {
  if (index === 0) return 'bg-amber-500 text-white'
  if (index === 1) return 'bg-slate-400 text-white'
  if (index === 2) return 'bg-amber-700 text-white'
  return 'bg-muted text-muted-foreground'
}

export function LiveOverviewPanel({ live, danmakus, isDemoMode }: LiveOverviewPanelProps) {
  const isDark = useIsDarkTheme()
  const [includeManualMarkers, setIncludeManualMarkers] = useState(true)
  const [includeAutoPeak, setIncludeAutoPeak] = useState(true)
  const [includeAutoSc, setIncludeAutoSc] = useState(true)
  const [includeAutoGuard, setIncludeAutoGuard] = useState(false)
  const [offsetAdjustSec, setOffsetAdjustSec] = useState(0)
  const [nowMs] = useState(() => Date.now())

  const rankingQuery = useQuery({
    queryKey: ['analytics', 'live-ranking', live.liveId, isDemoMode],
    enabled: Boolean(live.liveId),
    queryFn: async (): Promise<ResponseLiveRankingEntryModel[]> => {
      if (isDemoMode) return DEMO_LIVE_RANKING
      return studioGet<ResponseLiveRankingEntryModel[]>('/api/live/ranking', {
        params: { liveId: live.liveId, limit: 10 } satisfies GetApiLiveRankingParams,
      })
    },
  })

  const localMarkersQuery = useQuery({
    queryKey: ['analytics', 'live-markers', live.liveId, live.startAt, live.stopAt],
    enabled: Boolean(live.startAt),
    queryFn: async (): Promise<DashboardMarker[]> => {
      const start = Number(live.startAt) || 0
      if (!start || typeof indexedDB === 'undefined') return []
      const end = live.isFinish ? Number(live.stopAt) || start + 86_400_000 : Date.now()
      try {
        return await loadPersistedMarkersBetween(start, end)
      } catch {
        return []
      }
    },
  })

  const durationText = formatDurationText(live.startAt, live.stopAt, live.isFinish)

  const chatterStats = useMemo(() => {
    const chatters = new Set<string>()
    const payers = new Set<string>()
    for (const d of danmakus) {
      const uid = d.ouId || (d.uId ? String(d.uId) : '')
      if (!uid) continue
      if (d.type === EventDataTypes.Message) chatters.add(uid)
      if (
        (d.type === EventDataTypes.Gift ||
          d.type === EventDataTypes.SC ||
          d.type === EventDataTypes.Guard) &&
        (d.price || 0) > 0
      ) {
        payers.add(uid)
      }
    }
    const uniqueChatters = chatters.size || (live.danmakusCount > 0 ? 1 : 0)
    const avgDanmakuPerUser =
      uniqueChatters > 0 ? (live.danmakusCount / uniqueChatters).toFixed(1) : '0'
    return {
      uniqueChatters,
      uniquePayers: payers.size,
      avgDanmakuPerUser,
    }
  }, [danmakus, live.danmakusCount])

  const incomeBreakdown = useMemo(() => {
    let sc = 0
    let gift = 0
    let guard = 0
    let mysteryCount = 0
    let mysteryCost = 0
    let mysteryValue = 0

    for (const d of danmakus) {
      const price = d.price || 0
      if (d.type === EventDataTypes.SC) sc += price
      else if (d.type === EventDataTypes.Gift) {
        gift += price
        if (d.mysteryBoxName || (d.mysteryBoxPrice ?? 0) > 0) {
          mysteryCount += Math.max(1, d.num || 1)
          mysteryCost += price
          mysteryValue += d.mysteryBoxPrice ?? 0
        }
      } else if (d.type === EventDataTypes.Guard) {
        guard += price
      }
    }

    const total = live.totalIncome || sc + gift + guard || 0
    const scPercent = total > 0 ? Math.round((sc / total) * 100) : 0
    const giftPercent = total > 0 ? Math.round((gift / total) * 100) : 0
    const guardPercent = total > 0 ? Math.round((guard / total) * 100) : 0
    const mysteryProfit = Math.round((mysteryValue - mysteryCost) * 100) / 100

    return {
      sc: sc.toFixed(1),
      gift: gift.toFixed(1),
      guard: guard.toFixed(1),
      scPercent,
      giftPercent,
      guardPercent,
      mysteryCount,
      mysteryCost: mysteryCost.toFixed(1),
      mysteryValue: mysteryValue.toFixed(1),
      mysteryProfit,
    }
  }, [danmakus, live.totalIncome])

  const activityOption = useMemo<EChartsCoreOption | null>(() => {
    const start = Number(live.startAt) || 0
    if (!start || danmakus.length === 0) return null
    const end = live.isFinish ? Number(live.stopAt) || start + 3_600_000 : nowMs
    const span = Math.max(60_000, end - start)
    const bucketCount = Math.min(24, Math.max(12, Math.ceil(span / (10 * 60_000))))
    const bucketDuration = span / bucketCount

    const buckets: TimeBucket[] = Array.from({ length: bucketCount }, (_, i) => {
      const bStart = start + i * bucketDuration
      const bEnd = bStart + bucketDuration
      const sLabel = formatTimeHHmm(bStart)
      const eLabel = formatTimeHHmm(bEnd)
      return {
        label: sLabel,
        timeRange: `${sLabel} ~ ${eLabel}`,
        danmakuCount: 0,
        income: 0,
      }
    })

    for (const d of danmakus) {
      const t = Number(d.time) || 0
      if (t < start || t > end) continue
      const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((t - start) / bucketDuration)))
      const bucket = buckets[idx]
      if (!bucket) continue
      if (d.type === EventDataTypes.Message) bucket.danmakuCount++
      if ((d.price || 0) > 0) bucket.income += d.price || 0
    }

    const textColor = isDark ? '#a1a1aa' : '#52525b'
    const borderColor = isDark ? 'rgba(255,255,255,0.1)' : '#e4e4e7'

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        formatter: (rawParams: unknown) => {
          if (!Array.isArray(rawParams) || rawParams.length === 0) return ''
          const first = rawParams[0] as { dataIndex?: number }
          const bucket = buckets[first.dataIndex ?? 0]
          if (!bucket) return ''
          const incomeLine =
            bucket.income > 0 ? `<br/>打赏收益: <b>¥${bucket.income.toFixed(1)}</b>` : ''
          return `<div style="font-size:12px;"><b>${bucket.timeRange}</b><br/>弹幕数: <b>${bucket.danmakuCount} 条</b>${incomeLine}</div>`
        },
      },
      grid: { left: 36, right: 16, top: 18, bottom: 24 },
      xAxis: {
        type: 'category',
        data: buckets.map((b) => b.label),
        axisLine: { lineStyle: { color: borderColor } },
        axisLabel: { color: textColor, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: borderColor, opacity: 0.45 } },
        axisLabel: { color: textColor, fontSize: 10 },
      },
      series: [
        {
          name: '弹幕数',
          type: 'bar',
          barMaxWidth: 22,
          data: buckets.map((b) => ({
            value: b.danmakuCount,
            itemStyle: {
              color: b.income > 0 ? '#f59e0b' : '#23ade5',
              borderRadius: [3, 3, 0, 0],
            },
          })),
        },
      ],
    }
  }, [danmakus, isDark, live.isFinish, live.startAt, live.stopAt, nowMs])

  const localMarkers = useMemo(() => localMarkersQuery.data ?? [], [localMarkersQuery.data])

  const autoHighlights = useMemo(() => {
    const start = Number(live.startAt) || 0
    const end = live.isFinish ? Number(live.stopAt) || undefined : undefined
    return detectAutoHighlights(danmakus, start, end, { includeGuard: includeAutoGuard })
  }, [danmakus, includeAutoGuard, live.isFinish, live.startAt, live.stopAt])

  const mergedHighlights = useMemo<HighlightEntry[]>(() => {
    const list: HighlightEntry[] = []
    if (includeManualMarkers) {
      for (const m of localMarkers) {
        list.push({
          id: `marker-${m.id}`,
          timeMs: m.timestamp,
          label: m.username ? `${m.label} (${m.username})` : m.label,
          source: 'manual',
          author: m.username,
        })
      }
    }
    for (const item of autoHighlights) {
      if (item.source === 'auto-peak' && !includeAutoPeak) continue
      if (item.source === 'auto-sc' && !includeAutoSc) continue
      if (item.source === 'auto-guard' && !includeAutoGuard) continue
      list.push(item)
    }
    return list.toSorted((a, b) => a.timeMs - b.timeMs)
  }, [
    autoHighlights,
    includeAutoGuard,
    includeAutoPeak,
    includeAutoSc,
    includeManualMarkers,
    localMarkers,
  ])

  const handleCopyHighlightComment = async () => {
    const start = Number(live.startAt) || 0
    const text = buildHighlightCommentText(mergedHighlights, start, offsetAdjustSec)
    if (!text) {
      toast.warning('当前筛选下没有可导出的高光点')
      return
    }
    await copyTextWithToast(text, `已复制 ${mergedHighlights.length} 条 B 站时间轴评论`)
  }

  const handleDownloadHighlightSrt = () => {
    const start = Number(live.startAt) || 0
    const srt = buildHighlightSrtText(mergedHighlights, start, offsetAdjustSec)
    if (!srt) {
      toast.warning('当前筛选下没有可导出的高光点')
      return
    }
    downloadTextFile(srt, `live-highlights-${live.liveId || start}.srt`)
    toast.success('已导出 SRT 时间标记文件')
  }

  const rankingList = rankingQuery.data ?? []

  return (
    <div className="flex flex-col gap-3 w-full">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="直播历时"
          value={durationText}
          hint={`${formatTimeHHmm(live.startAt)} ~ ${live.isFinish ? formatTimeHHmm(live.stopAt) : '直播中'}`}
          icon={<Clock className="size-4" />}
        />
        <StatMetric
          label="弹幕总数 / 发言人数"
          value={`${live.danmakusCount.toLocaleString()} 条`}
          hint={`${chatterStats.uniqueChatters} 位独立观众 · 人均 ${chatterStats.avgDanmakuPerUser} 条`}
          icon={<MessageSquare className="size-4" />}
        />
        <StatMetric
          label="总打赏收益"
          value={`¥${live.totalIncome.toLocaleString()}`}
          hint={`${chatterStats.uniquePayers} 位付费观众打赏`}
          icon={<Wallet className="size-4 text-emerald-500" />}
        />
        <StatMetric
          label="总互动人次"
          value={`${live.interactionCount.toLocaleString()} 次`}
          hint="包含进场、点赞与关注"
          icon={<Hand className="size-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <SurfaceCard
          padding="sm"
          className="lg:col-span-8 flex flex-col gap-2"
        >
          <div className="flex-between pb-2 border-b border-border">
            <span className="text-sm font-semibold">弹幕热度时间轴走势</span>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <TrendingUp className="size-3.5" />
              金色柱代表该时段有打赏收益
            </span>
          </div>
          <EChartBox
            option={activityOption}
            heightClassName="h-44"
            emptyText="暂无详细时段弹幕事件"
          />
        </SurfaceCard>

        <SurfaceCard
          padding="sm"
          className="lg:col-span-4 flex flex-col gap-3"
        >
          <div className="text-sm font-semibold pb-2 border-b border-border">本场打赏构成</div>
          <div className="flex flex-col gap-3">
            <div className="space-y-1.5">
              <div className="flex-between text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2 rounded-full bg-amber-500" />
                  醒目留言 (SC)
                </span>
                <span className="font-mono font-medium">
                  ¥{incomeBreakdown.sc} ({incomeBreakdown.scPercent}%)
                </span>
              </div>
              <Progress value={incomeBreakdown.scPercent} />
            </div>

            <div className="space-y-1.5">
              <div className="flex-between text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  付费礼物
                </span>
                <span className="font-mono font-medium">
                  ¥{incomeBreakdown.gift} ({incomeBreakdown.giftPercent}%)
                </span>
              </div>
              <Progress value={incomeBreakdown.giftPercent} />
            </div>

            <div className="space-y-1.5">
              <div className="flex-between text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="size-2 rounded-full bg-indigo-500" />
                  大航海 / 舰长
                </span>
                <span className="font-mono font-medium">
                  ¥{incomeBreakdown.guard} ({incomeBreakdown.guardPercent}%)
                </span>
              </div>
              <Progress value={incomeBreakdown.guardPercent} />
            </div>

            {incomeBreakdown.mysteryCount > 0 ? (
              <div className="pt-2.5 border-t border-border/60 space-y-1 text-xs">
                <div className="flex-between">
                  <span className="text-muted-foreground">
                    盲盒统计 ({incomeBreakdown.mysteryCount} 个)
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      incomeBreakdown.mysteryProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {incomeBreakdown.mysteryProfit >= 0 ? '+' : '-'}¥
                    {Math.abs(incomeBreakdown.mysteryProfit).toFixed(1)}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground flex-between font-mono">
                  <span>投入 ¥{incomeBreakdown.mysteryCost}</span>
                  <span>爆出 ¥{incomeBreakdown.mysteryValue}</span>
                </div>
              </div>
            ) : null}
          </div>
        </SurfaceCard>
      </div>

      <SurfaceCard
        padding="sm"
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
          <div className="flex items-center gap-2">
            <BookmarkPlus className="size-4 text-primary" />
            <span className="text-sm font-semibold">高光时间轴与切片定位</span>
            <Badge
              variant="secondary"
              size="xs"
            >
              {mergedHighlights.length} 个标记
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                checked={includeManualMarkers}
                onCheckedChange={(v) => setIncludeManualMarkers(Boolean(v))}
              />
              <span>主动打点 ({localMarkers.length})</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                checked={includeAutoPeak}
                onCheckedChange={(v) => setIncludeAutoPeak(Boolean(v))}
              />
              <span>弹幕峰值</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                checked={includeAutoSc}
                onCheckedChange={(v) => setIncludeAutoSc(Boolean(v))}
              />
              <span>高额 SC</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <Checkbox
                checked={includeAutoGuard}
                onCheckedChange={(v) => setIncludeAutoGuard(Boolean(v))}
              />
              <span>上舰</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">片头偏移(秒)</span>
              <NumberField
                className="w-24"
                value={offsetAdjustSec}
                onValueChange={(v) => {
                  if (v !== null) setOffsetAdjustSec(v)
                }}
              />
            </div>
            <Button
              variant="outline"
              disabled={mergedHighlights.length === 0}
              onClick={() => void handleCopyHighlightComment()}
            >
              <Copy />
              复制评论区时间轴
            </Button>
            <Button
              disabled={mergedHighlights.length === 0}
              onClick={handleDownloadHighlightSrt}
            >
              <Download />
              导出剪映 .SRT 标记
            </Button>
          </div>
        </div>

        {mergedHighlights.length > 0 ? (
          <div className="max-h-48 overflow-y-auto scrollbar-thin grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs">
            {mergedHighlights.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-1.5"
              >
                <Badge
                  variant="outline"
                  size="xs"
                  className="font-mono shrink-0"
                >
                  {formatBiliOffset(item.timeMs - Number(live.startAt) + offsetAdjustSec * 1000)}
                </Badge>
                <span className="truncate flex-1">{item.label}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-4 text-center text-xs text-muted-foreground">
            暂无高光点（直播期间在中控台打点，或勾选弹幕峰值 / SC 自动识别）
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard
        padding="sm"
        className="space-y-3"
      >
        <div className="flex-between pb-2 border-b border-border">
          <span className="text-sm font-semibold">本场打赏贡献榜 (Top 10)</span>
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <Trophy className="size-3.5 text-amber-500" />
            基于观众打赏总额排行
          </span>
        </div>

        {rankingQuery.isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton
                key={i}
                className="h-14 w-full rounded-lg"
              />
            ))}
          </div>
        ) : rankingList.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {rankingList.map((rank, idx) => (
              <div
                key={rank.ouId || `${rank.uName}-${idx}`}
                className="flex items-center gap-2.5 p-2 rounded-lg border border-border bg-card/50"
              >
                <div
                  className={`size-5 rounded flex-center text-[11px] font-bold shrink-0 ${getRankBadgeClass(idx)}`}
                >
                  {idx + 1}
                </div>
                <Avatar className="size-8">
                  <AvatarImage src={rank.uFace ?? ''} />
                  <AvatarFallback>
                    <User className="size-4" />
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate">{rank.uName}</div>
                  <div className="text-xs font-mono font-semibold text-emerald-500 tabular-nums">
                    ¥{rank.totalPaid.toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-6 flex-center">
            <Empty description="本场直播暂无观众打赏记录" />
          </div>
        )}
      </SurfaceCard>
    </div>
  )
}
