import { useRealtimeTopic } from '@vtsuru/api'
import type {
  ResponseCurrentQuestionAndSettingModel,
  ResponseQAInfoToTarget,
  TempResponseRecievedQuestions,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Empty,
  Input,
  Popconfirm,
  SimpleTooltip,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Check,
  ExternalLink,
  EyeOff,
  HelpCircle,
  Monitor,
  MonitorOff,
  Pin,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { apiGet, apiPost, hasAuthToken } from '../api'
import { INITIAL_QUESTIONS } from '../demoStream'

function demoQuestionsToModel(): ResponseQAInfoToTarget[] {
  return INITIAL_QUESTIONS.map((q, idx) => ({
    id: idx + 1,
    isPublic: true,
    isSenderRegisted: false,
    isFavorite: q.pinned,
    isReaded: q.answered,
    canBlacklistAnonymous: false,
    canFollowUp: false,
    sender: { id: 0, name: q.author, isBiliAuthed: false },
    target: { id: 1, name: '主播', isBiliAuthed: true },
    question: { message: q.content },
    isEdited: false,
    sendAt: q.createdAt,
    isAnonymous: q.author.includes('匿名'),
    anonymousName: q.author,
    isSenderBiliAuthed: false,
    isPinned: q.pinned,
    likeCount: 0,
    isLiked: false,
  }))
}

export function QuestionBoxPanel({
  accountId,
  isDemoMode,
  onNavigateManage,
}: {
  accountId?: number
  isDemoMode: boolean
  onNavigateManage?: (path: string) => void
}) {
  const [questions, setQuestions] = useState<ResponseQAInfoToTarget[]>(() =>
    isDemoMode ? demoQuestionsToModel() : [],
  )
  const [displayQuestion, setDisplayQuestion] = useState<ResponseQAInfoToTarget | null>(null)
  const [filterMode, setFilterMode] = useState<'unread' | 'favorite' | 'all'>('unread')
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(false)

  const isLocalOffline = isDemoMode || !hasAuthToken()

  const refresh = useCallback(async () => {
    if (isLocalOffline || !accountId) return
    setLoading(true)
    try {
      const [recvRes, currentRes] = await Promise.all([
        apiGet<TempResponseRecievedQuestions | { questions?: ResponseQAInfoToTarget[] }>(
          '/api/qa/get-receive',
        ),
        apiGet<ResponseCurrentQuestionAndSettingModel>('/api/qa/get-current-and-settings', {
          id: accountId,
        }).catch(() => null),
      ])
      const list = Array.isArray((recvRes as { questions?: ResponseQAInfoToTarget[] })?.questions)
        ? (recvRes as { questions: ResponseQAInfoToTarget[] }).questions
        : []
      setQuestions(list)
      if (currentRes && 'question' in currentRes) {
        setDisplayQuestion(
          (currentRes as { question?: ResponseQAInfoToTarget | null }).question ?? null,
        )
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取提问箱失败')
    } finally {
      setLoading(false)
    }
  }, [accountId, isLocalOffline])

  useEffect(() => {
    if (isLocalOffline) return
    const timer = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(timer)
  }, [isLocalOffline, refresh])

  useRealtimeTopic(
    !isLocalOffline && accountId ? `qa:${accountId}` : null,
    '*',
    () => {
      void refresh()
    },
    { enabled: !isLocalOffline && Boolean(accountId) },
  )

  const approvedQuestions = useMemo(
    () => questions.filter((q) => !q.reviewResult || q.reviewResult.isApproved),
    [questions],
  )

  const unreadCount = useMemo(
    () => approvedQuestions.filter((q) => !q.isReaded).length,
    [approvedQuestions],
  )
  const favCount = useMemo(
    () => approvedQuestions.filter((q) => q.isFavorite).length,
    [approvedQuestions],
  )

  const visibleQuestions = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return approvedQuestions
      .filter((q) => {
        if (filterMode === 'unread' && q.isReaded) return false
        if (filterMode === 'favorite' && !q.isFavorite) return false
        if (kw) {
          const hay =
            `${q.question?.message ?? ''} ${q.sender?.name ?? ''} ${q.anonymousName ?? ''} ${q.tag ?? ''}`.toLowerCase()
          if (!hay.includes(kw)) return false
        }
        return true
      })
      .toSorted((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.sendAt - a.sendAt)
  }, [approvedQuestions, filterMode, keyword])

  const currentDisplayId = displayQuestion?.id ?? 0

  const handleSetCurrent = async (item: ResponseQAInfoToTarget | null) => {
    if (isLocalOffline) {
      setDisplayQuestion(item)
      if (item && !item.isReaded) {
        setQuestions((prev) => prev.map((q) => (q.id === item.id ? { ...q, isReaded: true } : q)))
      }
      toast.success(item ? '已投屏到 OBS 提问展示' : '已关闭 OBS 投屏')
      return
    }
    try {
      await apiPost('/api/qa/set-current', undefined, { id: item?.id ?? 0 })
      setDisplayQuestion(item)
      if (item && !item.isReaded) {
        await apiPost('/api/qa/read', undefined, { id: item.id, read: true })
      }
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换投屏失败')
    }
  }

  const handleFlag = async (
    item: ResponseQAInfoToTarget,
    field: 'read' | 'pin' | 'favorite',
    nextVal: boolean,
  ) => {
    if (isLocalOffline) {
      setQuestions((prev) =>
        prev.map((q) => {
          if (q.id !== item.id) return q
          if (field === 'read') return { ...q, isReaded: nextVal }
          if (field === 'pin') return { ...q, isPinned: nextVal }
          return { ...q, isFavorite: nextVal }
        }),
      )
      return
    }
    try {
      if (field === 'read') {
        await apiPost('/api/qa/read', undefined, { id: item.id, read: nextVal })
      } else if (field === 'pin') {
        await apiPost('/api/qa/pin', undefined, { id: item.id, pin: nextVal })
      } else {
        await apiPost('/api/qa/favorite', undefined, { id: item.id, favorite: nextVal })
      }
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新状态失败')
    }
  }

  const handleReject = async (item: ResponseQAInfoToTarget) => {
    if (isLocalOffline) {
      setQuestions((prev) => prev.filter((q) => q.id !== item.id))
      toast.success('已移入垃圾箱')
      return
    }
    try {
      await apiPost('/api/qa/approve', undefined, { id: item.id, approve: false })
      await refresh()
      toast.success('已移入垃圾箱')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 text-xs">
      <div className="flex-between gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="筛选提问内容或标签..."
            className="pl-7"
          />
        </div>
        {!isLocalOffline && (
          <SimpleTooltip content="刷新提问箱">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => void refresh()}
              aria-label="刷新提问箱"
            >
              <RefreshCw className={cn(loading && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
        )}
        <SimpleTooltip content="打开提问箱管理页">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() =>
              onNavigateManage
                ? onNavigateManage('/manage/question-box')
                : window.open('/manage/question-box', '_blank', 'noopener,noreferrer')
            }
            aria-label="打开提问箱管理"
          >
            <ExternalLink />
          </Button>
        </SimpleTooltip>
      </div>

      {currentDisplayId > 0 && (
        <div className="flex-between gap-2 rounded-md border border-primary/35 bg-primary/10 px-2.5 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <Monitor className="size-3.5 shrink-0 text-primary" />
            <span className="truncate font-medium text-foreground">
              OBS 展示中：{displayQuestion?.question?.message || `#${currentDisplayId}`}
            </span>
          </div>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void handleSetCurrent(null)}
          >
            <MonitorOff />
            关闭投屏
          </Button>
        </div>
      )}

      <Tabs
        value={filterMode}
        onValueChange={(v) => setFilterMode(v as typeof filterMode)}
      >
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="unread">未读 ({unreadCount})</TabsTrigger>
          <TabsTrigger value="favorite">收藏 ({favCount})</TabsTrigger>
          <TabsTrigger value="all">全部 ({approvedQuestions.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto">
        {visibleQuestions.length === 0 ? (
          <Empty
            icon={<HelpCircle className="size-5" />}
            title={filterMode === 'unread' ? '当前没有未读提问' : '暂无符合条件的提问'}
          />
        ) : (
          visibleQuestions.map((item) => {
            const isDisplaying = currentDisplayId === item.id
            const sender = item.isAnonymous
              ? item.anonymousName || '匿名提问'
              : item.sender?.name || item.senderBiliAuthInfo?.name || '注册用户'
            const ts = item.sendAt < 1e12 ? item.sendAt * 1000 : item.sendAt

            return (
              <div
                key={item.id}
                className={cn(
                  'space-y-1.5 rounded-md border p-2.5 transition-colors',
                  isDisplaying && 'border-primary/60 bg-primary/8',
                  item.isReaded && !isDisplaying && 'opacity-70',
                )}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  {item.isPinned && <Pin className="size-3 shrink-0 text-primary" />}
                  <span className="truncate font-medium text-foreground">{sender}</span>
                  {item.tag && (
                    <Badge
                      variant="secondary"
                      size="xs"
                    >
                      {item.tag}
                    </Badge>
                  )}
                  <span className="ml-auto shrink-0 font-mono tabular-nums">
                    {dayjs(ts).format('MM-DD HH:mm')}
                  </span>
                </div>

                <p className="m-0 whitespace-pre-wrap break-words leading-relaxed text-foreground">
                  {item.question?.message}
                </p>

                <div className="flex items-center gap-1 border-t border-border/60 pt-1.5">
                  <Button
                    size="xs"
                    variant={isDisplaying ? 'default' : 'outline'}
                    onClick={() => void handleSetCurrent(isDisplaying ? null : item)}
                  >
                    {isDisplaying ? <MonitorOff /> : <Monitor />}
                    {isDisplaying ? '取消投屏' : '投屏 OBS'}
                  </Button>

                  <Button
                    size="xs"
                    variant={item.isReaded ? 'ghost' : 'secondary'}
                    onClick={() => void handleFlag(item, 'read', !item.isReaded)}
                  >
                    <Check />
                    {item.isReaded ? '已读' : '标已读'}
                  </Button>

                  <div className="ml-auto flex items-center gap-0.5">
                    <SimpleTooltip content={item.isPinned ? '取消置顶' : '置顶提问'}>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleFlag(item, 'pin', !item.isPinned)}
                        aria-label="置顶提问"
                      >
                        <Pin className={cn(item.isPinned && 'text-primary')} />
                      </Button>
                    </SimpleTooltip>
                    <SimpleTooltip content={item.isFavorite ? '取消收藏' : '收藏'}>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleFlag(item, 'favorite', !item.isFavorite)}
                        aria-label="收藏提问"
                      >
                        <Star className={cn(item.isFavorite && 'fill-amber-400 text-amber-500')} />
                      </Button>
                    </SimpleTooltip>
                    <Popconfirm
                      title="确定将该条提问移入垃圾站？"
                      onConfirm={() => void handleReject(item)}
                    >
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="移入垃圾站"
                      >
                        <EyeOff className="text-destructive" />
                      </Button>
                    </Popconfirm>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
