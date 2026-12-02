import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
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
import { ArrowUp, Clock, Radio, RefreshCw, Undo2, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'

import { cancelQueueFromWeb, joinQueueFromWeb, priorityQueueFromWeb } from '../api/public-mutations'
import { fetchPublicQueueState, fetchViewerPoints } from '../api/public-queries'
import type { PublicQueueEntry, PublicQueueState } from '../api/types'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'

const LAST_NOTE_KEY = 'vtsuru:queue:lastNote'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function formatFromLabel(from?: number): string {
  if (from === 2) return '网页排队'
  if (from === 1) return '礼物'
  if (from === 3) return 'SC'
  if (from === 4) return '主播添加'
  return '弹幕'
}

function QueuePage() {
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback } = usePublicPage()
  const { viewer, isAuthed, openAuthDialog } = useViewerAuth()

  const [note, setNote] = useState(() => {
    if (typeof window === 'undefined') return ''
    return window.localStorage.getItem(LAST_NOTE_KEY) ?? ''
  })
  const [usePriority, setUsePriority] = useState(false)

  const queueKey = ['public-page', 'queue-state', userInfo.id, isDemoFallback] as const
  const query = useQuery({
    queryKey: queueKey,
    queryFn: ({ signal }) => fetchPublicQueueState(userInfo.id, isDemoFallback, signal),
    refetchInterval: isDemoFallback ? false : 15_000,
  })
  const pointsQuery = useQuery({
    queryKey: ['public-page', 'viewer-points', userInfo.id, isAuthed, isDemoFallback],
    queryFn: ({ signal }) => fetchViewerPoints(userInfo.id, isDemoFallback, signal),
    enabled: isAuthed && userInfo.id > 0,
  })

  const state = query.data
  const items = state?.items ?? []
  const teamSize = Math.max(1, Math.min(20, Math.round(state?.teamSize ?? 1)))
  const isTeamMode = teamSize > 1
  const progressingItems = items.filter((item) => item.status === 1)
  const waitingItems = items.filter((item) => item.status !== 1)

  const isMyEntry = (entry: PublicQueueEntry): boolean => {
    if (!isAuthed || !viewer) return false
    if (entry.uid && entry.uid === viewer.userId) return true
    if (entry.oid && viewer.openId && entry.oid === viewer.openId) return true
    return entry.name === viewer.name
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
  const totalJoinCost = baseCost + (usePriority ? priorityCost : 0)

  const joinMutation = useMutation({
    mutationFn: () =>
      joinQueueFromWeb({
        targetId: userInfo.id,
        usePriority,
        content: note,
        isDemo: isDemoFallback,
      }),
    onSuccess: () => {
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
          status: 0,
          from: 2,
          joinAt: Date.now(),
          note: note.trim() || undefined,
          priorityLevel: usePriority ? 1 : 0,
          pointCost: totalJoinCost,
        }
        queryClient.setQueryData<PublicQueueState>(queueKey, (prev) => {
          if (!prev) return prev
          const progressing = prev.items.filter((i) => i.status === 1)
          const waiting = prev.items.filter((i) => i.status !== 1)
          return {
            ...prev,
            items: usePriority
              ? [...progressing, nextEntry, ...waiting]
              : [...progressing, ...waiting, nextEntry],
          }
        })
      } else {
        void queryClient.invalidateQueries({ queryKey: queueKey })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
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
    onSuccess: (_res, entryId) => {
      if (isDemoFallback) {
        queryClient.setQueryData<PublicQueueState>(queueKey, (prev) => {
          if (!prev) return prev
          const target = prev.items.find((i) => i.id === entryId)
          if (!target) return prev
          const updated = { ...target, priorityLevel: 1 }
          const progressing = prev.items.filter((i) => i.status === 1 && i.id !== entryId)
          const rest = prev.items.filter((i) => i.status !== 1 && i.id !== entryId)
          return { ...prev, items: [...progressing, updated, ...rest] }
        })
      } else {
        void queryClient.invalidateQueries({ queryKey: queueKey })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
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
    onSuccess: (res, entryId) => {
      if (isDemoFallback) {
        queryClient.setQueryData<PublicQueueState>(queueKey, (prev) =>
          prev ? { ...prev, items: prev.items.filter((i) => i.id !== entryId) } : prev,
        )
      } else {
        void queryClient.invalidateQueries({ queryKey: queueKey })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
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

  const ruleBadges: string[] = []
  if (isTeamMode) ruleBadges.push(`每车 ${teamSize} 人`)
  if (state?.needJianzhang) ruleBadges.push('舰长')
  if (state?.needTidu) ruleBadges.push('提督')
  if (state?.needZongdu) ruleBadges.push('总督')
  if ((state?.fanMedalMinLevel ?? 0) > 0) ruleBadges.push(`粉丝牌 ≥ ${state?.fanMedalMinLevel} 级`)
  if (baseCost > 0) ruleBadges.push(`入队 ${baseCost} 积分`)
  if (state?.allowPointPriority && priorityCost > 0) ruleBadges.push(`插队 ${priorityCost} 积分`)

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Users className="size-5 text-primary" />
            <span>{state?.title || '实时排队'}</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            {state?.description || '实时查看当前直播间排队顺序与状态，支持网页自助入队与撤回。'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={state?.isOpen ? 'default' : 'secondary'}
            className="gap-1"
          >
            <Radio className="size-3" />
            <span>{state?.isOpen ? '排队开放中' : '暂未开放'}</span>
          </Badge>
          <Button
            variant="outline"
            size="xs"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="size-3.5" />
            <span>刷新</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <StatMetric
          label="排队状态"
          value={state?.isOpen ? '开放加入' : '已暂停'}
          icon={<Radio className="size-3.5" />}
        />
        <StatMetric
          label="等待队列"
          value={`${waitingItems.length} 人`}
          hint={state?.maxSize ? `上限 ${state.maxSize} 人` : undefined}
          icon={<Users className="size-3.5" />}
        />
        <StatMetric
          label="排队口令"
          value={state?.keyword || '排队'}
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
                    maxLength={100}
                    disabled={!isAuthed}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="可选：填写游戏 ID / 大区 / 位置备注（自动记住）"
                  />
                </div>
                <Button
                  disabled={!isAuthed || joinMutation.isPending}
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
                    disabled={!isAuthed}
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
                  <span className="text-muted-foreground">（{entry.item.note}）</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {state.allowPointPriority && (entry.item.priorityLevel ?? 0) <= 0 && (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={priorityMutation.isPending}
                    onClick={() => priorityMutation.mutate(entry.item.id)}
                  >
                    <ArrowUp className="size-3" />
                    <span>积分插队 ({priorityCost})</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="xs"
                  disabled={cancelMutation.isPending}
                  onClick={() => cancelMutation.mutate(entry.item.id)}
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                >
                  <Undo2 className="size-3" />
                  <span>撤回排队</span>
                </Button>
              </div>
            </div>
          ))}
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
      ) : (
        <Alert>
          <AlertDescription>主播暂未开启网页自助排队。</AlertDescription>
        </Alert>
      )}

      {query.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载实时队列..." />
        </div>
      ) : items.length === 0 ? (
        <Empty
          icon={<Users className="size-5" />}
          title={state?.isOpen ? '当前队列空闲' : '排队暂未开启'}
          description={
            state?.isOpen ? '成为第一位加入当前排队的观众。' : '请等待主播开启下一场排队。'
          }
        />
      ) : (
        <div className="space-y-4">
          {progressingItems.length > 0 && (
            <SurfaceCard className="space-y-2.5 border-primary/40 bg-primary/6">
              <div className="flex-between gap-2 text-xs font-semibold text-primary">
                <span>
                  {isTeamMode ? `本局车队 (${progressingItems.length}/${teamSize})` : '正在进行中'}
                </span>
                {progressingItems[0]?.batchNo && (
                  <Badge variant="default">第 {progressingItems[0].batchNo} 车</Badge>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {progressingItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius)] border border-primary/30 bg-card px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge variant="default">进行中</Badge>
                      <span className="truncate text-xs font-semibold text-foreground">
                        {item.name}
                      </span>
                      {item.note && (
                        <span className="truncate text-[11px] text-muted-foreground">
                          {item.note}
                        </span>
                      )}
                    </div>
                    <Badge variant="outline">{formatFromLabel(item.from)}</Badge>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}

          <div className="flex flex-col gap-2">
            {waitingItems.map((item, idx) => (
              <SurfaceCard
                key={item.id}
                padding="sm"
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Badge
                    variant="secondary"
                    className="tabular-nums"
                  >
                    #{idx + 1}
                  </Badge>
                  {isTeamMode && (
                    <Badge
                      variant="outline"
                      className="hidden sm:inline-flex"
                    >
                      第 {Math.floor(idx / teamSize) + 1} 车
                    </Badge>
                  )}
                  <Avatar className="size-7 shrink-0 border border-border">
                    {item.avatar && (
                      <AvatarImage
                        src={item.avatar}
                        alt={item.name}
                      />
                    )}
                    <AvatarFallback>{item.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {item.name}
                      </span>
                      {(item.priorityLevel ?? 0) > 0 && <Badge variant="default">插队</Badge>}
                    </div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      加入时间 {formatTime(item.joinAt)}
                      {item.note ? ` · ${item.note}` : ''}
                    </div>
                  </div>
                </div>
                <Badge variant="outline">{formatFromLabel(item.from)}</Badge>
              </SurfaceCard>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default QueuePage
