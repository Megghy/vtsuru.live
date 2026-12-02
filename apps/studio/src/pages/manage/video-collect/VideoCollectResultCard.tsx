import './video-collect.css'
import type { ReponseVideoCollectVideo } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  cn,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SimpleTooltip,
} from '@vtsuru/ui'
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Heart,
  HelpCircle,
  MessageSquare,
  Play,
  Radio,
  User,
  Video,
} from 'lucide-react'
import { useState } from 'react'

import { formatVideoDuration, normalizeBiliCoverUrl } from './utils'

interface VideoCollectResultCardProps {
  item: ReponseVideoCollectVideo
  index: number
  presentation?: 'plain' | 'flip'
  revealed?: boolean
  watched?: boolean
  featured?: boolean
  canPushObs?: boolean
  onSelect: () => void
  onPlay: () => void
  onPushToObs?: () => void
  onToggleWatched: () => void
  onToggleReveal?: () => void
}

export function VideoCollectResultCard({
  item,
  index,
  presentation = 'plain',
  revealed = true,
  watched = false,
  featured = false,
  canPushObs = false,
  onSelect,
  onPlay,
  onPushToObs,
  onToggleWatched,
  onToggleReveal,
}: VideoCollectResultCardProps) {
  const [coverError, setCoverError] = useState(false)
  const primarySender = item.info.senders[0]
  const otherSendersCount = Math.max(0, item.info.senders.length - 1)
  const coverUrl = normalizeBiliCoverUrl(item.video.cover)
  const videoPage = Math.max(1, item.info.page || 1)
  const isFlip = presentation === 'flip'

  const handleFrontClick = () => {
    if (isFlip && !revealed) {
      onToggleReveal?.()
    } else {
      onSelect()
    }
  }

  return (
    <article
      className={cn(
        'vc-flip-card flex flex-col w-full min-w-0 text-foreground',
        revealed && 'is-revealed',
      )}
      aria-label={
        revealed || !isFlip ? `视频：${item.video.title}` : `第 ${index + 1} 个待翻牌视频`
      }
    >
      <div className="vc-flip-stage relative flex flex-col flex-1 min-w-0 h-full rounded-[var(--radius,8px)]">
        <div
          role="button"
          tabIndex={0}
          onClick={handleFrontClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleFrontClick()
            }
          }}
          className={cn(
            'vc-flip-front group flex flex-col flex-1 min-w-0 h-full overflow-hidden rounded-[var(--radius,8px)] border border-border bg-card shadow-[var(--shadow-1)] cursor-pointer hover:border-primary/60 hover:-translate-y-0.5',
            featured && 'shadow-lg',
            watched && 'opacity-70 grayscale-[0.2] hover:opacity-95 hover:grayscale-0',
          )}
        >
          <div className="relative w-full aspect-video shrink-0 overflow-hidden bg-muted">
            {!coverError && coverUrl ? (
              <img
                src={coverUrl}
                alt={item.video.title}
                referrerPolicy="no-referrer"
                onError={() => setCoverError(true)}
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex-col-center gap-1.5 text-muted-foreground">
                <Video className="size-7 opacity-60" />
                <span className="text-[11px] font-mono">{item.info.bvid}</span>
              </div>
            )}

            {item.video.partitionName || videoPage > 1 ? (
              <span className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-xs text-[11px] font-medium text-white leading-none">
                {item.video.partitionName ?? ''}
                {item.video.partitionName && videoPage > 1 ? ' · ' : ''}
                {videoPage > 1 ? `P${videoPage}` : ''}
              </span>
            ) : null}

            <span className="pointer-events-none absolute right-2 bottom-2 z-10 flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-xs text-[11px] font-mono tabular-nums text-white leading-none">
              <Clock className="size-3" />
              {formatVideoDuration(item.video.length)}
            </span>

            <Button
              type="button"
              variant={watched ? 'default' : 'ghost'}
              size="xs"
              aria-label={watched ? '标记为未看' : '标记为已看'}
              onClick={(e) => {
                e.stopPropagation()
                onToggleWatched()
              }}
              className={cn(
                'absolute top-2 right-2 z-10 rounded-full',
                !watched &&
                  'bg-black/65 text-white border border-white/20 backdrop-blur-xs hover:bg-black/85 hover:text-white',
              )}
            >
              {watched ? <CheckCircle2 className="size-3" /> : <Check className="size-3" />}
              <span>{watched ? '已看' : '未看'}</span>
            </Button>
          </div>

          <div
            className={cn(
              'flex flex-1 flex-col gap-2 p-3 min-h-[132px]',
              featured && 'min-h-[152px]',
            )}
          >
            <div className="flex items-start justify-between gap-1.5">
              <SimpleTooltip content={item.video.title}>
                <strong className="flex-1 min-w-0 text-sm font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                  {item.video.title}
                </strong>
              </SimpleTooltip>

              <div
                className="flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <SimpleTooltip content="站内播放预览">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="站内播放预览"
                    onClick={onPlay}
                  >
                    <Play className="size-3.5" />
                  </Button>
                </SimpleTooltip>
                {canPushObs && onPushToObs ? (
                  <SimpleTooltip content="同步到 OBS 鉴赏角标">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="同步到 OBS 鉴赏角标"
                      onClick={onPushToObs}
                    >
                      <Radio className="size-3.5 text-primary" />
                    </Button>
                  </SimpleTooltip>
                ) : null}
                <SimpleTooltip content="在哔哩哔哩打开">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="在哔哩哔哩打开"
                    onClick={onSelect}
                  >
                    <ExternalLink className="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </div>
            </div>

            <div className="flex-between gap-2 text-xs text-muted-foreground">
              <SimpleTooltip content={`UP 主: ${item.video.ownerName}`}>
                <span className="inline-flex items-center gap-1 min-w-0">
                  <User className="size-3.5 shrink-0" />
                  <span className="truncate">{item.video.ownerName}</span>
                </span>
              </SimpleTooltip>
              <code className="font-mono text-[11px] text-muted-foreground/80 shrink-0">
                {item.info.bvid}
              </code>
            </div>

            {primarySender ? (
              <div className="mt-auto flex flex-col gap-1 px-2.5 py-1.5 rounded-r-md border-l-3 border-primary bg-primary/7">
                <div className="flex-between gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-primary font-semibold min-w-0">
                    <Heart className="size-3.5 shrink-0" />
                    <span className="truncate">{primarySender.sender || '匿名粉丝'}</span>
                  </span>

                  {otherSendersCount > 0 ? (
                    <Popover>
                      <PopoverTrigger
                        render={
                          <Badge
                            variant="secondary"
                            size="xs"
                            className="cursor-pointer shrink-0 hover:bg-secondary/80"
                            onClick={(e) => e.stopPropagation()}
                          >
                            +{otherSendersCount} 人推荐
                          </Badge>
                        }
                      />
                      <PopoverContent
                        className="w-72 p-2.5 space-y-2 text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="font-semibold text-foreground">
                          全部推荐人 ({item.info.senders.length})
                        </div>
                        <div className="space-y-1.5 max-h-52 overflow-y-auto scrollbar-thin pr-1">
                          {item.info.senders.map((sender, sIdx) => (
                            <div
                              key={`${sender.senderId ?? 'anon'}-${sender.sendAt}-${sIdx}`}
                              className="p-1.5 rounded bg-muted/40 border border-border/60 space-y-0.5"
                            >
                              <div className="font-medium text-foreground">
                                {sender.sender || '匿名粉丝'}
                              </div>
                              {sender.description ? (
                                <p className="text-[11px] text-muted-foreground leading-relaxed m-0">
                                  “{sender.description}”
                                </p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : null}
                </div>

                {primarySender.description ? (
                  <SimpleTooltip content={primarySender.description}>
                    <p className="m-0 text-xs leading-snug italic text-foreground/90 line-clamp-2">
                      <MessageSquare className="size-3 inline-block mr-1 align-text-bottom text-primary" />
                      <span>{primarySender.description}</span>
                    </p>
                  </SimpleTooltip>
                ) : (
                  <span className="text-[11px] text-muted-foreground">推荐了此视频</span>
                )}
              </div>
            ) : item.video.description ? (
              <SimpleTooltip content={item.video.description}>
                <p className="mt-auto mb-0 text-xs text-muted-foreground leading-snug line-clamp-2">
                  {item.video.description}
                </p>
              </SimpleTooltip>
            ) : (
              <div className="mt-auto px-2 py-1 rounded bg-muted/40 text-[11px] text-muted-foreground/80">
                暂无补充说明
              </div>
            )}
          </div>

          {isFlip && revealed ? (
            <div
              className="flex-between px-3 py-1.5 border-t border-dashed border-border bg-muted/70"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-mono text-[11px] font-bold text-primary">
                #{String(index + 1).padStart(2, '0')}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                aria-label="重新盖上"
                onClick={() => onToggleReveal?.()}
              >
                <ArrowLeftRight className="size-3" />
                盖上
              </Button>
            </div>
          ) : null}
        </div>

        {isFlip ? (
          <div
            role="button"
            tabIndex={0}
            aria-label={`点击翻开第 ${index + 1} 个视频`}
            onClick={(e) => {
              e.stopPropagation()
              onToggleReveal?.()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.stopPropagation()
                onToggleReveal?.()
              }
            }}
            className="vc-flip-back absolute inset-0 flex flex-col items-center justify-center p-6 text-primary bg-card border border-primary/30 hover:border-primary hover:-translate-y-0.5 rounded-[var(--radius,8px)] cursor-pointer text-center shadow-sm"
          >
            <div className="pointer-events-none absolute inset-2 border border-dashed border-primary/30 rounded-md" />
            <span className="absolute top-3.5 left-4 font-mono text-xs font-bold text-muted-foreground">
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className="flex flex-col items-center gap-2 z-10">
              <div className="flex-center size-13 rounded-full bg-primary/12 border border-primary/25 text-primary transition-transform duration-200 group-hover:scale-105">
                <HelpCircle className="size-6" />
              </div>
              <strong className="text-sm tracking-wider">点击揭晓</strong>
              <span className="text-[10px] font-mono text-muted-foreground tracking-widest opacity-70">
                TAP TO REVEAL
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  )
}
