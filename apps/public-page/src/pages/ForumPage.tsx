import { useQuery } from '@tanstack/react-query'
import { Badge, Button, Empty, Input, Spin, SurfaceCard } from '@vtsuru/ui'
import { ArrowRight, Eye, MessageSquare, MessagesSquare, Pin, ThumbsUp } from 'lucide-react'
import { useState } from 'react'

import { fetchPublicForumInfo, fetchPublicForumTopics } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatDate(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function ForumPage() {
  const { userInfo, isDemoFallback, navigateTo } = usePublicPage()
  const [keyword, setKeyword] = useState('')

  const infoQuery = useQuery({
    queryKey: ['public-page', 'forum-info', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicForumInfo(userInfo.id, isDemoFallback, signal),
  })
  const topicsQuery = useQuery({
    queryKey: ['public-page', 'forum-topics', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicForumTopics(userInfo.id, isDemoFallback, signal),
  })

  const info = infoQuery.data
  const topics = topicsQuery.data ?? []
  const kw = keyword.trim().toLowerCase()

  const filteredTopics = topics
    .filter((t) => {
      if (!kw) return true
      const hay = [t.title, t.summary ?? '', t.authorName, ...(t.tags ?? [])]
        .join(' ')
        .toLowerCase()
      return hay.includes(kw)
    })
    .toSorted((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))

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
        <Badge
          variant="secondary"
          className="tabular-nums"
        >
          共 {topics.length} 个话题
        </Badge>
      </div>

      <SurfaceCard>
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索话题标题、作者或标签..."
          aria-label="搜索讨论区话题"
        />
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
    </div>
  )
}

export default ForumPage
