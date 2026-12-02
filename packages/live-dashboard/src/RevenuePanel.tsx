import { transformImageUrl } from '@vtsuru/shared'
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Empty,
  FormField,
  NumberField,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SettingRow,
  SimpleTooltip,
  StatusBadge,
  Switch,
  cn,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  ArrowDownWideNarrow,
  Check,
  CheckCheck,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Filter,
  Gift,
  Image as ImageIcon,
  MessageSquareHeart,
  MoreHorizontal,
  User,
} from 'lucide-react'
import { useMemo, useState, type MouseEvent } from 'react'

import { DanmakuMessageContent, EventBadges } from './DanmakuMessageContent'
import { getGuardBadgeColor, getSuperChatTierColors, type EmojiMap } from './message'
import { guardLevelLabel, type DashboardEvent } from './types'

export interface RevenuePanelProps {
  mode: 'sc' | 'gift'
  events: readonly DashboardEvent[]
  emojis: EmojiMap
  sortBy: 'time' | 'price'
  readFilter: 'all' | 'unread' | 'read'
  giftMinPrice: number
  showFreeGift: boolean
  showAvatar: boolean
  showMedal: boolean
  absoluteTime: boolean
  translations: ReadonlyMap<string, string>
  onChangeSortBy: (sortBy: 'time' | 'price') => void
  onChangeReadFilter: (filter: 'all' | 'unread' | 'read') => void
  onChangeGiftFilter: (patch: { giftMinPrice?: number; showFreeGift?: boolean }) => void
  onMarkRead: (ids: readonly string[], read: boolean) => void
  onMarkAllRead: (ids: readonly string[]) => void
  onOpenUserMenu: (event: DashboardEvent, e?: MouseEvent) => void
  onSaveImage: (event: DashboardEvent) => void
  onSaveLongImage: (events: readonly DashboardEvent[], title: string) => void
}

export function RevenuePanel({
  mode,
  events,
  emojis,
  sortBy,
  readFilter,
  giftMinPrice,
  showFreeGift,
  showAvatar,
  showMedal,
  absoluteTime,
  translations,
  onChangeSortBy,
  onChangeReadFilter,
  onChangeGiftFilter,
  onMarkRead,
  onMarkAllRead,
  onOpenUserMenu,
  onSaveImage,
  onSaveLongImage,
}: RevenuePanelProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'sc' | 'guard'>('all')

  const filtered = useMemo(() => {
    const base = events.filter((ev) => {
      if (mode === 'sc') {
        if (typeFilter === 'sc') return ev.type === 'sc'
        if (typeFilter === 'guard') return ev.type === 'guard'
        return ev.type === 'sc' || ev.type === 'guard'
      }
      if (ev.type === 'guard') return true
      if (ev.type !== 'gift') return false
      const price = ev.price ?? 0
      if (!showFreeGift && price <= 0) return false
      return price >= giftMinPrice
    })

    const visible =
      readFilter === 'unread'
        ? base.filter((ev) => !ev.read)
        : readFilter === 'read'
          ? base.filter((ev) => Boolean(ev.read))
          : base

    return visible.toSorted((a, b) => {
      if (sortBy === 'price') {
        return (b.price ?? 0) - (a.price ?? 0) || b.timestamp - a.timestamp
      }
      return b.timestamp - a.timestamp
    })
  }, [events, giftMinPrice, mode, readFilter, showFreeGift, sortBy, typeFilter])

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
          {summary.blindBoxCount > 0 && (
            <StatusBadge tone={summary.blindBoxProfit >= 0 ? 'success' : 'danger'}>
              盲盒盈亏 {summary.blindBoxProfit >= 0 ? '+' : ''}¥{summary.blindBoxProfit.toFixed(1)}
            </StatusBadge>
          )}
          {mode === 'sc' && (
            <div className="flex items-center gap-0.5 rounded-[var(--radius)] border border-border bg-background p-0.5">
              {(['all', 'sc', 'guard'] as const).map((t) => (
                <Button
                  key={t}
                  size="xs"
                  variant={typeFilter === t ? 'secondary' : 'ghost'}
                  onClick={() => setTypeFilter(t)}
                >
                  {t === 'all' ? '全部' : t === 'sc' ? 'SC' : '舰长'}
                </Button>
              ))}
            </div>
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
              variant={sortBy === 'price' ? 'secondary' : 'outline'}
              size="xs"
              onClick={() => onChangeSortBy(sortBy === 'time' ? 'price' : 'time')}
            >
              {sortBy === 'time' ? <Clock /> : <ArrowDownWideNarrow />}
              {sortBy === 'time' ? '按时间' : '按金额'}
            </Button>
          </SimpleTooltip>

          {mode === 'gift' && (
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    variant={giftMinPrice > 0 || showFreeGift ? 'secondary' : 'outline'}
                    size="icon-xs"
                    aria-label="礼物过滤"
                  />
                }
              >
                <Filter />
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-56 space-y-2.5 p-3 text-xs"
              >
                <FormField label="最低金额（元），大航海不受影响">
                  <NumberField
                    value={giftMinPrice}
                    min={0}
                    step={1}
                    onValueChange={(v) => onChangeGiftFilter({ giftMinPrice: v ?? 0 })}
                  />
                </FormField>
                <SettingRow
                  variant="none"
                  title="显示免费礼物"
                >
                  <Switch
                    checked={showFreeGift}
                    onCheckedChange={(v) => onChangeGiftFilter({ showFreeGift: v })}
                  />
                </SettingRow>
              </PopoverContent>
            </Popover>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant={readFilter !== 'all' ? 'secondary' : 'outline'}
                  size="xs"
                />
              }
            >
              {readFilter === 'unread' ? <EyeOff /> : <Eye />}
              {readFilter === 'unread' ? '未读' : readFilter === 'read' ? '已读' : '全部'}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup
                value={readFilter}
                onValueChange={(v) => onChangeReadFilter(v as 'all' | 'unread' | 'read')}
              >
                <DropdownMenuRadioItem value="all">全部</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="unread">仅未读</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="read">仅已读</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {filtered.length > 0 && (
            <SimpleTooltip content="将当前列表导出为长图">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() =>
                  onSaveLongImage(
                    filtered.slice(0, 30),
                    mode === 'sc' ? '醒目留言与上舰' : '礼物与盲盒',
                  )
                }
                aria-label="保存长图"
              >
                <ImageIcon />
              </Button>
            </SimpleTooltip>
          )}

          {unreadIds.length > 0 && (
            <SimpleTooltip content="将当前列表未读项全部标为已读">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => onMarkAllRead(unreadIds)}
              >
                <CheckCheck />
                全读
              </Button>
            </SimpleTooltip>
          )}
        </div>
      </div>

      <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto p-2">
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
            const isSc = item.type === 'sc'
            const isGuard = item.type === 'guard'
            const tierColors = isSc
              ? getSuperChatTierColors(item.price ?? 0)
              : isGuard
                ? (() => {
                    const c = getGuardBadgeColor(item.guardLevel) ?? '#0284c7'
                    return { header: c, body: c }
                  })()
                : null
            const avatarSrc = item.avatar ? transformImageUrl(item.avatar, '64w') : ''

            return (
              <div
                key={item.id}
                onDoubleClick={() => onMarkRead([item.id], !item.read)}
                className={cn(
                  'overflow-hidden rounded-md text-xs transition-opacity',
                  tierColors ? 'text-white' : 'border border-border bg-popover text-foreground',
                  item.read && 'opacity-50',
                )}
                style={tierColors ? { backgroundColor: tierColors.body } : undefined}
              >
                <div
                  className="flex items-start gap-2 px-2.5 py-1.5"
                  style={tierColors ? { backgroundColor: tierColors.header } : undefined}
                >
                  {showAvatar && avatarSrc && (
                    <img
                      src={avatarSrc}
                      alt={item.username}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="mt-0.5 size-7 shrink-0 rounded-full object-cover"
                    />
                  )}

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isGuard && <Crown className="size-3.5 shrink-0" />}
                      <EventBadges
                        event={item}
                        showMedal={showMedal}
                      />
                      <Button
                        variant="link"
                        size="xs"
                        className={cn(
                          'px-0 font-semibold',
                          tierColors ? 'text-white' : 'text-foreground',
                        )}
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenUserMenu(item, e)
                        }}
                      >
                        {item.username}
                      </Button>
                      {guardText && (
                        <Badge
                          variant={tierColors ? 'outline' : 'secondary'}
                          size="xs"
                          className={
                            tierColors ? 'border-white/30 bg-black/20 text-white' : undefined
                          }
                        >
                          {guardText}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold tabular-nums">
                        {item.price !== undefined && item.price > 0
                          ? `¥${item.price.toFixed(1)}`
                          : '免费'}
                      </span>
                      {!isSc && (
                        <span className="inline-flex items-center gap-1 opacity-90">
                          {item.giftIcon && (
                            <img
                              src={item.giftIcon}
                              alt={item.giftName ?? ''}
                              referrerPolicy="no-referrer"
                              className="h-4"
                            />
                          )}
                          {isGuard
                            ? `开通 ${guardText || '大航海'}`
                            : `${item.giftName ?? '礼物'}${item.giftCount && item.giftCount > 1 ? ` ×${item.giftCount}` : ''}`}
                        </span>
                      )}
                      {profit !== undefined && (
                        <StatusBadge tone={profit >= 0 ? 'success' : 'danger'}>
                          {item.blindBoxName ? `${item.blindBoxName} ` : '盲盒 '}
                          {profit >= 0 ? '+' : ''}¥{profit.toFixed(1)}
                        </StatusBadge>
                      )}
                      <span className="ml-auto font-mono text-[11px] tabular-nums opacity-80">
                        {absoluteTime
                          ? dayjs(item.timestamp).format('HH:mm:ss')
                          : dayjs(item.timestamp).format('HH:mm')}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <SimpleTooltip content={item.read ? '标为未读' : '标为已读'}>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className={
                          tierColors ? 'text-white hover:bg-black/20 hover:text-white' : undefined
                        }
                        onClick={() => onMarkRead([item.id], !item.read)}
                        aria-label={item.read ? '标为未读' : '标为已读'}
                      >
                        <Check className={cn(item.read && 'text-emerald-300')} />
                      </Button>
                    </SimpleTooltip>

                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className={
                              tierColors
                                ? 'text-white hover:bg-black/20 hover:text-white'
                                : undefined
                            }
                            aria-label="更多操作"
                          />
                        }
                      >
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onOpenUserMenu(item)}>
                          <User />
                          粉丝档案
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onSaveImage(item)}>
                          <ImageIcon />
                          保存卡片为图片
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onMarkRead([item.id], !item.read)}>
                          <Check />
                          {item.read ? '标为未读' : '标为已读'}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {isSc && item.message && (
                  <div className="px-2.5 pb-2 pt-1.5">
                    <DanmakuMessageContent
                      message={item.message}
                      emojiUrl={item.emojiUrl}
                      emojis={emojis}
                      translation={translations.get(item.id)}
                    />
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
