import { VideoStatus, type VideoCollectInfo, type VideoData } from '@vtsuru/api/generated'
import { Badge, Button, Checkbox, cn, Popconfirm, SimpleTooltip, Spin } from '@vtsuru/ui'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  MessageSquare,
  Play,
  RotateCcw,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react'
import { useState } from 'react'

import {
  buildBiliVideoUrl,
  formatDateOnly,
  formatRelativeTime,
  formatVideoDuration,
  normalizeBiliCoverUrl,
} from './utils'

interface VideoItemCardProps {
  videoInfo: VideoCollectInfo
  videoData: VideoData
  loading?: boolean
  selectable?: boolean
  selected?: boolean
  viewMode?: 'list' | 'grid'
  onUpdateStatus: (status: VideoStatus, video: VideoCollectInfo) => void
  onReject: (video: VideoCollectInfo, title: string) => void
  onRemoveVideo: (video: VideoCollectInfo) => void | Promise<void>
  onRemoveSender: (video: VideoCollectInfo, senderIndex: number) => void | Promise<void>
  onToggleSelect: (bvid: string) => void
  onPreview: (bvid: string, title: string, page: number) => void
}

export function VideoItemCard({
  videoInfo,
  videoData,
  loading = false,
  selectable = true,
  selected = false,
  viewMode = 'list',
  onUpdateStatus,
  onReject,
  onRemoveVideo,
  onRemoveSender,
  onToggleSelect,
  onPreview,
}: VideoItemCardProps) {
  const [coverError, setCoverError] = useState(false)
  const [isExpandedSenders, setIsExpandedSenders] = useState(false)

  const bvid = videoInfo.bvid ?? videoData.id ?? ''
  const videoPage = Math.max(1, videoInfo.page || 1)
  const coverUrl = normalizeBiliCoverUrl(videoData.cover)
  const primarySender = videoInfo.senders[0]
  const otherSenders = videoInfo.senders.slice(1)
  const publishDateText = videoData.publistTime ? formatDateOnly(videoData.publistTime) : ''

  const actions =
    videoInfo.status === VideoStatus.Pending
      ? [
          { label: '通过', status: VideoStatus.Accepted, variant: 'brand' as const, Icon: Check },
          { label: '拒绝', status: VideoStatus.Rejected, variant: 'destructive' as const, Icon: X },
        ]
      : videoInfo.status === VideoStatus.Accepted
        ? [
            {
              label: '退回待审',
              status: VideoStatus.Pending,
              variant: 'outline' as const,
              Icon: RotateCcw,
            },
            {
              label: '拒绝',
              status: VideoStatus.Rejected,
              variant: 'destructive' as const,
              Icon: X,
            },
          ]
        : [
            {
              label: '退回待审',
              status: VideoStatus.Pending,
              variant: 'outline' as const,
              Icon: RotateCcw,
            },
            { label: '通过', status: VideoStatus.Accepted, variant: 'brand' as const, Icon: Check },
          ]

  const openVideo = () => {
    if (!bvid) return
    window.open(buildBiliVideoUrl(bvid, videoPage), '_blank', 'noopener,noreferrer')
  }

  const triggerPreview = () => {
    if (!bvid) return
    onPreview(bvid, videoData.title, videoPage)
  }

  const handleAction = (status: VideoStatus) => {
    if (status === VideoStatus.Rejected) {
      onReject(videoInfo, videoData.title)
    } else {
      onUpdateStatus(status, videoInfo)
    }
  }

  if (viewMode === 'list') {
    return (
      <article
        className={cn(
          'flex flex-wrap sm:flex-nowrap items-start sm:items-center gap-3 p-3 rounded-lg border border-border bg-card/60 hover:bg-muted/30 transition-colors text-foreground',
          selected && 'border-brand ring-1 ring-brand bg-brand-soft/10',
          videoInfo.status === VideoStatus.Accepted && 'border-l-4 border-l-emerald-500',
          videoInfo.status === VideoStatus.Rejected && 'border-l-4 border-l-destructive opacity-80',
        )}
      >
        {selectable ? (
          <div className="shrink-0 pt-0.5 sm:pt-0">
            <Checkbox
              checked={selected}
              onCheckedChange={() => onToggleSelect(bvid)}
              aria-label={`选择 ${videoData.title}`}
            />
          </div>
        ) : null}

        <div
          className="relative w-28 sm:w-32 aspect-video rounded-md overflow-hidden bg-muted shrink-0 cursor-pointer group"
          role="button"
          tabIndex={0}
          aria-label={`播放预览：${videoData.title}`}
          onClick={triggerPreview}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              triggerPreview()
            }
          }}
        >
          {!coverError && coverUrl ? (
            <img
              src={coverUrl}
              alt={videoData.title}
              className="w-full h-full object-cover transition-transform group-hover:scale-105"
              referrerPolicy="no-referrer"
              onError={() => setCoverError(true)}
            />
          ) : (
            <div className="w-full h-full flex-center text-muted-foreground">
              <Video className="size-5" />
            </div>
          )}

          <div className="absolute inset-0 bg-black/40 flex-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Play className="size-6 text-white fill-white drop-shadow" />
          </div>

          {videoPage > 1 ? (
            <span className="absolute left-1 top-1 px-1 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white leading-none">
              P{videoPage}
            </span>
          ) : null}

          <span className="absolute right-1 bottom-1 px-1 py-0.5 rounded bg-black/75 text-[10px] font-mono tabular-nums text-white leading-none">
            {formatVideoDuration(videoData.length)}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5 basis-full sm:basis-auto">
          <div className="flex items-start sm:items-center gap-1.5 flex-wrap min-w-0">
            <SimpleTooltip content={videoData.title}>
              <Button
                type="button"
                variant="link"
                size="xs"
                className="h-auto px-0 font-semibold text-xs text-foreground hover:text-brand text-left whitespace-normal break-words line-clamp-2 sm:line-clamp-1 max-w-full sm:max-w-sm justify-start"
                onClick={triggerPreview}
              >
                {videoData.title}
              </Button>
            </SimpleTooltip>

            <SimpleTooltip content="在哔哩哔哩新窗口打开">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="shrink-0"
                aria-label="在哔哩哔哩新窗口打开"
                onClick={openVideo}
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </SimpleTooltip>

            <code className="px-1 py-0.5 rounded bg-muted/60 text-[10px] font-mono text-muted-foreground border border-border">
              {bvid}
            </code>

            {videoData.partitionName ? (
              <Badge
                variant="outline"
                size="xs"
              >
                {videoData.partitionName}
              </Badge>
            ) : null}

            {videoInfo.watched ? (
              <Badge
                variant="success"
                size="xs"
                className="gap-1"
              >
                <Eye className="size-3" />
                已看
              </Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-3 flex-wrap text-[11px] text-muted-foreground">
            <SimpleTooltip content={`UP 主: ${videoData.ownerName}`}>
              <span className="inline-flex items-center gap-1 max-w-40">
                <User className="size-3 shrink-0" />
                <span className="truncate">{videoData.ownerName}</span>
              </span>
            </SimpleTooltip>
            {publishDateText ? (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="size-3 shrink-0" />
                发布于 {publishDateText}
              </span>
            ) : null}
          </div>

          {videoInfo.status === VideoStatus.Rejected && videoInfo.rejectReason ? (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-destructive/10 text-destructive text-[11px]">
              <span>拒绝理由：{videoInfo.rejectReason}</span>
            </div>
          ) : null}

          <div className="flex items-center gap-2 text-xs flex-wrap">
            {primarySender ? (
              <>
                {primarySender.description ? (
                  <SimpleTooltip content={primarySender.description}>
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted/50 border border-border text-[11px] text-muted-foreground max-w-full sm:max-w-lg truncate">
                      <MessageSquare className="size-3 text-brand shrink-0" />
                      <span className="italic text-foreground truncate">
                        “{primarySender.description}”
                      </span>
                      <span className="text-muted-foreground shrink-0">
                        — {primarySender.sender || '匿名用户'}
                        {primarySender.senderId ? ` (${primarySender.senderId})` : ''} ·{' '}
                        {formatRelativeTime(primarySender.sendAt)}
                      </span>
                    </div>
                  </SimpleTooltip>
                ) : (
                  <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <User className="size-3" />
                    <span>{primarySender.sender || '匿名用户'}</span>
                    {primarySender.senderId ? <span>(UID {primarySender.senderId})</span> : null}
                    <span>· {formatRelativeTime(primarySender.sendAt)}</span>
                  </div>
                )}

                {otherSenders.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="gap-1"
                    onClick={() => setIsExpandedSenders((v) => !v)}
                  >
                    <span>共 {videoInfo.senders.length} 人推荐</span>
                    {isExpandedSenders ? (
                      <ChevronUp className="size-3" />
                    ) : (
                      <ChevronDown className="size-3" />
                    )}
                  </Button>
                ) : null}
              </>
            ) : (
              <span className="text-xs text-muted-foreground">无推荐人信息</span>
            )}
          </div>

          {isExpandedSenders && videoInfo.senders.length > 1 ? (
            <div className="mt-1 p-2 rounded-md bg-muted/20 border border-border space-y-1.5 text-[11px] text-muted-foreground">
              {videoInfo.senders.map((sender, idx) => (
                <div
                  key={`${sender.senderId ?? 'anon'}-${sender.sendAt}-${idx}`}
                  className="flex-between gap-2"
                >
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-medium text-foreground">
                      {sender.sender || '匿名用户'}
                    </span>
                    {sender.senderId ? <span>UID {sender.senderId}</span> : null}
                    <span>{formatRelativeTime(sender.sendAt)}</span>
                    {sender.description ? (
                      <span className="italic text-foreground">“{sender.description}”</span>
                    ) : null}
                  </div>
                  <Popconfirm
                    title="移除该推荐记录？"
                    description="仅移除这条观众推荐记录；若这是唯一推荐记录，该视频也将一并移除。"
                    confirmText="移除"
                    destructive
                    onConfirm={() => onRemoveSender(videoInfo, idx)}
                  >
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive shrink-0"
                      aria-label="移除此条推荐记录"
                    >
                      <X className="size-3" />
                    </Button>
                  </Popconfirm>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-1 shrink-0 w-full sm:w-auto justify-end">
          {actions.map((action) => {
            const Icon = action.Icon
            return (
              <Button
                key={action.status}
                type="button"
                size="xs"
                variant={action.variant}
                disabled={loading}
                onClick={() => handleAction(action.status)}
              >
                {loading ? <Spin /> : <Icon className="size-3" />}
                {action.label}
              </Button>
            )
          })}

          <Popconfirm
            title="彻底删除此投稿？"
            description="删除后该视频及所有关联推荐记录将从本征集表移除，无法恢复。"
            confirmText="删除"
            destructive
            onConfirm={() => onRemoveVideo(videoInfo)}
          >
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              disabled={loading}
              aria-label="彻底删除此投稿"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </Popconfirm>
        </div>
      </article>
    )
  }

  return (
    <article
      className={cn(
        'rounded-lg border border-border bg-card overflow-hidden hover:border-brand/40 transition-colors flex flex-col text-foreground',
        selected && 'border-brand ring-1 ring-brand bg-brand-soft/10',
        videoInfo.status === VideoStatus.Accepted && 'border-t-4 border-t-emerald-500',
        videoInfo.status === VideoStatus.Rejected && 'border-t-4 border-t-destructive opacity-80',
      )}
    >
      <div className="relative w-full aspect-video bg-muted group cursor-pointer">
        <div
          className="w-full h-full"
          role="button"
          tabIndex={0}
          aria-label={`播放预览：${videoData.title}`}
          onClick={triggerPreview}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              triggerPreview()
            }
          }}
        >
          {!coverError && coverUrl ? (
            <img
              src={coverUrl}
              alt={videoData.title}
              className="w-full h-full object-cover transition-transform group-hover:scale-105"
              referrerPolicy="no-referrer"
              onError={() => setCoverError(true)}
            />
          ) : (
            <div className="w-full h-full flex-col-center text-muted-foreground text-xs gap-1">
              <Video className="size-6" />
              <span>暂无封面或加载受限</span>
            </div>
          )}

          <div className="absolute inset-0 bg-black/40 flex-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Play className="size-9 text-white fill-white drop-shadow" />
          </div>

          {videoData.partitionName ? (
            <span className="absolute right-1.5 top-1.5 px-1.5 py-0.5 rounded bg-black/65 text-[10px] text-white">
              {videoData.partitionName}
            </span>
          ) : null}

          <span className="absolute right-1.5 bottom-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono tabular-nums text-white flex items-center gap-1">
            <Clock className="size-2.5" />
            {videoPage > 1 ? `P${videoPage} · ` : ''}
            {formatVideoDuration(videoData.length)}
          </span>
        </div>

        {selectable ? (
          <div className="absolute left-2 top-2 p-1 rounded bg-black/50 backdrop-blur-sm">
            <Checkbox
              checked={selected}
              onCheckedChange={() => onToggleSelect(bvid)}
              aria-label={`选择 ${videoData.title}`}
            />
          </div>
        ) : null}
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between space-y-2">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-1">
            <SimpleTooltip content={videoData.title}>
              <Button
                type="button"
                variant="link"
                size="xs"
                className="h-auto px-0 font-semibold text-xs text-foreground hover:text-brand text-left line-clamp-2 justify-start whitespace-normal"
                onClick={triggerPreview}
              >
                {videoData.title}
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="在哔哩哔哩新窗口打开">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="shrink-0"
                aria-label="在哔哩哔哩新窗口打开"
                onClick={openVideo}
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>

          <div className="flex-between text-[11px] text-muted-foreground gap-2">
            <SimpleTooltip content={`UP 主: ${videoData.ownerName}`}>
              <span className="flex items-center gap-1 truncate min-w-0">
                <User className="size-3 shrink-0" />
                <span className="truncate">{videoData.ownerName}</span>
              </span>
            </SimpleTooltip>
            <code className="font-mono text-[10px] bg-muted/60 px-1 py-0.5 rounded shrink-0">
              {bvid}
            </code>
          </div>

          {publishDateText || videoInfo.watched ? (
            <div className="flex-between text-[11px] text-muted-foreground">
              {publishDateText ? (
                <span className="font-mono tabular-nums">发布于 {publishDateText}</span>
              ) : (
                <span />
              )}
              {videoInfo.watched ? (
                <Badge
                  variant="success"
                  size="xs"
                  className="gap-1"
                >
                  <Eye className="size-3" />
                  已看
                </Badge>
              ) : null}
            </div>
          ) : null}

          {videoInfo.status === VideoStatus.Rejected && videoInfo.rejectReason ? (
            <div className="px-2 py-1 rounded bg-destructive/10 text-destructive text-[11px]">
              拒绝理由：{videoInfo.rejectReason}
            </div>
          ) : null}

          {primarySender ? (
            <div className="text-xs pt-1 space-y-1.5">
              {primarySender.description ? (
                <div className="p-2 rounded bg-muted/30 border border-border text-[11px] text-muted-foreground space-y-1">
                  <SimpleTooltip content={primarySender.description}>
                    <p className="italic text-foreground line-clamp-2">
                      “{primarySender.description}”
                    </p>
                  </SimpleTooltip>
                  <div className="flex-between text-[10px]">
                    <span className="truncate">{primarySender.sender || '匿名用户'}</span>
                    <span className="shrink-0">{formatRelativeTime(primarySender.sendAt)}</span>
                  </div>
                </div>
              ) : (
                <div className="flex-between text-[11px] text-muted-foreground">
                  <span className="truncate">{primarySender.sender || '匿名用户'}</span>
                  <span className="shrink-0">{formatRelativeTime(primarySender.sendAt)}</span>
                </div>
              )}

              {otherSenders.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="w-full justify-center gap-1"
                  onClick={() => setIsExpandedSenders((v) => !v)}
                >
                  <span>共 {videoInfo.senders.length} 人推荐</span>
                  {isExpandedSenders ? (
                    <ChevronUp className="size-3" />
                  ) : (
                    <ChevronDown className="size-3" />
                  )}
                </Button>
              ) : null}

              {isExpandedSenders && videoInfo.senders.length > 1 ? (
                <div className="p-2 rounded bg-muted/20 border border-border space-y-1 text-[11px] text-muted-foreground max-h-36 overflow-y-auto scrollbar-thin">
                  {videoInfo.senders.map((sender, idx) => (
                    <div
                      key={`${sender.senderId ?? 'anon'}-${sender.sendAt}-${idx}`}
                      className="flex-between gap-1.5"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-foreground">
                          {sender.sender || '匿名用户'}
                        </span>
                        {sender.description ? <span>：“{sender.description}”</span> : null}
                      </div>
                      <Popconfirm
                        title="移除此推荐？"
                        description="确定移除该观众的推荐记录吗？"
                        confirmText="移除"
                        destructive
                        onConfirm={() => onRemoveSender(videoInfo, idx)}
                      >
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive shrink-0"
                          aria-label="移除此条推荐记录"
                        >
                          <X className="size-3" />
                        </Button>
                      </Popconfirm>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-1 pt-2 border-t border-border">
          {actions.map((action) => {
            const Icon = action.Icon
            return (
              <Button
                key={action.status}
                type="button"
                size="xs"
                variant={action.variant}
                disabled={loading}
                className="flex-1"
                onClick={() => handleAction(action.status)}
              >
                {loading ? <Spin /> : <Icon className="size-3" />}
                {action.label}
              </Button>
            )
          })}

          <Popconfirm
            title="彻底删除此投稿？"
            description="删除后无法恢复，确定删除吗？"
            confirmText="删除"
            destructive
            onConfirm={() => onRemoveVideo(videoInfo)}
          >
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              disabled={loading}
              aria-label="彻底删除此投稿"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </Popconfirm>
        </div>
      </div>
    </article>
  )
}
