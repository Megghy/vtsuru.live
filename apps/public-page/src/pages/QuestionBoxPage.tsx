import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Checkbox,
  Empty,
  FormField,
  Input,
  Label,
  SettingRow,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Spin,
  SurfaceCard,
  Switch,
  Textarea,
  toast,
  ZoomableImage,
} from '@vtsuru/ui'
import {
  Clock,
  Heart,
  History,
  ImagePlus,
  Lock,
  Megaphone,
  MessageCircleQuestion,
  PauseCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react'
import {
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

import { likePublicQuestion, sendPublicQuestion } from '../api/public-mutations'
import { fetchPublicQuestions, fetchPublicQuestionTags } from '../api/public-queries'
import type { PublicQuestionItem } from '../api/types'
import { CaptchaWidget } from '../components/CaptchaWidget'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'

interface QuestionDraft {
  message: string
  tag: string
  anonymousName: string
  anonymousEmail: string
  isAnonymous: boolean
  allowPublic: boolean
}

interface LocalQuestionRecord {
  id: string
  targetUserId: number
  targetUserName: string
  message: string
  tag?: string
  anonymousName?: string
  hasImage?: boolean
  sendAt: number
}

const HISTORY_STORAGE_KEY = 'QuestionBox.LocalHistory'
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
])

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDateTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function readDraft(userId: number): QuestionDraft {
  const fallback: QuestionDraft = {
    message: '',
    tag: '',
    anonymousName: '',
    anonymousEmail: '',
    isAnonymous: true,
    allowPublic: true,
  }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(`QuestionBox.Draft.${userId}`)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<QuestionDraft>
    return {
      message: typeof parsed.message === 'string' ? parsed.message : '',
      tag: typeof parsed.tag === 'string' ? parsed.tag : '',
      anonymousName: typeof parsed.anonymousName === 'string' ? parsed.anonymousName : '',
      anonymousEmail: typeof parsed.anonymousEmail === 'string' ? parsed.anonymousEmail : '',
      isAnonymous: parsed.isAnonymous !== false,
      allowPublic: parsed.allowPublic !== false,
    }
  } catch {
    return fallback
  }
}

function writeDraft(userId: number, draft: QuestionDraft): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`QuestionBox.Draft.${userId}`, JSON.stringify(draft))
  } catch {
    // ignore quota errors
  }
}

function readCooldown(userId: number): number {
  if (typeof window === 'undefined') return 0
  try {
    const raw = window.localStorage.getItem(`QuestionBox.Cooldown.${userId}`)
    const parsed = raw ? Number(raw) : 0
    return Number.isFinite(parsed) ? parsed : 0
  } catch {
    return 0
  }
}

function readHistory(): LocalQuestionRecord[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as LocalQuestionRecord[]) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim()
  return !trimmed || /^[^\s@]+@[^\s@][^\s.@]*\.[^\s@]+$/.test(trimmed)
}

function QuestionBoxPage() {
  const { userInfo, isDemoFallback, isDark } = usePublicPage()
  const { viewer, isAuthed, openAuthDialog } = useViewerAuth()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const extra = userInfo.extra
  const isPaused = Boolean(extra?.questionBoxPaused)
  const pauseMessage =
    extra?.questionBoxPauseMessage?.trim() || '主播当前暂停接收新提问，欢迎浏览下方公开问答。'
  const customNotice = extra?.questionBoxNotice?.trim() || ''
  const allowUploadImage = Boolean(extra?.allowQuestionBoxUploadImage)
  const allowAnonymous = extra?.allowQuestionBoxAnonymous !== false
  const allowUnregistered = extra?.allowQuestionBoxUnregistedUser !== false
  const allowDefaultPublic = extra?.questionBoxDefaultPublic !== false
  const showPublicReplies = extra?.showQuestionBoxPublicReplies !== false
  const cooldownCfg =
    typeof extra?.questionBoxCooldownSeconds === 'number' && extra.questionBoxCooldownSeconds >= 5
      ? extra.questionBoxCooldownSeconds
      : 30
  const maxMessageLen =
    typeof extra?.questionBoxMaxMessageLength === 'number' &&
    extra.questionBoxMaxMessageLength >= 50
      ? Math.min(10_000, extra.questionBoxMaxMessageLength)
      : 5000

  const questionsKey = ['public-page', 'questions', userInfo.id, isDemoFallback] as const
  const questionsQuery = useQuery({
    queryKey: questionsKey,
    queryFn: ({ signal }) => fetchPublicQuestions(userInfo.id, isDemoFallback, signal),
    enabled: showPublicReplies,
  })
  const tagsQuery = useQuery({
    queryKey: ['public-page', 'question-tags', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicQuestionTags(userInfo.id, isDemoFallback, signal),
  })

  const [activeTag, setActiveTag] = useState('all')
  const [draft, setDraft] = useState<QuestionDraft>(() => readDraft(userInfo.id))
  const [files, setFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0)
  const [likedIds, setLikedIds] = useState<Set<number>>(() => new Set())
  const [nextSendAt, setNextSendAt] = useState(() => readCooldown(userInfo.id))
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyList, setHistoryList] = useState<LocalQuestionRecord[]>(readHistory)

  const cooldownSec = Math.max(0, Math.ceil((nextSendAt - nowMs) / 1000))
  const maxImages = isAuthed ? 9 : 3
  const effectiveAnonymous = !isAuthed || (allowAnonymous && draft.isAnonymous)

  useEffect(() => {
    if (cooldownSec <= 0) return
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownSec])

  useEffect(() => {
    return () => {
      for (const url of previewUrls) URL.revokeObjectURL(url)
    }
  }, [previewUrls])

  const updateDraft = (patch: Partial<QuestionDraft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch }
      writeDraft(userInfo.id, next)
      return next
    })
  }

  const addImageFiles = (incoming: File[]) => {
    if (!allowUploadImage) return
    const nextFiles = [...files]
    const nextUrls = [...previewUrls]
    for (const file of incoming) {
      if (nextFiles.length >= maxImages) {
        toast.warning(`最多可上传 ${maxImages} 张图片`)
        break
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`${file.name} 超过 10MB 限制`)
        continue
      }
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        toast.error(`${file.name} 格式不支持`)
        continue
      }
      nextFiles.push(file)
      nextUrls.push(URL.createObjectURL(file))
    }
    setFiles(nextFiles)
    setPreviewUrls(nextUrls)
  }

  const removeImageAt = (index: number) => {
    const targetUrl = previewUrls[index]
    if (targetUrl) URL.revokeObjectURL(targetUrl)
    setFiles((prev) => prev.filter((_, i) => i !== index))
    setPreviewUrls((prev) => prev.filter((_, i) => i !== index))
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    addImageFiles(Array.from(e.target.files ?? []))
    e.target.value = ''
  }

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!allowUploadImage) return
    const pasted = Array.from(e.clipboardData?.files ?? [])
    if (pasted.length > 0) {
      e.preventDefault()
      addImageFiles(pasted)
    }
  }

  const submitMutation = useMutation({
    mutationFn: () =>
      sendPublicQuestion({
        userId: userInfo.id,
        message: draft.message.trim(),
        tag: draft.tag || undefined,
        anonymousName: !isAuthed ? draft.anonymousName.trim() || undefined : undefined,
        anonymousEmail: !isAuthed ? draft.anonymousEmail.trim() || undefined : undefined,
        isAnonymous: effectiveAnonymous,
        allowPublic: allowDefaultPublic ? draft.allowPublic : undefined,
        files,
        captchaToken,
        isDemo: isDemoFallback,
      }),
    onSuccess: () => {
      const record: LocalQuestionRecord = {
        id: `q-${Date.now()}`,
        targetUserId: userInfo.id,
        targetUserName: userInfo.streamerInfo?.name || userInfo.name,
        message: draft.message.trim(),
        tag: draft.tag || undefined,
        anonymousName: draft.anonymousName.trim() || undefined,
        hasImage: files.length > 0,
        sendAt: Date.now(),
      }
      const nextHistory = [record, ...historyList].slice(0, 50)
      setHistoryList(nextHistory)
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextHistory))
      } catch {
        // ignore storage errors
      }

      if (isDemoFallback && draft.allowPublic) {
        const demoItem: PublicQuestionItem = {
          id: Date.now(),
          tag: draft.tag || null,
          question: { message: draft.message.trim(), createdAt: Date.now() },
          answer: null,
          sendAt: Date.now(),
          isAnonymous: effectiveAnonymous,
          senderName: effectiveAnonymous
            ? draft.anonymousName.trim() || '匿名听众'
            : viewer?.name || '已认证观众',
          likes: 0,
          questionImages: previewUrls.map((url) => ({ path: url })),
          answerImages: [],
        }
        queryClient.setQueryData<PublicQuestionItem[]>(questionsKey, (prev) => [
          demoItem,
          ...(prev ?? []),
        ])
      } else {
        void queryClient.invalidateQueries({ queryKey: questionsKey })
      }

      const until = Date.now() + cooldownCfg * 1000
      setNextSendAt(until)
      setNowMs(Date.now())
      try {
        window.localStorage.setItem(`QuestionBox.Cooldown.${userInfo.id}`, String(until))
      } catch {
        // ignore storage errors
      }

      updateDraft({ message: '' })
      setFiles([])
      setPreviewUrls([])
      setCaptchaToken('')
      setCaptchaResetSignal((s) => s + 1)
      toast.success(isDemoFallback ? '演示模式下已模拟发送提问' : '提问已送达主播提问箱')
    },
    onError: (err) => {
      setCaptchaResetSignal((s) => s + 1)
      toast.error(err instanceof Error ? err.message : '提交提问失败')
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (isPaused) {
      toast.warning(pauseMessage)
      return
    }
    if (!allowUnregistered && !isAuthed) {
      toast.warning('主播已开启实名提问限制，请先完成观众身份认证')
      openAuthDialog()
      return
    }
    const trimmed = draft.message.trim()
    if (trimmed.length < 3) {
      toast.warning('提问内容至少需要 3 个字符')
      return
    }
    if (trimmed.length > maxMessageLen) {
      toast.warning(`内容不能超过 ${maxMessageLen} 个字符`)
      return
    }
    if (!isAuthed && !isValidEmail(draft.anonymousEmail)) {
      toast.warning('请填写有效的通知邮箱或留空')
      return
    }
    if (cooldownSec > 0) {
      toast.warning(`请等待 ${cooldownSec} 秒后再次发送`)
      return
    }
    if (!captchaToken) {
      toast.warning('请等待或完成安全人机验证')
      return
    }
    submitMutation.mutate()
  }

  const handleLike = async (item: PublicQuestionItem) => {
    if (likedIds.has(item.id) || item.liked) return
    setLikedIds((prev) => new Set(prev).add(item.id))
    try {
      await likePublicQuestion(item.id, isDemoFallback)
      queryClient.setQueryData<PublicQuestionItem[]>(questionsKey, (prev) =>
        (prev ?? []).map((q) =>
          q.id === item.id ? { ...q, likes: (q.likes ?? 0) + 1, liked: true } : q,
        ),
      )
    } catch (err) {
      setLikedIds((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
      toast.error(err instanceof Error ? err.message : '点赞失败')
    }
  }

  const tags = tagsQuery.data ?? []
  const questions = questionsQuery.data ?? []
  const filteredQuestions =
    activeTag === 'all' ? questions : questions.filter((q) => q.tag === activeTag)

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <MessageCircleQuestion className="size-5 text-primary" />
            <span>提问箱</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            向主播匿名或实名投递问题，草稿自动保存在本地，公开回复会展示在下方。
          </p>
        </div>
        <Button
          variant="outline"
          size="xs"
          onClick={() => setHistoryOpen(true)}
          className="gap-1.5"
        >
          <History className="size-3.5" />
          <span>本地投递记录 ({historyList.length})</span>
        </Button>
      </div>

      {customNotice && (
        <Alert>
          <Megaphone className="size-4" />
          <AlertTitle>提问箱须知</AlertTitle>
          <AlertDescription className="whitespace-pre-wrap">{customNotice}</AlertDescription>
        </Alert>
      )}

      <SurfaceCard>
        {isPaused ? (
          <Empty
            icon={<PauseCircle className="size-5 text-muted-foreground" />}
            title="提问箱当前暂停收件"
            description={pauseMessage}
          />
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-3"
          >
            <FormField
              label="提问内容"
              required
              extra={`${draft.message.trim().length} / ${maxMessageLen}`}
            >
              <Textarea
                value={draft.message}
                maxLength={maxMessageLen}
                onChange={(e) => updateDraft({ message: e.target.value })}
                onPaste={handlePaste}
                placeholder="写下想问的问题、歌单建议或想说的话（至少 3 个字，支持粘贴图片）..."
                rows={4}
              />
            </FormField>

            {allowUploadImage && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={files.length >= maxImages}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    <ImagePlus className="size-3.5" />
                    <span>添加附图</span>
                  </Button>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {files.length} / {maxImages} 张（单张 ≤ 10MB）
                  </span>
                </div>
                {previewUrls.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {previewUrls.map((url, idx) => (
                      <div
                        key={url}
                        className="relative aspect-square overflow-hidden rounded-[var(--radius)] border border-border"
                      >
                        <ZoomableImage
                          src={url}
                          alt={`待上传附图 ${idx + 1}`}
                          className="h-full w-full"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon-xs"
                          aria-label={`移除附图 ${idx + 1}`}
                          onClick={() => removeImageAt(idx)}
                          className="absolute top-1 right-1 z-10 rounded-full"
                        >
                          <X className="size-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!allowUnregistered && !isAuthed ? (
              <Alert>
                <Lock className="size-4" />
                <AlertTitle>需要身份认证</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>主播已设置仅限已认证观众投递提问。</span>
                  <Button
                    type="button"
                    size="xs"
                    onClick={openAuthDialog}
                  >
                    立即认证 B站账号
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {!isAuthed ? (
                  <>
                    <FormField label="署名昵称（可选）">
                      <Input
                        value={draft.anonymousName}
                        maxLength={20}
                        onChange={(e) => updateDraft({ anonymousName: e.target.value })}
                        placeholder="留空则显示为匿名听众"
                      />
                    </FormField>
                    <FormField label="回复通知邮箱（可选，不公开）">
                      <Input
                        type="email"
                        value={draft.anonymousEmail}
                        maxLength={100}
                        onChange={(e) => updateDraft({ anonymousEmail: e.target.value })}
                        placeholder="用于接收主播回复提醒"
                      />
                    </FormField>
                  </>
                ) : (
                  <>
                    <SettingRow
                      title="匿名投递"
                      description={
                        allowAnonymous
                          ? `开启后将隐藏你的身份（当前：${viewer?.name}）`
                          : '主播已开启实名提问，将以当前认证身份投递'
                      }
                      variant="compact"
                    >
                      <Switch
                        checked={allowAnonymous ? draft.isAnonymous : false}
                        disabled={!allowAnonymous}
                        onCheckedChange={(v) => updateDraft({ isAnonymous: v })}
                      />
                    </SettingRow>
                    {allowDefaultPublic && (
                      <div className="flex items-center gap-2 self-center rounded-[var(--radius)] border border-border bg-muted/30 px-3 py-2">
                        <Checkbox
                          id="qa-allow-public"
                          checked={draft.allowPublic}
                          onCheckedChange={(v) => updateDraft({ allowPublic: Boolean(v) })}
                        />
                        <Label
                          htmlFor="qa-allow-public"
                          className="cursor-pointer text-xs font-normal"
                        >
                          允许主播在公开列表展示这条问答
                        </Label>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {!isAuthed && allowDefaultPublic && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="qa-guest-allow-public"
                  checked={draft.allowPublic}
                  onCheckedChange={(v) => updateDraft({ allowPublic: Boolean(v) })}
                />
                <Label
                  htmlFor="qa-guest-allow-public"
                  className="cursor-pointer text-xs font-normal text-muted-foreground"
                >
                  允许主播在公开列表展示这条问答
                </Label>
              </div>
            )}

            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">问题标签：</span>
                <Button
                  type="button"
                  variant={draft.tag === '' ? 'default' : 'outline'}
                  size="xs"
                  onClick={() => updateDraft({ tag: '' })}
                >
                  不选标签
                </Button>
                {tags.map((tag) => (
                  <Button
                    key={tag}
                    type="button"
                    variant={draft.tag === tag ? 'default' : 'outline'}
                    size="xs"
                    onClick={() => updateDraft({ tag })}
                  >
                    {tag}
                  </Button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
              <CaptchaWidget
                token={captchaToken}
                onTokenChange={setCaptchaToken}
                isDemoFallback={isDemoFallback}
                isDark={isDark}
                action="qa_send"
                resetSignal={captchaResetSignal}
              />

              <div className="flex items-center gap-2">
                {cooldownSec > 0 && (
                  <Badge
                    variant="secondary"
                    className="gap-1 tabular-nums"
                  >
                    <Clock className="size-3" />
                    <span>{cooldownSec} 秒后可再次发送</span>
                  </Badge>
                )}
                <Button
                  type="submit"
                  disabled={
                    submitMutation.isPending ||
                    cooldownSec > 0 ||
                    (!allowUnregistered && !isAuthed) ||
                    !captchaToken
                  }
                >
                  <Send className="size-3.5" />
                  <span>{submitMutation.isPending ? '发送中...' : '投递提问'}</span>
                </Button>
              </div>
            </div>
          </form>
        )}
      </SurfaceCard>

      {showPublicReplies && (
        <>
          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={activeTag === 'all' ? 'default' : 'outline'}
                size="xs"
                onClick={() => setActiveTag('all')}
              >
                全部公开问答 ({questions.length})
              </Button>
              {tags.map((tag) => (
                <Button
                  key={tag}
                  variant={activeTag === tag ? 'default' : 'outline'}
                  size="xs"
                  onClick={() => setActiveTag(tag)}
                >
                  {tag}
                </Button>
              ))}
            </div>
          )}

          {questionsQuery.isLoading ? (
            <div className="flex-center py-12">
              <Spin label="加载公开问答..." />
            </div>
          ) : filteredQuestions.length === 0 ? (
            <Empty
              icon={<MessageCircleQuestion className="size-5" />}
              title="暂无公开问答"
              description="成为第一位向主播投递问题的观众。"
            />
          ) : (
            <div className="flex flex-col gap-3">
              {filteredQuestions.map((item) => {
                const isLiked = Boolean(item.liked || likedIds.has(item.id))
                return (
                  <SurfaceCard
                    key={item.id}
                    className="space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">{item.senderName}</span>
                        {item.tag && <Badge variant="secondary">{item.tag}</Badge>}
                        <span className="tabular-nums">{formatDateTime(item.sendAt)}</span>
                      </div>
                      <Button
                        variant={isLiked ? 'default' : 'ghost'}
                        size="xs"
                        disabled={isLiked}
                        onClick={() => void handleLike(item)}
                      >
                        <Heart className="size-3.5" />
                        <span className="tabular-nums">{item.likes ?? 0}</span>
                      </Button>
                    </div>

                    <p className="m-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                      {item.question.message}
                    </p>

                    {item.questionImages.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {item.questionImages.map((img, idx) => (
                          <ZoomableImage
                            key={idx}
                            src={img.path}
                            alt={`提问附图 ${idx + 1}`}
                            className="aspect-video border border-border"
                          />
                        ))}
                      </div>
                    )}

                    {item.answer && (
                      <div className="space-y-2 rounded-[var(--radius)] border border-border bg-muted/45 p-3">
                        <div className="flex-between gap-2 text-[11px] text-muted-foreground">
                          <span className="font-semibold text-primary">
                            {userInfo.streamerInfo?.name || userInfo.name} 的回复
                          </span>
                          {item.answer.createdAt && (
                            <span className="tabular-nums">
                              {formatDateTime(item.answer.createdAt)}
                            </span>
                          )}
                        </div>
                        <p className="m-0 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
                          {item.answer.message}
                        </p>
                        {item.answerImages.length > 0 && (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {item.answerImages.map((img, idx) => (
                              <ZoomableImage
                                key={idx}
                                src={img.path}
                                alt={`回复附图 ${idx + 1}`}
                                className="aspect-video border border-border"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </SurfaceCard>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* 本地投递记录抽屉 */}
      <Sheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      >
        <SheetContent
          side="right"
          className="flex w-88 max-w-[92vw] flex-col p-0"
        >
          <SheetHeader className="border-b border-border px-4 py-3 text-left">
            <SheetTitle className="flex items-center gap-2 text-sm">
              <History className="size-4 text-primary" />
              <span>本地投递记录 ({historyList.length})</span>
            </SheetTitle>
            <SheetDescription>仅保存在当前浏览器，方便回顾近期投递的问题。</SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-4 scrollbar-thin">
            {historyList.length === 0 ? (
              <Empty
                icon={<History className="size-5" />}
                title="暂无投递记录"
              />
            ) : (
              historyList.map((rec) => (
                <SurfaceCard
                  key={rec.id}
                  padding="sm"
                  className="space-y-1.5"
                >
                  <div className="flex-between gap-2 text-[11px] text-muted-foreground">
                    <span className="truncate font-medium text-foreground">
                      致 {rec.targetUserName}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatDateTime(rec.sendAt)}</span>
                  </div>
                  <p className="m-0 whitespace-pre-wrap break-words text-xs text-foreground">
                    {rec.message}
                  </p>
                  <div className="flex-between gap-2 pt-1">
                    <div className="flex gap-1">
                      {rec.tag && <Badge variant="secondary">{rec.tag}</Badge>}
                      {rec.hasImage && <Badge variant="outline">含附图</Badge>}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="删除本地记录"
                      onClick={() => {
                        const next = historyList.filter((item) => item.id !== rec.id)
                        setHistoryList(next)
                        try {
                          window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next))
                        } catch {
                          // ignore
                        }
                      }}
                    >
                      <Trash2 className="size-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                </SurfaceCard>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

export default QuestionBoxPage
