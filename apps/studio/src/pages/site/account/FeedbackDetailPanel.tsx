import { getDefaultApiEndpoints } from '@vtsuru/api'
import {
  SupportTicketAuthorType,
  SupportTicketStatus,
  type SupportTicketModel,
} from '@vtsuru/api/generated'
import { dayjs } from '@vtsuru/shared'
import {
  Badge,
  Button,
  Empty,
  Popconfirm,
  Spin,
  SurfaceCard,
  Textarea,
  type LightboxImageItem,
} from '@vtsuru/ui'
import {
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  MessageSquarePlus,
  Send,
  Settings,
  X,
} from 'lucide-react'
import { useEffect, useRef, type ChangeEvent, type KeyboardEvent } from 'react'

import {
  imagesForMessage,
  SUPPORT_TICKET_MAX_IMAGES,
  SUPPORT_TICKET_STATUS_META,
  supportTicketTypeLabel,
} from './supportTicket'

export interface PendingTicketImage {
  id: string
  file: File
  previewUrl: string
}

function formatRelative(ms: number): string {
  try {
    return dayjs(ms).fromNow()
  } catch {
    return String(ms)
  }
}

function resolveFileUrl(path: string): string {
  return getDefaultApiEndpoints().resolveFileUrl(path)
}

interface FeedbackDetailPanelProps {
  view: 'mine' | 'public'
  selectedId: number | null
  ticket: SupportTicketModel | undefined
  isLoading: boolean
  editable: boolean
  reply: string
  replyImages: PendingTicketImage[]
  sendingReply: boolean
  resolving: boolean
  onClose: () => void
  onOpenPreferences: () => void
  onReplyChange: (value: string) => void
  onAddReplyFiles: (event: ChangeEvent<HTMLInputElement>) => void
  onRemoveReplyImage: (id: string) => void
  onSendReply: () => void
  onResolve: () => void
  onPreviewImages: (images: LightboxImageItem[], index: number) => void
}

export function FeedbackDetailPanel({
  view,
  selectedId,
  ticket,
  isLoading,
  editable,
  reply,
  replyImages,
  sendingReply,
  resolving,
  onClose,
  onOpenPreferences,
  onReplyChange,
  onAddReplyFiles,
  onRemoveReplyImage,
  onSendReply,
  onResolve,
  onPreviewImages,
}: FeedbackDetailPanelProps) {
  const replyFileInputRef = useRef<HTMLInputElement | null>(null)
  const timelineRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!ticket) return
    const timer = window.setTimeout(() => {
      if (timelineRef.current) {
        timelineRef.current.scrollTop = timelineRef.current.scrollHeight
      }
    }, 30)
    return () => window.clearTimeout(timer)
  }, [ticket])

  const handleReplyKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      onSendReply()
    }
  }

  return (
    <SurfaceCard
      padding="md"
      className="flex flex-col min-w-0 min-h-[520px] max-h-[76vh] gap-3"
    >
      {isLoading && selectedId ? (
        <div className="flex-1 flex-center py-16">
          <Spin label="正在加载工单详情..." />
        </div>
      ) : !ticket ? (
        <div className="flex-1 flex-center py-16">
          <Empty
            icon={<MessageSquarePlus className="size-8" />}
            title={selectedId ? '该工单不可访问或已被删除' : '选择一个工单查看详情'}
            description={selectedId ? undefined : '点击左侧列表或公开工单卡片以阅读回复记录。'}
          />
        </div>
      ) : (
        <>
          <header className="flex items-start justify-between gap-3 pb-3 border-b border-border/60">
            <div className="flex items-start gap-2 min-w-0">
              <Button
                variant="ghost"
                size="icon-sm"
                className={view === 'mine' ? 'md:hidden shrink-0' : 'shrink-0'}
                aria-label="返回工单列表"
                onClick={onClose}
              >
                <ArrowLeft className="size-4" />
              </Button>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-foreground truncate">{ticket.title}</h2>
                  <Badge
                    variant={SUPPORT_TICKET_STATUS_META[ticket.status].variant}
                    size="xs"
                  >
                    {SUPPORT_TICKET_STATUS_META[ticket.status].label}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
                  <span>#{ticket.id}</span>
                  <span>· {supportTicketTypeLabel(ticket.type)}</span>
                  {ticket.isPublic ? <span>· 公开</span> : null}
                  <span>· 创建于 {formatRelative(ticket.createTime)}</span>
                </div>
              </div>
            </div>

            {editable ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="工单设置"
                onClick={onOpenPreferences}
              >
                <Settings className="size-4" />
              </Button>
            ) : null}
          </header>

          <div
            ref={timelineRef}
            className="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-3 pr-2 text-xs"
          >
            {(ticket.messages ?? []).map((item, idx) => {
              if (item.authorType === SupportTicketAuthorType.System) {
                return (
                  <div
                    key={item.id}
                    className="flex-center gap-2 py-2 text-[11px] text-muted-foreground"
                  >
                    <span>{item.content}</span>
                    <span>{formatRelative(item.createTime)}</span>
                  </div>
                )
              }

              const isOwn = editable && item.authorType === SupportTicketAuthorType.User
              const authorLabel =
                item.authorType === SupportTicketAuthorType.Staff
                  ? '站长'
                  : editable
                    ? '我'
                    : '用户'
              const msgImages = imagesForMessage(ticket, item, idx)

              return (
                <div
                  key={item.id}
                  className={`flex flex-col gap-1 ${isOwn ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <strong className="font-medium text-foreground">{authorLabel}</strong>
                    <span>{formatRelative(item.createTime)}</span>
                  </div>
                  <div
                    className={`p-3 rounded-lg border max-w-[85%] space-y-2 leading-relaxed whitespace-pre-wrap break-words ${
                      isOwn
                        ? 'bg-brand-soft border-brand/25 text-foreground'
                        : 'bg-muted/45 border-border text-foreground'
                    }`}
                  >
                    {msgImages.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {msgImages.map((img, imgIdx) => {
                          const url = resolveFileUrl(img.path)
                          return (
                            <Button
                              key={img.id}
                              variant="ghost"
                              className="size-16 p-0 overflow-hidden rounded border border-border"
                              onClick={() =>
                                onPreviewImages(
                                  msgImages.map((m) => ({
                                    src: resolveFileUrl(m.path),
                                    alt: m.name || '工单附件',
                                  })),
                                  imgIdx,
                                )
                              }
                            >
                              <img
                                src={url}
                                alt={img.name || '工单附件'}
                                className="size-full object-cover"
                              />
                            </Button>
                          )
                        })}
                      </div>
                    ) : null}
                    {item.content ? <p className="m-0 text-xs">{item.content}</p> : null}
                  </div>
                </div>
              )
            })}
          </div>

          {editable ? (
            <footer className="pt-3 border-t border-border/60 space-y-2.5 text-xs">
              {replyImages.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {replyImages.map((img) => (
                    <div
                      key={img.id}
                      className="relative size-14 rounded-md border border-border overflow-hidden"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.file.name}
                        className="size-full object-cover"
                      />
                      <Button
                        variant="secondary"
                        size="icon-xs"
                        className="absolute top-0.5 right-0.5 size-5 rounded-full"
                        aria-label="移除图片"
                        onClick={() => onRemoveReplyImage(img.id)}
                      >
                        <X className="size-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}

              <Textarea
                rows={2}
                maxLength={5000}
                value={reply}
                onChange={(e) => onReplyChange(e.target.value)}
                onKeyDown={handleReplyKeyDown}
                placeholder="继续补充信息或回复站长 (Ctrl+Enter 发送)"
                className="resize-none"
              />

              <div className="flex-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <input
                    ref={replyFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={onAddReplyFiles}
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={sendingReply || replyImages.length >= SUPPORT_TICKET_MAX_IMAGES}
                    onClick={() => replyFileInputRef.current?.click()}
                  >
                    <ImagePlus className="size-3.5" />
                    <span>
                      附图 ({replyImages.length}/{SUPPORT_TICKET_MAX_IMAGES})
                    </span>
                  </Button>

                  {ticket.status !== SupportTicketStatus.Resolved ? (
                    <Popconfirm
                      title="确认将工单标记为已解决？"
                      description="标记后仍可通过发送新回复重新打开工单。"
                      confirmText="确认解决"
                      onConfirm={onResolve}
                    >
                      <Button
                        variant="outline"
                        size="xs"
                        className="text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                        disabled={resolving}
                      >
                        <CheckCircle2 className="size-3.5" />
                        <span>问题已解决</span>
                      </Button>
                    </Popconfirm>
                  ) : null}
                </div>

                <Button
                  variant="brand"
                  disabled={sendingReply || (!reply.trim() && replyImages.length === 0)}
                  onClick={onSendReply}
                >
                  <Send className="size-3.5" />
                  <span>{sendingReply ? '发送中...' : '发送回复'}</span>
                </Button>
              </div>
            </footer>
          ) : null}
        </>
      )}
    </SurfaceCard>
  )
}
