import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ForumTopicSortTypes } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  Spin,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { CaptchaWidget } from '@vtsuru/ui'
import {
  ArrowRight,
  Eye,
  MessageSquare,
  MessagesSquare,
  Pin,
  Plus,
  Send,
  ThumbsUp,
  UserCheck,
} from 'lucide-react'
import { useState } from 'react'

import { applyToForum, postForumTopic } from '../api/public-mutations'
import {
  fetchPublicForumInfo,
  fetchPublicForumTopics,
  FORUM_TOPIC_PAGE_SIZE,
} from '../api/public-queries'
import type { PublicForumInfo, PublicForumPage, PublicForumTopic } from '../api/types'
import { usePublicPage } from '../context/public-page-context'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDate(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function ForumPage() {
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback, navigateTo } = usePublicPage()

  const [keyword, setKeyword] = useState('')
  const [sortBy, setSortBy] = useState<'latest' | 'hot'>('latest')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [topicTitle, setTopicTitle] = useState('')
  const [topicContent, setTopicContent] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaRefreshSeed, setCaptchaRefreshSeed] = useState(0)

  const infoQuery = useQuery({
    queryKey: ['public-page', 'forum-info', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicForumInfo(userInfo.id, isDemoFallback, signal),
  })
  const topicSort = sortBy === 'hot' ? ForumTopicSortTypes.Like : ForumTopicSortTypes.Time
  const topicsKey = [
    'public-page',
    'forum-topics',
    userInfo.id,
    isDemoFallback,
    page,
    isDemoFallback ? null : topicSort,
  ]
  const topicsQuery = useQuery({
    queryKey: topicsKey,
    queryFn: ({ signal }) =>
      fetchPublicForumTopics(userInfo.id, isDemoFallback, page, topicSort, signal),
  })

  const applyMutation = useMutation({
    mutationFn: () => applyToForum(userInfo.id, isDemoFallback),
    onSuccess: () => {
      toast.success('已加入讨论区')
      if (isDemoFallback) {
        queryClient.setQueryData<PublicForumInfo | null>(
          ['public-page', 'forum-info', userInfo.id, isDemoFallback],
          (prev) => (prev ? { ...prev, isApplied: true } : prev),
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-info', userInfo.id],
        })
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-topics', userInfo.id],
        })
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '申请加入讨论区失败')
    },
  })

  const createTopicMutation = useMutation({
    mutationFn: () =>
      postForumTopic({
        ownerId: userInfo.id,
        title: topicTitle.trim(),
        content: topicContent.trim(),
        captchaToken: captchaToken || undefined,
        isDemo: isDemoFallback,
      }),
    onSuccess: (res) => {
      toast.success('话题已发布')
      const cleanTitle = topicTitle.trim()
      const cleanContent = topicContent.trim()
      if (isDemoFallback) {
        const created: PublicForumTopic = {
          id: res.id,
          title: cleanTitle,
          summary: cleanContent.slice(0, 120),
          contentHtml: `<p>${cleanContent.replace(/\n/g, '<br />')}</p>`,
          authorName: '演示访客',
          tags: ['讨论'],
          viewCount: 1,
          replyCount: 0,
          likeCount: 0,
          createAt: Date.now(),
          comments: [],
          replies: [],
        }
        queryClient.setQueryData<PublicForumPage<PublicForumTopic>>(topicsKey, (prev) => ({
          items: [created, ...(prev?.items ?? [])],
          total: (prev?.total ?? 0) + 1,
          hasMore: false,
        }))
        queryClient.setQueryData<PublicForumTopic>(
          ['public-page', 'forum-topic', res.id, isDemoFallback],
          created,
        )
      } else {
        void queryClient.invalidateQueries({
          queryKey: ['public-page', 'forum-topics', userInfo.id],
        })
      }
      setTopicTitle('')
      setTopicContent('')
      setCaptchaToken('')
      setCaptchaRefreshSeed((s) => s + 1)
      setCreateOpen(false)
      if (!isDemoFallback && res.id > 0) {
        navigateTo(`forum/topic/${res.id}`)
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '发布话题失败')
      setCaptchaToken('')
      setCaptchaRefreshSeed((s) => s + 1)
    },
  })

  const info = infoQuery.data
  const topics = topicsQuery.data?.items ?? []
  const totalPages = Math.max(1, Math.ceil((topicsQuery.data?.total ?? 0) / FORUM_TOPIC_PAGE_SIZE))
  const kw = keyword.trim().toLowerCase()
  const needsApply = Boolean(info?.requireApply && !info?.isApplied)

  const filteredTopics = topics
    .filter((t) => {
      if (!kw) return true
      const hay = [t.title, t.summary ?? '', t.authorName, ...(t.tags ?? [])]
        .join(' ')
        .toLowerCase()
      return hay.includes(kw)
    })
    .toSorted((a, b) => {
      if (!isDemoFallback) return 0
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
      if (pinDiff !== 0) return pinDiff
      if (sortBy === 'hot') {
        return b.likeCount * 2 + b.replyCount - (a.likeCount * 2 + a.replyCount)
      }
      return b.createAt - a.createAt
    })

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <MessagesSquare className="size-5 text-primary" />
            <span>{info?.name || '公开讨论区'}</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            {info?.description || '浏览公告、互动话题与社区分享。'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="secondary"
            className="tabular-nums"
          >
            共 {topicsQuery.data?.total ?? info?.topicCount ?? topics.length} 个话题
          </Badge>
          {!needsApply && (
            <Button
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-3.5" />
              <span>发布话题</span>
            </Button>
          )}
        </div>
      </div>

      {needsApply && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>加入当前讨论区成员后，即可发帖参与话题讨论。</span>
            <Button
              size="xs"
              disabled={applyMutation.isPending}
              onClick={() => applyMutation.mutate()}
            >
              <UserCheck className="size-3" />
              <span>{applyMutation.isPending ? '提交中...' : '申请加入讨论区'}</span>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <SurfaceCard className="flex flex-wrap items-center justify-between gap-2.5">
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索话题标题、作者或标签..."
          aria-label="搜索讨论区话题"
          className="min-w-48 flex-1"
        />
        <Tabs
          value={sortBy}
          onValueChange={(value) => {
            if (value === 'latest' || value === 'hot') {
              setSortBy(value)
              setPage(1)
            }
          }}
        >
          <TabsList>
            <TabsTrigger value="latest">最新</TabsTrigger>
            <TabsTrigger value="hot">热门</TabsTrigger>
          </TabsList>
        </Tabs>
      </SurfaceCard>

      {topicsQuery.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载讨论区话题..." />
        </div>
      ) : filteredTopics.length === 0 ? (
        <Empty
          icon={<MessagesSquare className="size-5" />}
          title="暂无讨论话题"
          description={kw ? '未找到匹配当前关键词的话题。' : '讨论区尚未发布公开话题。'}
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredTopics.map((topic) => (
            <SurfaceCard
              key={topic.id}
              interactive
              className="space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {topic.pinned && (
                      <Badge
                        variant="default"
                        className="gap-1"
                      >
                        <Pin className="size-2.5" />
                        <span>置顶</span>
                      </Badge>
                    )}
                    <h2 className="m-0 text-sm font-semibold text-foreground">{topic.title}</h2>
                  </div>
                  {topic.summary && (
                    <p className="m-0 line-clamp-2 text-xs text-muted-foreground">
                      {topic.summary}
                    </p>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => navigateTo(`forum/topic/${topic.id}`)}
                >
                  <span>查看详情</span>
                  <ArrowRight className="size-3" />
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{topic.authorName}</span>
                  <span className="tabular-nums">{formatDate(topic.createAt)}</span>
                  {(topic.tags ?? []).map((tag) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3" />
                    {topic.viewCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="size-3" />
                    {topic.replyCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="size-3" />
                    {topic.likeCount}
                  </span>
                </div>
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}

      {(page > 1 || topicsQuery.data?.hasMore) && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            上一页
          </Button>
          <span className="text-xs tabular-nums text-muted-foreground">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            disabled={!topicsQuery.data?.hasMore}
            onClick={() => setPage((current) => current + 1)}
          >
            下一页
          </Button>
        </div>
      )}

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessagesSquare className="size-4 text-primary" />
              <span>发布新话题</span>
            </DialogTitle>
            <DialogDescription>请文明发言，遵守讨论区社区规则。</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <FormField
              label="话题标题"
              required
            >
              <Input
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                placeholder="输入简明清晰的标题（最多 80 字）"
                maxLength={80}
              />
            </FormField>

            <FormField
              label="正文内容"
              required
            >
              <Textarea
                rows={5}
                value={topicContent}
                onChange={(e) => setTopicContent(e.target.value)}
                placeholder="输入你要讨论或分享的内容..."
                maxLength={2000}
              />
            </FormField>

            <CaptchaWidget
              token={captchaToken}
              isDemoFallback={isDemoFallback}
              resetSignal={captchaRefreshSeed}
              onTokenChange={setCaptchaToken}
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              取消
            </Button>
            <Button
              disabled={
                !topicTitle.trim() ||
                !topicContent.trim() ||
                !captchaToken ||
                createTopicMutation.isPending
              }
              onClick={() => createTopicMutation.mutate()}
            >
              <Send className="size-3.5" />
              <span>{createTopicMutation.isPending ? '发布中...' : '发布话题'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ForumPage
