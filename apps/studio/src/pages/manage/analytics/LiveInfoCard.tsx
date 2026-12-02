import type { ResponseLiveInfoModel } from '@vtsuru/api/generated'
import {
  Badge,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SimpleTooltip,
  SurfaceCard,
} from '@vtsuru/ui'
import { Clock, ExternalLink, Hand, MessageSquare, Video, Wallet } from 'lucide-react'
import { useState } from 'react'

import {
  formatDateTime,
  formatDateTimeShort,
  formatDurationText,
  GUARD_PRICE_START_MS,
} from './utils'

export interface LiveInfoCardProps {
  live: ResponseLiveInfoModel
  showActions?: boolean
  onSelect?: (liveId: string) => void
}

export function LiveInfoCard({ live, showActions = true, onSelect }: LiveInfoCardProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const coverSrc = live.coverUrl ? `${live.coverUrl}@240w_135h_1c.webp` : ''
  const coverError = !coverSrc || failedUrl === coverSrc

  const durationText = formatDurationText(live.startAt, live.stopAt, live.isFinish)
  const rawIncome =
    live.startAt < GUARD_PRICE_START_MS ? live.totalIncomeWithGuard : live.totalIncome
  const effectiveIncome = Number(rawIncome || 0).toLocaleString(undefined, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })

  return (
    <SurfaceCard
      padding="sm"
      interactive={Boolean(onSelect)}
      className={
        onSelect ? 'flex items-center gap-3.5 cursor-pointer' : 'flex items-center gap-3.5'
      }
      onClick={() => onSelect?.(live.liveId)}
    >
      <div className="relative w-28 h-16 sm:w-36 sm:h-20 rounded-md overflow-hidden bg-muted/60 shrink-0 border border-border">
        {!coverError ? (
          <img
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            src={coverSrc}
            loading="lazy"
            alt="直播封面"
            onError={() => setFailedUrl(coverSrc)}
          />
        ) : (
          <div className="w-full h-full flex-center text-muted-foreground/60">
            <Video className="size-7" />
          </div>
        )}

        {!live.isFinish ? (
          <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-destructive text-destructive-foreground flex items-center gap-1 shadow-sm">
            <span className="size-1.5 rounded-full bg-white animate-ping" />
            LIVE
          </div>
        ) : null}
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <SimpleTooltip content={live.title || '无标题直播'}>
            <h4 className="text-sm font-semibold truncate text-foreground">
              {live.title || '无标题直播'}
            </h4>
          </SimpleTooltip>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
          <Badge
            variant={!live.isFinish ? 'destructive' : 'secondary'}
            size="xs"
          >
            {!live.isFinish ? '直播中' : '已结束'}
          </Badge>

          {live.parentArea || live.area ? (
            <Badge
              variant="outline"
              size="xs"
            >
              {live.parentArea ? `${live.parentArea} / ` : ''}
              {live.area}
            </Badge>
          ) : null}

          <Popover>
            <PopoverTrigger
              render={
                <span
                  className="inline-flex items-center gap-1 text-[11px] hover:text-foreground cursor-pointer"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Clock className="size-3" />
                  {formatDateTimeShort(live.startAt)}
                </span>
              }
            />
            <PopoverContent
              className="w-56 p-2.5 space-y-1 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div>开播：{formatDateTime(live.startAt)}</div>
              {live.isFinish ? (
                <div>停播：{live.stopAt ? formatDateTime(live.stopAt) : '-'}</div>
              ) : null}
              <div>历时：{durationText}</div>
            </PopoverContent>
          </Popover>

          <span className="text-[11px]">
            {live.isFinish ? '时长 ' : '已播 '}
            {durationText}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-6 text-right shrink-0">
        <div className="hidden sm:block">
          <div className="text-[10px] text-muted-foreground flex items-center justify-end gap-1">
            <MessageSquare className="size-3" />
            弹幕
          </div>
          <div className="font-mono text-sm font-bold text-foreground mt-0.5 tabular-nums">
            {(live.danmakusCount || 0).toLocaleString()}
          </div>
        </div>

        <div className="hidden sm:block">
          <div className="text-[10px] text-muted-foreground flex items-center justify-end gap-1">
            <Hand className="size-3" />
            互动
          </div>
          <div className="font-mono text-sm font-bold text-foreground mt-0.5 tabular-nums">
            {(live.interactionCount || 0).toLocaleString()}
          </div>
        </div>

        <div>
          <div className="text-[10px] text-muted-foreground flex items-center justify-end gap-1">
            <Wallet className="size-3 text-amber-500" />
            收益
          </div>
          <div className="font-mono text-sm font-bold text-amber-500 mt-0.5 tabular-nums">
            <span className="text-xs">¥</span>
            {effectiveIncome}
          </div>
        </div>

        {showActions ? (
          <div className="text-muted-foreground hover:text-foreground pl-1">
            <ExternalLink className="size-4" />
          </div>
        ) : null}
      </div>
    </SurfaceCard>
  )
}
