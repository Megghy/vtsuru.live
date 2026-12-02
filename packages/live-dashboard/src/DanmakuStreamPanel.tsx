import { useVirtualizer } from '@tanstack/react-virtual'
import { transformImageUrl } from '@vtsuru/shared'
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
  cn,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Ban,
  Bookmark,
  BookmarkPlus,
  Cake,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Filter,
  Heart,
  History,
  Image as ImageIcon,
  Languages,
  ListTodo,
  LogIn,
  MessageSquare,
  MoreHorizontal,
  ShieldAlert,
  Sparkles,
  Star,
  User,
  UserPlus,
  Volume2,
} from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

import type { CardGrid } from './cardGrid'
import { CardModeGrid } from './CardModeGrid'
import { DanmakuMessageContent, EventBadges } from './DanmakuMessageContent'
import { DanmakuPulseBar } from './DanmakuPulseBar'
import type { EmojiMap } from './message'
import type { DanmakuPulseResult } from './search'
import { guardLevelLabel, type CollapsedDashboardEvent, type DashboardEvent } from './types'
import type { FanInlineMeta } from './useFanProfiles'

export interface DanmakuStreamPanelProps {
  events: readonly CollapsedDashboardEvent[]
  interactionEvents: readonly DashboardEvent[]
  pulse: DanmakuPulseResult
  emojis: EmojiMap
  cardGrid: CardGrid
  cardMode: boolean
  showDanmakuPulse: boolean
  showAvatar: boolean
  showMedal: boolean
  absoluteTime: boolean
  fontSize: number
  autoScroll: boolean
  showInteractionStrip: boolean
  canBanUser: boolean
  canSpeak: boolean
  translations: ReadonlyMap<string, string>
  getFanMeta: (event: DashboardEvent) => FanInlineMeta
  hasUserNote: (event: DashboardEvent) => boolean
  onToggleInteractionStrip: () => void
  onMarkRead: (ids: readonly string[], read: boolean) => void
  onMarkHighlight: (event: DashboardEvent) => void
  onMarkSpike: (label: string) => void
  onOpenUserMenu: (event: DashboardEvent, e?: MouseEvent) => void
  onFilterByUser: (uid: number, username: string) => void
  onBlockUser: (uid: number, username: string) => void
  onBanUser?: (uid: number, username: string) => void
  onTranslateEvent: (event: DashboardEvent) => void
  onSpeakEvent?: (event: DashboardEvent) => void
  onRememberEvent: (event: DashboardEvent) => void
  onSaveImage: (event: DashboardEvent) => void
  onHideCardSlot: (index: number) => void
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

async function copyText(text: string, okMsg: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(okMsg)
  } catch {
    toast.error('复制失败，请检查剪贴板权限')
  }
}

export function DanmakuStreamPanel({
  events,
  interactionEvents,
  pulse,
  emojis,
  cardGrid,
  cardMode,
  showDanmakuPulse,
  showAvatar,
  showMedal,
  absoluteTime,
  fontSize,
  autoScroll,
  showInteractionStrip,
  canBanUser,
  canSpeak,
  translations,
  getFanMeta,
  hasUserNote,
  onToggleInteractionStrip,
  onMarkRead,
  onMarkHighlight,
  onMarkSpike,
  onOpenUserMenu,
  onFilterByUser,
  onBlockUser,
  onBanUser,
  onTranslateEvent,
  onSpeakEvent,
  onRememberEvent,
  onSaveImage,
  onHideCardSlot,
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
      if (item.type === 'sc') return 78
      if (item.emojiUrl) return 86
      return item.message && item.message.length > 36 ? 70 : 52
    },
    overscan: 8,
  })

  useEffect(() => {
    if (cardMode || !autoScroll || events.length === 0) return
    virtualizer.scrollToIndex(events.length - 1, { align: 'end' })
  }, [autoScroll, cardMode, events.length, virtualizer])

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      style={{ fontSize: `${fontSize}px` }}
    >
      {showDanmakuPulse && (
        <DanmakuPulseBar
          pulse={pulse}
          onApplyKeywordFilter={onApplyKeywordFilter}
          onMarkSpike={onMarkSpike}
        />
      )}

      {cardMode ? (
        <div className="min-h-[340px] flex-1 overflow-hidden">
          <CardModeGrid
            grid={cardGrid}
            emojis={emojis}
            showMedal={showMedal}
            translations={translations}
            getFanMeta={getFanMeta}
            onOpenUserMenu={(ev, e) => onOpenUserMenu(ev, e)}
            onOpenContextMenu={(ev) => setContextMenuRowId(ev.id)}
            onHideSlot={onHideCardSlot}
          />
        </div>
      ) : (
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
                const meta = getFanMeta(item)
                const noted = meta.hasProfile || hasUserNote(item)
                const avatarSrc = item.avatar ? transformImageUrl(item.avatar, '48w') : ''
                const hasText =
                  Boolean(item.message) && item.type !== 'gift' && item.type !== 'guard'

                return (
                  <div
                    key={item.id}
                    data-index={virtualRow.index}
                    ref={virtualizer.measureElement}
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                    onDoubleClick={() => onMarkRead(item.collapsedIds, !item.read)}
                    onContextMenu={(event) => {
                      if (window.getSelection()?.toString()) return
                      event.preventDefault()
                      setContextMenuRowId(item.id)
                    }}
                    className={cn(
                      'group absolute left-0 top-0 flex w-full items-start gap-2 border-b border-border/60 px-3 py-2 transition-colors hover:bg-accent/40',
                      getEventAccentClass(item),
                      item.read && 'opacity-45',
                    )}
                  >
                    {showAvatar &&
                      (avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={item.username}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="mt-0.5 size-7 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex-center mt-0.5 size-7 shrink-0 rounded-full bg-muted text-[11px] font-medium text-muted-foreground">
                          {item.username.slice(0, 1)}
                        </div>
                      ))}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <EventBadges
                          event={item}
                          showMedal={showMedal}
                        />
                        {meta.isStarred && (
                          <SimpleTooltip content="重点粉丝">
                            <Star className="size-3 shrink-0 fill-amber-400 text-amber-500" />
                          </SimpleTooltip>
                        )}
                        <SimpleTooltip
                          content={
                            meta.pronunciation
                              ? `读音：${meta.pronunciation}（点击打开粉丝档案）`
                              : '点击打开粉丝档案与备注'
                          }
                        >
                          <Button
                            variant="link"
                            size="xs"
                            className={cn(
                              'px-0 font-semibold text-foreground',
                              noted && 'text-brand',
                            )}
                            onClick={(e) => {
                              e.stopPropagation()
                              onOpenUserMenu(item, e)
                            }}
                          >
                            {meta.nickname ? (
                              <>
                                <span>{meta.nickname}</span>
                                {item.username !== meta.nickname && (
                                  <span className="ml-1 text-[0.85em] font-normal text-muted-foreground">
                                    ({item.username})
                                  </span>
                                )}
                              </>
                            ) : (
                              item.username
                            )}
                          </Button>
                        </SimpleTooltip>

                        {meta.isBirthdayToday && (
                          <Badge
                            variant="warning"
                            size="xs"
                          >
                            <Cake />
                            生日
                          </Badge>
                        )}
                        {meta.openTodoCount > 0 && (
                          <Badge
                            variant="warning"
                            size="xs"
                          >
                            <ListTodo />
                            待办{meta.openTodoCount}
                          </Badge>
                        )}
                        {meta.dormantDays !== null && (
                          <Badge
                            variant="brand"
                            size="xs"
                          >
                            <History />
                            {meta.dormantDays}天未见
                          </Badge>
                        )}
                        {meta.renamedFrom && (
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            曾:{meta.renamedFrom}
                          </Badge>
                        )}

                        {item.type === 'sc' && item.price !== undefined && (
                          <Badge variant="destructive">SC ¥{item.price}</Badge>
                        )}
                        {item.type === 'gift' && (
                          <Badge variant="secondary">
                            {item.giftName ?? '礼物'}
                            {item.giftCount && item.giftCount > 1 ? ` ×${item.giftCount}` : ''}
                            {item.price !== undefined ? ` · ¥${item.price}` : ''}
                          </Badge>
                        )}
                        {item.type === 'guard' && item.price !== undefined && (
                          <Badge variant="default">
                            {guardText || '大航海'} ¥{item.price}
                          </Badge>
                        )}
                        {item.repeatCount > 1 && (
                          <Badge
                            variant="outline"
                            className="tabular-nums"
                          >
                            ×{item.repeatCount}
                          </Badge>
                        )}
                        {item.highlighted && (
                          <Sparkles className="size-3.5 shrink-0 text-amber-500" />
                        )}

                        <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                          {absoluteTime
                            ? dayjs(item.latestTimestamp).format('HH:mm:ss')
                            : dayjs(item.latestTimestamp).format('HH:mm')}
                        </span>
                      </div>

                      {(item.message || item.emojiUrl) && (
                        <div className="inline-block max-w-full rounded-[4px_12px_12px_12px] border border-border/80 bg-popover px-2.5 py-1">
                          <DanmakuMessageContent
                            message={item.message}
                            emojiUrl={item.emojiUrl}
                            emojis={emojis}
                            translation={translations.get(item.id)}
                          />
                        </div>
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
                          <DropdownMenuItem
                            onClick={() => onMarkRead(item.collapsedIds, !item.read)}
                          >
                            <Check />
                            {item.read ? '标为未读' : '标为已读'}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onOpenUserMenu(item)}>
                            <User />
                            粉丝档案与备注
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onRememberEvent(item)}>
                            <BookmarkPlus />
                            记住这一条
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onMarkHighlight(item)}>
                            <Bookmark />
                            标记高光 (!mark)
                          </DropdownMenuItem>
                          {hasText && !item.emojiUrl && (
                            <DropdownMenuItem onClick={() => onTranslateEvent(item)}>
                              <Languages />
                              翻译为中文
                            </DropdownMenuItem>
                          )}
                          {canSpeak && onSpeakEvent && (
                            <DropdownMenuItem onClick={() => onSpeakEvent(item)}>
                              <Volume2 />
                              立即朗读
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => onSaveImage(item)}>
                            <ImageIcon />
                            保存为图片
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              void copyText(
                                item.message
                                  ? `${item.username}: ${item.message}`
                                  : `${item.username} ${item.giftName ?? item.type}`,
                                '已复制弹幕内容',
                              )
                            }
                          >
                            <Copy />
                            复制内容
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              void copyText(
                                String(item.uid || item.ouid || item.username),
                                '已复制 UID',
                              )
                            }
                          >
                            <Copy />
                            复制 UID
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
                          {canBanUser && onBanUser && item.uid > 0 && (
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
      )}

      <div className="border-t border-border bg-muted/30">
        <div className="flex-between px-3 py-1.5">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>进房 / 关注 / 点赞动态</span>
            <Badge
              variant="secondary"
              size="xs"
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
              interactionEvents.slice(-20).map((ev) => (
                <Button
                  key={ev.id}
                  variant="outline"
                  size="xs"
                  className="gap-1 font-normal text-muted-foreground"
                  onClick={(e) => onOpenUserMenu(ev, e)}
                >
                  {ev.type === 'enter' && <LogIn className="text-sky-500" />}
                  {ev.type === 'follow' && <UserPlus className="text-emerald-500" />}
                  {ev.type === 'like' && <Heart className="text-rose-500" />}
                  <span className="text-foreground">{ev.username}</span>
                  <span>
                    {ev.type === 'enter' ? '进场' : ev.type === 'follow' ? '关注' : '点赞'}
                  </span>
                </Button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}
