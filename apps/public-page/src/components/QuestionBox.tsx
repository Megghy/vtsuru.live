import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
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
  Switch,
  Textarea,
  toast,
  ZoomableImage,
} from '@vtsuru/ui'
import { CaptchaWidget } from '@vtsuru/ui'
import {
  Clock,
  History,
  ImagePlus,
  Lock,
  Megaphone,
  MessageCircleQuestion,
  PauseCircle,
  Send,
  X,
} from 'lucide-react'
import {
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { likePublicQuestion, sendPublicQuestion } from '../api/public-mutations'
import { fetchPublicQuestions, fetchPublicQuestionTags } from '../api/public-queries'
import type { PublicQuestionItem } from '../api/types'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'
import { PublicQuestionFeed } from './PublicQuestionFeed'
import {
  type LocalQuestionRecord,
  type QuestionDraft,
  readCooldown,
  readDraft,
  readHistory,
  writeCooldown,
  writeDraft,
  writeHistory,
} from './question-box-storage'
import { QuestionBoxHistory } from './QuestionBoxHistory'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'image/x-icon',
])

function isValidEmail(email: string): boolean {
  const trimmed = email.trim()
  return !trimmed || /^[^\s@]+@[^\s@][^\s.@]*\.[^\s@]+$/.test(trimmed)
}

function readDemoQuestionImage(file: File): Promise<{ path: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ path: String(reader.result) })
    reader.onerror = () => resolve({ path: '' })
    reader.readAsDataURL(file)
  })
}

interface QuestionBoxProps {
  embedded?: boolean
  defaultTag?: string
  showPublicQuestions?: boolean
  title?: string
  placeholder?: string
}

export default function QuestionBox(props: QuestionBoxProps) {
  const { userInfo, isDemoFallback } = usePublicPage()
  return (
    <QuestionBoxContent
      key={`${userInfo.id}:${isDemoFallback}`}
      {...props}
    />
  )
}

function QuestionBoxContent({
  embedded = false,
  defaultTag = '',
  showPublicQuestions = true,
  title = '提问箱',
  placeholder = '写下想问的问题、歌单建议或想说的话（至少 3 个字）',
}: QuestionBoxProps) {
  const { userInfo, isDemoFallback, isDark } = usePublicPage()
  const queryTag = useLocation({
    select: ({ searchStr }) => new URLSearchParams(searchStr).get('tag'),
  })
  const formId = useId()
  const visibilityId = `${formId}-visibility`
  const messageId = `${formId}-message`
  const nameId = `${formId}-name`
  const emailId = `${formId}-email`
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
  const showPublicReplies = showPublicQuestions && extra?.showQuestionBoxPublicReplies !== false
  const cooldownCfg =
    typeof extra?.questionBoxCooldownSeconds === 'number' && extra.questionBoxCooldownSeconds >= 5
      ? extra.questionBoxCooldownSeconds
      : 30
  const maxMessageLen =
    typeof extra?.questionBoxMaxMessageLength === 'number' &&
    extra.questionBoxMaxMessageLength >= 50
      ? Math.min(10_000, extra.questionBoxMaxMessageLength)
      : 10_000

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

  const [hasSelectedTag, setHasSelectedTag] = useState(false)
  const [draft, setDraft] = useState<QuestionDraft>(() => readDraft(userInfo.id))
  const [files, setFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const ownedPreviewUrls = useRef(new Set<string>())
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
  const tags = tagsQuery.data ?? []
  const suggestedTag = [queryTag, draft.tag, defaultTag].find((tag) => tag && tags.includes(tag))
  const selectedTag = hasSelectedTag ? draft.tag : (suggestedTag ?? '')
  const submittedTag = tags.includes(selectedTag) ? selectedTag : undefined

  useEffect(() => {
    if (cooldownSec <= 0) return
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownSec])

  useEffect(() => {
    const urls = ownedPreviewUrls.current
    return () => {
      for (const url of urls) URL.revokeObjectURL(url)
      urls.clear()
    }
  }, [])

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
      if (
        nextFiles.some(
          (item) =>
            item.name === file.name &&
            item.size === file.size &&
            item.lastModified === file.lastModified,
        )
      )
        continue
      nextFiles.push(file)
      const url = URL.createObjectURL(file)
      ownedPreviewUrls.current.add(url)
      nextUrls.push(url)
    }
    setFiles(nextFiles)
    setPreviewUrls(nextUrls)
  }

  const removeImageAt = (index: number) => {
    const targetUrl = previewUrls[index]
    if (targetUrl) {
      URL.revokeObjectURL(targetUrl)
      ownedPreviewUrls.current.delete(targetUrl)
    }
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
        tag: submittedTag,
        anonymousName: !isAuthed ? draft.anonymousName.trim() || undefined : undefined,
        anonymousEmail: !isAuthed ? draft.anonymousEmail.trim() || undefined : undefined,
        isAnonymous: effectiveAnonymous,
        allowPublic: allowDefaultPublic ? draft.allowPublic : undefined,
        files,
        captchaToken,
        isDemo: isDemoFallback,
      }),
    onSuccess: async () => {
      const record: LocalQuestionRecord = {
        id: `q-${crypto.randomUUID()}`,
        targetUserId: userInfo.id,
        targetUserName: userInfo.streamerInfo?.name || userInfo.name,
        message: draft.message.trim(),
        tag: submittedTag,
        anonymousName: draft.anonymousName.trim() || undefined,
        hasImage: files.length > 0,
        sendAt: Date.now(),
      }
      const nextHistory = [record, ...readHistory()].slice(0, 50)
      setHistoryList(nextHistory)
      writeHistory(nextHistory)

      if (isDemoFallback && allowDefaultPublic && draft.allowPublic) {
        const demoItem: PublicQuestionItem = {
          id: Date.now(),
          tag: submittedTag ?? null,
          question: { message: draft.message.trim(), createdAt: Date.now() },
          answer: null,
          sendAt: Date.now(),
          isAnonymous: effectiveAnonymous,
          senderName: effectiveAnonymous
            ? draft.anonymousName.trim() || '匿名听众'
            : viewer?.name || '已认证观众',
          likes: 0,
          questionImages: await Promise.all(files.map(readDemoQuestionImage)),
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
      writeCooldown(userInfo.id, until)

      updateDraft({ message: '' })
      for (const url of previewUrls) {
        URL.revokeObjectURL(url)
        ownedPreviewUrls.current.delete(url)
      }
      setFiles([])
      setPreviewUrls([])
      setCaptchaToken('')
      setCaptchaResetSignal((s) => s + 1)
      toast.success(isDemoFallback ? '演示模式下已模拟发送提问' : '提问已送达主播提问箱')
    },
    onError: (err) => {
      setCaptchaToken('')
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
    const remaining = Math.ceil(
      (Math.max(nextSendAt, readCooldown(userInfo.id)) - Date.now()) / 1000,
    )
    if (remaining > 0) {
      toast.warning(`请等待 ${remaining} 秒后再次发送`)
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

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {embedded ? (
          <h2 className="m-0 flex min-w-0 items-center gap-2 text-base font-semibold">
            <MessageCircleQuestion className="size-4 shrink-0 text-primary" />
            {title}
          </h2>
        ) : (
          <h1 className="m-0 flex min-w-0 items-center gap-2 text-lg font-bold">
            <MessageCircleQuestion className="size-5 shrink-0 text-primary" />
            {title}
          </h1>
        )}
        <Button
          variant="outline"
          size="xs"
          onClick={() => {
            setHistoryList(readHistory())
            setHistoryOpen(true)
          }}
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

      <div
        className={
          embedded
            ? undefined
            : 'rounded-[var(--radius)] border border-border bg-card p-4 text-card-foreground'
        }
      >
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
              htmlFor={messageId}
              required
              extra={`${draft.message.trim().length} / ${maxMessageLen}`}
            >
              <Textarea
                id={messageId}
                required
                value={draft.message}
                maxLength={maxMessageLen}
                onChange={(e) => updateDraft({ message: e.target.value })}
                onPaste={handlePaste}
                onDragOver={(e) => {
                  if (allowUploadImage) e.preventDefault()
                }}
                onDrop={(e) => {
                  if (!allowUploadImage || !e.dataTransfer.files.length) return
                  e.preventDefault()
                  addImageFiles(Array.from(e.dataTransfer.files))
                }}
                placeholder={placeholder}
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
                    accept={[...ALLOWED_IMAGE_TYPES].join(',')}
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
                    <FormField
                      label="署名昵称（可选）"
                      htmlFor={nameId}
                    >
                      <Input
                        id={nameId}
                        value={draft.anonymousName}
                        maxLength={20}
                        onChange={(e) => updateDraft({ anonymousName: e.target.value })}
                        placeholder="留空则显示为匿名听众"
                      />
                    </FormField>
                    <FormField
                      label="回复通知邮箱（可选，不公开）"
                      htmlFor={emailId}
                    >
                      <Input
                        id={emailId}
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
                        aria-label="匿名投递"
                        checked={allowAnonymous ? draft.isAnonymous : false}
                        disabled={!allowAnonymous}
                        onCheckedChange={(v) => updateDraft({ isAnonymous: v })}
                      />
                    </SettingRow>
                    {allowDefaultPublic && (
                      <div className="flex items-center gap-2 self-center rounded-[var(--radius)] border border-border bg-muted/30 px-3 py-2">
                        <Checkbox
                          id={visibilityId}
                          checked={draft.allowPublic}
                          onCheckedChange={(v) => updateDraft({ allowPublic: Boolean(v) })}
                        />
                        <Label
                          htmlFor={visibilityId}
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
                  id={visibilityId}
                  checked={draft.allowPublic}
                  onCheckedChange={(v) => updateDraft({ allowPublic: Boolean(v) })}
                />
                <Label
                  htmlFor={visibilityId}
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
                  variant={selectedTag === '' ? 'default' : 'outline'}
                  aria-pressed={selectedTag === ''}
                  size="xs"
                  onClick={() => {
                    setHasSelectedTag(true)
                    updateDraft({ tag: '' })
                  }}
                >
                  不选标签
                </Button>
                {tags.map((tag) => (
                  <Button
                    key={tag}
                    type="button"
                    variant={selectedTag === tag ? 'default' : 'outline'}
                    aria-pressed={selectedTag === tag}
                    size="xs"
                    onClick={() => {
                      setHasSelectedTag(true)
                      updateDraft({ tag })
                    }}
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
      </div>

      {showPublicReplies && (
        <PublicQuestionFeed
          tags={tags}
          questions={questionsQuery.data ?? []}
          isLoading={questionsQuery.isLoading}
          likedIds={likedIds}
          handleLike={handleLike}
          streamerName={userInfo.streamerInfo?.name || userInfo.name}
        />
      )}

      <QuestionBoxHistory
        historyOpen={historyOpen}
        setHistoryOpen={setHistoryOpen}
        historyList={historyList}
        removeRecord={(id) => {
          const next = readHistory().filter((record) => record.id !== id)
          setHistoryList(next)
          writeHistory(next)
        }}
      />
    </div>
  )
}
