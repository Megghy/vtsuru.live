import { unwrapOk } from '@vtsuru/api'
import { EventDataTypes, type FanDanmakuItem, type FanDetailResponse } from '@vtsuru/api/generated'
import { getApiFanProfileDanmakus } from '@vtsuru/api/generated/fan-profile'
import { usePlatform } from '@vtsuru/platform'
import {
  Badge,
  Button,
  Empty,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@vtsuru/ui'
import type { EChartsCoreOption } from 'echarts'
import {
  BarChart3,
  Coins,
  ExternalLink,
  Gift,
  Heart,
  MessageSquare,
  Music,
  ShoppingBag,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { EChartBox } from '../EChartBox'
import { formatDateTime } from './types'

function eventTypeLabel(t: EventDataTypes): string {
  switch (t) {
    case EventDataTypes.Guard:
      return '上舰'
    case EventDataTypes.SC:
      return 'SC'
    case EventDataTypes.Gift:
      return '礼物'
    case EventDataTypes.Message:
      return '弹幕'
    case EventDataTypes.Enter:
      return '进场'
    case EventDataTypes.Follow:
      return '关注'
    case EventDataTypes.Like:
      return '点赞'
    default:
      return '互动'
  }
}

export function FanRecordsTab({
  detail,
  isDemoMode,
  formatPrice,
  openPoints,
  openLive,
}: {
  detail: FanDetailResponse
  isDemoMode: boolean
  formatPrice: (price: number) => string
  openPoints: () => void
  openLive: (id: string) => void
}) {
  const platform = usePlatform()
  const [dmFilterType, setDmFilterType] = useState<string>('all')
  const [dmList, setDmList] = useState<FanDanmakuItem[]>(() => [...(detail.recentDanmakus ?? [])])
  const [dmLoading, setDmLoading] = useState(false)
  const [dmHasMore, setDmHasMore] = useState(() => (detail.recentDanmakus?.length ?? 0) >= 60)

  const recentLivesChrono = useMemo(
    () => (detail.recentLives ?? []).slice(0, 12).toReversed(),
    [detail.recentLives],
  )

  const chartOption = useMemo<EChartsCoreOption | null>(() => {
    if (recentLivesChrono.length === 0) return null
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      grid: { left: 28, right: 12, top: 18, bottom: 26 },
      xAxis: {
        type: 'category',
        data: recentLivesChrono.map((l) => (l.startDate ? l.startDate.slice(5, 10) : '-')),
        axisLabel: { fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { fontSize: 10 },
        splitLine: { lineStyle: { opacity: 0.15 } },
      },
      series: [
        {
          name: '互动次数',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: '#23ade5', borderRadius: [4, 4, 0, 0] },
          data: recentLivesChrono.map((l) => ({
            value: l.interactCount || l.danmakuCount || 0,
            liveId: l.liveId,
          })),
        },
      ],
    }
  }, [recentLivesChrono])

  const loadDanmakus = async (reset: boolean, nextType: string) => {
    if (dmLoading) return
    setDmLoading(true)
    try {
      const offset = reset ? 0 : dmList.length
      if (isDemoMode) {
        const typeNum = nextType === 'all' ? null : Number(nextType)
        const base = detail.recentDanmakus ?? []
        const filtered =
          typeNum === null ? base : base.filter((item) => item.type === (typeNum as EventDataTypes))
        setDmList(filtered)
        setDmHasMore(false)
      } else {
        const typeParam = nextType === 'all' ? undefined : (Number(nextType) as EventDataTypes)
        const res = await getApiFanProfileDanmakus({
          ouid: detail.canonicalOUId,
          type: typeParam,
          limit: 60,
          offset,
        })
        const data = unwrapOk(res) ?? []
        setDmList((prev) => (reset ? data : [...prev, ...data]))
        setDmHasMore(data.length >= 60)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载互动明细失败')
    } finally {
      setDmLoading(false)
    }
  }

  useEffect(() => {
    // Sync only when filter changes after mount is handled in onValueChange
  }, [])

  const handleFilterChange = (val: string | null) => {
    if (!val) return
    setDmFilterType(val)
    void loadDanmakus(true, val)
  }

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Coins className="size-3.5 text-amber-500" />
          {detail.point ? (
            <span>
              当前积分{' '}
              <strong className="tabular-nums text-foreground">
                {Math.round(detail.point.point)}
              </strong>{' '}
              · 累计签到{' '}
              <strong className="tabular-nums text-foreground">
                {detail.point.totalCheckInDays}
              </strong>{' '}
              天
            </span>
          ) : (
            <span>暂无积分签到记录</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="xs"
            variant="outline"
            onClick={openPoints}
          >
            积分与订单管理
          </Button>
          {detail.uId ? (
            <Button
              size="xs"
              variant="outline"
              onClick={() => void platform.openExternal(`https://space.bilibili.com/${detail.uId}`)}
            >
              <ExternalLink className="size-3" />
              B 站空间
            </Button>
          ) : null}
        </div>
      </div>

      {chartOption ? (
        <div className="space-y-2 rounded-lg border border-border bg-card p-3">
          <div className="flex-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <BarChart3 className="size-3.5 text-primary" />近 {recentLivesChrono.length}{' '}
              场互动趋势
            </div>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              累计参与 {detail.liveCount} 场 · 共 {detail.interactCount} 次互动
            </span>
          </div>
          <EChartBox
            option={chartOption}
            heightClassName="h-44"
            onChartReady={(chart) => {
              chart.off('click')
              chart.on('click', (params: unknown) => {
                const liveId = (params as { data?: { liveId?: string } })?.data?.liveId
                if (liveId) {
                  openLive(liveId)
                }
              })
            }}
          />
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <MessageSquare className="size-3.5 text-[var(--brand)]" />
            历史互动明细
          </div>
          <Select
            value={dmFilterType}
            onValueChange={handleFilterChange}
          >
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem value={String(EventDataTypes.Message)}>弹幕</SelectItem>
              <SelectItem value={String(EventDataTypes.SC)}>醒目留言</SelectItem>
              <SelectItem value={String(EventDataTypes.Gift)}>礼物</SelectItem>
              <SelectItem value={String(EventDataTypes.Guard)}>大航海</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {dmList.length > 0 ? (
          <div className="max-h-[280px] divide-y divide-border overflow-y-auto rounded-md border border-border scrollbar-thin">
            {dmList.map((dm, idx) => (
              <div
                key={`${dm.time}-${idx}`}
                className="flex items-start gap-2 px-2.5 py-1.5 text-xs"
              >
                <Badge
                  variant="secondary"
                  size="xs"
                  className="mt-0.5 shrink-0"
                >
                  {eventTypeLabel(dm.type)}
                </Badge>
                <div className="min-w-0 flex-1">
                  <span className="wrap-anywhere text-foreground">
                    {dm.message || (dm.mysteryBoxName ? `盲盒 ${dm.mysteryBoxName}` : '-')}
                  </span>
                  {dm.price > 0 ? (
                    <span className="ml-1.5 text-[11px] font-medium tabular-nums text-amber-600 dark:text-amber-400">
                      {formatPrice(dm.price)}
                    </span>
                  ) : null}
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {formatDateTime(dm.time)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <Empty description="暂无匹配的历史互动明细" />
        )}

        {dmHasMore ? (
          <Button
            variant="outline"
            size="xs"
            className="w-full"
            disabled={dmLoading}
            onClick={() => void loadDanmakus(false, dmFilterType)}
          >
            {dmLoading ? '加载中...' : '加载更多历史弹幕'}
          </Button>
        ) : null}
      </div>

      {detail.recentLives.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Gift className="size-3.5 text-muted-foreground" />
            近期参与场次（{detail.recentLives.length}）
          </div>
          <div className="divide-y divide-border rounded-md border border-border">
            {detail.recentLives.slice(0, 12).map((live) => (
              <Button
                key={live.liveId}
                variant="ghost"
                className="h-auto w-full justify-between rounded-none px-2.5 py-2 text-left font-normal"
                onClick={() => openLive(live.liveId)}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{live.title || '未命名直播'}</div>
                  <div className="text-[11px] tabular-nums text-muted-foreground">
                    {formatDateTime(live.startDate)}
                  </div>
                </div>
                <div className="shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
                  <div>
                    弹幕 {live.danmakuCount} · 互动 {live.interactCount}
                  </div>
                  {live.totalPrice > 0 ? (
                    <div className="font-medium text-amber-600 dark:text-amber-400">
                      {formatPrice(live.totalPrice)}
                    </div>
                  ) : null}
                </div>
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {detail.recentSongRequests.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Music className="size-3.5 text-muted-foreground" />
            点歌历史（{detail.recentSongRequests.length}）
          </div>
          <div className="flex flex-wrap gap-1.5">
            {detail.recentSongRequests.slice(0, 15).map((s) => (
              <Badge
                key={s.id}
                variant="secondary"
              >
                {s.songName}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}

      {detail.recentOrders.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <ShoppingBag className="size-3.5 text-muted-foreground" />
            商城兑换 / 舰礼订单（{detail.recentOrders.length}）
          </div>
          <div className="divide-y divide-border rounded-md border border-border">
            {detail.recentOrders.map((o) => (
              <div
                key={o.id}
                className="flex-between gap-2 px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium">
                    {o.goodsName} ×{o.count}
                  </span>
                  {o.remark ? (
                    <p className="truncate text-[11px] text-muted-foreground">备注：{o.remark}</p>
                  ) : null}
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {formatDateTime(o.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {detail.recentQAs.length > 0 ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Heart className="size-3.5 text-muted-foreground" />
            非匿名提问箱记录（{detail.recentQAs.length}）
          </div>
          <div className="space-y-1.5">
            {detail.recentQAs.map((q) => (
              <div
                key={q.id}
                className="space-y-1 rounded-md border border-border bg-card p-2.5 text-xs"
              >
                <p className="wrap-anywhere text-foreground">Q: {q.question}</p>
                {q.answer ? (
                  <p className="wrap-anywhere text-muted-foreground">A: {q.answer}</p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
