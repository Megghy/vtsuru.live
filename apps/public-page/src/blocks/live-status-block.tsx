import { Badge, cn } from '@vtsuru/ui'
import { Calendar, Gamepad2, House, PlayCircle, Tv } from 'lucide-react'
import { useEffect, useState } from 'react'

import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'
import { ChannelAvatar, ChannelLink } from './channel-card-parts'
import { asRecord, type BlockRendererProps, boolProp, strProp } from './types'

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function LiveDuration({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const totalMinutes = Math.max(0, Math.floor((now - startedAt) / 60_000))
  const hours = Math.floor(totalMinutes / 60)
  return (
    <div
      className="flex items-center gap-2"
      aria-live="polite"
    >
      <PlayCircle className="size-4 shrink-0" />
      <span>
        已直播 {hours > 0 && `${hours} 小时 `}
        {totalMinutes % 60} 分钟
      </span>
    </div>
  )
}

export function LiveStatusBlock({ node }: BlockRendererProps) {
  const { userInfo } = usePublicPage()
  const p = asRecord(node.props)
  const stream = userInfo.streamerInfo
  const compact = p.variant === 'compact'
  const isLive = stream?.isStreaming === true
  const reserve = isLive ? null : userInfo.liveReserve
  const displayName = stream?.name?.trim() || userInfo.name
  const avatarUrl = stream?.faceUrl || userInfo.faceUrl || ''
  const coverUrl = stream?.coverUrl || stream?.frameUrl
  const [failedCover, setFailedCover] = useState<string>()
  const cover = boolProp(p, 'showCover', true) && coverUrl !== failedCover ? coverUrl : undefined
  const area = [stream?.parentArea, stream?.area || stream?.areaName].filter(Boolean).join(' / ')
  const roomId = stream?.roomId || userInfo.biliRoomId
  const room = roomId ? `https://live.bilibili.com/${roomId}` : ''
  const space = userInfo.biliId ? `https://space.bilibili.com/${userInfo.biliId}` : ''
  const start = stream?.lastStreamAt || stream?.lastLiveTime || 0
  const reserveLabel = reserve
    ? `下次直播 ${dateFormatter.format(reserve.planStart * 1000)} · ${reserve.title}`
    : ''
  const coverLink = cover ? 'border-white/25 bg-black/45 text-white hover:bg-black/65' : undefined

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      contentClassName="p-0"
    >
      <article
        className="@container relative min-w-0 overflow-hidden rounded-[var(--radius)]"
        aria-label={strProp(p, 'title', '直播间状态')}
      >
        {cover && (
          <>
            <img
              src={cover}
              alt=""
              className="absolute inset-0 size-full object-cover"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedCover(cover)}
            />
            <div className="absolute inset-0 bg-black/70" />
          </>
        )}
        <div
          className={cn(
            'relative grid min-w-0 gap-4 p-4 @max-[520px]:p-3.5',
            cover &&
              (compact
                ? 'min-h-[156px] content-between text-white'
                : 'min-h-[220px] content-between text-white'),
            compact && '@min-[520px]:grid-cols-[minmax(0,1fr)_auto] @min-[520px]:gap-3',
          )}
        >
          <header className="col-span-full flex min-w-0 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <ChannelAvatar
                url={avatarUrl}
                name={displayName}
                className={cn('border border-border', compact ? 'size-8.5' : 'size-10.5')}
              />
              <div className="min-w-0">
                <strong className="block truncate text-[15px] leading-snug font-semibold">
                  {displayName}
                </strong>
                <span
                  className={cn(
                    'mt-0.5 block truncate text-xs',
                    cover ? 'text-white/85' : 'text-muted-foreground',
                  )}
                >
                  {strProp(p, 'title') || '哔哩哔哩直播'}
                </span>
              </div>
            </div>
            <Badge
              variant={isLive || reserve ? 'default' : 'secondary'}
              className={cn(
                'gap-1.5',
                cover && !isLive && !reserve && 'border-white/25 bg-black/45 text-white',
              )}
              aria-live="polite"
            >
              <span className="size-1.5 rounded-full bg-current" />
              {isLive ? '直播中' : reserve ? '预告' : '未开播'}
            </Badge>
          </header>

          <div
            className={cn(
              'grid min-w-0 gap-2 self-center text-[13px]',
              cover ? 'text-white/85' : 'text-muted-foreground',
            )}
          >
            {stream?.title && boolProp(p, 'showTitle', true) && (
              <strong className="text-base leading-snug font-bold wrap-anywhere text-inherit">
                {stream.title}
              </strong>
            )}
            {area && boolProp(p, 'showArea', true) && (
              <div className="flex min-w-0 items-center gap-2">
                <Gamepad2 className="size-4 shrink-0" />
                <span className="wrap-anywhere">{area}</span>
              </div>
            )}
            {isLive && start > 0 && (
              <LiveDuration
                key={start}
                startedAt={start}
              />
            )}
            {reserve ? (
              <div className="flex min-w-0 items-center gap-2">
                <Calendar className="size-4 shrink-0" />
                {room ? (
                  <a
                    href={room}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wrap-anywhere hover:underline"
                  >
                    {reserveLabel}
                  </a>
                ) : (
                  <span>{reserveLabel}</span>
                )}
              </div>
            ) : (
              !isLive &&
              start > 0 && (
                <div className="flex items-center gap-2">
                  <Calendar className="size-4 shrink-0" />
                  <span>上次直播：{dateFormatter.format(start)}</span>
                </div>
              )
            )}
          </div>

          {boolProp(p, 'showButtons', true) && (room || space) && (
            <div
              className={cn(
                'flex min-w-0 flex-wrap items-center gap-2.5 [&>*]:flex-1',
                compact && 'self-end @min-[520px]:[&>*]:flex-initial',
              )}
            >
              {space && (
                <ChannelLink
                  href={space}
                  className={coverLink}
                  aria-label="打开主播主页（新窗口打开）"
                >
                  <House className="size-3.5" />
                  主页
                </ChannelLink>
              )}
              {room && (
                <ChannelLink
                  href={room}
                  variant={isLive ? 'default' : 'outline'}
                  className={isLive ? undefined : coverLink}
                  aria-label="打开直播间（新窗口打开）"
                >
                  <Tv className="size-3.5" />
                  直播间
                </ChannelLink>
              )}
            </div>
          )}
        </div>
      </article>
    </BlockCard>
  )
}
