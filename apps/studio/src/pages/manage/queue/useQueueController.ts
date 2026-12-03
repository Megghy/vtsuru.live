import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getDefaultApiClient, useRealtimeTopic, type APIRoot } from '@vtsuru/api'
import type {
  BatchQueueStatusModel,
  EventModel,
  GetApiQueueGetActiveParams,
  PostApiAccountBlackListAddBiliParams,
  PostApiQueueAddParams,
  PostApiQueueDeactivateParams,
  PostApiQueueFinishAndNextBatchParams,
  PostApiQueueNextBatchParams,
  PostApiQueueSetStatusParams,
  ReplaceQueueMemberModel,
  ToggleQueuePinModel,
  UpdateQueueItemModel,
} from '@vtsuru/api/generated'
import {
  GuardLevel,
  QueueFrom,
  QueueStatus,
  type QueueBatchActionResult,
  type ReplaceQueueMemberResult,
  type ResponseQueueModel,
  type ResponseQueueStatsModel,
  type SettingQueue,
} from '@vtsuru/api/generated'
import { toast } from '@vtsuru/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import {
  toBackendEventModel,
  type StudioDanmakuBridgeState,
} from '../../../realtime/useStudioDanmakuBridge'
import {
  createDemoQueueItems,
  createDemoQueueStats,
  normalizeTimestampMs,
  SAMPLE_MOCK_NAMES,
  SAMPLE_MOCK_NOTES,
  shouldForwardQueueDanmakuEvent,
  sortQueueItems,
} from './types'

function resetOrderItem(q: ResponseQueueModel): ResponseQueueModel {
  return q.status <= QueueStatus.Progressing ? { ...q, sortOrder: null } : q
}

function toOuid(uid?: number | null, oid?: string | null): string {
  if (oid && oid.trim()) return oid.trim()
  if (uid && uid > 0) return String(uid)
  return ''
}

export function useQueueController({
  accountId,
  isDemoMode,
  isStreaming,
  enabled,
  settings,
  effectiveReverse,
  activeTab,
  warnAutoClose,
  danmakuBridge,
}: {
  accountId: number
  isDemoMode: boolean
  isStreaming?: boolean
  enabled: boolean
  settings: SettingQueue
  effectiveReverse: boolean
  activeTab: string
  warnAutoClose: boolean
  danmakuBridge: StudioDanmakuBridgeState
}) {
  const queryClient = useQueryClient()
  const [demoItems, setDemoItems] = useState<ResponseQueueModel[]>(createDemoQueueItems)
  const [isBatchLoading, setIsBatchLoading] = useState(false)
  const [operatingIds, setOperatingIds] = useState<number[]>([])
  const isBatchLoadingRef = useRef(false)
  const operatingIdsRef = useRef<number[]>([])

  const markOperating = useCallback((id: number, active: boolean) => {
    setOperatingIds((prev) => {
      const next = active
        ? prev.includes(id)
          ? prev
          : [...prev, id]
        : prev.filter((x) => x !== id)
      operatingIdsRef.current = next
      return next
    })
  }, [])

  const allQueueQuery = useQuery({
    queryKey: ['queue', 'all', accountId],
    queryFn: async () => {
      const list = await studioGet<ResponseQueueModel[]>('/api/queue/get-all')
      return Array.isArray(list) ? list : []
    },
    enabled: !isDemoMode && accountId > 0,
    staleTime: 15_000,
  })

  const statsQuery = useQuery({
    queryKey: ['queue', 'stats', accountId],
    queryFn: () => studioGet<ResponseQueueStatsModel>('/api/queue/stats'),
    enabled: !isDemoMode && accountId > 0 && activeTab === 'history',
    staleTime: 30_000,
  })

  const rawItems = useMemo(
    () => (isDemoMode ? demoItems : (allQueueQuery.data ?? [])),
    [allQueueQuery.data, demoItems, isDemoMode],
  )

  const setItems = useCallback(
    (updater: (prev: ResponseQueueModel[]) => ResponseQueueModel[]) => {
      if (isDemoMode) {
        setDemoItems(updater)
        return
      }
      queryClient.setQueryData<ResponseQueueModel[]>(['queue', 'all', accountId], (prev) =>
        updater(prev ?? []),
      )
    },
    [accountId, isDemoMode, queryClient],
  )

  const teamSize = Math.max(1, Math.min(20, Math.round(Number(settings.teamSize ?? 1) || 1)))

  const unfilteredQueue = useMemo(() => {
    const active = rawItems.filter((q) => q.status < QueueStatus.Finish)
    return sortQueueItems(active, settings.sortType, effectiveReverse)
  }, [effectiveReverse, rawItems, settings.sortType])

  const historyItems = useMemo(
    () =>
      rawItems
        .filter((q) => q.status === QueueStatus.Finish || q.status === QueueStatus.Cancel)
        .toSorted(
          (a, b) =>
            (normalizeTimestampMs(b.finishAt) || normalizeTimestampMs(b.createAt)) -
            (normalizeTimestampMs(a.finishAt) || normalizeTimestampMs(a.createAt)),
        ),
    [rawItems],
  )

  const stats = useMemo(
    () => (isDemoMode ? createDemoQueueStats(rawItems) : (statsQuery.data ?? null)),
    [isDemoMode, rawItems, statsQuery.data],
  )

  const syncActiveQueue = useCallback(async () => {
    if (isDemoMode || accountId <= 0 || isBatchLoadingRef.current) return
    try {
      const activeList = await studioGet<ResponseQueueModel[]>('/api/queue/get-active', {
        params: { id: accountId } satisfies GetApiQueueGetActiveParams,
      })
      const list = Array.isArray(activeList) ? activeList : []
      const activeMap = new Map(list.map((item) => [item.id, item]))
      const opSet = new Set(operatingIdsRef.current)

      let needsFullRefresh = false
      setItems((prev) => {
        needsFullRefresh = prev.some(
          (q) => q.status <= QueueStatus.Progressing && !opSet.has(q.id) && !activeMap.has(q.id),
        )
        const updated = prev.map((existing) =>
          opSet.has(existing.id) ? existing : (activeMap.get(existing.id) ?? existing),
        )
        const existingSet = new Set(prev.map((q) => q.id))
        const added = list.filter((item) => !existingSet.has(item.id))
        return [...added, ...updated]
      })

      if (needsFullRefresh) {
        void queryClient.invalidateQueries({ queryKey: ['queue', 'all', accountId] })
      }
    } catch {
      // ignore transient polling error
    }
  }, [accountId, isDemoMode, queryClient, setItems])

  useEffect(() => {
    if (isDemoMode || accountId <= 0) return
    const timer = window.setInterval(() => {
      void syncActiveQueue()
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [accountId, isDemoMode, syncActiveQueue])

  useRealtimeTopic(
    !isDemoMode && accountId > 0 ? `obs:display:queue:${accountId}` : null,
    'Changed',
    () => {
      void syncActiveQueue()
    },
    { enabled: !isDemoMode && accountId > 0 },
  )

  useEffect(() => {
    return danmakuBridge.onEvent((event) => {
      if (isDemoMode || !enabled || danmakuBridge.isServerFetcherOnline) return
      if (event.kind !== 'danmaku' && event.kind !== 'gift' && event.kind !== 'sc') return
      if (!shouldForwardQueueDanmakuEvent(event, settings, isStreaming)) return

      const payload = toBackendEventModel(event)
      void (async () => {
        try {
          const res = await getDefaultApiClient().request<APIRoot<ResponseQueueModel | null>>(
            '/api/queue/try-add',
            { method: 'POST', body: payload satisfies EventModel },
          )
          if (res.code === 200) {
            if (res.message === 'EventFetcher') return
            if (!res.data) {
              if (res.message && res.message !== 'OK') toast.info(`[${event.uname}] ${res.message}`)
              void syncActiveQueue()
              return
            }
            const item = res.data
            setItems((prev) => {
              const idx = prev.findIndex((q) => q.id === item.id)
              if (idx >= 0) {
                const next = [...prev]
                next[idx] = item
                return next
              }
              return [item, ...prev]
            })
            toast.success(`[${event.uname}] 添加至队列`)
          } else {
            toast.warning(`${event.uname} 排队失败：${res.message}`, {
              duration: warnAutoClose ? 3000 : 6000,
            })
          }
        } catch (err) {
          toast.error(
            `[${event.uname}] 添加队列时出错: ${err instanceof Error ? err.message : String(err)}`,
          )
        }
      })()
    })
  }, [
    danmakuBridge,
    enabled,
    isDemoMode,
    isStreaming,
    setItems,
    settings,
    syncActiveQueue,
    warnAutoClose,
  ])

  const handleAddManual = async (name: string, content: string): Promise<boolean> => {
    if (isDemoMode) {
      const entry: ResponseQueueModel = {
        id: Date.now(),
        status: QueueStatus.Waiting,
        from: QueueFrom.Manual,
        pointRefunded: false,
        priorityLevel: 0,
        isPinned: false,
        content: content || null,
        createAt: Date.now(),
        requestBy: 'manual',
        user: {
          name,
          guard_level: GuardLevel.None,
          fans_medal_level: 0,
          fans_medal_name: '',
          fans_medal_wearing_status: false,
          face: '',
        },
      }
      setItems((prev) => [entry, ...prev])
      toast.success(`已手动添加用户至队列: ${name}`)
      return true
    }
    try {
      const added = await studioPost<ResponseQueueModel>('/api/queue/add', undefined, {
        params: { name, ...(content ? { content } : {}) } satisfies PostApiQueueAddParams,
      })
      setItems((prev) => [added, ...prev])
      toast.success(`已手动添加用户至队列: ${added.user?.name || name}`)
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '手动添加失败')
      return false
    }
  }

  const handleInjectMock = async () => {
    const mockName = `${SAMPLE_MOCK_NAMES[Math.floor(Math.random() * SAMPLE_MOCK_NAMES.length)]} #${Math.floor(Math.random() * 100)}`
    const mockNote = SAMPLE_MOCK_NOTES[Math.floor(Math.random() * SAMPLE_MOCK_NOTES.length)] ?? ''
    await handleAddManual(mockName, mockNote)
  }

  const handleUpdateStatus = async (
    item: ResponseQueueModel,
    status: QueueStatus,
    refundPoint = false,
  ) => {
    const now = Date.now()
    const applyUpdate = (q: ResponseQueueModel): ResponseQueueModel =>
      q.id !== item.id
        ? q
        : {
            ...q,
            status,
            startAt: status === QueueStatus.Progressing && !q.startAt ? now : q.startAt,
            finishAt: status > QueueStatus.Progressing ? now : q.finishAt,
            isPinned: status > QueueStatus.Progressing ? false : q.isPinned,
            pointRefunded:
              status === QueueStatus.Cancel && refundPoint && (q.pointCost ?? 0) > 0
                ? true
                : q.pointRefunded,
          }

    if (isDemoMode) {
      setItems((prev) => prev.map(applyUpdate))
      toast.success(`已更新「${item.user?.name || '观众'}」队列状态`)
      return
    }

    markOperating(item.id, true)
    try {
      await studioPost('/api/queue/set-status', undefined, {
        params: { id: item.id, status, refundPoint } satisfies PostApiQueueSetStatusParams,
      })
      setItems((prev) => prev.map(applyUpdate))
      toast.success(
        status === QueueStatus.Cancel && refundPoint && item.pointCost
          ? `已取消「${item.user?.name}」排队并退回积分`
          : `已更新「${item.user?.name}」队列状态`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新状态失败')
    } finally {
      markOperating(item.id, false)
    }
  }

  const handleBatchUpdateStatus = async (
    ids: number[],
    status: QueueStatus,
    refundPoint = false,
  ): Promise<boolean> => {
    if (ids.length === 0) return false
    const now = Date.now()
    const applySet = (targetSet: Set<number>) => (q: ResponseQueueModel) =>
      targetSet.has(q.id)
        ? {
            ...q,
            status,
            startAt: status === QueueStatus.Progressing && !q.startAt ? now : q.startAt,
            finishAt: status > QueueStatus.Progressing ? now : q.finishAt,
            isPinned: status > QueueStatus.Progressing ? false : q.isPinned,
            pointRefunded:
              status === QueueStatus.Cancel && refundPoint && (q.pointCost ?? 0) > 0
                ? true
                : q.pointRefunded,
          }
        : q

    if (isDemoMode) {
      setItems((prev) => prev.map(applySet(new Set(ids))))
      toast.success(`已批量更新 ${ids.length} 条记录`)
      return true
    }

    setIsBatchLoading(true)
    isBatchLoadingRef.current = true
    try {
      const updatedIds = await studioPost<number[]>('/api/queue/batch-status', {
        ids,
        status,
        refundPoint,
      } satisfies BatchQueueStatusModel)
      const updatedSet = new Set(Array.isArray(updatedIds) ? updatedIds : ids)
      setItems((prev) => prev.map(applySet(updatedSet)))
      toast.success(`已批量更新 ${updatedSet.size} 条排队记录`)
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量更新失败')
      return false
    } finally {
      setIsBatchLoading(false)
      isBatchLoadingRef.current = false
    }
  }

  const handleNextBatch = async () => {
    const progressing = unfilteredQueue.filter((q) => q.status === QueueStatus.Progressing)
    const waiting = unfilteredQueue.filter((q) => q.status === QueueStatus.Waiting)
    const slotsAvailable = Math.max(0, teamSize - progressing.length)
    if (slotsAvailable <= 0) {
      toast.info(`当前车队已满（${progressing.length}/${teamSize}），请先完成本局或空出位置`)
      return
    }
    if (waiting.length === 0) {
      toast.info('当前等待队列为空')
      return
    }

    if (isDemoMode) {
      const now = Date.now()
      const maxBatch = rawItems.reduce((m, q) => Math.max(m, q.batchNo ?? 0), 0)
      const batchNo = progressing[0]?.batchNo ?? maxBatch + 1
      const toStartIds = new Set(waiting.slice(0, slotsAvailable).map((q) => q.id))
      setItems((prev) =>
        prev.map((q) =>
          toStartIds.has(q.id)
            ? { ...q, status: QueueStatus.Progressing, startAt: now, batchNo }
            : q,
        ),
      )
      toast.success(
        teamSize > 1
          ? `已拉取第 ${batchNo} 车上车（${toStartIds.size} 人）`
          : `已开始处理「${waiting[0]?.user?.name || '观众'}」`,
      )
      return
    }

    setIsBatchLoading(true)
    isBatchLoadingRef.current = true
    try {
      const res = await studioPost<QueueBatchActionResult>('/api/queue/next-batch', undefined, {
        params: { count: teamSize } satisfies PostApiQueueNextBatchParams,
      })
      const started = res?.started ?? []
      const map = new Map(started.map((s) => [s.id, s]))
      setItems((prev) => {
        const updated = prev.map((q) => map.get(q.id) ?? q)
        const existingIds = new Set(prev.map((q) => q.id))
        const newly = started.filter((s) => !existingIds.has(s.id))
        return [...newly, ...updated]
      })
      toast.success(
        started.length > 0
          ? teamSize > 1
            ? `已拉取第 ${res.batchNo} 车上车（${started.length} 人）`
            : `已开始处理「${started[0]?.user?.name || '观众'}」`
          : '当前没有可拉取的等待观众',
      )
    } catch {
      await handleBatchUpdateStatus(
        waiting.slice(0, slotsAvailable).map((q) => q.id),
        QueueStatus.Progressing,
      )
    } finally {
      setIsBatchLoading(false)
      isBatchLoadingRef.current = false
    }
  }

  const handleFinishAndNextBatch = async () => {
    const progressing = unfilteredQueue.filter((q) => q.status === QueueStatus.Progressing)
    const waiting = unfilteredQueue.filter((q) => q.status === QueueStatus.Waiting)
    if (progressing.length === 0 && waiting.length === 0) {
      toast.info('当前队列为空')
      return
    }

    if (isDemoMode) {
      const now = Date.now()
      const finishedSet = new Set(progressing.map((q) => q.id))
      const maxBatch = rawItems.reduce((m, q) => Math.max(m, q.batchNo ?? 0), 0)
      const nextBatchNo = maxBatch + 1
      const toStartIds = new Set(waiting.slice(0, teamSize).map((q) => q.id))
      setItems((prev) =>
        prev.map((q) => {
          if (finishedSet.has(q.id))
            return { ...q, status: QueueStatus.Finish, finishAt: now, isPinned: false }
          if (toStartIds.has(q.id))
            return { ...q, status: QueueStatus.Progressing, startAt: now, batchNo: nextBatchNo }
          return q
        }),
      )
      toast.success(
        finishedSet.size > 0 && toStartIds.size > 0
          ? `已完成 ${finishedSet.size} 人，已拉取第 ${nextBatchNo} 车（${toStartIds.size} 人）`
          : finishedSet.size > 0
            ? `本局 ${finishedSet.size} 人已完成`
            : `已拉取第 ${nextBatchNo} 车上车（${toStartIds.size} 人）`,
      )
      return
    }

    setIsBatchLoading(true)
    isBatchLoadingRef.current = true
    try {
      const res = await studioPost<QueueBatchActionResult>(
        '/api/queue/finish-and-next-batch',
        undefined,
        { params: { count: teamSize } satisfies PostApiQueueFinishAndNextBatchParams },
      )
      const now = Date.now()
      const finishedSet = new Set(res?.finishedIds ?? [])
      const started = res?.started ?? []
      const startedMap = new Map(started.map((s) => [s.id, s]))

      setItems((prev) => {
        const updated = prev.map((q) => {
          if (startedMap.has(q.id)) return startedMap.get(q.id)!
          if (finishedSet.has(q.id))
            return { ...q, status: QueueStatus.Finish, finishAt: now, isPinned: false }
          return q
        })
        const existingIds = new Set(prev.map((q) => q.id))
        const newly = started.filter((s) => !existingIds.has(s.id))
        return [...newly, ...updated]
      })
      toast.success(
        finishedSet.size > 0 && started.length > 0
          ? teamSize > 1
            ? `本局 ${finishedSet.size} 人已完成，已拉取第 ${res.batchNo} 车（${started.length} 人）`
            : `已完成当前观众，下一位：${started[0]?.user?.name || '观众'}`
          : finishedSet.size > 0
            ? `本局 ${finishedSet.size} 人已完成，暂无下一位等待观众`
            : `已拉取第 ${res.batchNo} 车上车（${started.length} 人）`,
      )
    } catch {
      const progressingIds = progressing.map((q) => q.id)
      const nextIds = waiting.slice(0, teamSize).map((q) => q.id)
      if (progressingIds.length > 0)
        await handleBatchUpdateStatus(progressingIds, QueueStatus.Finish)
      if (nextIds.length > 0) await handleBatchUpdateStatus(nextIds, QueueStatus.Progressing)
    } finally {
      setIsBatchLoading(false)
      isBatchLoadingRef.current = false
    }
  }

  const handleReplaceMember = async (item: ResponseQueueModel, action: 'cancel' | 'defer') => {
    const waiting = unfilteredQueue.filter((q) => q.status === QueueStatus.Waiting)
    const name = item.user?.name || '该观众'

    if (isDemoMode) {
      const now = Date.now()
      const candidate = waiting.find((q) => q.id !== item.id) ?? null
      setItems((prev) =>
        prev.map((q) => {
          if (q.id === item.id) {
            return action === 'defer'
              ? {
                  ...q,
                  status: QueueStatus.Waiting,
                  isPinned: false,
                  batchNo: null,
                  sortOrder: Math.min(waiting.length, teamSize) + 1,
                }
              : { ...q, status: QueueStatus.Cancel, finishAt: now, isPinned: false }
          }
          if (candidate && q.id === candidate.id) {
            return {
              ...q,
              status: QueueStatus.Progressing,
              startAt: now,
              batchNo: item.batchNo ?? 1,
            }
          }
          return q
        }),
      )
      toast.success(
        candidate
          ? `已${action === 'defer' ? '顺延' : '取消'}「${name}」，自动补位「${candidate.user?.name}」`
          : `已${action === 'defer' ? '顺延' : '取消'}「${name}」`,
      )
      return
    }

    markOperating(item.id, true)
    try {
      const res = await studioPost<ReplaceQueueMemberResult>('/api/queue/replace-member', {
        id: item.id,
        action,
        refundPoint: false,
        pullNext: true,
      } satisfies ReplaceQueueMemberModel)
      const now = Date.now()
      setItems((prev) => {
        const updated = prev.map((q) => {
          if (q.id === item.id) {
            return action === 'defer'
              ? { ...q, status: QueueStatus.Waiting, isPinned: false, batchNo: null }
              : { ...q, status: QueueStatus.Cancel, finishAt: now, isPinned: false }
          }
          if (res?.replacement && q.id === res.replacement.id) return res.replacement
          return q
        })
        if (res?.replacement && !prev.some((q) => q.id === res.replacement!.id)) {
          return [res.replacement, ...updated]
        }
        return updated
      })
      void syncActiveQueue()
      toast.success(
        res?.replacement
          ? `已${action === 'defer' ? '顺延' : '移除'}「${name}」，自动补位「${res.replacement.user?.name || '观众'}」`
          : `已${action === 'defer' ? '顺延' : '移除'}「${name}」`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '换人补位失败')
    } finally {
      markOperating(item.id, false)
    }
  }

  const handlePinItem = async (item: ResponseQueueModel) => {
    const nextPinned = !item.isPinned
    const name = item.user?.name || '该观众'

    if (isDemoMode) {
      setItems((prev) => prev.map((q) => (q.id === item.id ? { ...q, isPinned: nextPinned } : q)))
      toast.success(nextPinned ? `已将「${name}」置顶` : `已取消置顶「${name}」`)
      return
    }

    markOperating(item.id, true)
    try {
      const res = await studioPost<boolean>('/api/queue/pin', {
        id: item.id,
        isPinned: nextPinned,
      } satisfies ToggleQueuePinModel)
      const confirmed = Boolean(res)
      setItems((prev) => prev.map((q) => (q.id === item.id ? { ...q, isPinned: confirmed } : q)))
      toast.success(confirmed ? `已将「${name}」置顶` : `已取消置顶「${name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '置顶操作失败')
    } finally {
      markOperating(item.id, false)
    }
  }

  const handleMoveItem = async (item: ResponseQueueModel, dir: 'up' | 'down') => {
    const waiting = unfilteredQueue.filter((q) => q.status === QueueStatus.Waiting)
    const progressing = unfilteredQueue.filter((q) => q.status === QueueStatus.Progressing)
    const idx = waiting.findIndex((q) => q.id === item.id)
    const targetIdx = dir === 'up' ? idx - 1 : idx + 1
    if (idx === -1 || targetIdx < 0 || targetIdx >= waiting.length) return
    if (Boolean(waiting[idx]?.isPinned) !== Boolean(waiting[targetIdx]?.isPinned)) return

    const reordered = [...waiting]
    const [moved] = reordered.splice(idx, 1)
    if (!moved) return
    reordered.splice(targetIdx, 0, moved)

    const orderedIds = [...reordered.map((q) => q.id), ...progressing.map((q) => q.id)]
    const orderMap = new Map(orderedIds.map((id, i) => [id, i]))

    if (isDemoMode) {
      setItems((prev) =>
        prev.map((q) => (orderMap.has(q.id) ? { ...q, sortOrder: orderMap.get(q.id)! } : q)),
      )
      return
    }

    setIsBatchLoading(true)
    isBatchLoadingRef.current = true
    try {
      await studioPost<number>('/api/queue/reorder', orderedIds satisfies number[])
      setItems((prev) =>
        prev.map((q) => (orderMap.has(q.id) ? { ...q, sortOrder: orderMap.get(q.id)! } : q)),
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存排序失败')
    } finally {
      setIsBatchLoading(false)
      isBatchLoadingRef.current = false
    }
  }

  const handleResetOrder = async () => {
    if (isDemoMode) {
      setItems((prev) => prev.map(resetOrderItem))
      toast.success('已恢复为规则排序')
      return
    }
    setIsBatchLoading(true)
    isBatchLoadingRef.current = true
    try {
      await studioPost<number>('/api/queue/reset-order')
      setItems((prev) => prev.map(resetOrderItem))
      toast.success('已恢复为规则排序')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '恢复排序失败')
    } finally {
      setIsBatchLoading(false)
      isBatchLoadingRef.current = false
    }
  }

  const handleUpdateItem = async (
    id: number,
    payload: { content: string | null; userName: string | null },
  ): Promise<boolean> => {
    if (isDemoMode) {
      setItems((prev) =>
        prev.map((q) =>
          q.id === id
            ? {
                ...q,
                content: payload.content,
                user: payload.userName && q.user ? { ...q.user, name: payload.userName } : q.user,
              }
            : q,
        ),
      )
      toast.success('已更新排队信息')
      return true
    }

    markOperating(id, true)
    try {
      const updated = await studioPost<ResponseQueueModel>('/api/queue/update-item', {
        id,
        content: payload.content,
        userName: payload.userName,
      } satisfies UpdateQueueItemModel)
      setItems((prev) => prev.map((q) => (q.id === id ? updated : q)))
      toast.success('已更新排队信息')
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新排队信息失败')
      return false
    } finally {
      markOperating(id, false)
    }
  }

  const handleBlockUser = async (item: ResponseQueueModel) => {
    const ouid = toOuid(item.user?.uid, item.user?.oid)
    if (!ouid) {
      toast.error(`用户「${item.user?.name}」没有有效的 UID/OpenID，无法拉黑`)
      return
    }
    if (!isDemoMode) {
      try {
        await studioPost('/api/account/black-list/add-bili', undefined, {
          params: {
            id: ouid,
            name: item.user?.name || '',
          } satisfies PostApiAccountBlackListAddBiliParams,
        })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '拉黑失败')
        return
      }
    }
    toast.success(`已将「${item.user?.name}」加入 B 站黑名单`)
    await handleUpdateStatus(item, QueueStatus.Cancel)
  }

  const handleDeactivateAll = async (refundPoint: boolean) => {
    const now = Date.now()
    const applyCancelAll = (q: ResponseQueueModel) =>
      q.status <= QueueStatus.Progressing
        ? {
            ...q,
            status: QueueStatus.Cancel,
            finishAt: now,
            isPinned: false,
            pointRefunded: refundPoint && (q.pointCost ?? 0) > 0 ? true : q.pointRefunded,
          }
        : q

    if (isDemoMode) {
      setItems((prev) => prev.map(applyCancelAll))
      toast.success(refundPoint ? '已全部取消并退回积分' : '已全部取消当前排队')
      return
    }
    setIsBatchLoading(true)
    isBatchLoadingRef.current = true
    try {
      await studioPost<number[]>('/api/queue/deactivate', undefined, {
        params: { refundPoint } satisfies PostApiQueueDeactivateParams,
      })
      setItems((prev) => prev.map(applyCancelAll))
      toast.success(refundPoint ? '已全部取消并退回已消费积分' : '已全部取消当前排队')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '全部取消失败')
    } finally {
      setIsBatchLoading(false)
      isBatchLoadingRef.current = false
    }
  }

  const handleDeleteItems = async (items: ResponseQueueModel[]): Promise<boolean> => {
    if (items.length === 0) return false
    const idSet = new Set(items.map((q) => q.id))
    if (isDemoMode) {
      setItems((prev) => prev.filter((q) => !idSet.has(q.id)))
      toast.success(`成功删除 ${items.length} 条记录`)
      return true
    }
    setIsBatchLoading(true)
    isBatchLoadingRef.current = true
    try {
      await studioPost<number[]>('/api/queue/delete', items.map((q) => q.id) satisfies number[])
      setItems((prev) => prev.filter((q) => !idSet.has(q.id)))
      toast.success(`成功删除 ${items.length} 条记录`)
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除记录失败')
      return false
    } finally {
      setIsBatchLoading(false)
      isBatchLoadingRef.current = false
    }
  }

  return {
    teamSize,
    unfilteredQueue,
    historyItems,
    stats,
    isLoading: isBatchLoading || (!isDemoMode && allQueueQuery.isLoading),
    isBatchLoading,
    operatingIds,
    handleAddManual,
    handleInjectMock,
    handleUpdateStatus,
    handleBatchUpdateStatus,
    handleNextBatch,
    handleFinishAndNextBatch,
    handleReplaceMember,
    handlePinItem,
    handleMoveItem,
    handleResetOrder,
    handleUpdateItem,
    handleBlockUser,
    handleDeactivateAll,
    handleDeleteItems,
  }
}
