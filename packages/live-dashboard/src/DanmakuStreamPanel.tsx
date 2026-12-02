import { useVirtualizer } from '@tanstack/react-virtual'
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Empty,
  SimpleTooltip,
  StatusBadge,
  cn,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Ban,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Filter,
  Flame,
  Heart,
  LogIn,
  MessageSquare,
  MoreHorizontal,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { DanmakuPulseResult } from './search'
import { guardLevelLabel, type CollapsedDashboardEvent, type DashboardEvent } from './types'

export interface DanmakuStreamPanelProps {
  events: readonly CollapsedDashboardEvent[]
  interactionEvents: readonly DashboardEvent[]
  pulse: DanmakuPulseResult
  autoScroll: boolean
  showInteractionStrip: boolean
  canBanUser: boolean
  onToggleInteractionStrip: () => void
  onMarkRead: (ids: readonly string[], read: boolean) => void
  onMarkHighlight: (event: DashboardEvent) => void
  onFilterByUser: (uid: number, username: string) => void
  onBlockUser: (uid: number, username: string) => void
  onBanUser?: (uid: number, username: string) => void
  onApplyKeywordFilter: (word: string) => void
}

function getEventAccentClass(event: DashboardEvent): string {
  if (event.highlighted) {
    return 'border-l-2 border-l-amber-500 bg-amber-500/8'
  }
  switch (event.type) {
    case 'sc':
      return 'border-l-2 border-l-rose-500 bg-rose-500/8'
    case 'guard':
      return 'border-l-2 border-l-sky-500 bg-sky-500/8'
    case 'gift':
      return 'border-l-2 border-l-amber-500/70 bg-amber-500/5'
    default:
      return ''
  }
}

async function copyEventToClipboard(event: DashboardEvent): Promise<void> {
  const text = event.message
    ? `${event.username}: ${event.message}`
    : `${event.username} ${event.giftName ?? event.type}`
  try {
    await navigator.clipboard.writeText(text)
    toast.success('已复制弹幕内容')
  } catch {
    toast.error('复制失败，请检查剪贴板权限')
  }
}

export function DanmakuStreamPanel({
  events,
  interactionEvents,
  pulse,
  autoScroll,
  showInteractionStrip,
  canBanUser,
  onToggleInteractionStrip,
  onMarkRead,
  onMarkHighlight,
  onFilterByUser,
  onBlockUser,
  onBanUser,
  onApplyKeywordFilter,
}: DanmakuStreamPanelProps) {
  'use no memo'
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [contextMenuRowId, setContextMenuRowId] = useState<string | null>(null)

  // oxlint-disable-next-line react-hooks/incompatible-library react/incompatible-library
  const virtualizer = useVirtualizer({
    count: events.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const item = events[index]
      if (!item) return 54
      if (item.type === 'sc') return 72
      return item.message && item.message.length > 36 ? 66 : 48
    },
    overscan: 8,
  })

  useEffect(() => {
    if (!autoScroll || events.length === 0) return
    virtualizer.scrollToIndex(events.length - 1, { align: 'end' })
  }, [autoScroll, events.length, virtualizer])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {(pulse.isSpike || pulse.hotWords.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-muted/25 px-3 py-1.5">
          {pulse.isSpike && (
            <StatusBadge
              tone="warning"
              pulse
            >
              弹幕突增 {pulse.spikeRatio}x
            </StatusBadge>
          )}
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Flame className="size-3 text-amber-500" />
            热词
          </span>
          {pulse.hotWords.map((item) => (
            <Button
              key={item.word}
              variant="secondary"
              size="xs"
              onClick={() => onApplyKeywordFilter(item.word)}
            >
              <span>{item.word}</span>
              <span className="tabular-nums text-muted-foreground">{item.count}</span>
            </Button>
          ))}
        </div>
      )}

      <div
        ref={scrollRef}
        className="scrollbar-thin relative min-h-[340px] flex-1 overflow-y-auto"
      >
        {events.length === 0 ? (
          <Empty
            icon={<MessageSquare className="size-6" />}
            title="暂无符合条件的弹幕"
            description="可点击顶部「启动演示流」模拟实时弹幕，或清空搜索条件"
          />
        ) : (
          <div
            className="relative w-full"
            style={{ height: `${virtualizer.getTotalSize()}px` }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const item = events[virtualRow.index]
              if (!item) return null
              const guardText = guardLevelLabel(item.guardLevel)
              const isMenuOpen = contextMenuRowId === item.id

              return (
                <div
                  key={item.id}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                  onDoubleClick={() => onMarkRead(item.collapsedIds, !item.read)}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    setContextMenuRowId(item.id)
                  }}
                  className={cn(
                    'group absolute top-0 left-0 flex w-full items-start gap-2 border-b border-border/60 px-3 py-2 text-xs transition-colors hover:bg-accent/40',
                    getEventAccentClass(item),
                    item.read && 'opacity-50',
                  )}
                >
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                    {dayjs(item.latestTimestamp).format('HH:mm:ss')}
                  </span>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.medalName && (
                        <Badge
                          variant="outline"
                          className="border-[var(--brand)]/35 bg-[var(--brand)]/10 text-[var(--brand)]"
                        >
                          {item.medalName}
                          {item.medalLevel !== undefined ? ` ${item.medalLevel}` : ''}
                        </Badge>
                      )}
                      {guardText && <Badge variant="secondary">{guardText}</Badge>}
                      {item.isAdmin && <Badge variant="outline">房管</Badge>}
                      <span className="font-medium text-foreground">{item.username}</span>
                      {item.type === 'sc' && item.price !== undefined && (
                        <Badge variant="destructive">SC ¥{item.price}</Badge>
                      )}
                      {item.type === 'gift' && (
                        <Badge variant="secondary">
                          {item.giftName ?? '礼物'}
                          {item.giftCount && item.giftCount > 1 ? ` x${item.giftCount}` : ''}
                          {item.price !== undefined ? ` · ¥${item.price}` : ''}
                        </Badge>
                      )}
                      {item.type === 'guard' && item.price !== undefined && (
                        <Badge variant="default">上舰 ¥{item.price}</Badge>
                      )}
                      {item.repeatCount > 1 && <Badge variant="outline">x{item.repeatCount}</Badge>}
                      {item.highlighted && (
                        <Sparkles className="size-3.5 shrink-0 text-amber-500" />
                      )}
                    </div>

                    {item.message && (
                      <p className="m-0 break-words leading-relaxed text-foreground/90">
                        {item.message}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-75 transition-opacity group-hover:opacity-100">
                    <SimpleTooltip content={item.read ? '标为未读' : '标为已读（也可双击行）'}>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => onMarkRead(item.collapsedIds, !item.read)}
                        aria-label={item.read ? '标为未读' : '标为已读'}
                      >
                        <Check className={cn(item.read && 'text-emerald-500')} />
                      </Button>
                    </SimpleTooltip>

                    <DropdownMenu
                      open={isMenuOpen}
                      onOpenChange={(open) => setContextMenuRowId(open ? item.id : null)}
                    >
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="更多弹幕操作"
                          />
                        }
                      >
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void copyEventToClipboard(item)}>
                          <Copy />
                          复制内容
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onMarkHighlight(item)}>
                          <Bookmark />
                          标记高光 (!mark)
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onFilterByUser(item.uid, item.username)}>
                          <Filter />
                          按该用户筛选
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => onBlockUser(item.uid, item.username)}
                        >
                          <Ban />
                          本地屏蔽该用户
                        </DropdownMenuItem>
                        {canBanUser && onBanUser && (
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => onBanUser(item.uid, item.username)}
                          >
                            <ShieldAlert />
                            直播间禁言 1 小时
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="border-t border-border bg-muted/30">
        <div className="flex-between px-3 py-1.5">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>进房 / 关注 / 点赞动态</span>
            <Badge
              variant="secondary"
              className="tabular-nums"
            >
              {interactionEvents.length}
            </Badge>
          </div>
          <Button
            variant="ghost"
            size="xs"
            onClick={onToggleInteractionStrip}
          >
            {showInteractionStrip ? (
              <>
                <ChevronDown />
                收起
              </>
            ) : (
              <>
                <ChevronUp />
                展开
              </>
            )}
          </Button>
        </div>

        {showInteractionStrip && (
          <div className="scrollbar-thin flex max-h-24 flex-wrap gap-1.5 overflow-y-auto border-t border-border/60 px-3 py-2">
            {interactionEvents.length === 0 ? (
              <span className="text-[11px] text-muted-foreground">暂无进房、关注或点赞记录</span>
            ) : (
              interactionEvents.slice(-18).map((ev) => (
                <Badge
                  key={ev.id}
                  variant="outline"
                  className="gap-1 font-normal text-muted-foreground"
                >
                  {ev.type === 'enter' && <LogIn className="text-sky-500" />}
                  {ev.type === 'follow' && <UserPlus className="text-emerald-500" />}
                  {ev.type === 'like' && <Heart className="text-rose-500" />}
                  <span className="text-foreground">{ev.username}</span>
                  <span>
                    {ev.type === 'enter'
                      ? '进入房间'
                      : ev.type === 'follow'
                        ? '关注了直播间'
                        : '点赞'}
                  </span>
                </Badge>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}
