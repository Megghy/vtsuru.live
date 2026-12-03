import { useQuery } from '@tanstack/react-query'
import type { ResponseQAInfo } from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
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
} from '@vtsuru/ui'
import { MessageSquareHeart, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { biliGet } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { QuestionFollowUpComposer } from '../question-box/QuestionFollowUpComposer'
import { QuestionThreadEntries } from '../question-box/QuestionThreadEntries'
import { groupQuestionThreads } from '../question-box/questionThreads'
import { extractErrorMessage, formatRelativeTime } from './userCenterApi'
import { createDemoQaList } from './userDemoData'

export function UserQaPage() {
  const { account, biliAuth, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [demoQa, setDemoQa] = useState<ResponseQAInfo[]>(createDemoQaList)
  const [keyword, setKeyword] = useState('')
  const [replyFilter, setReplyFilter] = useState<'all' | 'replied' | 'pending'>('all')
  const [composingRootId, setComposingRootId] = useState<number | null>(null)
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

                <QuestionThreadEntries entries={entries} />

                {thread.root.canFollowUp ? (
                  composingRootId === thread.root.id ? (
                    <QuestionFollowUpComposer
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
    </div>
  )
}
