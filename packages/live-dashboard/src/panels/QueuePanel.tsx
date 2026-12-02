import { useRealtimeTopic } from '@vtsuru/api'
import { QueueFrom, QueueStatus, type ResponseQueueModel } from '@vtsuru/api/generated'
import { Badge, Button, Empty, Input, SimpleTooltip, cn, toast } from '@vtsuru/ui'
import {
  ArrowRight,
  ArrowUpToLine,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  UserMinus,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { apiGet, apiPost, hasAuthToken } from '../api'
import { INITIAL_QUEUE } from '../demoStream'

interface QueueActivePayload {
  queues?: ResponseQueueModel[]
  setting?: { teamSize?: number }
}

function demoQueueToModel(): ResponseQueueModel[] {
  return INITIAL_QUEUE.map((q, idx) => ({
    id: idx + 1,
    status:
      q.status === 'active'
        ? QueueStatus.Progressing
        : q.status === 'done'
          ? QueueStatus.Finish
          : QueueStatus.Waiting,
    from: QueueFrom.Manual,
    pointRefunded: false,
    priorityLevel: 0,
    isPinned: false,
    content: q.note,
    user: {
      uid: q.uid,
      name: q.username,
      guard_level: 0,
      fans_medal_level: 0,
      fans_medal_name: '',
      fans_medal_wearing_status: false,
      face: '',
    },
    createAt: Date.now() - idx * 60_000,
    requestBy: '',
  }))
}

export function QueuePanel({
  accountId,
  isDemoMode,
  onNavigateManage,
}: {
  accountId?: number
  isDemoMode: boolean
  onNavigateManage?: (path: string) => void
}) {
  const [items, setItems] = useState<ResponseQueueModel[]>(() =>
    isDemoMode ? demoQueueToModel() : [],
  )
  const [teamSize, setTeamSize] = useState(1)
  const [quickName, setQuickName] = useState('')
  const [quickNote, setQuickNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)

  const isLocalOffline = isDemoMode || !hasAuthToken()

  const refresh = useCallback(async () => {
    if (isLocalOffline || !accountId) return
    setLoading(true)
    try {
      const data = await apiGet<QueueActivePayload | ResponseQueueModel[]>(
        '/api/queue/get-active-and-settings',
        { id: accountId },
      )
      if (Array.isArray(data)) {
        setItems(data)
      } else {
        setItems(Array.isArray(data?.queues) ? data.queues : [])
        const ts = Number(data?.setting?.teamSize ?? 1)
        setTeamSize(Math.max(1, Math.min(20, ts || 1)))
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取排队队列失败')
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
    !isLocalOffline && accountId ? `obs:display:queue:${accountId}` : null,
    '*',
    () => {
      void refresh()
    },
    { enabled: !isLocalOffline && Boolean(accountId) },
  )

  const progressing = useMemo(
    () => items.filter((q) => q.status === QueueStatus.Progressing),
    [items],
  )
  const waiting = useMemo(() => items.filter((q) => q.status === QueueStatus.Waiting), [items])
  const isTeamMode = teamSize > 1
  const remainingSlots = Math.max(0, teamSize - progressing.length)

  const handleQuickAdd = async () => {
    const name = quickName.trim()
    if (!name || busy) return
    if (isLocalOffline) {
      setItems((prev) => [
        ...prev,
        {
          id: Date.now(),
          status: QueueStatus.Waiting,
          from: QueueFrom.Manual,
          pointRefunded: false,
          priorityLevel: 0,
          isPinned: false,
          content: quickNote.trim() || '手动加入',
          user: {
            name,
            guard_level: 0,
            fans_medal_level: 0,
            fans_medal_name: '',
            fans_medal_wearing_status: false,
            face: '',
          },
          createAt: Date.now(),
          requestBy: '',
        },
      ])
      setQuickName('')
      setQuickNote('')
      return
    }
    setBusy(true)
    try {
      await apiPost('/api/queue/add', undefined, {
        name,
        content: quickNote.trim() || undefined,
      })
      setQuickName('')
      setQuickNote('')
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加入队列失败')
    } finally {
      setBusy(false)
    }
  }

  const handleFinishAndNextBatch = async () => {
    if (busy) return
    if (isLocalOffline) {
      setItems((prev) => {
        let pulled = 0
        return prev.map((q) => {
          if (q.status === QueueStatus.Progressing) {
            return { ...q, status: QueueStatus.Finish }
          }
          if (pulled < teamSize && q.status === QueueStatus.Waiting) {
            pulled += 1
            return { ...q, status: QueueStatus.Progressing }
          }
          return q
        })
      })
      return
    }
    setBusy(true)
    try {
      await apiPost('/api/queue/finish-and-next-batch', undefined, { count: teamSize })
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切换下一批失败')
    } finally {
      setBusy(false)
    }
  }

  const handleNextBatch = async () => {
    if (busy) return
    if (isLocalOffline) {
      setItems((prev) => {
        let pulled = 0
        return prev.map((q) => {
          if (pulled < remainingSlots && q.status === QueueStatus.Waiting) {
            pulled += 1
            return { ...q, status: QueueStatus.Progressing }
          }
          return q
        })
      })
      return
    }
    setBusy(true)
    try {
      await apiPost('/api/queue/next-batch', undefined, { count: remainingSlots || teamSize })
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '补位失败')
    } finally {
      setBusy(false)
    }
  }

  const handleStatus = async (item: ResponseQueueModel, status: QueueStatus) => {
    if (isLocalOffline) {
      setItems((prev) => prev.map((q) => (q.id === item.id ? { ...q, status } : q)))
      return
    }
    try {
      await apiPost('/api/queue/set-status', undefined, { id: item.id, status })
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新状态失败')
    }
  }

  const handleReplaceMember = async (item: ResponseQueueModel, action: 'defer' | 'cancel') => {
    if (isLocalOffline) {
      setItems((prev) => {
        let replaced = false
        return prev.map((q) => {
          if (q.id === item.id) {
            return {
              ...q,
              status: action === 'defer' ? QueueStatus.Waiting : QueueStatus.Cancel,
            }
          }
          if (!replaced && q.status === QueueStatus.Waiting) {
            replaced = true
            return { ...q, status: QueueStatus.Progressing }
          }
          return q
        })
      })
      return
    }
    try {
      await apiPost('/api/queue/replace-member', {
        id: item.id,
        action,
        autoFill: true,
      })
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '顺延/补位失败')
    }
  }

  const handlePin = async (item: ResponseQueueModel) => {
    if (isLocalOffline) {
      setItems((prev) => [
        ...prev.filter((q) => q.status === QueueStatus.Progressing),
        { ...item, isPinned: true, priorityLevel: 1 },
        ...prev.filter((q) => q.status === QueueStatus.Waiting && q.id !== item.id),
      ])
      return
    }
    try {
      await apiPost('/api/queue/pin', { id: item.id, isPinned: !item.isPinned })
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '置顶失败')
    }
  }

  const copyParty = async () => {
    if (progressing.length === 0) return
    const text = progressing
      .map((q, idx) => `${idx + 1}. ${q.user?.name ?? '未知'}${q.content ? ` (${q.content})` : ''}`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`已复制本局 ${progressing.length} 人名单`)
    } catch {
      toast.error('复制失败')
    }
  }

  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5 text-xs">
      <div className="flex-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <Badge
            variant="secondary"
            className="tabular-nums"
          >
            {waiting.length} 等待
          </Badge>
          {isTeamMode && (
            <Badge
              variant="outline"
              className="tabular-nums"
            >
              {teamSize} 人车
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!isLocalOffline && (
            <SimpleTooltip content="刷新排队队列">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void refresh()}
                aria-label="刷新排队"
              >
                <RefreshCw className={cn(loading && 'animate-spin')} />
              </Button>
            </SimpleTooltip>
          )}
          <SimpleTooltip content="打开排队管理页">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() =>
                onNavigateManage
                  ? onNavigateManage('/manage/queue')
                  : window.open('/manage/queue', '_blank', 'noopener,noreferrer')
              }
              aria-label="打开排队管理"
            >
              <ExternalLink />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <section className="space-y-2 rounded-md border border-border bg-card p-2.5">
        <div className="flex-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
            <Users className="size-3.5 text-emerald-500" />
            {isTeamMode ? `本局车队 (${progressing.length}/${teamSize})` : '正在互动'}
          </span>
          {progressing.length > 0 && (
            <SimpleTooltip content="复制本局成员名单">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => void copyParty()}
                aria-label="复制名单"
              >
                <Copy />
              </Button>
            </SimpleTooltip>
          )}
        </div>

        {progressing.length > 0 ? (
          <>
            <div className="space-y-1.5">
              {progressing.map((member) => (
                <div
                  key={member.id}
                  className="flex-between gap-2 rounded border border-emerald-500/30 bg-emerald-500/8 px-2 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-foreground">
                      {member.user?.name || '未知用户'}
                    </div>
                    {member.content && (
                      <div className="truncate text-[11px] text-muted-foreground">
                        {member.content}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <SimpleTooltip content="暂离顺延并补位">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleReplaceMember(member, 'defer')}
                        aria-label="暂离顺延"
                      >
                        <Clock className="text-amber-500" />
                      </Button>
                    </SimpleTooltip>
                    <SimpleTooltip content="取消并补位">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleReplaceMember(member, 'cancel')}
                        aria-label="取消并补位"
                      >
                        <UserMinus className="text-destructive" />
                      </Button>
                    </SimpleTooltip>
                    <SimpleTooltip content="退回等待">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleStatus(member, QueueStatus.Waiting)}
                        aria-label="退回等待"
                      >
                        <RotateCcw />
                      </Button>
                    </SimpleTooltip>
                    <SimpleTooltip content="标记完成">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => void handleStatus(member, QueueStatus.Finish)}
                        aria-label="标记完成"
                      >
                        <Check className="text-emerald-500" />
                      </Button>
                    </SimpleTooltip>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="brand"
                size="xs"
                className="flex-1"
                disabled={busy}
                onClick={() => void handleFinishAndNextBatch()}
              >
                <ArrowRight />
                {waiting.length > 0
                  ? isTeamMode
                    ? '结束并拉下一队'
                    : '完成并切下一位'
                  : '标记完成'}
              </Button>
              {remainingSlots > 0 && waiting.length > 0 && (
                <Button
                  variant="outline"
                  size="xs"
                  disabled={busy}
                  onClick={() => void handleNextBatch()}
                >
                  补位 +{Math.min(remainingSlots, waiting.length)}
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="flex-between gap-2 text-muted-foreground">
            <span>当前空闲</span>
            {waiting.length > 0 && (
              <Button
                variant="secondary"
                size="xs"
                disabled={busy}
                onClick={() => void handleNextBatch()}
              >
                <Play />
                {isTeamMode ? `拉下一队 (${Math.min(teamSize, waiting.length)}人)` : '开始队首'}
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="flex items-center gap-1.5">
        <Input
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleQuickAdd()
          }}
          placeholder="观众昵称..."
          className="flex-1"
        />
        <Input
          value={quickNote}
          onChange={(e) => setQuickNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleQuickAdd()
          }}
          placeholder="备注/ID"
          className="w-24 shrink-0"
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!quickName.trim() || busy}
          onClick={() => void handleQuickAdd()}
        >
          <Plus />
          加入
        </Button>
      </div>

      <div className="space-y-1.5">
        {waiting.length === 0 ? (
          <Empty
            icon={<Users className="size-5" />}
            title="等待队列为空"
          />
        ) : (
          waiting.map((member, idx) => (
            <div
              key={member.id}
              className="flex items-center gap-2 rounded-md border border-border/70 bg-card/60 px-2.5 py-1.5"
            >
              <span className="w-4 shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-foreground">
                    {member.user?.name || '未知用户'}
                  </span>
                  {(member.priorityLevel ?? 0) > 0 && (
                    <Badge
                      variant="warning"
                      size="xs"
                    >
                      插队
                    </Badge>
                  )}
                </div>
                {member.content && (
                  <div className="truncate text-[11px] text-muted-foreground">{member.content}</div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <SimpleTooltip content={remainingSlots <= 0 ? '当前已满员' : '拉入本局'}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    disabled={remainingSlots <= 0}
                    onClick={() => void handleStatus(member, QueueStatus.Progressing)}
                    aria-label="拉入本局"
                  >
                    <Play className="text-primary" />
                  </Button>
                </SimpleTooltip>
                {idx > 0 && (
                  <SimpleTooltip content="置顶至队首">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void handlePin(member)}
                      aria-label="置顶"
                    >
                      <ArrowUpToLine />
                    </Button>
                  </SimpleTooltip>
                )}
                <SimpleTooltip content="移出队列">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => void handleStatus(member, QueueStatus.Cancel)}
                    aria-label="移出队列"
                  >
                    <X className="text-destructive" />
                  </Button>
                </SimpleTooltip>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
