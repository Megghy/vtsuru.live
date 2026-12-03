import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRealtimeTopic } from '@vtsuru/api'
import type {
  BatchLiveRequestStatusModel,
  FinishAndNextResult,
  GetApiLiveRequestGetActiveParams,
  PostApiLiveRequestActiveParams,
  PostApiLiveRequestAddParams,
  PostApiLiveRequestCancelParams,
  PostApiLiveRequestDeactivateParams,
  PostApiLiveRequestFinishParams,
  PostApiLiveRequestSingingParams,
  ResponseLiveRequestStatsModel,
  ResponseSongRequestModel,
  ToggleLiveRequestPinModel,
  UpdateLiveRequestItemModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  confirm,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  PageHeader,
  SimpleTooltip,
  Skeleton,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  History,
  ListMusic,
  Mic,
  MonitorPlay,
  Music,
  Pin,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'

import { studioGet, studioPost, updateEnableFunctions } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { KaraokeWorkbench } from './live-request/karaoke/KaraokeWorkbench'
import { LiveRequestHistoryTab } from './live-request/LiveRequestHistoryTab'
import {
  LiveRequestObsPreview,
  useLiveRequestObsPreview,
} from './live-request/LiveRequestObsPreview'
import { LiveRequestSettingsTab } from './live-request/LiveRequestSettingsTab'
import {
  normalizeFullSongRequest,
  createDemoLiveRequests,
  formatShortTime,
  getFromLabel,
  getGuardLabel,
  isSameDayMs,
  normalizeLiveRequestItem,
  SONG_REQUEST_FROM,
  SONG_REQUEST_STATUS,
  type LiveRequestItem,
} from './live-request/types'

export default function LiveRequestManagePage() {
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()
  const accountId = account?.id

  const [activeTab, setActiveTab] = useState('queue')
  const [demoItems, setDemoItems] = useState<LiveRequestItem[]>(createDemoLiveRequests)
  const [queueKeyword, setQueueKeyword] = useState('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [isOperating, setIsOperating] = useState(false)

  const [manualAddOpen, setManualAddOpen] = useState(false)
  const [manualSongName, setManualSongName] = useState('')
  const [manualRequester, setManualRequester] = useState('')

  const [editingItem, setEditingItem] = useState<LiveRequestItem | null>(null)
  const [editSongName, setEditSongName] = useState('')

  const fullSettings = normalizeFullSongRequest(account?.settings.songRequest)

  const moduleEnabled = (account?.settings.enableFunctions ?? []).includes('SongRequest')

  const allRequestsQuery = useQuery({
    queryKey: ['live-request', 'all', accountId],
    queryFn: async () => {
      const list = await studioGet<ResponseSongRequestModel[]>('/api/live-request/get-all')
      return list.map(normalizeLiveRequestItem)
    },
    enabled: !isDemoMode && Boolean(accountId),
    staleTime: 15_000,
    retry: false,
  })

  const statsQuery = useQuery({
    queryKey: ['live-request', 'stats', accountId],
    queryFn: () => studioGet<ResponseLiveRequestStatsModel>('/api/live-request/stats'),
    enabled: !isDemoMode && Boolean(accountId),
    staleTime: 30_000,
    retry: false,
  })

  const items = useMemo(
    () => (isDemoMode ? demoItems : (allRequestsQuery.data ?? [])),
    [isDemoMode, demoItems, allRequestsQuery.data],
  )

  const setItems = useCallback(
    (updater: LiveRequestItem[] | ((prev: LiveRequestItem[]) => LiveRequestItem[])) => {
      if (isDemoMode) {
        setDemoItems(updater)
        return
      }
      queryClient.setQueryData<LiveRequestItem[]>(['live-request', 'all', accountId], (prev) => {
        const current = prev ?? []
        return typeof updater === 'function' ? updater(current) : updater
      })
    },
    [isDemoMode, queryClient, accountId],
  )

  const syncActiveQueue = useCallback(async () => {
    if (isDemoMode || !accountId) return
    try {
      const activeList = (
        await studioGet<ResponseSongRequestModel[]>('/api/live-request/get-active', {
          params: { id: accountId } satisfies GetApiLiveRequestGetActiveParams,
        })
      ).map(normalizeLiveRequestItem)
      const activeMap = new Map(activeList.map((item) => [item.id, item]))
      setItems((prev) => {
        const merged = prev.map((existing) => activeMap.get(existing.id) ?? existing)
        const existingIds = new Set(prev.map((i) => i.id))
        const newlyAdded = activeList.filter((i) => !existingIds.has(i.id))
        return [...newlyAdded, ...merged]
      })
      void queryClient.invalidateQueries({ queryKey: ['live-request', 'all', accountId] })
      void queryClient.invalidateQueries({ queryKey: ['live-request', 'stats', accountId] })
    } catch {
      // ignore transient realtime sync error
    }
  }, [accountId, isDemoMode, queryClient, setItems])

  useRealtimeTopic(
    !isDemoMode && accountId ? `obs:display:live-request:${accountId}` : null,
    '*',
    () => {
      void syncActiveQueue()
    },
    { enabled: !isDemoMode && Boolean(accountId) },
  )

  const obsPreview = useLiveRequestObsPreview(accountId ?? 10001)

  const sortedActive = useMemo(() => {
    return items
      .filter(
        (i) => i.status === SONG_REQUEST_STATUS.Singing || i.status === SONG_REQUEST_STATUS.Waiting,
      )
      .toSorted((a, b) => {
        if (a.status !== b.status) return a.status === SONG_REQUEST_STATUS.Singing ? -1 : 1
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
        const oa = a.sortOrder ?? Number.MAX_SAFE_INTEGER
        const ob = b.sortOrder ?? Number.MAX_SAFE_INTEGER
        if (oa !== ob) return oa - ob
        if (a.priorityLevel !== b.priorityLevel) return b.priorityLevel - a.priorityLevel
        return a.createAt - b.createAt
      })
  }, [items])

  const singingItem = useMemo(
    () => sortedActive.find((i) => i.status === SONG_REQUEST_STATUS.Singing) ?? null,
    [sortedActive],
  )

  const allWaitingItems = useMemo(
    () => sortedActive.filter((i) => i.status === SONG_REQUEST_STATUS.Waiting),
    [sortedActive],
  )

  const filteredWaiting = useMemo(() => {
    const kw = queueKeyword.trim().toLowerCase()
    if (!kw) return allWaitingItems
    return allWaitingItems.filter(
      (i) =>
        i.songName.toLowerCase().includes(kw) ||
        (i.user?.name || '主播手动添加').toLowerCase().includes(kw),
    )
  }, [allWaitingItems, queueKeyword])

  const todayFinished = useMemo(
    () =>
      items
        .filter(
          (i) => i.status === SONG_REQUEST_STATUS.Finish && isSameDayMs(i.finishAt || i.createAt),
        )
        .toSorted((a, b) => (b.finishAt || b.createAt) - (a.finishAt || a.createAt)),
    [items],
  )

  const allWaitingSelected =
    filteredWaiting.length > 0 && filteredWaiting.every((i) => selectedIds.includes(i.id))

  const toggleSelectAllWaiting = (checked: boolean) => {
    if (checked) {
      setSelectedIds(filteredWaiting.map((i) => i.id))
    } else {
      setSelectedIds([])
    }
  }

  const toggleSelectItem = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id),
    )
  }

  const handleStartSinging = async (item: LiveRequestItem) => {
    setIsOperating(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/live-request/singing', undefined, {
          params: { id: item.id } satisfies PostApiLiveRequestSingingParams,
        })
      }
      const now = Date.now()
      setItems((prev) =>
        prev.map((row) => {
          if (row.id === item.id) {
            return { ...row, status: SONG_REQUEST_STATUS.Singing, startSingAt: now }
          }
          if (row.status === SONG_REQUEST_STATUS.Singing) {
            return { ...row, status: SONG_REQUEST_STATUS.Finish, finishAt: now, isPinned: false }
          }
          return row
        }),
      )
      toast.success(`开始演唱《${item.songName}》`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切歌失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleFinishOnly = async (item: LiveRequestItem) => {
    setIsOperating(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/live-request/finish', undefined, {
          params: { id: item.id } satisfies PostApiLiveRequestFinishParams,
        })
      }
      const now = Date.now()
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, status: SONG_REQUEST_STATUS.Finish, finishAt: now, isPinned: false }
            : row,
        ),
      )
      toast.success(`已完成《${item.songName}》`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleFinishAndNext = async () => {
    if (!singingItem && allWaitingItems.length === 0) {
      toast.info('当前待唱队列为空')
      return
    }
    setIsOperating(true)
    try {
      const now = Date.now()
      if (isDemoMode) {
        const nextItem = allWaitingItems[0]
        setItems((prev) =>
          prev.map((row) => {
            if (singingItem && row.id === singingItem.id) {
              return { ...row, status: SONG_REQUEST_STATUS.Finish, finishAt: now, isPinned: false }
            }
            if (nextItem && row.id === nextItem.id) {
              return { ...row, status: SONG_REQUEST_STATUS.Singing, startSingAt: now }
            }
            return row
          }),
        )
        toast.success(nextItem ? `已切至下一首《${nextItem.songName}》` : '当前曲目已完成')
      } else {
        const res = await studioPost<FinishAndNextResult>('/api/live-request/finish-and-next')
        const nextNormalized = res?.next ? normalizeLiveRequestItem(res.next) : null
        setItems((prev) => {
          const updated = prev.map((row) => {
            if (res?.finishedId && row.id === res.finishedId) {
              return { ...row, status: SONG_REQUEST_STATUS.Finish, finishAt: now, isPinned: false }
            }
            if (nextNormalized && row.id === nextNormalized.id) {
              return nextNormalized
            }
            return row
          })
          if (nextNormalized && !updated.some((r) => r.id === nextNormalized.id)) {
            return [nextNormalized, ...updated]
          }
          return updated
        })
        toast.success(
          nextNormalized
            ? `已切至下一首《${nextNormalized.songName}》`
            : '已完成当前曲目，暂无更多待唱',
        )
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '切歌失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleResetToWaiting = async (item: LiveRequestItem) => {
    setIsOperating(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/live-request/active', undefined, {
          params: { id: item.id } satisfies PostApiLiveRequestActiveParams,
        })
      }
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, status: SONG_REQUEST_STATUS.Waiting } : row,
        ),
      )
      toast.success(`已将《${item.songName}》放回待唱队列`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleTogglePin = async (item: LiveRequestItem) => {
    const nextPinned = !item.isPinned
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, isPinned: nextPinned } : row)),
    )
    try {
      if (!isDemoMode) {
        await studioPost<boolean>('/api/live-request/pin', {
          id: item.id,
          isPinned: nextPinned,
        } satisfies ToggleLiveRequestPinModel)
      }
      toast.success(nextPinned ? `已置顶《${item.songName}》` : `已取消置顶《${item.songName}》`)
    } catch (err) {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, isPinned: item.isPinned } : row)),
      )
      toast.error(err instanceof Error ? err.message : '置顶操作失败')
    }
  }

  const handleMoveWaiting = async (index: number, delta: -1 | 1) => {
    if (queueKeyword.trim()) return
    const targetIdx = index + delta
    if (targetIdx < 0 || targetIdx >= allWaitingItems.length) return
    const current = allWaitingItems[index]
    const sibling = allWaitingItems[targetIdx]
    if (!current || !sibling || current.isPinned !== sibling.isPinned) return

    const reordered = [...allWaitingItems]
    reordered[index] = sibling
    reordered[targetIdx] = current
    const orderedIds = [...reordered.map((i) => i.id), ...(singingItem ? [singingItem.id] : [])]
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]))
    const prevSnapshot = items
    setItems((prev) =>
      prev.map((row) =>
        orderMap.has(row.id) ? { ...row, sortOrder: orderMap.get(row.id) ?? row.sortOrder } : row,
      ),
    )

    try {
      if (!isDemoMode) {
        await studioPost<number>('/api/live-request/reorder', orderedIds satisfies number[])
      }
    } catch (err) {
      setItems(prevSnapshot)
      toast.error(err instanceof Error ? err.message : '保存队列排序失败')
    }
  }

  const handleCancelItem = async (item: LiveRequestItem) => {
    const hasPoint = Boolean(item.pointCost && item.pointCost > 0 && !item.pointRefunded)
    const ok = await confirm({
      title: `取消点播「${item.songName}」？`,
      description: hasPoint
        ? `点播人：${item.user?.name || '主播手动'}，将同步退回消耗的 ${item.pointCost} 积分。`
        : `点播人：${item.user?.name || '主播手动'}`,
      confirmText: '确认取消',
      destructive: true,
    })
    if (!ok) return

    setIsOperating(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/live-request/cancel', undefined, {
          params: { id: item.id, refundPoint: hasPoint } satisfies PostApiLiveRequestCancelParams,
        })
      }
      const now = Date.now()
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                status: SONG_REQUEST_STATUS.Cancel,
                finishAt: now,
                isPinned: false,
                pointRefunded: hasPoint ? true : row.pointRefunded,
              }
            : row,
        ),
      )
      setSelectedIds((prev) => prev.filter((id) => id !== item.id))
      toast.success('已取消该点播')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '取消失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleBatchStatus = async (status: (typeof SONG_REQUEST_STATUS)['Finish' | 'Cancel']) => {
    if (selectedIds.length === 0) return
    const isCancel = status === SONG_REQUEST_STATUS.Cancel
    const ok = await confirm({
      title: `${isCancel ? '批量取消' : '批量标记完成'} ${selectedIds.length} 首曲目？`,
      description: isCancel ? '取消后涉及的积分点播将自动退回。' : '所选曲目将移入今日已唱记录。',
      confirmText: isCancel ? '确认取消' : '确认完成',
      destructive: isCancel,
    })
    if (!ok) return

    setIsOperating(true)
    try {
      if (!isDemoMode) {
        await studioPost<number[]>('/api/live-request/batch-status', {
          ids: selectedIds,
          status,
          refundPoint: isCancel,
        } satisfies BatchLiveRequestStatusModel)
      }
      const idSet = new Set(selectedIds)
      const now = Date.now()
      setItems((prev) =>
        prev.map((row) =>
          idSet.has(row.id)
            ? {
                ...row,
                status,
                finishAt: now,
                isPinned: false,
                pointRefunded: isCancel && row.pointCost ? true : row.pointRefunded,
              }
            : row,
        ),
      )
      setSelectedIds([])
      toast.success(`已批量${isCancel ? '取消' : '完成'} ${idSet.size} 首曲目`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量操作失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleClearQueue = async () => {
    if (sortedActive.length === 0) return
    const ok = await confirm({
      title: `清空当前全部 ${sortedActive.length} 首待唱与演唱曲目？`,
      description: '将取消所有活跃队列曲目并退回未退积分。',
      confirmText: '全部取消',
      destructive: true,
    })
    if (!ok) return

    setIsOperating(true)
    try {
      if (!isDemoMode) {
        await studioPost<number[]>('/api/live-request/deactivate', undefined, {
          params: { refundPoint: true } satisfies PostApiLiveRequestDeactivateParams,
        })
      }
      const now = Date.now()
      setItems((prev) =>
        prev.map((row) =>
          row.status <= SONG_REQUEST_STATUS.Singing
            ? {
                ...row,
                status: SONG_REQUEST_STATUS.Cancel,
                finishAt: now,
                isPinned: false,
                pointRefunded: row.pointCost ? true : row.pointRefunded,
              }
            : row,
        ),
      )
      setSelectedIds([])
      toast.success('已清空当前点播队列')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '清空队列失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleManualAdd = async () => {
    const trimmed = manualSongName.trim()
    if (!trimmed) {
      toast.warning('请填写曲目名称')
      return
    }
    setIsOperating(true)
    try {
      const added = isDemoMode
        ? ({
            id: Date.now(),
            songName: trimmed,
            status: SONG_REQUEST_STATUS.Waiting,
            from: SONG_REQUEST_FROM.Manual,
            pointRefunded: false,
            priorityLevel: 0,
            isPinned: false,
            user: manualRequester.trim()
              ? {
                  name: manualRequester.trim(),
                  guard_level: 0,
                  fans_medal_level: 0,
                  fans_medal_name: '',
                  fans_medal_wearing_status: false,
                  face: '',
                }
              : undefined,
            createAt: Date.now(),
          } satisfies LiveRequestItem)
        : normalizeLiveRequestItem(
            await studioPost<ResponseSongRequestModel>('/api/live-request/add', undefined, {
              params: { name: trimmed } satisfies PostApiLiveRequestAddParams,
            }),
          )
      setItems((prev) => [added, ...prev])
      setManualSongName('')
      setManualRequester('')
      setManualAddOpen(false)
      toast.success(`已添加《${added.songName}》至待唱队列`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '手动加歌失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleSaveEditItem = async () => {
    if (!editingItem) return
    const trimmed = editSongName.trim()
    if (!trimmed) {
      toast.warning('歌名不能为空')
      return
    }
    setIsOperating(true)
    try {
      if (!isDemoMode) {
        const updated = await studioPost<ResponseSongRequestModel>(
          '/api/live-request/update-item',
          {
            id: editingItem.id,
            songName: trimmed,
            clearSongListKey: false,
          } satisfies UpdateLiveRequestItemModel,
        )
        const normalized = normalizeLiveRequestItem(updated)
        setItems((prev) => prev.map((row) => (row.id === editingItem.id ? normalized : row)))
      } else {
        setItems((prev) =>
          prev.map((row) => (row.id === editingItem.id ? { ...row, songName: trimmed } : row)),
        )
      }
      setEditingItem(null)
      toast.success(`已更新曲目名称为《${trimmed}》`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新曲目失败')
    } finally {
      setIsOperating(false)
    }
  }

  const handleDeleteHistoryIds = async (ids: number[]) => {
    if (ids.length === 0) return
    try {
      if (!isDemoMode) {
        await studioPost<number[]>('/api/live-request/delete', ids satisfies number[])
      }
      const delSet = new Set(ids)
      setItems((prev) => prev.filter((row) => !delSet.has(row.id)))
      toast.success(`已删除 ${delSet.size} 条点播记录`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除记录失败')
    }
  }

  const handleCopyQueueList = async () => {
    if (sortedActive.length === 0) {
      toast.info('当前待唱列表为空')
      return
    }
    const text = sortedActive
      .map(
        (item, idx) =>
          `${idx + 1}. ${item.songName}${item.user?.name ? ` (${item.user.name})` : ''}`,
      )
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`已复制 ${sortedActive.length} 首待唱清单`)
    } catch {
      toast.error('剪贴板写入失败')
    }
  }

  const handleToggleModule = async (enabled: boolean) => {
    const current = account?.settings.enableFunctions ?? []
    const next = enabled
      ? Array.from(new Set([...current, 'SongRequest']))
      : current.filter((item) => item !== 'SongRequest')
    await updateEnableFunctions(next, isDemoMode)
    patchLocalSettings('enableFunctions', next)
    toast.success(enabled ? '已开启弹幕点播' : '已暂停弹幕点播')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="弹幕点播"
        description="处理直播间弹幕点歌、SC 优先插队与手动切歌，实时同步至 OBS 浏览器源。"
        badge={
          <div className="flex items-center gap-1.5 flex-wrap">
            <StatusBadge tone={moduleEnabled ? 'success' : 'neutral'}>
              {moduleEnabled ? '点播已开启' : '点播已暂停'}
            </StatusBadge>
            <Badge
              variant="outline"
              size="xs"
            >
              <Radio className="size-3 text-emerald-500" />
              {isDemoMode ? '演示同步' : '实时推送'}
            </Badge>
          </div>
        }
        actions={
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              variant="outline"
              onClick={() => {
                if (isDemoMode) {
                  toast.info('演示模式队列已最新')
                } else {
                  void syncActiveQueue()
                  toast.success('已同步最新点播队列')
                }
              }}
            >
              <RefreshCw />
              刷新队列
            </Button>
            <Button
              variant="brand"
              onClick={() => setManualAddOpen(true)}
            >
              <Plus />
              手动加歌
            </Button>
          </div>
        }
      />

      {/* 3 类 OBS 源一键复制与新窗预览栏 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {obsPreview.links.map((src) => (
          <div
            key={src.key}
            className="flex-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-foreground">{src.label}</div>
              <div className="text-[11px] text-muted-foreground font-mono truncate">{src.url}</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <CopyButton
                text={src.url}
                size="xs"
                label="复制"
                toastMessage={`${src.label}地址已复制`}
              />
              <SimpleTooltip content={`在新窗口预览${src.label}`}>
                <Button
                  variant="outline"
                  size="icon-xs"
                  aria-label={`预览${src.label}`}
                  onClick={() => window.open(src.url, '_blank', 'noopener,noreferrer')}
                >
                  <ExternalLink />
                </Button>
              </SimpleTooltip>
            </div>
          </div>
        ))}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(String(v))}
      >
        <TabsList className="grid h-auto w-full grid-cols-2 sm:inline-flex sm:w-fit">
          <TabsTrigger value="queue">
            <ListMusic />
            实时队列
            <Badge
              variant="secondary"
              size="xs"
            >
              {sortedActive.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="history">
            <History />
            历史记录与统计
          </TabsTrigger>
          <TabsTrigger value="preview">
            <MonitorPlay />
            OBS 舞台预览
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings />
            点播规则配置
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          keepMounted
          className="pt-1"
        >
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-3.5 items-start">
            <div className="space-y-3 min-w-0">
              {/* 规则速览条 */}
              <div className="flex-between flex-wrap gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  <span className="text-muted-foreground">当前规则</span>
                  <Badge
                    variant="outline"
                    size="xs"
                  >
                    前缀「{fullSettings.orderPrefix}」
                  </Badge>
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    {fullSettings.onlyAllowSongList ? '仅限歌单' : '不限曲目'}
                  </Badge>
                  <Badge
                    variant={fullSettings.allowSC ? 'brand' : 'secondary'}
                    size="xs"
                  >
                    {fullSettings.allowSC ? `SC ¥${fullSettings.scMinPrice}+` : 'SC 关闭'}
                  </Badge>
                  <Badge
                    variant="outline"
                    size="xs"
                    className="tabular-nums"
                  >
                    上限 {fullSettings.queueMaxSize} 首 · 冷却 {fullSettings.cooldownSecond}s
                  </Badge>
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setActiveTab('settings')}
                >
                  调整规则
                </Button>
              </div>

              {/* 当前演唱醒目主卡 */}
              <Card className="border-brand/45 bg-brand-soft/30">
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-10 rounded-lg bg-brand text-brand-foreground flex-center shrink-0">
                      <Mic className="size-5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-medium text-brand">正在演唱</span>
                        {singingItem?.from === SONG_REQUEST_FROM.SC ? (
                          <Badge
                            variant="destructive"
                            size="xs"
                          >
                            {getFromLabel(singingItem)}
                          </Badge>
                        ) : null}
                        {getGuardLabel(singingItem?.user?.guard_level) ? (
                          <Badge
                            variant="brand"
                            size="xs"
                          >
                            {getGuardLabel(singingItem?.user?.guard_level)}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="text-base font-bold text-foreground truncate">
                        {singingItem ? singingItem.songName : '当前暂无正在演唱的曲目'}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {singingItem
                          ? `点播人：${singingItem.user?.name || '主播手动添加'} · 开始于 ${formatShortTime(singingItem.startSingAt || singingItem.createAt)}`
                          : '点击下方待唱队列「开唱」或直接「切下一首」开始演唱'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    {singingItem ? (
                      <>
                        <SimpleTooltip content="编辑当前曲目名称">
                          <Button
                            size="icon-sm"
                            variant="outline"
                            aria-label="编辑当前曲目"
                            onClick={() => {
                              setEditingItem(singingItem)
                              setEditSongName(singingItem.songName)
                            }}
                          >
                            <Edit3 />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="放回待唱队列">
                          <Button
                            size="icon-sm"
                            variant="outline"
                            disabled={isOperating}
                            aria-label="重置为等待"
                            onClick={() => void handleResetToWaiting(singingItem)}
                          >
                            <RotateCcw />
                          </Button>
                        </SimpleTooltip>
                        <Button
                          variant="outline"
                          disabled={isOperating}
                          onClick={() => void handleFinishOnly(singingItem)}
                        >
                          <Check />
                          仅完成
                        </Button>
                      </>
                    ) : null}
                    <Button
                      variant="brand"
                      disabled={isOperating || (!singingItem && allWaitingItems.length === 0)}
                      onClick={() => void handleFinishAndNext()}
                    >
                      <SkipForward />
                      {singingItem ? '完成并切下一首' : '开始第一首'}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {singingItem && accountId && (
                <KaraokeWorkbench
                  key={singingItem.id}
                  request={singingItem}
                  userId={accountId}
                  isDemoMode={isDemoMode}
                  onSaved={(song) =>
                    setItems((previous) =>
                      previous.map((item) =>
                        item.id === singingItem.id ? { ...item, song } : item,
                      ),
                    )
                  }
                />
              )}

              {/* 待唱队列主卡 */}
              <Card>
                <CardContent className="p-3.5 space-y-3">
                  <div className="flex-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none">
                        <Checkbox
                          checked={allWaitingSelected}
                          disabled={filteredWaiting.length === 0}
                          onCheckedChange={(v) => toggleSelectAllWaiting(Boolean(v))}
                        />
                        <span>待唱队列 ({allWaitingItems.length})</span>
                      </label>
                      <div className="relative w-48">
                        <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          value={queueKeyword}
                          onChange={(e) => setQueueKeyword(e.target.value)}
                          placeholder="搜索歌名或观众..."
                          className="pl-8"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={sortedActive.length === 0}
                        onClick={() => void handleCopyQueueList()}
                      >
                        <Copy />
                        复制清单
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        className="border-destructive/40 text-destructive hover:bg-destructive/10"
                        disabled={sortedActive.length === 0 || isOperating}
                        onClick={() => void handleClearQueue()}
                      >
                        全部取消
                      </Button>
                    </div>
                  </div>

                  {selectedIds.length > 0 ? (
                    <div className="flex-between flex-wrap gap-2 rounded-md border border-brand/35 bg-brand-soft/60 px-3 py-2 text-xs">
                      <span className="font-medium text-foreground">
                        已勾选 {selectedIds.length} 首待唱曲目
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="brand"
                          disabled={isOperating}
                          onClick={() => void handleBatchStatus(SONG_REQUEST_STATUS.Finish)}
                        >
                          <Check />
                          批量完成
                        </Button>
                        <Button
                          size="xs"
                          variant="destructive"
                          disabled={isOperating}
                          onClick={() => void handleBatchStatus(SONG_REQUEST_STATUS.Cancel)}
                        >
                          <X />
                          批量取消
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => setSelectedIds([])}
                        >
                          取消选择
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {!isDemoMode && allRequestsQuery.isPending ? (
                    <div className="space-y-2 py-2">
                      {Array.from({ length: 4 }, (_, i) => (
                        <Skeleton
                          key={i}
                          className="h-12 w-full"
                        />
                      ))}
                    </div>
                  ) : filteredWaiting.length === 0 ? (
                    <Empty
                      icon={<Music className="size-7" />}
                      title="待唱队列为空"
                      description="观众发送点播弹幕、SC 或通过公开歌单点歌后将实时显示于此。"
                      action={
                        <Button
                          variant="outline"
                          onClick={() => setManualAddOpen(true)}
                        >
                          <Plus />
                          手动加歌
                        </Button>
                      }
                    />
                  ) : (
                    <div className="space-y-1.5">
                      {filteredWaiting.map((item, idx) => {
                        const guard = getGuardLabel(item.user?.guard_level)
                        const isSc = item.from === SONG_REQUEST_FROM.SC
                        const canUp =
                          !queueKeyword.trim() &&
                          idx > 0 &&
                          Boolean(filteredWaiting[idx - 1]?.isPinned) === item.isPinned
                        const canDown =
                          !queueKeyword.trim() &&
                          idx < filteredWaiting.length - 1 &&
                          Boolean(filteredWaiting[idx + 1]?.isPinned) === item.isPinned

                        return (
                          <div
                            key={item.id}
                            className={`flex-between flex-wrap gap-2 rounded-md border px-3 py-2 transition-colors ${
                              isSc
                                ? 'border-rose-500/35 bg-rose-500/5'
                                : item.isPinned
                                  ? 'border-brand/40 bg-brand-soft/30'
                                  : 'border-border bg-card hover:bg-muted/25'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Checkbox
                                checked={selectedIds.includes(item.id)}
                                onCheckedChange={(v) => toggleSelectItem(item.id, Boolean(v))}
                                aria-label={`勾选 ${item.songName}`}
                              />
                              <span className="size-6 rounded bg-muted text-xs font-mono flex-center shrink-0 tabular-nums">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {item.isPinned ? (
                                    <Badge
                                      variant="brand"
                                      size="xs"
                                    >
                                      置顶
                                    </Badge>
                                  ) : null}
                                  <span className="text-xs font-semibold text-foreground truncate">
                                    {item.songName}
                                  </span>
                                  <Badge
                                    variant={
                                      isSc
                                        ? 'destructive'
                                        : item.from === SONG_REQUEST_FROM.Gift
                                          ? 'warning'
                                          : item.from === SONG_REQUEST_FROM.Web
                                            ? 'success'
                                            : 'outline'
                                    }
                                    size="xs"
                                  >
                                    {getFromLabel(item)}
                                  </Badge>
                                  {guard ? (
                                    <Badge
                                      variant="brand"
                                      size="xs"
                                    >
                                      {guard}
                                    </Badge>
                                  ) : null}
                                  {item.user?.fans_medal_level ? (
                                    <Badge
                                      variant="secondary"
                                      size="xs"
                                    >
                                      {item.user.fans_medal_name || '牌'} Lv.
                                      {item.user.fans_medal_level}
                                    </Badge>
                                  ) : null}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {item.user?.name || '主播手动添加'} ·{' '}
                                  {formatShortTime(item.createAt)}
                                  {item.pointCost && item.pointCost > 0
                                    ? ` · 消耗 ${item.pointCost} 积分`
                                    : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <SimpleTooltip content="上移">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={!canUp}
                                  aria-label="上移"
                                  onClick={() => void handleMoveWaiting(idx, -1)}
                                >
                                  <ArrowUp />
                                </Button>
                              </SimpleTooltip>
                              <SimpleTooltip content="下移">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={!canDown}
                                  aria-label="下移"
                                  onClick={() => void handleMoveWaiting(idx, 1)}
                                >
                                  <ArrowDown />
                                </Button>
                              </SimpleTooltip>
                              <SimpleTooltip content={item.isPinned ? '取消置顶' : '置顶至前列'}>
                                <Button
                                  variant={item.isPinned ? 'secondary' : 'ghost'}
                                  size="icon-xs"
                                  aria-label="切换置顶"
                                  onClick={() => void handleTogglePin(item)}
                                >
                                  <Pin className={item.isPinned ? 'text-brand' : ''} />
                                </Button>
                              </SimpleTooltip>
                              <SimpleTooltip content="编辑歌名">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="编辑歌名"
                                  onClick={() => {
                                    setEditingItem(item)
                                    setEditSongName(item.songName)
                                  }}
                                >
                                  <Edit3 />
                                </Button>
                              </SimpleTooltip>
                              <Button
                                size="xs"
                                variant="secondary"
                                disabled={isOperating}
                                onClick={() => void handleStartSinging(item)}
                              >
                                <Play />
                                开唱
                              </Button>
                              <SimpleTooltip content="取消点播">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={isOperating}
                                  aria-label="取消点播"
                                  onClick={() => void handleCancelItem(item)}
                                >
                                  <Trash2 className="text-destructive" />
                                </Button>
                              </SimpleTooltip>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* 右侧紧凑概览与今日已唱卡 */}
            <div className="space-y-3">
              <Card>
                <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-emerald-500" />
                    今日已唱
                  </CardTitle>
                  <Badge variant="success">{todayFinished.length}</Badge>
                </CardHeader>
                <CardContent className="p-3.5 pt-1 space-y-2">
                  {todayFinished.length === 0 ? (
                    <div className="py-5 text-center text-xs text-muted-foreground">
                      今日暂未完成演唱曲目
                    </div>
                  ) : (
                    <div className="divide-y divide-border max-h-72 overflow-y-auto scrollbar-thin">
                      {todayFinished.slice(0, 10).map((item) => (
                        <div
                          key={item.id}
                          className="flex-between gap-2 py-1.5 text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-medium text-foreground">{item.songName}</span>
                            <span className="text-muted-foreground">
                              {' '}
                              · {item.user?.name || '主播手动'}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-muted-foreground tabular-nums shrink-0">
                            {formatShortTime(item.finishAt || item.createAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <Button
                    size="xs"
                    variant="outline"
                    className="w-full"
                    onClick={() => setActiveTab('history')}
                  >
                    查看全部历史与统计
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent
          value="history"
          className="pt-1"
        >
          <LiveRequestHistoryTab
            items={items}
            stats={isDemoMode ? null : (statsQuery.data ?? null)}
            onDeleteIds={handleDeleteHistoryIds}
            onRestoreToWaiting={handleResetToWaiting}
          />
        </TabsContent>

        <TabsContent
          value="preview"
          className="pt-1"
        >
          <LiveRequestObsPreview preview={obsPreview} />
        </TabsContent>

        <TabsContent
          value="settings"
          className="pt-1"
        >
          <LiveRequestSettingsTab
            source={fullSettings}
            moduleEnabled={moduleEnabled}
            isDemoMode={isDemoMode}
            onToggleModule={handleToggleModule}
            onSaved={(next) => patchLocalSettings('songRequest', next)}
          />
        </TabsContent>
      </Tabs>

      {/* 手动加歌弹窗 */}
      <Dialog
        open={manualAddOpen}
        onOpenChange={setManualAddOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>手动添加歌曲至待唱队列</DialogTitle>
            <DialogDescription>将跳过弹幕规则限制直接排入当前待唱队列。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <FormField
              label="曲目名称"
              required
            >
              <Input
                value={manualSongName}
                onChange={(e) => setManualSongName(e.target.value)}
                placeholder="例如：打上花火"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleManualAdd()
                }}
              />
            </FormField>
            {isDemoMode ? (
              <FormField label="点播人备注（选填）">
                <Input
                  value={manualRequester}
                  onChange={(e) => setManualRequester(e.target.value)}
                  placeholder="留空默认显示「主播手动添加」"
                />
              </FormField>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setManualAddOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={isOperating || !manualSongName.trim()}
              onClick={() => void handleManualAdd()}
            >
              {isOperating ? '添加中...' : '加入待唱队列'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 编辑曲目弹窗 */}
      <Dialog
        open={Boolean(editingItem)}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>编辑点播曲目</DialogTitle>
            <DialogDescription>修正观众点播时输入错别字或需要调整的曲目名称。</DialogDescription>
          </DialogHeader>
          <FormField
            label="歌曲名称"
            required
          >
            <Input
              value={editSongName}
              onChange={(e) => setEditSongName(e.target.value)}
              placeholder="输入修正后的歌曲名称"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveEditItem()
              }}
            />
          </FormField>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditingItem(null)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={isOperating || !editSongName.trim()}
              onClick={() => void handleSaveEditItem()}
            >
              {isOperating ? '保存中...' : '保存修改'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
