import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { getDefaultApiEndpoints } from '@vtsuru/api'
import {
  SupportTicketAuthorType,
  SupportTicketStatus,
  SupportTicketType,
  type SupportTicketModel,
} from '@vtsuru/api/generated'
import { dayjs } from '@vtsuru/shared'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  ImageLightbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
  type LightboxImageItem,
} from '@vtsuru/ui'
import { LogIn, MessageSquarePlus, Plus, RefreshCw } from 'lucide-react'
import { useMemo, useState, type ChangeEvent } from 'react'

import { useAccount } from '../../../auth/useAccount'
import { PublicSiteHeader } from '../../../layout/PublicSiteHeader'
import { FeedbackCreateDialog } from './FeedbackCreateDialog'
import { FeedbackDetailPanel, type PendingTicketImage } from './FeedbackDetailPanel'
import {
  addSupportTicketMessage,
  createDemoTickets,
  createSupportTicket,
  filterSupportTickets,
  getMySupportTickets,
  getPublicSupportTickets,
  getSupportTicketDetail,
  resolveSupportTicket,
  SUPPORT_TICKET_MAX_IMAGES,
  SUPPORT_TICKET_STATUS_META,
  SUPPORT_TICKET_STATUS_OPTIONS,
  SUPPORT_TICKET_TYPE_OPTIONS,
  supportTicketTypeLabel,
  updateSupportTicketPreferences,
  uploadTicketImages,
} from './supportTicket'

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

function hasUnread(ticket: SupportTicketModel): boolean {
  return (
    ticket.status !== SupportTicketStatus.Resolved &&
    (ticket.lastMessageId ?? 0) > (ticket.userLastReadMessageId ?? 0)
  )
}

function sortTickets(list: readonly SupportTicketModel[]): SupportTicketModel[] {
  return list.toSorted((a, b) => {
    if (a.status === SupportTicketStatus.Resolved && b.status !== SupportTicketStatus.Resolved) {
      return 1
    }
    if (a.status !== SupportTicketStatus.Resolved && b.status === SupportTicketStatus.Resolved) {
      return -1
    }
    return b.lastMessageTime - a.lastMessageTime
  })
}

function syncUrlParams(nextView: 'mine' | 'public', nextId: number | null) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  url.searchParams.set('view', nextView)
  if (nextId) {
    url.searchParams.set('id', String(nextId))
  } else {
    url.searchParams.delete('id')
  }
  window.history.replaceState(null, '', url.toString())
}

function handleAddFiles(
  event: ChangeEvent<HTMLInputElement>,
  setter: React.Dispatch<React.SetStateAction<PendingTicketImage[]>>,
  currentCount: number,
) {
  const files = Array.from(event.target.files ?? [])
  event.target.value = ''
  if (!files.length) return
  const remain = Math.max(0, SUPPORT_TICKET_MAX_IMAGES - currentCount)
  if (remain === 0) {
    toast.warning(`最多上传 ${SUPPORT_TICKET_MAX_IMAGES} 张图片`)
    return
  }
  const picked = files.slice(0, remain).map((file) => ({
    id: `${file.name}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    file,
    previewUrl: URL.createObjectURL(file),
  }))
  setter((prev) => [...prev, ...picked])
}

function removePendingImage(
  id: string,
  setter: React.Dispatch<React.SetStateAction<PendingTicketImage[]>>,
) {
  setter((prev) => {
    const target = prev.find((item) => item.id === id)
    if (target) URL.revokeObjectURL(target.previewUrl)
    return prev.filter((item) => item.id !== id)
  })
}

export function FeedbackPage() {
  const navigate = useNavigate()
  const { account, isDemoMode } = useAccount()
  const isLoggedIn = Boolean(account)

  const initialQuery = useMemo(() => {
    if (typeof window === 'undefined') return { view: 'public' as const, id: null as number | null }
    const params = new URLSearchParams(window.location.search)
    const rawView = params.get('view')
    const rawId = Number(params.get('id'))
    return {
      view:
        rawView === 'public'
          ? ('public' as const)
          : rawView === 'mine' && isLoggedIn
            ? ('mine' as const)
            : isLoggedIn
              ? ('mine' as const)
              : ('public' as const),
      id: Number.isSafeInteger(rawId) && rawId > 0 ? rawId : null,
    }
  }, [isLoggedIn])

  const [view, setView] = useState<'mine' | 'public'>(initialQuery.view)
  const effectiveView: 'mine' | 'public' = isLoggedIn ? view : 'public'

  const [selectedId, setSelectedId] = useState<number | null>(initialQuery.id)
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')

  const [demoTickets, setDemoTickets] = useState<SupportTicketModel[]>(createDemoTickets)

  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [draftType, setDraftType] = useState<SupportTicketType>(SupportTicketType.Bug)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftContent, setDraftContent] = useState('')
  const [draftPublic, setDraftPublic] = useState(false)
  const [draftEmailNotify, setDraftEmailNotify] = useState(false)
  const [draftImages, setDraftImages] = useState<PendingTicketImage[]>([])

  const [reply, setReply] = useState('')
  const [replyImages, setReplyImages] = useState<PendingTicketImage[]>([])
  const [sendingReply, setSendingReply] = useState(false)
  const [resolving, setResolving] = useState(false)

  const [showPreferences, setShowPreferences] = useState(false)
  const [prefPublic, setPrefPublic] = useState(false)
  const [prefEmailNotify, setPrefEmailNotify] = useState(false)
  const [savingPref, setSavingPref] = useState(false)

  const [lightboxImages, setLightboxImages] = useState<LightboxImageItem[]>([])
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const ticketsQuery = useQuery<SupportTicketModel[]>({
    queryKey: ['site', 'support-tickets', effectiveView, account?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        return sortTickets(
          effectiveView === 'public' ? demoTickets.filter((t) => t.isPublic) : demoTickets,
        )
      }
      const list =
        effectiveView === 'mine' ? await getMySupportTickets() : await getPublicSupportTickets()
      return sortTickets(list)
    },
    retry: false,
  })

  const tickets = useMemo(() => {
    if (isDemoMode) {
      return sortTickets(
        effectiveView === 'public' ? demoTickets.filter((t) => t.isPublic) : demoTickets,
      )
    }
    return ticketsQuery.data ?? []
  }, [isDemoMode, effectiveView, demoTickets, ticketsQuery.data])

  const filteredTickets = useMemo(
    () =>
      filterSupportTickets(tickets, {
        keyword,
        status: statusFilter === 'all' ? null : (Number(statusFilter) as SupportTicketStatus),
        type: typeFilter === 'all' ? null : (Number(typeFilter) as SupportTicketType),
      }),
    [tickets, keyword, statusFilter, typeFilter],
  )

  const detailQuery = useQuery<SupportTicketModel | undefined>({
    queryKey: ['site', 'support-ticket-detail', selectedId, isDemoMode],
    queryFn: async () => {
      if (!selectedId) return undefined
      if (isDemoMode) {
        return demoTickets.find((t) => t.id === selectedId)
      }
      return getSupportTicketDetail(selectedId)
    },
    enabled: Boolean(selectedId),
    retry: false,
  })

  const selectedTicket = useMemo(() => {
    if (!selectedId) return undefined
    if (isDemoMode) {
      return demoTickets.find((t) => t.id === selectedId)
    }
    return detailQuery.data
  }, [selectedId, isDemoMode, demoTickets, detailQuery.data])

  const editable = Boolean(
    effectiveView === 'mine' &&
    isLoggedIn &&
    selectedId &&
    tickets.some((ticket) => ticket.id === selectedId),
  )

  const openTicket = (id: number) => {
    setSelectedId(id)
    syncUrlParams(effectiveView, id)
  }

  const closeDetail = () => {
    setSelectedId(null)
    syncUrlParams(effectiveView, null)
  }

  const handleViewChange = (nextVal: string) => {
    const nextView = nextVal === 'mine' && isLoggedIn ? 'mine' : 'public'
    setView(nextView)
    setSelectedId(null)
    syncUrlParams(nextView, null)
  }

  const handleCreateTicket = async () => {
    const title = draftTitle.trim()
    const content = draftContent.trim()
    if (!title || !content) {
      toast.warning('请填写标题和详细描述')
      return
    }
    setCreating(true)
    try {
      if (isDemoMode) {
        const now = Date.now()
        const newId = Math.max(1030, ...demoTickets.map((t) => t.id)) + 1
        const newTicket: SupportTicketModel = {
          id: newId,
          title,
          type: draftType,
          status: SupportTicketStatus.Open,
          source: 0,
          isPublic: draftPublic,
          emailOnStaffReply: draftEmailNotify,
          createTime: now,
          updateTime: now,
          lastMessageTime: now,
          userLastReadMessageId: 1,
          lastMessageId: 1,
          images: [],
          messages: [
            {
              id: 1,
              authorType: SupportTicketAuthorType.User,
              content,
              createTime: now,
              images: [],
            },
          ],
        }
        setDemoTickets((prev) => [newTicket, ...prev])
        setShowCreate(false)
        setDraftTitle('')
        setDraftContent('')
        setDraftImages([])
        setView('mine')
        setSelectedId(newId)
        syncUrlParams('mine', newId)
        toast.success(`演示工单 #${newId} 已创建`)
        return
      }

      const uploaded = draftImages.length
        ? await uploadTicketImages(draftImages.map((item) => item.file))
        : []
      const created = await createSupportTicket({
        title,
        content,
        type: draftType,
        isPublic: draftPublic,
        emailOnStaffReply: draftEmailNotify,
        imageFileIds: uploaded.map((file) => file.id),
      })
      for (const item of draftImages) URL.revokeObjectURL(item.previewUrl)
      setDraftTitle('')
      setDraftContent('')
      setDraftImages([])
      setShowCreate(false)
      setView('mine')
      await ticketsQuery.refetch()
      setSelectedId(created.id)
      syncUrlParams('mine', created.id)
      toast.success(`工单 #${created.id} 已创建`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建工单失败')
    } finally {
      setCreating(false)
    }
  }

  const handleSendReply = async () => {
    const content = reply.trim()
    if (!selectedTicket || (!content && replyImages.length === 0)) return
    setSendingReply(true)
    try {
      if (isDemoMode) {
        const now = Date.now()
        setDemoTickets((prev) =>
          prev.map((ticket) => {
            if (ticket.id !== selectedTicket.id) return ticket
            const nextMsgId = (ticket.lastMessageId ?? 0) + 1
            return {
              ...ticket,
              status:
                ticket.status === SupportTicketStatus.Resolved
                  ? SupportTicketStatus.Open
                  : ticket.status,
              lastMessageTime: now,
              lastMessageId: nextMsgId,
              userLastReadMessageId: nextMsgId,
              messages: [
                ...(ticket.messages ?? []),
                {
                  id: nextMsgId,
                  authorType: SupportTicketAuthorType.User,
                  content,
                  createTime: now,
                  images: [],
                },
              ],
            }
          }),
        )
        setReply('')
        setReplyImages([])
        toast.success('回复已发送')
        return
      }

      const uploaded = replyImages.length
        ? await uploadTicketImages(replyImages.map((item) => item.file))
        : []
      await addSupportTicketMessage(
        selectedTicket.id,
        content,
        uploaded.map((file) => file.id),
      )
      for (const item of replyImages) URL.revokeObjectURL(item.previewUrl)
      setReply('')
      setReplyImages([])
      await Promise.all([ticketsQuery.refetch(), detailQuery.refetch()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发送回复失败')
    } finally {
      setSendingReply(false)
    }
  }

  const handleResolve = async () => {
    if (!selectedTicket) return
    setResolving(true)
    try {
      if (isDemoMode) {
        setDemoTickets((prev) =>
          prev.map((ticket) =>
            ticket.id === selectedTicket.id
              ? { ...ticket, status: SupportTicketStatus.Resolved }
              : ticket,
          ),
        )
        toast.success('工单已标记为已解决')
        return
      }
      await resolveSupportTicket(selectedTicket.id)
      toast.success('工单已标记为已解决')
      await Promise.all([ticketsQuery.refetch(), detailQuery.refetch()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新状态失败')
    } finally {
      setResolving(false)
    }
  }

  const handleSavePreferences = async () => {
    if (!selectedTicket) return
    setSavingPref(true)
    try {
      if (isDemoMode) {
        setDemoTickets((prev) =>
          prev.map((ticket) =>
            ticket.id === selectedTicket.id
              ? { ...ticket, isPublic: prefPublic, emailOnStaffReply: prefEmailNotify }
              : ticket,
          ),
        )
        setShowPreferences(false)
        toast.success('工单设置已保存')
        return
      }
      await updateSupportTicketPreferences(selectedTicket.id, {
        isPublic: prefPublic,
        emailOnStaffReply: prefEmailNotify,
      })
      setShowPreferences(false)
      toast.success('工单设置已保存')
      await Promise.all([ticketsQuery.refetch(), detailQuery.refetch()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存设置失败')
    } finally {
      setSavingPref(false)
    }
  }

  const isFiltering = Boolean(keyword.trim() || statusFilter !== 'all' || typeFilter !== 'all')
  const showPublicCards = effectiveView === 'public' && !selectedId

  const detailNode = (
    <FeedbackDetailPanel
      view={effectiveView}
      selectedId={selectedId}
      ticket={selectedTicket}
      isLoading={detailQuery.isPending}
      editable={editable}
      reply={reply}
      replyImages={replyImages}
      sendingReply={sendingReply}
      resolving={resolving}
      onClose={closeDetail}
      onOpenPreferences={() => {
        if (!selectedTicket) return
        setPrefPublic(selectedTicket.isPublic)
        setPrefEmailNotify(selectedTicket.emailOnStaffReply)
        setShowPreferences(true)
      }}
      onReplyChange={setReply}
      onAddReplyFiles={(e) => handleAddFiles(e, setReplyImages, replyImages.length)}
      onRemoveReplyImage={(id) => removePendingImage(id, setReplyImages)}
      onSendReply={() => void handleSendReply()}
      onResolve={() => void handleResolve()}
      onPreviewImages={(images, idx) => {
        setLightboxImages(images)
        setLightboxIndex(idx)
      }}
    />
  )

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="max-w-5xl mx-auto w-full px-4 py-8 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="size-5 text-brand" />
            <h1 className="text-xl font-bold text-foreground">问题反馈与支持工单</h1>
          </div>
          <p className="text-xs text-muted-foreground">
            提交故障排查线索、功能建议或 OBS 兼容问题，支持查看公开工单与历史回复进度。
          </p>
        </div>

        <header className="flex-between flex-wrap gap-3 pb-3 border-b border-border/60">
          {isLoggedIn ? (
            <Tabs
              value={effectiveView}
              onValueChange={handleViewChange}
            >
              <TabsList>
                <TabsTrigger value="mine">我的工单</TabsTrigger>
                <TabsTrigger value="public">公开工单</TabsTrigger>
              </TabsList>
            </Tabs>
          ) : (
            <strong className="text-sm font-semibold text-foreground">公开工单</strong>
          )}

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="刷新工单列表"
              disabled={ticketsQuery.isFetching}
              onClick={() => void ticketsQuery.refetch()}
            >
              <RefreshCw className={`size-3.5 ${ticketsQuery.isFetching ? 'animate-spin' : ''}`} />
            </Button>
            {isLoggedIn ? (
              <Button
                variant="brand"
                onClick={() => setShowCreate(true)}
              >
                <Plus className="size-3.5" />
                <span>新建工单</span>
              </Button>
            ) : (
              <Button
                variant="brand"
                onClick={() => void navigate({ to: '/manage' })}
              >
                <LogIn className="size-3.5" />
                <span>登录后提交工单</span>
              </Button>
            )}
          </div>
        </header>

        {tickets.length > 0 || isFiltering ? (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索标题或工单编号..."
              className="w-52"
            />
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                if (v) setStatusFilter(v)
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder="状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                {SUPPORT_TICKET_STATUS_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={String(opt.value)}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={typeFilter}
              onValueChange={(v) => {
                if (v) setTypeFilter(v)
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder="类型" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                {SUPPORT_TICKET_TYPE_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={String(opt.value)}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {showPublicCards ? (
          ticketsQuery.isPending && tickets.length === 0 ? (
            <div className="py-16 flex-center">
              <Spin label="正在加载公开工单..." />
            </div>
          ) : filteredTickets.length === 0 ? (
            <SurfaceCard padding="lg">
              <Empty
                title={isFiltering ? '没有符合条件的工单' : '暂无公开工单'}
                description={
                  isFiltering
                    ? '请调整搜索关键词或状态筛选。'
                    : '你可以登录后提交新的问题反馈或建议。'
                }
              />
            </SurfaceCard>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredTickets.map((ticket) => {
                const statusMeta = SUPPORT_TICKET_STATUS_META[ticket.status]
                const coverImg = ticket.images[0]
                return (
                  <Button
                    key={ticket.id}
                    variant="outline"
                    className="flex h-auto min-h-24 items-stretch justify-start overflow-hidden p-0 text-left font-normal whitespace-normal"
                    onClick={() => openTicket(ticket.id)}
                  >
                    {coverImg ? (
                      <img
                        src={resolveFileUrl(coverImg.path)}
                        alt={coverImg.name}
                        className="size-24 shrink-0 object-cover border-r border-border"
                      />
                    ) : null}
                    <div className="flex min-w-0 flex-1 flex-col gap-2 py-3 px-3.5">
                      <div className="flex-between gap-2 text-xs text-muted-foreground">
                        <Badge
                          variant={statusMeta.variant}
                          size="xs"
                        >
                          {statusMeta.label}
                        </Badge>
                        <span>{supportTicketTypeLabel(ticket.type)}</span>
                      </div>
                      <h2 className="line-clamp-2 text-sm font-semibold text-foreground leading-snug">
                        {ticket.title}
                      </h2>
                      <div className="flex-between gap-2 text-[11px] text-muted-foreground mt-auto">
                        <span>#{ticket.id}</span>
                        <span>{formatRelative(ticket.lastMessageTime)}</span>
                      </div>
                    </div>
                  </Button>
                )
              })}
            </div>
          )
        ) : effectiveView === 'mine' ? (
          <div className="grid grid-cols-1 md:grid-cols-[minmax(280px,340px)_1fr] gap-4 min-h-[520px]">
            <SurfaceCard
              padding="none"
              className={`overflow-hidden flex flex-col max-h-[76vh] ${
                selectedId ? 'hidden md:flex' : 'flex'
              }`}
            >
              <div className="overflow-y-auto scrollbar-thin flex-1">
                {ticketsQuery.isPending && tickets.length === 0 ? (
                  <div className="py-12 flex-center">
                    <Spin />
                  </div>
                ) : filteredTickets.length === 0 ? (
                  <div className="py-12 px-4">
                    <Empty
                      title={isFiltering ? '没有符合条件的工单' : '还没有提交过工单'}
                      description="点击右上角「新建工单」开始记录反馈。"
                    />
                  </div>
                ) : (
                  filteredTickets.map((ticket) => {
                    const active = ticket.id === selectedId
                    const statusMeta = SUPPORT_TICKET_STATUS_META[ticket.status]
                    return (
                      <Button
                        key={ticket.id}
                        variant="ghost"
                        className={`flex flex-col items-stretch gap-1.5 w-full h-auto py-3 px-3.5 border-0 border-b border-border rounded-none text-left font-normal whitespace-normal ${
                          active ? 'bg-muted/80 shadow-[inset_3px_0_var(--brand)]' : ''
                        }`}
                        onClick={() => openTicket(ticket.id)}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {hasUnread(ticket) ? (
                            <span
                              className="size-1.5 shrink-0 rounded-full bg-brand"
                              aria-label="有新消息"
                            />
                          ) : null}
                          <span className="flex-1 text-xs font-semibold text-foreground truncate">
                            {ticket.title}
                          </span>
                          <Badge
                            variant={statusMeta.variant}
                            size="xs"
                          >
                            {statusMeta.label}
                          </Badge>
                        </div>
                        <div className="flex-between gap-2 text-[11px] text-muted-foreground">
                          <span>
                            #{ticket.id} · {supportTicketTypeLabel(ticket.type)}
                          </span>
                          <span>{formatRelative(ticket.lastMessageTime)}</span>
                        </div>
                      </Button>
                    )
                  })
                )}
              </div>
            </SurfaceCard>

            <div className={selectedId ? 'block' : 'hidden md:block'}>{detailNode}</div>
          </div>
        ) : (
          detailNode
        )}
      </div>

      <FeedbackCreateDialog
        open={showCreate}
        onOpenChange={setShowCreate}
        creating={creating}
        draftType={draftType}
        draftTitle={draftTitle}
        draftContent={draftContent}
        draftPublic={draftPublic}
        draftEmailNotify={draftEmailNotify}
        draftImages={draftImages}
        onDraftTypeChange={setDraftType}
        onDraftTitleChange={setDraftTitle}
        onDraftContentChange={setDraftContent}
        onDraftPublicChange={setDraftPublic}
        onDraftEmailNotifyChange={setDraftEmailNotify}
        onAddFiles={(e) => handleAddFiles(e, setDraftImages, draftImages.length)}
        onRemoveImage={(id) => removePendingImage(id, setDraftImages)}
        onSubmit={() => void handleCreateTicket()}
      />

      <Dialog
        open={showPreferences}
        onOpenChange={setShowPreferences}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>工单设置</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <label className="flex items-start gap-2 cursor-pointer">
              <Checkbox
                checked={prefPublic}
                onCheckedChange={(checked) => setPrefPublic(Boolean(checked))}
                className="mt-0.5"
              />
              <div className="flex flex-col gap-0.5">
                <span className="font-medium text-foreground">公开此工单</span>
                <span className="text-[11px] text-muted-foreground">
                  其他人可以查看工单内容与处理进度，不会公开你的身份信息。
                </span>
              </div>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <Checkbox
                checked={prefEmailNotify}
                onCheckedChange={(checked) => setPrefEmailNotify(Boolean(checked))}
                className="mt-0.5"
              />
              <div className="flex flex-col gap-0.5">
                <span className="font-medium text-foreground">站长回复时发送邮件</span>
                <span className="text-[11px] text-muted-foreground">站内通知不受此选项影响。</span>
              </div>
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={savingPref}
              onClick={() => setShowPreferences(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={savingPref}
              onClick={() => void handleSavePreferences()}
            >
              {savingPref ? '保存中...' : '保存'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ImageLightbox
        images={lightboxImages}
        index={lightboxIndex}
        onOpenChange={setLightboxIndex}
      />
    </div>
  )
}
