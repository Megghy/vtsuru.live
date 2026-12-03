import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type {
  GetApiForumMyActivityParams,
  ResponseMyForumActivityItem,
} from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  PageHeader,
  Spin,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@vtsuru/ui'
import { ExternalLink, FileText, Heart, Lock, MessageSquare, Pin, RefreshCw } from 'lucide-react'
import { useState } from 'react'

import { useAccount } from '../../../auth/useAccount'
import { biliGetPaginated, extractErrorMessage, formatDateTime } from './userCenterApi'
import { PaginationBar } from './UserCenterPrimitives'
import { createDemoForumActivities } from './userDemoData'

export function UserForumPage() {
  const navigate = useNavigate()
  const { account, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [activeType, setActiveType] = useState<'topics' | 'comments'>('topics')
  const [page, setPage] = useState(1)
  const pageSize = 20

  const activityQuery = useQuery({
    queryKey: ['user-center', 'forum-activity', account?.id ?? 0, activeType, page, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        const list = createDemoForumActivities()[activeType]
        return {
          data: list.slice((page - 1) * pageSize, page * pageSize),
          total: list.length,
        }
      }
      return biliGetPaginated<ResponseMyForumActivityItem>(
        '/api/forum/my-activity',
        {
          type: activeType,
          pageNum: page - 1,
          pageSize,
        } satisfies GetApiForumMyActivityParams,
        hasStationSession,
      )
    },
    enabled: isDemoMode || hasStationSession,
    staleTime: 20_000,
  })

  const items = activityQuery.data?.data ?? []
  const total = activityQuery.data?.total ?? 0

  return (
    <div className="space-y-4">
      <PageHeader
        title="我的讨论区"
        description="查看你在各主播粉丝讨论区发布过的主题帖、评论与回复。"
        actions={
          isDemoMode || hasStationSession ? (
            <Button
              variant="outline"
              disabled={activityQuery.isFetching}
              onClick={() => void activityQuery.refetch()}
            >
              <RefreshCw className={`size-3.5 ${activityQuery.isFetching ? 'animate-spin' : ''}`} />
              刷新
            </Button>
          ) : undefined
        }
      />

      {!isDemoMode && !hasStationSession ? (
        <SurfaceCard
          padding="lg"
          className="text-center space-y-3 max-w-lg mx-auto"
        >
          <div className="text-sm font-semibold text-foreground">需要站内账号查看讨论区记录</div>
          <p className="text-xs text-muted-foreground">
            当前为独立快捷会话，完成 B 站弹幕一键升级或登录站内账号后即可查看发帖与评论足迹。
          </p>
          <div className="flex justify-center gap-2">
            <Button
              variant="brand"
              onClick={() => void navigate({ to: '/bili-auth' })}
            >
              B 站弹幕一键升级
            </Button>
            <Button
              variant="outline"
              onClick={() => void navigate({ to: '/login' })}
            >
              登录站内账号
            </Button>
          </div>
        </SurfaceCard>
      ) : (
        <>
          <Tabs
            value={activeType}
            onValueChange={(val) => {
              setActiveType((val as 'topics' | 'comments') || 'topics')
              setPage(1)
            }}
          >
            <TabsList>
              <TabsTrigger value="topics">
                <FileText className="size-3.5" />
                我的发帖
              </TabsTrigger>
              <TabsTrigger value="comments">
                <MessageSquare className="size-3.5" />
                评论与回复
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {activityQuery.isPending ? (
            <div className="py-14 flex-center">
              <Spin label="正在加载讨论区足迹..." />
            </div>
          ) : activityQuery.isError ? (
            <SurfaceCard padding="lg">
              <Empty
                icon={<MessageSquare className="size-7" />}
                title="获取讨论区记录失败"
                description={extractErrorMessage(activityQuery.error)}
              />
            </SurfaceCard>
          ) : items.length === 0 ? (
            <SurfaceCard padding="lg">
              <Empty
                icon={<MessageSquare className="size-7" />}
                title={activeType === 'topics' ? '还没有发布过主题帖' : '还没有发表过评论或回复'}
                description="在主播主页的粉丝讨论区参与互动后，记录会自动汇总在此。"
              />
            </SurfaceCard>
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => {
                const ownerSlug = encodeURIComponent(
                  item.forumOwner.name || String(item.forumOwner.id),
                )
                return (
                  <SurfaceCard
                    key={`${item.kind}-${item.id}`}
                    padding="md"
                    className="space-y-2"
                  >
                    <div className="flex-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="size-5 shrink-0">
                          <AvatarImage src={item.forumOwner.faceUrl ?? undefined} />
                          <AvatarFallback>
                            {(item.forumOwner.name || '区').slice(0, 1)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-xs text-muted-foreground truncate">
                          {item.forumName}
                        </span>
                        {item.kind !== 'topic' ? (
                          <Badge variant="outline">
                            {item.kind === 'comment' ? '评论' : '回复'}
                          </Badge>
                        ) : null}
                        {item.isPinned ? (
                          <Badge
                            variant="secondary"
                            className="gap-0.5"
                          >
                            <Pin className="size-2.5" />
                            置顶
                          </Badge>
                        ) : null}
                        {item.isLocked ? (
                          <Badge
                            variant="outline"
                            className="gap-0.5"
                          >
                            <Lock className="size-2.5" />
                            已锁定
                          </Badge>
                        ) : null}
                      </div>

                      <span className="text-xs text-muted-foreground font-mono tabular-nums shrink-0">
                        {formatDateTime(item.createAt)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-foreground line-clamp-1">
                        {item.topicTitle}
                      </h3>
                      {item.contentPreview ? (
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                          {item.contentPreview}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex-between gap-2 pt-2 border-t border-border/50 text-xs text-muted-foreground">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1 font-mono tabular-nums">
                          <Heart className="size-3" />
                          {item.likeCount}
                        </span>
                        {item.kind === 'topic' ? (
                          <span className="flex items-center gap-1 font-mono tabular-nums">
                            <MessageSquare className="size-3" />
                            {item.commentCount}
                          </span>
                        ) : null}
                      </div>

                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          window.open(
                            `/@${ownerSlug}/forum/topic/${item.topicId}`,
                            '_blank',
                            'noopener,noreferrer',
                          )
                        }
                      >
                        查看原帖
                        <ExternalLink className="size-3" />
                      </Button>
                    </div>
                  </SurfaceCard>
                )
              })}

              <PaginationBar
                page={page}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}
