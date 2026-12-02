import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge,
  Button,
  Empty,
  FormField,
  Input,
  SettingRow,
  Spin,
  SurfaceCard,
  Switch,
  Textarea,
  toast,
  ZoomableImage,
} from '@vtsuru/ui'
import { Heart, MessageCircleQuestion, Send } from 'lucide-react'
import { type FormEvent, useState } from 'react'

import {
  fetchPublicQuestions,
  fetchPublicQuestionTags,
  likePublicQuestion,
  sendPublicQuestion,
} from '../api/public-queries'
import type { PublicQuestionItem } from '../api/types'
import { usePublicPage } from '../context/public-page-context'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDateTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function QuestionBoxPage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const queryClient = useQueryClient()

  const questionsKey = ['public-page', 'questions', userInfo.id, isDemoFallback] as const
  const questionsQuery = useQuery({
    queryKey: questionsKey,
    queryFn: ({ signal }) => fetchPublicQuestions(userInfo.id, isDemoFallback, signal),
  })
  const tagsQuery = useQuery({
    queryKey: ['public-page', 'question-tags', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicQuestionTags(userInfo.id, isDemoFallback, signal),
  })

  const [activeTag, setActiveTag] = useState('all')
  const [message, setMessage] = useState('')
  const [formTag, setFormTag] = useState('')
  const [anonymousName, setAnonymousName] = useState('')
  const [isAnonymous, setIsAnonymous] = useState(true)
  const [likedIds, setLikedIds] = useState<Set<number>>(() => new Set())

  const submitMutation = useMutation({
    mutationFn: () =>
      sendPublicQuestion({
        userId: userInfo.id,
        message: message.trim(),
        tag: formTag || undefined,
        anonymousName: anonymousName.trim() || undefined,
        isAnonymous,
        isDemo: isDemoFallback,
      }),
    onSuccess: () => {
      toast.success(isDemoFallback ? '演示模式下已模拟发送提问' : '提问已提交，等待主播审核回复')
      setMessage('')
      void queryClient.invalidateQueries({ queryKey: questionsKey })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '提交提问失败')
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!message.trim()) {
      toast.warning('请填写提问内容')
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
      <div className="min-w-0">
        <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
          <MessageCircleQuestion className="size-5 text-primary" />
          <span>提问箱</span>
        </h1>
        <p className="m-0 mt-0.5 text-xs text-muted-foreground">
          向主播匿名或实名投递问题，公开回复会展示在下方列表。
        </p>
      </div>

      <SurfaceCard>
        <form
          onSubmit={handleSubmit}
          className="space-y-3"
        >
          <FormField
            label="提问内容"
            required
          >
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="写下想问的问题、歌单建议或想说的话..."
              rows={3}
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="署名昵称（可选）">
              <Input
                value={anonymousName}
                onChange={(e) => setAnonymousName(e.target.value)}
                placeholder="留空则显示为匿名听众"
              />
            </FormField>

            <SettingRow
              title="匿名投递"
              description="开启后不会展示你的账号身份"
              variant="compact"
              className="self-end"
            >
              <Switch
                checked={isAnonymous}
                onCheckedChange={setIsAnonymous}
              />
            </SettingRow>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">问题标签：</span>
              <Button
                type="button"
                variant={formTag === '' ? 'default' : 'outline'}
                size="xs"
                onClick={() => setFormTag('')}
              >
                不选标签
              </Button>
              {tags.map((tag) => (
                <Button
                  key={tag}
                  type="button"
                  variant={formTag === tag ? 'default' : 'outline'}
                  size="xs"
                  onClick={() => setFormTag(tag)}
                >
                  {tag}
                </Button>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={submitMutation.isPending}
            >
              <Send className="size-3.5" />
              <span>{submitMutation.isPending ? '发送中...' : '投递提问'}</span>
            </Button>
          </div>
        </form>
      </SurfaceCard>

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
    </div>
  )
}

export default QuestionBoxPage
