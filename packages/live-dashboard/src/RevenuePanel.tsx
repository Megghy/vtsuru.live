import { Badge, Button, Empty, SimpleTooltip, StatusBadge, cn } from '@vtsuru/ui'
import dayjs from 'dayjs'
import { ArrowDownWideNarrow, Check, Clock, Crown, Gift, MessageSquareHeart } from 'lucide-react'
import { useMemo } from 'react'

import { guardLevelLabel, type DashboardEvent } from './types'

export interface RevenuePanelProps {
  mode: 'sc' | 'gift'
  events: readonly DashboardEvent[]
  sortBy: 'time' | 'price'
  hideRead: boolean
  onChangeSortBy: (sortBy: 'time' | 'price') => void
  onToggleHideRead: () => void
  onMarkRead: (ids: readonly string[], read: boolean) => void
  onMarkAllRead: (ids: readonly string[]) => void
}

function getScTierClass(price = 0): string {
  if (price >= 500) return 'border-l-2 border-l-rose-600 bg-rose-500/12'
  if (price >= 100) return 'border-l-2 border-l-amber-500 bg-amber-500/10'
  if (price >= 50) return 'border-l-2 border-l-sky-500 bg-sky-500/10'
  return 'border-l-2 border-l-emerald-500 bg-emerald-500/8'
}

export function RevenuePanel({
  mode,
  events,
  sortBy,
  hideRead,
  onChangeSortBy,
  onToggleHideRead,
  onMarkRead,
  onMarkAllRead,
}: RevenuePanelProps) {
  const filtered = useMemo(() => {
    const base = events.filter((ev) => {
      if (mode === 'sc') {
        return ev.type === 'sc' || ev.type === 'guard'
      }
      return ev.type === 'gift'
    })
    const visible = hideRead ? base.filter((ev) => !ev.read) : base
    return visible.toSorted((a, b) => {
      if (sortBy === 'price') {
        return (b.price ?? 0) - (a.price ?? 0) || b.timestamp - a.timestamp
      }
      return b.timestamp - a.timestamp
    })
  }, [events, hideRead, mode, sortBy])

  const summary = useMemo(() => {
    let totalPrice = 0
    let blindBoxCost = 0
    let blindBoxValue = 0
    let blindBoxCount = 0

    for (const ev of filtered) {
      totalPrice += ev.price ?? 0
      if (ev.costPrice !== undefined) {
        blindBoxCount += 1
        blindBoxCost += ev.costPrice
        blindBoxValue += ev.price ?? 0
      }
    }

    return {
      totalPrice,
      blindBoxCount,
      blindBoxProfit: Number((blindBoxValue - blindBoxCost).toFixed(1)),
    }
  }, [filtered])

  const unreadIds = useMemo(() => filtered.filter((ev) => !ev.read).map((ev) => ev.id), [filtered])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border bg-muted/25 px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="secondary"
            className="tabular-nums"
          >
            合计 ¥{summary.totalPrice.toFixed(1)}
          </Badge>
          {mode === 'gift' && summary.blindBoxCount > 0 && (
            <StatusBadge tone={summary.blindBoxProfit >= 0 ? 'success' : 'danger'}>
              盲盒盈亏 {summary.blindBoxProfit >= 0 ? '+' : ''}¥{summary.blindBoxProfit.toFixed(1)}
            </StatusBadge>
          )}
        </div>

        <div className="flex items-center gap-1">
          <SimpleTooltip
            content={
              sortBy === 'time'
                ? '当前按时间排序，点击切换按金额'
                : '当前按金额排序，点击切换按时间'
            }
          >
            <Button
              variant="outline"
              size="xs"
              onClick={() => onChangeSortBy(sortBy === 'time' ? 'price' : 'time')}
            >
              {sortBy === 'time' ? <Clock /> : <ArrowDownWideNarrow />}
              {sortBy === 'time' ? '按时间' : '按金额'}
            </Button>
          </SimpleTooltip>

          <Button
            variant={hideRead ? 'secondary' : 'outline'}
            size="xs"
            onClick={onToggleHideRead}
          >
            {hideRead ? '仅未读' : '全部'}
          </Button>

          {unreadIds.length > 0 && (
            <SimpleTooltip content="将当前列表未读项全部标为已读">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => onMarkAllRead(unreadIds)}
              >
                <Check />
                全读
              </Button>
            </SimpleTooltip>
          )}
        </div>
      </div>

      <div className="scrollbar-thin max-h-80 flex-1 divide-y divide-border/60 overflow-y-auto">
        {filtered.length === 0 ? (
          <Empty
            icon={
              mode === 'sc' ? (
                <MessageSquareHeart className="size-5" />
              ) : (
                <Gift className="size-5" />
              )
            }
            title={mode === 'sc' ? '暂无醒目留言或上舰记录' : '暂无礼物记录'}
          />
        ) : (
          filtered.map((item) => {
            const profit =
              item.costPrice !== undefined
                ? Number(((item.price ?? 0) - item.costPrice).toFixed(1))
                : undefined
            const guardText = guardLevelLabel(item.guardLevel)

            return (
              <div
                key={item.id}
                onDoubleClick={() => onMarkRead([item.id], !item.read)}
                className={cn(
                  'flex items-start justify-between gap-2 px-3 py-2 text-xs transition-colors hover:bg-accent/40',
                  mode === 'sc' && getScTierClass(item.price),
                  item.read && 'opacity-50',
                )}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.type === 'guard' && <Crown className="size-3.5 text-sky-500" />}
                    <span className="font-medium text-foreground">{item.username}</span>
                    {guardText && <Badge variant="secondary">{guardText}</Badge>}
                    {item.price !== undefined && (
                      <Badge variant={item.type === 'sc' ? 'destructive' : 'default'}>
                        ¥{item.price.toFixed(1)}
                      </Badge>
                    )}
                    {item.giftName && (
                      <Badge variant="outline">
                        {item.giftName}
                        {item.giftCount && item.giftCount > 1 ? ` x${item.giftCount}` : ''}
                      </Badge>
                    )}
                    {profit !== undefined && (
                      <StatusBadge tone={profit >= 0 ? 'success' : 'danger'}>
                        {item.blindBoxName ? `${item.blindBoxName} ` : '盲盒 '}
                        {profit >= 0 ? '+' : ''}¥{profit.toFixed(1)}
                      </StatusBadge>
                    )}
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {dayjs(item.timestamp).format('HH:mm:ss')}
                    </span>
                  </div>

                  {item.message && (
                    <p className="m-0 break-words leading-relaxed text-foreground/90">
                      {item.message}
                    </p>
                  )}
                </div>

                <SimpleTooltip content={item.read ? '标为未读' : '标为已读'}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onMarkRead([item.id], !item.read)}
                    aria-label={item.read ? '标为未读' : '标为已读'}
                  >
                    <Check className={cn(item.read && 'text-emerald-500')} />
                  </Button>
                </SimpleTooltip>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
