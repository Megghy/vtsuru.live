import { useNavigate } from '@tanstack/react-router'
import { Avatar, AvatarFallback, AvatarImage, Button, SimpleTooltip, Skeleton } from '@vtsuru/ui'
import { ChevronLeft, ChevronRight, ExternalLink, Info, Radio, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { IndexStreamerModel } from './indexData'

interface IndexStreamerShowcaseProps {
  streamers: readonly IndexStreamerModel[]
  isLoading: boolean
  isRefreshing: boolean
  isReduced: boolean
  isFallback: boolean
  onRefresh: () => void
}

const CARD_FALLBACK_GRADIENTS = [
  'from-sky-900 via-slate-900 to-cyan-950',
  'from-pink-900 via-slate-900 to-rose-950',
  'from-indigo-900 via-slate-900 to-sky-950',
  'from-amber-900 via-slate-900 to-orange-950',
  'from-emerald-900 via-slate-900 to-teal-950',
] as const

function hasReserve(room: IndexStreamerModel): boolean {
  return !room.isStreaming && Boolean(room.reserveAt)
}

function getRoomStatus(room: IndexStreamerModel): string {
  if (room.isStreaming) return 'LIVE'
  if (hasReserve(room)) return '预告'
  return 'OFFLINE'
}

function getRoomTitle(room: IndexStreamerModel): string {
  if (hasReserve(room) && room.reserveTitle) return room.reserveTitle
  return room.title || '（暂无标题）'
}

function formatDurationSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  if (hh > 0) return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
  return `${mm}:${String(ss).padStart(2, '0')}`
}

function formatReserveTime(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000)
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${month}/${day} ${hh}:${mm} 开播`
}

function getRoomSubline(room: IndexStreamerModel): string {
  const area = [room.parentArea, room.area].filter(Boolean).join(' · ')
  if (room.isStreaming && room.liveStartedAt) {
    const duration = formatDurationSeconds(Date.now() / 1000 - room.liveStartedAt)
    return area ? `${area} · ${duration}` : duration
  }
  if (hasReserve(room) && room.reserveAt) {
    const when = formatReserveTime(room.reserveAt)
    return area ? `${area} · ${when}` : when
  }
  return area
}

export function IndexStreamerShowcase({
  streamers,
  isLoading,
  isRefreshing,
  isReduced,
  isFallback,
  onRefresh,
}: IndexStreamerShowcaseProps) {
  const navigate = useNavigate()
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const liveCount = streamers.filter((r) => r.isStreaming).length
  const reserveCount = streamers.filter((r) => hasReserve(r)).length

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 2)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    updateScrollState()
    const observer =
      el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollState) : null
    if (el && observer) observer.observe(el)
    window.addEventListener('resize', updateScrollState)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', updateScrollState)
    }
  }, [updateScrollState])

  const scrollRooms = (direction: -1 | 1) => {
    const el = scrollerRef.current
    if (!el) return
    el.scrollBy({
      left: direction * Math.max(300, el.clientWidth * 0.78),
      behavior: isReduced ? 'auto' : 'smooth',
    })
  }

  const maskClass =
    canScrollLeft && canScrollRight
      ? 'home-rooms-mask-both'
      : canScrollLeft
        ? 'home-rooms-mask-left'
        : canScrollRight
          ? 'home-rooms-mask-right'
          : ''

  return (
    <section
      id="streamers"
      className="overflow-x-clip border-t border-border/70 bg-inset/35 dark:bg-muted/15 backdrop-blur-[2px] py-16 sm:py-20"
    >
      <div className="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                正在使用本站的主播们
              </h2>

              <SimpleTooltip content="随机展示不分先后，仅收录粉丝数大于 500 且开启公开展示的主播，实时同步其直播间与预告状态。">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="rounded-full text-muted-foreground"
                  aria-label="展示规则说明"
                >
                  <Info className="size-4" />
                </Button>
              </SimpleTooltip>

              {liveCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {liveCount} 位开播中
                </span>
              ) : null}

              {reserveCount > 0 ? (
                <span className="inline-flex items-center rounded-full bg-pink-500/12 px-2.5 py-0.5 text-xs font-semibold text-pink-600 dark:text-pink-400 tabular-nums">
                  {reserveCount} 场预告
                </span>
              ) : null}

              {isFallback ? (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                  示例展示
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              点击任意主播卡片访问对方搭建的公开主页，或点击右上角直达 B 站直播间。
            </p>
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            <Button
              variant="outline"
              onClick={() => void navigate({ to: '/live' })}
            >
              <Radio className="size-3.5 text-emerald-500" />
              直播与关注
            </Button>

            <SimpleTooltip content="向左滚动">
              <Button
                variant="outline"
                size="icon-sm"
                className="rounded-full"
                aria-label="向左滚动"
                disabled={!canScrollLeft}
                onClick={() => scrollRooms(-1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="向右滚动">
              <Button
                variant="outline"
                size="icon-sm"
                className="rounded-full"
                aria-label="向右滚动"
                disabled={!canScrollRight}
                onClick={() => scrollRooms(1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="刷新主播列表">
              <Button
                variant="outline"
                size="icon-sm"
                className="rounded-full"
                aria-label="刷新主播列表"
                disabled={isRefreshing}
                onClick={onRefresh}
              >
                <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </Button>
            </SimpleTooltip>
          </div>
        </div>

        {isLoading && streamers.length === 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-[136px] rounded-xl border border-border bg-card p-3.5 flex flex-col justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-3 w-12" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6">
            <div
              ref={scrollerRef}
              className={`no-scrollbar flex gap-3 overflow-x-auto py-2 px-0.5 ${maskClass}`}
              onScroll={updateScrollState}
            >
              {streamers.map((room, index) => {
                const coverSrc = room.cover || room.avatar
                const displayName = room.uname || room.name
                const roomTitle = getRoomTitle(room)
                const subline = getRoomSubline(room)
                const reserve = hasReserve(room)
                const fallbackGrad =
                  CARD_FALLBACK_GRADIENTS[index % CARD_FALLBACK_GRADIENTS.length] ??
                  CARD_FALLBACK_GRADIENTS[0]
                const profileHref = `/@${encodeURIComponent(room.name)}`

                return (
                  <div
                    key={`${room.roomId}-${room.name}`}
                    className={`group relative h-[140px] w-[272px] shrink-0 overflow-hidden rounded-xl border transition-all duration-200 hover:-translate-y-0.5 ${
                      room.isStreaming
                        ? 'border-emerald-400/70 shadow-sm shadow-emerald-500/15'
                        : reserve
                          ? 'border-pink-400/55 shadow-sm shadow-pink-500/10'
                          : 'border-border/90 hover:border-brand/50'
                    }`}
                  >
                    {/* 背景封面或柔和渐变 */}
                    {coverSrc ? (
                      <img
                        className="absolute inset-0 size-full scale-105 object-cover blur-[5px] brightness-[0.74] dark:brightness-[0.82] transition-transform duration-300 group-hover:scale-110"
                        src={coverSrc}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        alt=""
                      />
                    ) : (
                      <div className={`absolute inset-0 bg-gradient-to-br ${fallbackGrad}`} />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-b from-slate-950/45 via-slate-950/28 to-slate-950/78" />

                    {/* 覆盖整卡的主页访问链接 */}
                    <a
                      href={profileHref}
                      className="absolute inset-0 z-10 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand rounded-xl"
                      aria-label={`访问 ${displayName} 的公开主页`}
                    />

                    {/* 前景信息层 */}
                    <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between p-3.5 text-white">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            className={`size-10 shrink-0 ring-2 ${
                              room.isStreaming
                                ? 'ring-emerald-400'
                                : reserve
                                  ? 'ring-pink-400'
                                  : 'ring-white/40'
                            }`}
                          >
                            {room.avatar ? (
                              <AvatarImage
                                src={`${room.avatar}@96w`}
                                referrerPolicy="no-referrer"
                                alt={`${displayName} 头像`}
                              />
                            ) : null}
                            <AvatarFallback className="bg-white/15 text-xs font-semibold text-white">
                              {displayName.slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>

                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold leading-tight text-white">
                              {displayName}
                            </div>
                            <div className="mt-1">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  room.isStreaming
                                    ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
                                    : reserve
                                      ? 'bg-pink-500/25 text-pink-100 ring-1 ring-pink-400/50'
                                      : 'bg-white/15 text-white/80'
                                }`}
                              >
                                {room.isStreaming ? (
                                  <span
                                    className={`size-1.5 rounded-full bg-emerald-400 ${
                                      isReduced ? '' : 'animate-pulse'
                                    }`}
                                  />
                                ) : null}
                                {getRoomStatus(room)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <SimpleTooltip content={reserve ? '打开直播间预告' : '打开 B 站直播间'}>
                          <a
                            className="pointer-events-auto relative z-20 flex-center size-7 shrink-0 rounded-lg bg-white/15 text-white/90 backdrop-blur-sm transition-colors hover:bg-white/25 hover:text-white"
                            href={`https://live.bilibili.com/${room.roomId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={reserve ? '打开直播间预告' : '打开 B 站直播间'}
                          >
                            <ExternalLink className="size-3.5" />
                          </a>
                        </SimpleTooltip>
                      </div>

                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{roomTitle}</div>
                        {subline ? (
                          <div className="mt-0.5 truncate text-[11px] text-white/75 tabular-nums">
                            {subline}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <Info className="size-3.5 shrink-0" />
              <span>不想展示在首页？可前往</span>
              <Button
                variant="link"
                size="xs"
                className="h-auto p-0 font-normal"
                onClick={() => void navigate({ to: '/manage/user-page-builder' })}
              >
                主页设置（允许展示在主页）
              </Button>
              <span>随时关闭。</span>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
