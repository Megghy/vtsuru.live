import { useQuery } from '@tanstack/react-query'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  Separator,
  Spin,
  SurfaceCard,
} from '@vtsuru/ui'
import { ArrowLeft, Eye, MessageSquare, ThumbsUp } from 'lucide-react'

import { fetchPublicForumTopic } from '../api/public-queries'
import { SafeHtml } from '../components/SafeHtml'
import { usePublicPage } from '../context/public-page-context'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDateTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

interface ForumTopicPageProps {
  topicId: string
}

function ForumTopicPage({ topicId }: ForumTopicPageProps) {
  const { isDemoFallback, navigateTo } = usePublicPage()
  const numericId = Number(topicId)

  const query = useQuery({
    queryKey: ['public-page', 'forum-topic', numericId, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicForumTopic(numericId, isDemoFallback, signal),
    enabled: Number.isFinite(numericId) && numericId > 0,
  })

  const topic = query.data

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigateTo('forum')}
        >
          <ArrowLeft className="size-3.5" />
          <span>返回讨论区</span>
        </Button>
      </div>

      {query.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载话题详情..." />
        </div>
      ) : !topic ? (
        <Empty
          title="话题不存在或已被移除"
          action={
            <Button
              variant="outline"
              onClick={() => navigateTo('forum')}
            >
              返回话题列表
            </Button>
          }
        />
      ) : (
        <>
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {topic.pinned && <Badge variant="default">置顶</Badge>}
                {(topic.tags ?? []).map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
              <h1 className="m-0 text-lg font-bold text-foreground sm:text-xl">{topic.title}</h1>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Avatar className="size-6 border border-border">
                    {topic.authorAvatar && (
                      <AvatarImage
                        src={topic.authorAvatar}
                        alt={topic.authorName}
                      />
                    )}
                    <AvatarFallback>{topic.authorName.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="font-medium text-foreground">{topic.authorName}</span>
                  <span className="tabular-nums">{formatDateTime(topic.createAt)}</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3.5" />
                    {topic.viewCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="size-3.5" />
                    {topic.replyCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="size-3.5" />
                    {topic.likeCount}
                  </span>
                </div>
              </div>
            </div>

            <Separator />

            <SafeHtml
              html={topic.contentHtml || `<p>${topic.summary || ''}</p>`}
              className="prose prose-sm max-w-none break-words text-sm leading-relaxed text-foreground [&_a]:text-primary [&_a]:underline [&_img]:max-w-full [&_img]:rounded-md"
            />
          </SurfaceCard>

          <SurfaceCard className="space-y-3">
            <div className="flex-between gap-2">
              <h2 className="m-0 text-sm font-semibold text-foreground">
                全部回复 ({topic.replies?.length ?? 0})
              </h2>
            </div>

            {(topic.replies ?? []).length === 0 ? (
              <Empty title="暂无回复" />
            ) : (
              <div className="flex flex-col gap-3">
                {(topic.replies ?? []).map((reply, idx) => (
                  <div
                    key={reply.id}
                    className="space-y-2 rounded-[var(--radius)] border border-border/70 bg-muted/35 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <div className="flex items-center gap-2">
                        <Avatar className="size-5 border border-border">
                          {reply.authorAvatar && (
                            <AvatarImage
                              src={reply.authorAvatar}
                              alt={reply.authorName}
                            />
                          )}
                          <AvatarFallback>
                            {reply.authorName.slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-foreground">{reply.authorName}</span>
                        <span className="tabular-nums">{formatDateTime(reply.createAt)}</span>
                      </div>
                      <span className="text-[11px] tabular-nums">#{idx + 1}</span>
                    </div>
                    <SafeHtml
                      html={reply.contentHtml}
                      className="prose prose-sm max-w-none break-words text-xs leading-relaxed text-foreground [&_a]:text-primary [&_a]:underline"
                    />
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </>
      )}
    </div>
  )
}

export default ForumTopicPage
