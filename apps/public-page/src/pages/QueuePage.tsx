import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QueueFrom, QueueStatus } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Checkbox,
  CopyButton,
  Empty,
  Input,
  Label,
  Spin,
  StatMetric,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import { ArrowUp, Clock, RefreshCw, Undo2, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'

import { cancelQueueFromWeb, joinQueueFromWeb, priorityQueueFromWeb } from '../api/public-mutations'
import { fetchPublicQueueState, fetchViewerPoints } from '../api/public-queries'
import type { PublicQueueEntry, PublicQueueState } from '../api/types'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'
import { QueueEntries } from './queue/QueueEntries'

const LAST_NOTE_KEY = 'vtsuru:queue:lastNote'

function QueuePage() {
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback } = usePublicPage()
  const { viewer, isAuthed, openAuthDialog } = useViewerAuth()

  const [note, setNote] = useState(() => {
    if (typeof window === 'undefined') return ''
    return window.localStorage.getItem(LAST_NOTE_KEY) ?? ''
  })
  const [prioritySelected, setUsePriority] = useState(false)

  const queueKey = ['public-page', 'queue-state', userInfo.id, isDemoFallback] as const
  const query = useQuery({
    queryKey: queueKey,
    queryFn: ({ signal }) => fetchPublicQueueState(userInfo.id, isDemoFallback, signal),
    refetchInterval: isDemoFallback ? false : 15_000,
  })
  const pointsKey = [
    'public-page',
    'viewer-points',
    userInfo.id,
    viewer?.id,
    isDemoFallback,
  ] as const
  const pointsQuery = useQuery({
    queryKey: pointsKey,
    queryFn: ({ signal }) => fetchViewerPoints(userInfo.id, isDemoFallback, signal),
    enabled: isAuthed && userInfo.id > 0,
  })

  const state = query.data
  const items = state?.items ?? []
  const teamSize = Math.max(1, Math.min(20, Math.round(state?.teamSize ?? 1)))
  const isTeamMode = teamSize > 1
  const progressingItems = items.filter((item) => item.status === QueueStatus.Progressing)
  const waitingItems = items.filter((item) => item.status === QueueStatus.Waiting)

  function isMyEntry(entry: PublicQueueEntry): boolean {
    return Boolean(
      isAuthed &&
      viewer &&
      ((entry.uid && entry.uid === viewer.userId) || (entry.oid && entry.oid === viewer.openId)),
    )
  }

  const myWaitingEntries = waitingItems
    .map((item, idx) => ({
      item,
      position: idx + 1,
      carNumber: Math.floor(idx / teamSize) + 1,
    }))
    .filter((row) => isMyEntry(row.item))

  const hasJoined = isAuthed && items.some(isMyEntry)
  const baseCost = state?.enablePointJoin ? Math.max(0, state.pointJoinCost ?? 0) : 0
  const priorityCost = state?.allowPointPriority ? Math.max(0, state.pointPriorityCost ?? 0) : 0
  const usePriority = Boolean(state?.allowPointPriority && prioritySelected)
  const totalJoinCost = baseCost + (usePriority ? priorityCost : 0)

  function refreshQueue() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: queueKey }),
      queryClient.invalidateQueries({ queryKey: pointsKey }),
    ])
  }

  const joinMutation = useMutation({
    mutationFn: () =>
      joinQueueFromWeb({
        targetId: userInfo.id,
        usePriority,
        content: note,
        isDemo: isDemoFallback,
      }),
    onSuccess: async () => {
      if (note.trim() && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LAST_NOTE_KEY, note.trim())
        } catch {
          // ignore
        }
      }
      if (isDemoFallback) {
        const nextEntry: PublicQueueEntry = {
          id: `q-demo-${Date.now()}`,
          name: viewer?.name ?? '星尘观测员',
          uid: viewer?.userId,
          oid: viewer?.openId,
          status: QueueStatus.Waiting,
          from: QueueFrom.Web,
          joinAt: Date.now(),
          note: note.trim() || undefined,
          priorityLevel: usePriority ? 1 : 0,
          pointCost: totalJoinCost,
        }
        queryClient.setQueryData<PublicQueueState>(queueKey, (prev) => {
          if (!prev) return prev
          const progressing = prev.items.filter((i) => i.status === QueueStatus.Progressing)
          const waiting = prev.items.filter((i) => i.status === QueueStatus.Waiting)
          return {
            ...prev,
            items: usePriority
              ? [...progressing, nextEntry, ...waiting]
              : [...progressing, ...waiting, nextEntry],
          }
        })
      } else {
        await refreshQueue()
      }
      setUsePriority(false)
      toast.success(usePriority ? '已加入排队并使用积分插队' : '加入排队成功')
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '排队失败')
    },
  })

  const priorityMutation = useMutation({
    mutationFn: (entryId: number | string) =>
      priorityQueueFromWeb({ targetId: userInfo.id, entryId, isDemo: isDemoFallback }),
    onSuccess: async (_res, entryId) => {
      if (isDemoFallback) {
        queryClient.setQueryData<PublicQueueState>(queueKey, (prev) => {
          if (!prev) return prev
          const target = prev.items.find((i) => i.id === entryId)
          if (!target) return prev
          const updated = { ...target, priorityLevel: 1 }
          const progressing = prev.items.filter(
            (i) => i.status === QueueStatus.Progressing && i.id !== entryId,
          )
          const rest = prev.items.filter(
            (i) => i.status === QueueStatus.Waiting && i.id !== entryId,
          )
          return { ...prev, items: [...progressing, updated, ...rest] }
        })
      } else {
        await refreshQueue()
      }
      toast.success('积分插队成功，已提升顺位')
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '插队失败')
    },
  })

  const cancelMutation = useMutation({
    mutationFn: (entryId: number | string) =>
      cancelQueueFromWeb({ targetId: userInfo.id, entryId, isDemo: isDemoFallback }),
    onSuccess: async (res, entryId) => {
      if (isDemoFallback) {
        queryClient.setQueryData<PublicQueueState>(queueKey, (prev) =>
          prev ? { ...prev, items: prev.items.filter((i) => i.id !== entryId) } : prev,
        )
      } else {
        await refreshQueue()
      }
      toast.success(
        res.pointRefunded && res.refundedAmount > 0
          ? `已撤回排队并退还 ${res.refundedAmount} 积分`
          : '已撤回排队',
      )
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '撤回排队失败')
    },
  })

  const isUpdating =
    joinMutation.isPending || priorityMutation.isPending || cancelMutation.isPending
  const leaveKeyword = state?.leaveKeyword?.trim()
  const ruleBadges: string[] = []
  if (leaveKeyword) ruleBadges.push(`弹幕「${leaveKeyword}」可自助退队`)
  if (isTeamMode) ruleBadges.push(`每车 ${teamSize} 人`)
  if (state?.needJianzhang) ruleBadges.push('舰长')
  if (state?.needTidu) ruleBadges.push('提督')
  if (state?.needZongdu) ruleBadges.push('总督')
  if ((state?.fanMedalMinLevel ?? 0) > 0) ruleBadges.push(`粉丝牌 ≥ ${state?.fanMedalMinLevel} 级`)
  if (baseCost > 0) ruleBadges.push(`入队 ${baseCost} 积分`)
  if (state?.allowPointPriority && priorityCost > 0) ruleBadges.push(`插队 ${priorityCost} 积分`)

  if (query.isError && !state) {
    return (
      <Alert>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          无法获取排队信息
          <Button
            variant="outline"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            重试
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Users className="size-5 text-primary" />
            <span>{state?.title || '实时排队'}</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            {state?.description || '查看直播间的排队顺序与当前车队。'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="xs"
            disabled={query.isFetching || isUpdating}
            onClick={() => void refreshQueue()}
          >
            <RefreshCw className="size-3.5" />
            <span>刷新</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <StatMetric
          label="等待队列"
          value={`${waitingItems.length} 人`}
          hint={state?.maxSize ? `上限 ${state.maxSize} 人` : undefined}
          icon={<Users className="size-3.5" />}
        />
        <StatMetric
          label="排队口令"
          value={state?.keyword || '—'}
          icon={<Clock className="size-3.5" />}
        />
      </div>

      {ruleBadges.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground">当前规则：</span>
          {ruleBadges.map((rule) => (
            <Badge
              key={rule}
              variant="outline"
            >
              {rule}
            </Badge>
          ))}
        </div>
      )}

      {/* 网页自助排队表单 */}
      {state?.allowFromWeb ? (
        <SurfaceCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-foreground">网页自助排队</span>
              {isAuthed && viewer ? (
                <span className="text-muted-foreground">
                  已认证：<strong className="text-foreground">{viewer.name}</strong>
                  {typeof pointsQuery.data === 'number' && (
                    <>
                      {' '}
                      · 我的积分：
                      <strong className="font-mono text-foreground tabular-nums">
                        {pointsQuery.data}
                      </strong>
                    </>
                  )}
                </span>
              ) : (
                <Button
                  variant="link"
                  size="xs"
                  onClick={openAuthDialog}
                  className="px-0"
                >
                  绑定 B站账号以加入排队
                </Button>
              )}
            </div>
            {hasJoined && <Badge variant="default">你已在当前队列中</Badge>}
          </div>

          {!hasJoined && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-48 flex-1">
                  <Input
                    value={note}
                    aria-label="排队备注"
                    maxLength={100}
                    disabled={!isAuthed || isUpdating}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="可选：填写游戏 ID / 大区 / 位置备注（自动记住）"
                  />
                </div>
                <Button
                  disabled={!isAuthed || isUpdating}
                  onClick={() => joinMutation.mutate()}
                >
                  <UserPlus className="size-3.5" />
                  <span>
                    {joinMutation.isPending
                      ? '加入中...'
                      : totalJoinCost > 0
                        ? `消耗 ${totalJoinCost} 积分加入`
                        : '加入排队'}
                  </span>
                </Button>
              </div>
              {state.allowPointPriority && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="queue-priority-check"
                    checked={usePriority}
                    disabled={!isAuthed || isUpdating}
                    onCheckedChange={(v) => setUsePriority(Boolean(v))}
                  />
                  <Label
                    htmlFor="queue-priority-check"
                    className="cursor-pointer text-xs font-normal text-muted-foreground"
                  >
                    同时使用积分插队（+{priorityCost} 积分，排在普通队伍前）
                  </Label>
                </div>
              )}
            </div>
          )}
        </SurfaceCard>
      ) : state?.keyword ? (
        <SurfaceCard className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-foreground">
            发送弹幕口令{' '}
            <Badge
              variant="secondary"
              className="mx-1 font-mono"
            >
              {state.keyword}
            </Badge>{' '}
            加入排队。
          </div>
          <CopyButton
            text={state.keyword}
            size="xs"
            label="复制口令"
            copiedLabel="已复制"
            toastMessage={`已复制排队口令：${state.keyword}`}
          />
        </SurfaceCard>
      ) : null}

      {myWaitingEntries.length > 0 && (
        <div className="space-y-2">
          {myWaitingEntries.map((entry) => (
            <div
              key={entry.item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-primary/35 bg-primary/8 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">
                  当前排在第 <strong className="font-mono text-primary">{entry.position}</strong> 位
                </span>
                {isTeamMode && <Badge variant="secondary">第 {entry.carNumber} 车</Badge>}
                {entry.item.note && (
                  <span className="min-w-0 wrap-anywhere text-muted-foreground">
                    （{entry.item.note}）
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {state?.allowPointPriority && (entry.item.priorityLevel ?? 0) <= 0 && (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={isUpdating}
                    onClick={() => priorityMutation.mutate(entry.item.id)}
                  >
                    <ArrowUp className="size-3" />
                    <span>积分插队 ({priorityCost})</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="xs"
                  disabled={isUpdating}
                  onClick={() => cancelMutation.mutate(entry.item.id)}
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                >
                  <Undo2 className="size-3" />
                  <span>撤回排队</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {query.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载实时队列..." />
        </div>
      ) : items.length === 0 ? (
        <Empty
          icon={<Users className="size-5" />}
          title="当前没有排队记录"
        />
      ) : (
        <QueueEntries
          progressing={progressingItems}
          waiting={waitingItems}
          teamSize={teamSize}
        />
      )}
    </div>
  )
}

export default QueuePage
