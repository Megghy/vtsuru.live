import { getDefaultApiEndpoints } from '@vtsuru/api'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Checkbox,
  confirm,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  Empty,
  ImageLightbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SimpleTooltip,
  Skeleton,
  StatusBadge,
  SurfaceCard,
  toast,
  type LightboxImageItem,
} from '@vtsuru/ui'
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Heart,
  MailOpen,
  MailWarning,
  MessageSquareHeart,
  MessageSquareReply,
  MonitorUp,
  MoreHorizontal,
  Pin,
  PinOff,
  ShieldAlert,
  Tag,
  Trash2,
  Tv,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  formatRelativeTime,
  getQuestionSenderLabel,
  type QAItem,
  type QATagInfo,
  type SortMode,
} from './types'

const SORT_OPTIONS: ReadonlyArray<{ value: SortMode; label: string }> = [
  { value: 'default', label: '默认（置顶/未读）' },
  { value: 'newest', label: '最新优先' },
  { value: 'oldest', label: '最早优先' },
  { value: 'unreadFirst', label: '未读优先' },
  { value: 'repliedFirst', label: '已回复优先' },
  { value: 'unrepliedFirst', label: '未回复优先' },
]

function resolveMediaUrl(path: string): string {
  return getDefaultApiEndpoints().resolveFileUrl(path)
}

function canBlacklistQuestion(item: QAItem): boolean {
  return (!item.isAnonymous && Boolean(item.sender?.id)) || Boolean(item.canBlacklistAnonymous)
}

function escapeCsvField(s: string): string {
  return `"${s.replaceAll('"', '""')}"`
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function QuestionBoxInboxTab({
  questions,
  tags,
  isLoading,
  reviewingCount,
  displayQuestionId,
  onRefresh,
  onOpenDisplayConsole,
  onReply,
  onExportCard,
  onSetCurrent,
  onClearCurrent,
  onRead,
  onFavorite,
  onPin,
  onSetPublic,
  onUpdateTag,
  onApprove,
  onBlacklist,
  onDelete,
  onBatchAction,
}: {
  questions: QAItem[]
  tags: QATagInfo[]
  isLoading: boolean
  reviewingCount: number
  displayQuestionId: number | null
  onRefresh: () => void
  onOpenDisplayConsole: () => void
  onReply: (item: QAItem) => void
  onExportCard: (item: QAItem) => void
  onSetCurrent: (item: QAItem) => void
  onClearCurrent: () => void
  onRead: (item: QAItem, read: boolean) => void
  onFavorite: (item: QAItem, fav: boolean) => void
  onPin: (item: QAItem, pin: boolean) => void
  onSetPublic: (item: QAItem, isPublic: boolean, force: boolean) => void
  onUpdateTag: (item: QAItem, tag: string | null) => void
  onApprove: (item: QAItem, approve: boolean) => void
  onBlacklist: (item: QAItem) => void
  onDelete: (item: QAItem) => void
  onBatchAction: (
    ids: number[],
    action:
      | 'read'
      | 'unread'
      | 'public'
      | 'private'
      | 'favorite'
      | 'unfavorite'
      | 'reject'
      | 'delete'
      | 'tag',
    tag?: string | null,
  ) => Promise<void>
}) {
  const [searchKeyword, setSearchKeyword] = useState('')
  const [filterTag, setFilterTag] = useState<string>('all')
  const [sortMode, setSortMode] = useState<SortMode>('default')
  const [onlyUnread, setOnlyUnread] = useState(false)
  const [onlyUnreplied, setOnlyUnreplied] = useState(false)
  const [onlyPublic, setOnlyPublic] = useState(false)
  const [onlyFavorite, setOnlyFavorite] = useState(false)
  const [onlyPinned, setOnlyPinned] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 20

  const [lightboxImages, setLightboxImages] = useState<LightboxImageItem[]>([])
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const stats = useMemo(() => {
    let unread = 0
    let unreplied = 0
    let publicCount = 0
    let favoriteCount = 0
    let pinnedCount = 0
    for (const q of questions) {
      if (!q.isReaded) unread += 1
      if (!q.answer) unreplied += 1
      if (q.isPublic) publicCount += 1
      if (q.isFavorite) favoriteCount += 1
      if (q.isPinned) pinnedCount += 1
    }
    return {
      total: questions.length,
      unread,
      unreplied,
      publicCount,
      favoriteCount,
      pinnedCount,
    }
  }, [questions])

  const hasActiveFilters =
    Boolean(searchKeyword.trim()) ||
    filterTag !== 'all' ||
    sortMode !== 'default' ||
    onlyUnread ||
    onlyUnreplied ||
    onlyPublic ||
    onlyFavorite ||
    onlyPinned

  const filteredQuestions = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    const filtered = questions.filter((q) => {
      if (onlyUnread && q.isReaded) return false
      if (onlyUnreplied && q.answer) return false
      if (onlyPublic && !q.isPublic) return false
      if (onlyFavorite && !q.isFavorite) return false
      if (onlyPinned && !q.isPinned) return false
      if (filterTag !== 'all' && q.tag !== filterTag) return false
      if (!kw) return true
      return (
        q.question.message.toLowerCase().includes(kw) ||
        Boolean(q.answer?.message.toLowerCase().includes(kw)) ||
        getQuestionSenderLabel(q).toLowerCase().includes(kw) ||
        Boolean(q.tag?.toLowerCase().includes(kw))
      )
    })

    switch (sortMode) {
      case 'newest':
        return filtered.toSorted((a, b) => b.sendAt - a.sendAt)
      case 'oldest':
        return filtered.toSorted((a, b) => a.sendAt - b.sendAt)
      case 'unreadFirst':
        return filtered.toSorted(
          (a, b) =>
            Number(Boolean(a.isReaded)) - Number(Boolean(b.isReaded)) || b.sendAt - a.sendAt,
        )
      case 'repliedFirst':
        return filtered.toSorted(
          (a, b) => Number(Boolean(b.answer)) - Number(Boolean(a.answer)) || b.sendAt - a.sendAt,
        )
      case 'unrepliedFirst':
        return filtered.toSorted(
          (a, b) => Number(Boolean(a.answer)) - Number(Boolean(b.answer)) || b.sendAt - a.sendAt,
        )
      default:
        return filtered.toSorted(
          (a, b) =>
            Number(b.isPinned) - Number(a.isPinned) ||
            Number(Boolean(a.isReaded)) - Number(Boolean(b.isReaded)) ||
            b.sendAt - a.sendAt,
        )
    }
  }, [
    filterTag,
    onlyFavorite,
    onlyPinned,
    onlyPublic,
    onlyUnreplied,
    onlyUnread,
    questions,
    searchKeyword,
    sortMode,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedQuestions = filteredQuestions.slice((safePage - 1) * pageSize, safePage * pageSize)

  const isAllPageSelected =
    pagedQuestions.length > 0 && pagedQuestions.every((q) => selectedIds.includes(q.id))

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pagedQuestions.map((q) => q.id)])))
    } else {
      const pageSet = new Set(pagedQuestions.map((q) => q.id))
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)))
    }
  }

  const clearFilters = () => {
    setSearchKeyword('')
    setFilterTag('all')
    setSortMode('default')
    setOnlyUnread(false)
    setOnlyUnreplied(false)
    setOnlyPublic(false)
    setOnlyFavorite(false)
    setOnlyPinned(false)
    setPage(1)
  }

  const handleExport = (format: 'markdown' | 'csv' | 'json') => {
    const target =
      selectedIds.length > 0
        ? filteredQuestions.filter((q) => selectedIds.includes(q.id))
        : filteredQuestions
    if (target.length === 0) return

    if (format === 'json') {
      downloadBlob(
        JSON.stringify(target, null, 2),
        `questions-${Date.now()}.json`,
        'application/json;charset=utf-8',
      )
    } else if (format === 'markdown') {
      const md = target
        .map(
          (q) =>
            `### ${getQuestionSenderLabel(q)} (${q.tag ? `#${q.tag}` : '无话题'})\n\n${q.question.message}\n\n${q.answer ? `> 回复：${q.answer.message}\n` : ''}`,
        )
        .join('\n---\n\n')
      downloadBlob(md, `questions-${Date.now()}.md`, 'text/markdown;charset=utf-8')
    } else {
      const rows = [
        ['ID', '发送者', '话题', '提问内容', '回复内容', '已读', '公开']
          .map(escapeCsvField)
          .join(','),
        ...target.map((q) =>
          [
            String(q.id),
            getQuestionSenderLabel(q),
            q.tag ?? '',
            q.question.message,
            q.answer?.message ?? '',
            q.isReaded ? '是' : '否',
            q.isPublic ? '是' : '否',
          ]
            .map(escapeCsvField)
            .join(','),
        ),
      ].join('\r\n')
      downloadBlob(`\uFEFF${rows}`, `questions-${Date.now()}.csv`, 'text/csv;charset=utf-8')
    }
    toast.success(`已导出 ${target.length} 条提问`)
  }

  const handleBatchDelete = async () => {
    const ok = await confirm({
      title: `批量删除 ${selectedIds.length} 条提问？`,
      description: '删除后不可恢复，请谨慎确认。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    await onBatchAction(selectedIds, 'delete')
    setSelectedIds([])
  }

  const handlePublicToggle = async (item: QAItem) => {
    const force = !item.isPublic && item.senderAllowsPublic === false
    if (force) {
      const ok = await confirm({
        title: '提问者选择不公开',
        description: '对方投稿时勾选了不公开展示，确定仍要公开到提问页吗？',
        confirmText: '强制公开',
      })
      if (!ok) return
    }
    onSetPublic(item, !item.isPublic, force)
  }

  const handleBlacklistClick = async (item: QAItem) => {
    const ok = await confirm({
      title: '确认拉黑该提问来源？',
      description: item.isAnonymous
        ? '将屏蔽该匿名指纹后续投稿并删除本条提问。'
        : `将拉黑 ${getQuestionSenderLabel(item)} 并删除本条提问。`,
      confirmText: '确认拉黑并删除',
      destructive: true,
    })
    if (ok) onBlacklist(item)
  }

  const handleDeleteClick = async (item: QAItem) => {
    const ok = await confirm({
      title: '彻底删除该条提问？',
      description: item.question.message.slice(0, 80),
      confirmText: '确认删除',
      destructive: true,
    })
    if (ok) onDelete(item)
  }

  return (
    <div className="space-y-3">
      {reviewingCount > 0 ? (
        <Alert>
          <ShieldAlert className="size-4 text-amber-500" />
          <AlertDescription className="flex-between gap-2 text-xs">
            <span>
              当前有 <strong className="tabular-nums">{reviewingCount}</strong> 条新提问正在等待 AI
              审核，通过后将自动进入收件箱。
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={onRefresh}
            >
              刷新状态
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* 快捷筛选胶囊 */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <Button
          size="xs"
          variant={!hasActiveFilters ? 'secondary' : 'outline'}
          onClick={clearFilters}
        >
          全部 ({stats.total})
        </Button>
        <Button
          size="xs"
          variant={onlyUnread ? 'brand' : 'outline'}
          onClick={() => {
            setOnlyUnread((v) => !v)
            setPage(1)
          }}
        >
          未读 ({stats.unread})
        </Button>
        <Button
          size="xs"
          variant={onlyUnreplied ? 'brand' : 'outline'}
          onClick={() => {
            setOnlyUnreplied((v) => !v)
            setPage(1)
          }}
        >
          未回复 ({stats.unreplied})
        </Button>
        <Button
          size="xs"
          variant={onlyPublic ? 'brand' : 'outline'}
          onClick={() => {
            setOnlyPublic((v) => !v)
            setPage(1)
          }}
        >
          已公开 ({stats.publicCount})
        </Button>
        <Button
          size="xs"
          variant={onlyFavorite ? 'brand' : 'outline'}
          onClick={() => {
            setOnlyFavorite((v) => !v)
            setPage(1)
          }}
        >
          收藏 ({stats.favoriteCount})
        </Button>
        <Button
          size="xs"
          variant={onlyPinned ? 'brand' : 'outline'}
          onClick={() => {
            setOnlyPinned((v) => !v)
            setPage(1)
          }}
        >
          置顶 ({stats.pinnedCount})
        </Button>
      </div>

      {/* 工具栏 */}
      <div className="flex-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="brand"
            onClick={onOpenDisplayConsole}
          >
            <Tv className="size-3.5" />
            打开独立投屏台
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  disabled={filteredQuestions.length === 0}
                />
              }
            >
              <Download className="size-3.5" />
              导出{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>
                {selectedIds.length > 0
                  ? `导出已选 ${selectedIds.length} 条`
                  : `导出当前筛选 ${filteredQuestions.length} 条`}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => handleExport('markdown')}>
                Markdown (.md)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport('csv')}>表格 (.csv)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport('json')}>JSON (.json)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <label className="flex items-center gap-1.5 cursor-pointer text-xs text-muted-foreground select-none pl-1">
            <Checkbox
              checked={isAllPageSelected}
              onCheckedChange={(v) => toggleSelectAll(Boolean(v))}
            />
            <span>本页全选</span>
          </label>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Input
            value={searchKeyword}
            onChange={(e) => {
              setSearchKeyword(e.target.value)
              setPage(1)
            }}
            placeholder="搜索提问、回复或昵称..."
            className="w-44"
          />
          <Select
            value={filterTag}
            onValueChange={(v) => {
              if (v) {
                setFilterTag(v)
                setPage(1)
              }
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部话题</SelectItem>
              {tags.map((t) => (
                <SelectItem
                  key={t.name}
                  value={t.name}
                >
                  #{t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={sortMode}
            onValueChange={(v) => {
              if (v) setSortMode(v as SortMode)
            }}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasActiveFilters ? (
            <Button
              variant="ghost"
              onClick={clearFilters}
            >
              重置
            </Button>
          ) : null}
        </div>
      </div>

      <Separator />

      {isLoading && questions.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton
              key={i}
              className="h-28 w-full rounded-lg"
            />
          ))}
        </div>
      ) : pagedQuestions.length === 0 ? (
        <SurfaceCard>
          <Empty
            icon={<MessageSquareHeart className="size-7" />}
            title="暂无符合条件的提问"
            description="分享你的提问箱链接给观众，或调整上方筛选条件。"
          />
        </SurfaceCard>
      ) : (
        <div className="space-y-3">
          {pagedQuestions.map((item) => {
            const isCasting = displayQuestionId === item.id
            const checked = selectedIds.includes(item.id)
            const qImages = (item.questionImages ?? []).filter((img) => Boolean(img.path))
            const aImages = (item.answerImages ?? []).filter((img) => Boolean(img.path))

            return (
              <SurfaceCard
                key={item.id}
                padding="md"
                className={`space-y-2.5 ${isCasting ? 'border-brand/60 bg-brand-soft/15' : ''}`}
              >
                <div className="flex-between flex-wrap gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) =>
                        setSelectedIds((prev) =>
                          v
                            ? prev.includes(item.id)
                              ? prev
                              : [...prev, item.id]
                            : prev.filter((id) => id !== item.id),
                        )
                      }
                    />
                    <span className="font-semibold text-foreground">
                      {getQuestionSenderLabel(item)}
                    </span>
                    {item.isSenderBiliAuthed ? <Badge variant="outline">B 站认证</Badge> : null}
                    {item.tag ? <Badge variant="secondary">#{item.tag}</Badge> : null}
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatRelativeTime(item.sendAt)}
                    </span>
                    {!item.isReaded ? <StatusBadge tone="info">未读</StatusBadge> : null}
                    {item.isPinned ? <Badge variant="brand">置顶</Badge> : null}
                    {item.isPublic ? <Badge variant="outline">已公开</Badge> : null}
                    {isCasting ? (
                      <StatusBadge
                        tone="success"
                        pulse
                      >
                        正在投屏
                      </StatusBadge>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => onExportCard(item)}
                    >
                      导出卡片
                    </Button>
                    <Button
                      size="xs"
                      variant={item.isPublic ? 'secondary' : 'outline'}
                      onClick={() => void handlePublicToggle(item)}
                    >
                      {item.isPublic ? (
                        <EyeOff className="size-3.5" />
                      ) : (
                        <Eye className="size-3.5" />
                      )}
                      {item.isPublic ? '取消公开' : '公开'}
                    </Button>
                    <Button
                      size="xs"
                      variant={item.answer ? 'outline' : 'brand'}
                      onClick={() => onReply(item)}
                    >
                      <MessageSquareReply className="size-3.5" />
                      {item.answer ? '修改回复' : '回复'}
                    </Button>
                  </div>
                </div>

                <p className="text-xs text-foreground leading-relaxed bg-muted/40 rounded-md p-3 whitespace-pre-wrap break-words">
                  {item.question.message}
                </p>

                {qImages.length > 0 ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    {qImages.map((img, idx) => {
                      const src = resolveMediaUrl(img.path)
                      return (
                        <Button
                          key={`${item.id}-qimg-${img.id ?? img.path}`}
                          variant="ghost"
                          className="h-auto p-0 rounded-md overflow-hidden border border-border"
                          onClick={() => {
                            setLightboxImages(
                              qImages.map((x) => ({
                                src: resolveMediaUrl(x.path),
                                alt: x.name ?? '提问附图',
                              })),
                            )
                            setLightboxIndex(idx)
                          }}
                        >
                          <img
                            src={src}
                            alt={img.name ?? '提问附图'}
                            className="h-16 w-20 object-cover"
                          />
                        </Button>
                      )
                    })}
                  </div>
                ) : null}

                {item.answer ? (
                  <div className="rounded-md border border-border/70 bg-muted/25 p-2.5 space-y-1.5">
                    <div className="flex-between text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">
                        我的回复{item.isEdited ? '（已编辑）' : ''}
                      </span>
                      <span>{formatRelativeTime(item.answer.createdAt)}</span>
                    </div>
                    <p className="text-xs text-foreground whitespace-pre-wrap break-words">
                      {item.answer.message}
                    </p>
                    {aImages.length > 0 ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        {aImages.map((img, idx) => {
                          const src = resolveMediaUrl(img.path)
                          return (
                            <Button
                              key={`${item.id}-aimg-${img.id ?? img.path}`}
                              variant="ghost"
                              className="h-auto p-0 rounded-md overflow-hidden border border-border"
                              onClick={() => {
                                setLightboxImages(
                                  aImages.map((x) => ({
                                    src: resolveMediaUrl(x.path),
                                    alt: x.name ?? '回复附图',
                                  })),
                                )
                                setLightboxIndex(idx)
                              }}
                            >
                              <img
                                src={src}
                                alt={img.name ?? '回复附图'}
                                className="h-14 w-18 object-cover"
                              />
                            </Button>
                          )
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex-between flex-wrap gap-1.5 pt-1">
                  <div className="flex items-center gap-1 flex-wrap">
                    <Button
                      size="xs"
                      variant={isCasting ? 'brand' : 'outline'}
                      onClick={() => (isCasting ? onClearCurrent() : onSetCurrent(item))}
                    >
                      <MonitorUp className="size-3.5" />
                      {isCasting ? '取消投屏' : '设为当前投屏'}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => onRead(item, !item.isReaded)}
                    >
                      {item.isReaded ? (
                        <MailWarning className="size-3.5" />
                      ) : (
                        <MailOpen className="size-3.5" />
                      )}
                      {item.isReaded ? '设为未读' : '标为已读'}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => onFavorite(item, !item.isFavorite)}
                    >
                      <Heart
                        className={`size-3.5 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
                      />
                      {item.isFavorite ? '已收藏' : '收藏'}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => onPin(item, !item.isPinned)}
                    >
                      {item.isPinned ? (
                        <PinOff className="size-3.5" />
                      ) : (
                        <Pin className="size-3.5" />
                      )}
                      {item.isPinned ? '取消置顶' : '置顶'}
                    </Button>
                  </div>

                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="更多操作"
                        />
                      }
                    >
                      <MoreHorizontal className="size-3.5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {tags.length > 0 ? (
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger>
                            <Tag className="size-3.5" />
                            修改话题标签
                          </DropdownMenuSubTrigger>
                          <DropdownMenuSubContent>
                            <DropdownMenuItem
                              disabled={!item.tag}
                              onClick={() => onUpdateTag(item, null)}
                            >
                              无话题
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {tags.map((t) => (
                              <DropdownMenuItem
                                key={t.name}
                                onClick={() => onUpdateTag(item, t.name)}
                              >
                                <Check
                                  className={`size-3.5 ${item.tag === t.name ? 'opacity-100' : 'opacity-0'}`}
                                />
                                #{t.name}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>
                      ) : null}
                      <DropdownMenuItem onClick={() => onApprove(item, false)}>
                        <ShieldAlert className="size-3.5" />
                        移入垃圾站
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {canBlacklistQuestion(item) ? (
                        <DropdownMenuItem
                          className="text-amber-600 dark:text-amber-400"
                          onClick={() => void handleBlacklistClick(item)}
                        >
                          <Ban className="size-3.5" />
                          {item.isAnonymous ? '拉黑匿名来源并删除' : '拉黑发问者并删除'}
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem
                        className="text-destructive"
                        onClick={() => void handleDeleteClick(item)}
                      >
                        <Trash2 className="size-3.5" />
                        彻底删除
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </SurfaceCard>
            )
          })}

          {totalPages > 1 ? (
            <div className="flex-center gap-2 pt-1">
              <Button
                size="xs"
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-3.5" />
                上一页
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums">
                {safePage} / {totalPages}
              </span>
              <Button
                size="xs"
                variant="outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                下一页
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {/* 批量操作悬浮栏 */}
      {selectedIds.length > 0 ? (
        <div className="sticky bottom-3 z-30 mx-auto w-fit max-w-full flex items-center flex-wrap justify-center bg-card/95 backdrop-blur border border-border rounded-xl shadow-lg px-3 py-2 gap-1.5 text-xs">
          <span className="font-medium tabular-nums px-1">已选 {selectedIds.length} 项</span>
          <Separator
            orientation="vertical"
            className="h-4 mx-0.5 hidden sm:block"
          />
          <Button
            size="xs"
            variant="outline"
            onClick={() => void onBatchAction(selectedIds, 'read').then(() => setSelectedIds([]))}
          >
            <Check className="size-3.5" />
            已读
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void onBatchAction(selectedIds, 'unread').then(() => setSelectedIds([]))}
          >
            <MailWarning className="size-3.5" />
            未读
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void onBatchAction(selectedIds, 'public').then(() => setSelectedIds([]))}
          >
            <Eye className="size-3.5" />
            公开
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              void onBatchAction(selectedIds, 'private').then(() => setSelectedIds([]))
            }
          >
            <EyeOff className="size-3.5" />
            私密
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              void onBatchAction(selectedIds, 'favorite').then(() => setSelectedIds([]))
            }
          >
            <Heart className="size-3.5 text-rose-500" />
            收藏
          </Button>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void onBatchAction(selectedIds, 'reject').then(() => setSelectedIds([]))}
          >
            <ShieldAlert className="size-3.5" />
            移入垃圾站
          </Button>
          <Button
            size="xs"
            variant="destructive"
            onClick={() => void handleBatchDelete()}
          >
            <Trash2 className="size-3.5" />
            批量删除
          </Button>
          <SimpleTooltip content="取消选择">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="取消选择"
              onClick={() => setSelectedIds([])}
            >
              <X className="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      ) : null}

      <ImageLightbox
        images={lightboxImages}
        index={lightboxIndex}
        onOpenChange={setLightboxIndex}
      />
    </div>
  )
}
