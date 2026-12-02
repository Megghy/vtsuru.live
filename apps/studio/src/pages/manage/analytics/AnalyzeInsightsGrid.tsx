import type { AnalyzeAreaStat, AnalyzeSessionItem } from '@vtsuru/api/generated'
import { Badge, SimpleTooltip, SurfaceCard, ToggleGroup, ToggleGroupItem } from '@vtsuru/ui'
import { Calendar, LayoutGrid, Sparkles, Star, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'

import type { AnalyzeDayOfWeekStat, UnifiedSummary } from './analyzeRange'
import { formatDate, formatNumber } from './utils'

type TopSessionTab = 'income' | 'danmaku' | 'duration'

export function AnalyzeInsightsGrid({
  summary,
  dayOfWeekStats,
  areaStats,
  sessions,
}: {
  summary: UnifiedSummary
  dayOfWeekStats: AnalyzeDayOfWeekStat[]
  areaStats: AnalyzeAreaStat[]
  sessions: AnalyzeSessionItem[]
}) {
  const [activeTopSessionTab, setActiveTopSessionTab] = useState<TopSessionTab>('income')

  const bestDayInsight = useMemo(() => {
    const active = dayOfWeekStats.filter((d) => d.liveDaysCount > 0)
    if (active.length === 0) return null
    return {
      income: active.toSorted((a, b) => b.avgIncome - a.avgIncome)[0]!,
      danmaku: active.toSorted((a, b) => b.avgDanmaku - a.avgDanmaku)[0]!,
    }
  }, [dayOfWeekStats])

  const topSessions = useMemo(() => {
    switch (activeTopSessionTab) {
      case 'income':
        return sessions.toSorted((a, b) => b.totalIncome - a.totalIncome).slice(0, 5)
      case 'danmaku':
        return sessions.toSorted((a, b) => b.danmakuCount - a.danmakuCount).slice(0, 5)
      case 'duration':
        return sessions.toSorted((a, b) => b.liveMinutes - a.liveMinutes).slice(0, 5)
    }
  }, [activeTopSessionTab, sessions])

  const pct = (part: number) =>
    summary.grandTotalIncome > 0 ? ((part / summary.grandTotalIncome) * 100).toFixed(1) : '0'

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <SurfaceCard
          padding="md"
          className="space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Wallet className="size-4 text-amber-500" />
            <span>{summary.titlePrefix}收入结构与变现盘面</span>
          </div>

          <div className="space-y-2">
            <div className="flex-between p-2 rounded bg-muted/40 border border-border text-xs">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-amber-500" />
                <span>普通打赏礼物</span>
              </div>
              <div className="font-mono font-semibold">
                ¥{formatNumber(summary.giftIncome)}
                <span className="text-muted-foreground font-normal ml-1">
                  ({pct(summary.giftIncome)}%)
                </span>
              </div>
            </div>

            <div className="flex-between p-2 rounded bg-muted/40 border border-border text-xs">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-orange-500" />
                <span>醒目留言 (SC)</span>
              </div>
              <div className="font-mono font-semibold">
                ¥{formatNumber(summary.scIncome)}
                <span className="text-muted-foreground font-normal ml-1">
                  ({pct(summary.scIncome)}%)
                </span>
              </div>
            </div>

            {summary.guardIncome > 0 ? (
              <div className="flex-between p-2 rounded bg-muted/40 border border-border text-xs">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-blue-500" />
                  <span>直播大航海</span>
                </div>
                <div className="font-mono font-semibold">
                  ¥{formatNumber(summary.guardIncome)}
                  <span className="text-muted-foreground font-normal ml-1">
                    ({pct(summary.guardIncome)}%)
                  </span>
                </div>
              </div>
            ) : null}

            {summary.offlineIncome > 0 ? (
              <div className="flex-between p-2 rounded bg-muted/40 border border-border text-xs">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-emerald-500" />
                  <span>下播/未开播支持</span>
                </div>
                <div className="font-mono font-semibold text-emerald-500">
                  ¥{formatNumber(summary.offlineIncome)}
                  <span className="text-muted-foreground font-normal ml-1">
                    ({pct(summary.offlineIncome)}%)
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="pt-2 border-t border-border space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">观众变现转化</span>
            <div className="space-y-1 text-xs">
              <div className="flex-between text-muted-foreground text-[11px]">
                <span>互动观众: {formatNumber(summary.interactionUsers)} 人</span>
                <span>100%</span>
              </div>
              <div className="h-2 rounded bg-blue-500/20 overflow-hidden">
                <div className="h-full bg-blue-500 w-full" />
              </div>

              <div className="flex-between text-muted-foreground text-[11px] pt-1">
                <span>付费观众: {formatNumber(summary.payingUsers)} 人</span>
                <span className="text-purple-500 font-semibold">
                  {summary.payingRate.toFixed(1)}% 转化
                </span>
              </div>
              <div className="h-2 rounded bg-purple-500/20 overflow-hidden">
                <div
                  className="h-full bg-purple-500"
                  style={{ width: `${Math.max(5, Math.min(100, summary.payingRate))}%` }}
                />
              </div>
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-3"
        >
          <div className="flex-between">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Calendar className="size-4 text-brand" />
              <span>周开播习惯与黄金日</span>
            </div>
            {bestDayInsight ? (
              <Badge
                variant="brand"
                size="xs"
              >
                黄金日: {bestDayInsight.income.dayName}
              </Badge>
            ) : null}
          </div>

          <div className="grid grid-cols-7 gap-1.5 pt-2 text-center text-xs">
            {dayOfWeekStats.map((item) => {
              const isBest = bestDayInsight?.income.dayOfWeek === item.dayOfWeek
              const incomePct =
                bestDayInsight && bestDayInsight.income.avgIncome > 0
                  ? (item.avgIncome / bestDayInsight.income.avgIncome) * 100
                  : 0
              const danmakuPct =
                bestDayInsight && bestDayInsight.danmaku.avgDanmaku > 0
                  ? (item.avgDanmaku / bestDayInsight.danmaku.avgDanmaku) * 100
                  : 0
              return (
                <div
                  key={item.dayOfWeek}
                  className={`p-1.5 rounded border flex flex-col items-center justify-between h-28 ${
                    isBest ? 'border-brand/40 bg-brand/5' : 'border-border/50 bg-muted/20'
                  }`}
                >
                  <span className="font-semibold text-[11px]">{item.dayName}</span>
                  <div className="flex items-end gap-1 h-14 w-full justify-center">
                    <SimpleTooltip content={`场均收益 ¥${item.avgIncome.toFixed(0)}`}>
                      <div
                        className="w-2 rounded-t bg-amber-500"
                        style={{ height: `${incomePct}%` }}
                      />
                    </SimpleTooltip>
                    <SimpleTooltip content={`场均弹幕 ${item.avgDanmaku.toFixed(0)}`}>
                      <div
                        className="w-2 rounded-t bg-emerald-500"
                        style={{ height: `${danmakuPct}%` }}
                      />
                    </SimpleTooltip>
                  </div>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    ¥{Math.round(item.avgIncome)}
                  </span>
                </div>
              )
            })}
          </div>

          {bestDayInsight ? (
            <div className="p-2 rounded bg-brand/5 border border-brand/20 text-xs text-foreground flex items-center gap-2">
              <Sparkles className="size-4 text-brand shrink-0" />
              <span>
                <strong>{bestDayInsight.income.dayName}</strong> 场均收益最高 (¥
                {bestDayInsight.income.avgIncome.toFixed(1)})，建议将关键活动安排在该日。
              </span>
            </div>
          ) : null}
        </SurfaceCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <SurfaceCard
          padding="md"
          className="space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <LayoutGrid className="size-4 text-brand" />
            <span>{summary.titlePrefix}直播分区效能</span>
          </div>

          {areaStats.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-8">
              当前区间无分区直播记录
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto scrollbar-thin pr-1">
              {areaStats.map((area) => (
                <div
                  key={`${area.parentArea}-${area.area}`}
                  className="p-2.5 rounded-lg border border-border bg-card/60 flex-between text-xs"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        {area.parentArea}
                      </Badge>
                      <span className="font-semibold">{area.area}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      {area.sessionCount} 场直播 · {(area.totalLiveMinutes / 60).toFixed(1)} 小时 ·
                      场均 {formatNumber(area.avgDanmaku)} 弹幕
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="font-bold text-amber-500">
                      ¥{formatNumber(area.totalIncome)}
                    </span>
                    <span className="text-[10px] text-muted-foreground block">
                      场均 ¥{area.avgIncome.toFixed(0)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard
          padding="md"
          className="space-y-3"
        >
          <div className="flex-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Star className="size-4 text-amber-500" />
              <span>单场直播高光 TOP 5</span>
            </div>

            <ToggleGroup
              value={[activeTopSessionTab]}
              onValueChange={(vals) => {
                const next = vals[0] as TopSessionTab | undefined
                if (next) setActiveTopSessionTab(next)
              }}
            >
              <ToggleGroupItem value="income">最高收益</ToggleGroupItem>
              <ToggleGroupItem value="danmaku">最密弹幕</ToggleGroupItem>
              <ToggleGroupItem value="duration">最长开播</ToggleGroupItem>
            </ToggleGroup>
          </div>

          {sessions.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-8">暂无单场直播记录</div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto scrollbar-thin pr-1">
              {topSessions.map((session, idx) => (
                <div
                  key={session.id}
                  className="p-2.5 rounded-lg border border-border bg-card/60 flex items-center gap-2.5 text-xs"
                >
                  <div
                    className={`size-5 rounded flex-center font-bold text-[11px] shrink-0 ${
                      idx === 0
                        ? 'bg-amber-500 text-black'
                        : idx === 1
                          ? 'bg-slate-400 text-black'
                          : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {idx + 1}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <SimpleTooltip content={session.title}>
                        <span className="font-semibold truncate">{session.title}</span>
                      </SimpleTooltip>
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        {session.area}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {formatDate(session.startTime)} · {(session.liveMinutes / 60).toFixed(1)} 小时
                    </div>
                  </div>

                  <div className="text-right font-mono shrink-0">
                    {activeTopSessionTab === 'income' ? (
                      <>
                        <span className="font-bold text-amber-500">
                          ¥{formatNumber(session.totalIncome)}
                        </span>
                        <span className="text-[10px] text-muted-foreground block">
                          {formatNumber(session.danmakuCount)} 条弹幕
                        </span>
                      </>
                    ) : activeTopSessionTab === 'danmaku' ? (
                      <>
                        <span className="font-bold text-emerald-500">
                          {formatNumber(session.danmakuCount)} 条
                        </span>
                        <span className="text-[10px] text-muted-foreground block">
                          ¥{formatNumber(session.totalIncome)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-bold text-purple-500">
                          {(session.liveMinutes / 60).toFixed(1)} 小时
                        </span>
                        <span className="text-[10px] text-muted-foreground block">
                          ¥{formatNumber(session.totalIncome)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  )
}
