import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { APIFileModel, RequestSendQuestion, ResponseQAInfo } from '@vtsuru/api/generated'
import { postApiQaSend } from '@vtsuru/api/generated/qa'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  CaptchaWidget,
  Empty,
  ImageLightbox,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Textarea,
  toast,
  type LightboxImageItem,
} from '@vtsuru/ui'
import {
  ImagePlus,
  MessageCircle,
  MessageSquareHeart,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react'

import { biliGet, buildBiliAuthHeaders } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage, formatRelativeTime } from './userCenterApi'
import { createDemoQaList } from './userDemoData'

const MAX_FOLLOWUP_IMAGES = 9
const MAX_IMAGE_SIZE = 10 * 1024 * 1024

interface PendingImage {
  file: File
  previewUrl: string
}

interface QuestionThread {
  root: ResponseQAInfo
  followUps: ResponseQAInfo[]
}

function groupQuestionThreads(list: ResponseQAInfo[]): QuestionThread[] {
  const ids = new Set(list.map((q) => q.id))
  const followUpsMap = new Map<number, ResponseQAInfo[]>()
  for (const item of list) {
    if (item.threadRootId && ids.has(item.threadRootId)) {
      const existing = followUpsMap.get(item.threadRootId) ?? []
      existing.push(item)
      followUpsMap.set(item.threadRootId, existing)
    }
  }
  return list
    .filter((q) => !q.threadRootId || !ids.has(q.threadRootId))
    .map((root) => ({
      root,
      followUps: (followUpsMap.get(root.id) ?? []).toSorted((a, b) => a.sendAt - b.sendAt),
    }))
}

function FollowUpComposer({
  root,
  isDemoMode,
  hasStationSession,
  onSent,
  onCancel,
}: {
  root: ResponseQAInfo
  isDemoMode: boolean
  hasStationSession: boolean
  onSent: (created?: ResponseQAInfo) => void
  onCancel: () => void
}) {
  const [content, setContent] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [resetSignal, setResetSignal] = useState(0)
  const [sending, setSending] = useState(false)
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const pendingRef = useRef<PendingImage[]>([])

  useEffect(() => {
    pendingRef.current = pendingImages
  }, [pendingImages])

  useEffect(() => {
    return () => {
      for (const item of pendingRef.current) {
        URL.revokeObjectURL(item.previewUrl)
      }
    }
  }, [])

  const appendFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList)
    setPendingImages((prev) => {
      const next = [...prev]
      for (const file of incoming) {
        if (!file.type.startsWith('image/')) continue
        if (file.size > MAX_IMAGE_SIZE) {
          toast.warning(`图片「${file.name}」不能超过 10MB`)
          continue
        }
        if (next.length >= MAX_FOLLOWUP_IMAGES) {
          toast.warning(`最多只能上传 ${MAX_FOLLOWUP_IMAGES} 张图片`)
          break
        }
        next.push({ file, previewUrl: URL.createObjectURL(file) })
      }
      return next
    })
  }

  const removeImage = (idx: number) => {
    setPendingImages((prev) => {
      const target = prev[idx]
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((_, i) => i !== idx)
    })
  }

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items
    if (!items) return
    const files: File[] = []
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile()
        if (f) files.push(f)
      }
    }
    if (files.length > 0) appendFiles(files)
  }

  const handleSend = async () => {
    const text = content.trim()
    if (!text || !captchaToken || sending) return
    setSending(true)
    try {
      if (isDemoMode) {
        const created: ResponseQAInfo = {
          id: Date.now(),
          threadRootId: root.id,
          canFollowUp: false,
          sender: root.sender,
          target: root.target,
          question: { message: text, createdAt: Date.now() },
          isEdited: false,
          sendAt: Date.now(),
          isAnonymous: root.isAnonymous,
          isSenderBiliAuthed: true,
          isPinned: false,
          likeCount: 0,
          isLiked: false,
        }
        for (const item of pendingImages) {
          URL.revokeObjectURL(item.previewUrl)
        }
        setPendingImages([])
        setContent('')
        toast.success('追问已发送')
        onSent(created)
        return
      }

      const question: RequestSendQuestion = {
        target: root.target.id,
        isAnonymous: root.isAnonymous,
        message: text,
        threadRootId: root.id,
      }
      const response = await postApiQaSend(
        {
          data: JSON.stringify(question),
          files: pendingImages.map(({ file }) => file),
        },
        { headers: { ...buildBiliAuthHeaders(hasStationSession), Turnstile: captchaToken } },
      )
      const created = unwrapOk(response, '提交失败')
      for (const item of pendingImages) {
        URL.revokeObjectURL(item.previewUrl)
      }
      setPendingImages([])
      setContent('')
      toast.success('追问已发送')
      onSent(created)
    } catch (err) {
      toast.error(`追问失败：${extractErrorMessage(err)}`)
    } finally {
      setSending(false)
      setCaptchaToken('')
      setResetSignal((s) => s + 1)
    }
  }

  return (
    <div className="space-y-2.5 pt-3 border-t border-border/60">
      <Textarea
        rows={2}
        maxLength={10000}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onPaste={handlePaste}
        placeholder="继续追问（支持粘贴图片）..."
      />

      {pendingImages.length > 0 ? (
        <div className="flex items-center gap-2 flex-wrap">
          {pendingImages.map((item, idx) => (
            <div
              key={item.previewUrl}
              className="relative rounded-md overflow-hidden border border-border size-14 bg-muted/40"
            >
              <img
                src={item.previewUrl}
                alt="待上传附图"
                className="size-full object-cover"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon-xs"
                aria-label="移除图片"
                className="absolute top-0.5 right-0.5 rounded-full"
                onClick={() => removeImage(idx)}
              >
                <X className="size-2.5" />
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) appendFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={pendingImages.length >= MAX_FOLLOWUP_IMAGES}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus className="size-3.5" />
            附图 ({pendingImages.length}/{MAX_FOLLOWUP_IMAGES})
          </Button>
          <CaptchaWidget
            token={captchaToken}
            onTokenChange={setCaptchaToken}
            isDemoFallback={isDemoMode}
            action="qa_followup"
            resetSignal={resetSignal}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={onCancel}
          >
            收起
          </Button>
          <Button
            type="button"
            size="xs"
            variant="brand"
            disabled={!content.trim() || !captchaToken || sending}
            onClick={() => void handleSend()}
          >
            <Send className="size-3" />
            {sending ? '发送中...' : '发送追问'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ImageGalleryThumbnails({
  images,
  altPrefix,
  onOpen,
}: {
  images: APIFileModel[]
  altPrefix: string
  onOpen: (items: LightboxImageItem[], idx: number) => void
}) {
  if (!images.length) return null
  const lightboxItems: LightboxImageItem[] = images.map((img, i) => ({
    src: img.path ?? '',
    alt: img.name || `${altPrefix} ${i + 1}`,
  }))

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {images.map((img, idx) => (
        <Button
          key={img.id || idx}
          type="button"
          variant="ghost"
          className="h-16 w-20 p-0 overflow-hidden rounded-md border border-border/70"
          onClick={() => onOpen(lightboxItems, idx)}
          aria-label={img.name || `查看${altPrefix}`}
        >
          <img
            src={img.path ?? ''}
            alt={img.name || altPrefix}
            className="size-full object-cover"
          />
        </Button>
      ))}
    </div>
  )
}

export function UserQaPage() {
  const { account, biliAuth, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [demoQa, setDemoQa] = useState<ResponseQAInfo[]>(createDemoQaList)
  const [keyword, setKeyword] = useState('')
  const [replyFilter, setReplyFilter] = useState<'all' | 'replied' | 'pending'>('all')
  const [composingRootId, setComposingRootId] = useState<number | null>(null)
  const [lightboxState, setLightboxState] = useState<{
    images: LightboxImageItem[]
    index: number | null
  }>({ images: [], index: null })

  const qaQuery = useQuery({
    queryKey: ['user-center', 'qa-send', account?.id ?? 0, biliAuth?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoQa
      return biliGet<ResponseQAInfo[]>('/api/qa/get-send', undefined, hasStationSession)
    },
    staleTime: 20_000,
  })

  const rawList = useMemo(
    () => (isDemoMode ? demoQa : (qaQuery.data ?? [])),
    [isDemoMode, demoQa, qaQuery.data],
  )
  const threads = useMemo(() => groupQuestionThreads(rawList), [rawList])

  const repliedCount = useMemo(
    () =>
      threads.filter((t) => Boolean(t.root.answer) || t.followUps.some((f) => Boolean(f.answer)))
        .length,
    [threads],
  )
  const pendingCount = threads.length - repliedCount

  const filteredThreads = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return threads.filter((thread) => {
      const hasReply =
        Boolean(thread.root.answer) || thread.followUps.some((f) => Boolean(f.answer))
      if (replyFilter === 'replied' && !hasReply) return false
      if (replyFilter === 'pending' && hasReply) return false
      if (!kw) return true
      const targetMatch = thread.root.target?.name?.toLowerCase().includes(kw)
      const contentMatch = [thread.root, ...thread.followUps].some(
        (item) =>
          item.question?.message?.toLowerCase().includes(kw) ||
          item.answer?.message?.toLowerCase().includes(kw) ||
          item.tag?.toLowerCase().includes(kw),
      )
      return Boolean(targetMatch || contentMatch)
    })
  }, [threads, keyword, replyFilter])

  const handleFollowUpSent = (created?: ResponseQAInfo) => {
    setComposingRootId(null)
    if (isDemoMode && created) {
      setDemoQa((prev) => [...prev, created])
      return
    }
    void qaQuery.refetch()
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="我的棉花糖"
        description="查看发给各主播的提问、主播回复与可追问记录（匿名提问仅对你本人可见）。"
        actions={
          <Button
            variant="outline"
            disabled={qaQuery.isFetching}
            onClick={() => void qaQuery.refetch()}
          >
            <RefreshCw className={`size-3.5 ${qaQuery.isFetching ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatMetric
          label="全部提问"
          value={threads.length}
          icon={<MessageSquareHeart className="size-3.5" />}
        />
        <StatMetric
          label="已获回复"
          value={repliedCount}
        />
        <StatMetric
          label="等待回复"
          value={pendingCount}
        />
      </div>

      <SurfaceCard
        padding="sm"
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索主播名称、提问内容或回复..."
            className="pl-8"
          />
        </div>
        <div className="w-full sm:w-40 shrink-0">
          <Select
            value={replyFilter}
            onValueChange={(val) => setReplyFilter((val as 'all' | 'replied' | 'pending') || 'all')}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="replied">已回复</SelectItem>
              <SelectItem value="pending">待回复</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </SurfaceCard>

      {qaQuery.isPending ? (
        <div className="py-14 flex-center">
          <Spin label="正在加载提问记录..." />
        </div>
      ) : qaQuery.isError ? (
        <SurfaceCard padding="lg">
          <Empty
            icon={<MessageSquareHeart className="size-7" />}
            title="获取提问记录失败"
            description={extractErrorMessage(qaQuery.error)}
          />
        </SurfaceCard>
      ) : filteredThreads.length === 0 ? (
        <SurfaceCard padding="lg">
          <Empty
            icon={<MessageSquareHeart className="size-7" />}
            title={threads.length === 0 ? '还没有发出过棉花糖' : '没有符合筛选条件的棉花糖'}
            description="在主播公开主页的提问箱投递提问后，将在此同步展示回复与追问状态。"
          />
        </SurfaceCard>
      ) : (
        <div className="space-y-3">
          {filteredThreads.map((thread) => {
            const entries = [thread.root, ...thread.followUps]
            return (
              <SurfaceCard
                key={thread.root.id}
                padding="md"
                className="space-y-3"
              >
                <div className="flex-between gap-2 flex-wrap text-xs">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <Avatar className="size-5 shrink-0 border border-border/60">
                      <AvatarImage src={thread.root.target.faceUrl ?? undefined} />
                      <AvatarFallback>
                        {(thread.root.target.name || '主').slice(0, 1)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-muted-foreground">发给</span>
                    <Button
                      variant="link"
                      size="xs"
                      className="h-auto p-0 font-semibold"
                      onClick={() =>
                        window.open(
                          `/@${encodeURIComponent(thread.root.target.name || String(thread.root.target.id))}/qa`,
                          '_blank',
                          'noopener,noreferrer',
                        )
                      }
                    >
                      {thread.root.target.name}
                    </Button>
                    {thread.root.isAnonymous ? (
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        匿名发送
                      </Badge>
                    ) : null}
                    {thread.root.tag ? (
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        #{thread.root.tag}
                      </Badge>
                    ) : null}
                    <StatusBadge tone={thread.root.answer ? 'success' : 'neutral'}>
                      {thread.root.answer ? '已回复' : '待回复'}
                    </StatusBadge>
                  </div>

                  <span className="text-muted-foreground font-mono tabular-nums shrink-0">
                    {formatRelativeTime(thread.root.sendAt)}
                  </span>
                </div>

                {entries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`space-y-2 ${idx > 0 ? 'pt-3 border-t border-border/60' : ''}`}
                  >
                    {idx > 0 ? (
                      <div className="flex-between text-xs text-muted-foreground">
                        <span className="font-medium">追问 {idx}</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(entry.sendAt)}
                        </span>
                      </div>
                    ) : null}

                    <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words bg-muted/30 rounded-md p-2.5">
                      {entry.question?.message}
                    </p>

                    {entry.questionImages?.length ? (
                      <ImageGalleryThumbnails
                        images={entry.questionImages}
                        altPrefix="提问附图"
                        onOpen={(images, index) => setLightboxState({ images, index })}
                      />
                    ) : null}

                    {entry.answer ? (
                      <div className="p-3 rounded-md bg-muted/40 border border-border/60 space-y-1.5">
                        <div className="flex-between text-xs text-muted-foreground">
                          <span className="font-medium flex items-center gap-1">
                            <MessageCircle className="size-3.5 text-brand" />
                            主播回复
                            {entry.isEdited ? <span className="font-normal">(已编辑)</span> : null}
                          </span>
                          {entry.answer.createdAt ? (
                            <span className="font-mono tabular-nums">
                              {formatRelativeTime(entry.answer.createdAt)}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap break-words">
                          {entry.answer.message}
                        </p>
                        {entry.answerImages?.length ? (
                          <ImageGalleryThumbnails
                            images={entry.answerImages}
                            altPrefix="回复附图"
                            onOpen={(images, index) => setLightboxState({ images, index })}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}

                {thread.root.canFollowUp ? (
                  composingRootId === thread.root.id ? (
                    <FollowUpComposer
                      root={thread.root}
                      isDemoMode={isDemoMode}
                      hasStationSession={hasStationSession}
                      onSent={handleFollowUpSent}
                      onCancel={() => setComposingRootId(null)}
                    />
                  ) : (
                    <div className="pt-1">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setComposingRootId(thread.root.id)}
                      >
                        继续追问
                      </Button>
                    </div>
                  )
                ) : null}
              </SurfaceCard>
            )
          })}
        </div>
      )}

      <ImageLightbox
        images={lightboxState.images}
        index={lightboxState.index}
        onOpenChange={(nextIndex) => setLightboxState((prev) => ({ ...prev, index: nextIndex }))}
      />
    </div>
  )
}
