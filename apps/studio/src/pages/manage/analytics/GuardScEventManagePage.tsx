import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { DeleteGuardEventRequest, GetApiEventGetParams } from '@vtsuru/api/generated'
import { EventDataTypes, type EventModel } from '@vtsuru/api/generated'
import { DateRangeBar, GuardReconcileSheet, type DatePresetOption } from '@vtsuru/live-dashboard'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  confirm,
  Empty,
  Input,
  PageHeader,
  SimpleTooltip,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { Download, LayoutGrid, List, Loader2, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { CurrentCaptainsTab } from './CurrentCaptainsTab'
import { objectsToCsv } from './danmakuUtils'
import { DEMO_EVENTS } from './demoData'
import { GuardManualAddBar, parseUserFilter } from './GuardManualAddBar'
import {
  AVATAR_URL,
  downloadTextFile,
  EventFetcherStatusBadge,
  formatDateTime,
  formatDateTimeShort,
  formatDateYmd,
  formatOuidOrUid,
  getGuardTierBgClass,
  getScTierBgClass,
} from './utils'

const EVENT_PRESETS: DatePresetOption[] = [
  { value: 'thisMonth', label: '本月' },
  { value: 'lastMonth', label: '上个月' },
]

const PAGE_LIMIT = 20

function getDefaultMonthRange(): { start: string; end: string } {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth(), 1)
  return {
    start: formatDateYmd(first),
    end: formatDateYmd(now),
  }
}

export function GuardScEventManagePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { account, isDemoMode } = useAccount()
  const isVerified = Boolean(account?.isBiliVerified || isDemoMode)

  const [activeTab, setActiveTab] = useState<'history' | 'current-captains'>('history')
  const [datePreset, setDatePreset] = useState('thisMonth')
  const [startDate, setStartDate] = useState(() => getDefaultMonthRange().start)
  const [endDate, setEndDate] = useState(() => getDefaultMonthRange().end)
  const [fallbackNowMs] = useState(() => Date.now())
  const [selectedType, setSelectedType] = useState<EventDataTypes>(EventDataTypes.Guard)
  const [userFilterInput, setUserFilterInput] = useState('')
  const [userFilterApplied, setUserFilterApplied] = useState<{
    uid?: number
    ouid?: string
    uname?: string
  }>({})

  const [displayMode, setDisplayMode] = useState<'grid' | 'column'>('grid')
  const [exportType, setExportType] = useState<'csv' | 'json'>('csv')
  const [reconcileOpen, setReconcileOpen] = useState(false)

  const rangeMs = useMemo<[number, number]>(() => {
    const s = startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0
    const e = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : fallbackNowMs
    return s <= e ? [s, e] : [e, s]
  }, [endDate, fallbackNowMs, startDate])

  const eventsQueryKey = useMemo(
    () =>
      [
        'analytics',
        'events',
        account?.id ?? 0,
        isDemoMode,
        rangeMs[0],
        rangeMs[1],
        selectedType,
        userFilterApplied.uid ?? '',
        userFilterApplied.ouid ?? '',
        userFilterApplied.uname ?? '',
      ] as const,
    [account?.id, isDemoMode, rangeMs, selectedType, userFilterApplied],
  )

  const eventsQuery = useInfiniteQuery({
    queryKey: eventsQueryKey,
    enabled: isVerified,
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<EventModel[]> => {
      if (isDemoMode) {
        return DEMO_EVENTS.filter((e) => {
          if (e.type !== selectedType) return false
          if (userFilterApplied.uid && e.uid !== userFilterApplied.uid) return false
          if (userFilterApplied.ouid && e.ouId !== userFilterApplied.ouid) return false
          if (
            userFilterApplied.uname &&
            !e.uname.toLowerCase().includes(userFilterApplied.uname.toLowerCase())
          ) {
            return false
          }
          return true
        })
      }
      const fetched = await studioGet<EventModel[]>('/api/event/get', {
        params: {
          start: rangeMs[0],
          end: rangeMs[1],
          offset: pageParam,
          limit: PAGE_LIMIT,
          type: selectedType,
          uid: userFilterApplied.uid,
          ouid: userFilterApplied.ouid,
          uname: userFilterApplied.uname,
        } satisfies GetApiEventGetParams,
      })
      return fetched ?? []
    },
    getNextPageParam: (lastPage, allPages) => {
      if (isDemoMode || lastPage.length < PAGE_LIMIT) return undefined
      return allPages.reduce((sum, page) => sum + page.length, 0)
    },
  })

  const events = useMemo(
    () => (eventsQuery.data?.pages.flat() ?? []).toSorted((a, b) => b.time - a.time),
    [eventsQuery.data],
  )
  const hasMore = Boolean(eventsQuery.hasNextPage)
  const isLoading = eventsQuery.isLoading
  const isLoadingMore = eventsQuery.isFetchingNextPage

  const handlePresetChange = (value: string) => {
    setDatePreset(value)
    const now = new Date()
    if (value === 'lastMonth') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const end = new Date(now.getFullYear(), now.getMonth(), 0)
      setStartDate(formatDateYmd(start))
      setEndDate(formatDateYmd(end))
    } else {
      const start = new Date(now.getFullYear(), now.getMonth(), 1)
      setStartDate(formatDateYmd(start))
      setEndDate(formatDateYmd(now))
    }
  }

  const handleApplyUserFilter = () => {
    try {
      setUserFilterApplied(parseUserFilter(userFilterInput))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '筛选格式有误')
    }
  }

  const handleClearUserFilter = () => {
    setUserFilterInput('')
    setUserFilterApplied({})
  }

  const selectedEvents = useMemo(
    () => events.filter((e) => e.type === selectedType),
    [events, selectedType],
  )

  const eventSummary = useMemo(() => {
    const uniqueUsers = new Set(selectedEvents.map((e) => e.ouId || String(e.uid) || e.uname)).size
    const totalPrice = selectedEvents.reduce((sum, e) => sum + (Number(e.price) || 0), 0)
    const totalNum = selectedEvents.reduce((sum, e) => sum + (Number(e.num) || 0), 0)
    return {
      count: selectedEvents.length,
      uniqueUsers,
      totalPrice,
      totalNum,
    }
  }, [selectedEvents])

  const handleExport = () => {
    if (hasMore) {
      toast.warning('当前导出的是已加载的部分数据，并非全部数据。')
    }
    const filename = `${formatDateYmd(Date.now())}_${startDate}_${endDate}_${account?.id ?? 0}_${account?.name ?? 'studio'}_${selectedType}.${exportType}`
    if (exportType === 'json') {
      downloadTextFile(JSON.stringify(selectedEvents), filename, false)
    } else {
      const rows = selectedEvents.map((v) => ({
        type: v.type,
        time: formatDateTime(v.time),
        name: v.uname,
        uId: v.uid,
        num: v.num,
        price: v.price,
        msg: v.msg,
      }))
      downloadTextFile(objectsToCsv(rows), filename, true)
    }
  }

  const handleDeleteGuardEvent = async (item: EventModel) => {
    if (!item.id) return
    const ok = await confirm({
      title: '删除确认',
      description: `确定删除「${item.uname}」的这条上舰记录？`,
      confirmText: '确定删除',
      destructive: true,
    })
    if (!ok) return

    try {
      if (!isDemoMode) {
        await studioPost<string>('/api/event/guard/delete', {
          id: item.id,
        } satisfies DeleteGuardEventRequest)
      }
      queryClient.setQueryData<{ pages: EventModel[][]; pageParams: number[] } | undefined>(
        eventsQueryKey,
        (prev) =>
          prev
            ? {
                ...prev,
                pages: prev.pages.map((page) => page.filter((e) => e.id !== item.id)),
              }
            : prev,
      )
      toast.success('已删除')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  return (
    <div className="space-y-4 w-full">
      <PageHeader
        title="舰长和 SC 事件"
        description="事件流水记录、导出与在籍舰长明细"
        badge={
          <EventFetcherStatusBadge
            account={account}
            isDemoMode={isDemoMode}
          />
        }
      />

      {!isVerified ? (
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="space-y-2">
            <div className="font-semibold text-sm text-foreground">这是什么？</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              可以查看曾经收到的 Superchat 以及上舰记录，并导出为 CSV / JSON 表格。
            </p>
            <div className="font-semibold text-sm text-foreground pt-2">如何使用？</div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              请先完成 B 站身份码绑定，并配合桌面客户端或 EventFetcher 持续采集直播事件。
            </p>
          </div>
          <div className="pt-3 border-t border-border flex flex-wrap gap-2">
            <Button onClick={() => void navigate({ to: '/download' })}>下载桌面客户端 →</Button>
            <Button
              variant="outline"
              onClick={() =>
                void navigate({ to: '/docs/$', params: { _splat: 'getting-started/client-guide' } })
              }
            >
              查看使用指南
            </Button>
          </div>
        </SurfaceCard>
      ) : (
        <SurfaceCard padding="md">
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as 'history' | 'current-captains')}
          >
            <TabsList className="mb-3">
              <TabsTrigger value="history">历史记录</TabsTrigger>
              <TabsTrigger value="current-captains">当前在舰用户</TabsTrigger>
            </TabsList>

            <TabsContent
              value="history"
              className="space-y-4"
            >
              <div className="flex-between flex-wrap gap-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <DateRangeBar
                    preset={datePreset}
                    presets={EVENT_PRESETS}
                    startDate={startDate}
                    endDate={endDate}
                    onPresetChange={handlePresetChange}
                    onDateRangeChange={(s, e) => {
                      setStartDate(s)
                      setEndDate(e)
                      setDatePreset('')
                    }}
                  />

                  <ToggleGroup
                    value={[String(selectedType)]}
                    onValueChange={(vals) => {
                      const next = vals[0]
                      if (next !== undefined) setSelectedType(Number(next) as EventDataTypes)
                    }}
                  >
                    <ToggleGroupItem value={String(EventDataTypes.Guard)}>舰长</ToggleGroupItem>
                    <ToggleGroupItem value={String(EventDataTypes.SC)}>Superchat</ToggleGroupItem>
                  </ToggleGroup>

                  <div className="flex items-center gap-1">
                    <Input
                      value={userFilterInput}
                      onChange={(e) => setUserFilterInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleApplyUserFilter()
                      }}
                      placeholder="筛选 UID / OUID / 用户名"
                      className="w-48"
                    />
                    <Button
                      variant="outline"
                      onClick={handleApplyUserFilter}
                    >
                      应用
                    </Button>
                    {userFilterInput || Object.keys(userFilterApplied).length > 0 ? (
                      <Button
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={handleClearUserFilter}
                      >
                        清空
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <ToggleGroup
                    value={[exportType]}
                    onValueChange={(vals) => {
                      const next = vals[0] as 'csv' | 'json' | undefined
                      if (next) setExportType(next)
                    }}
                  >
                    <ToggleGroupItem value="csv">CSV</ToggleGroupItem>
                    <ToggleGroupItem value="json">JSON</ToggleGroupItem>
                  </ToggleGroup>

                  <Button
                    variant="outline"
                    disabled={selectedEvents.length === 0 || isLoading || isLoadingMore}
                    onClick={handleExport}
                  >
                    <Download />
                    导出
                  </Button>
                </div>
              </div>

              {selectedType === EventDataTypes.Guard ? (
                <GuardManualAddBar
                  isDemoMode={isDemoMode}
                  disabled={isLoading || isLoadingMore}
                  onOpenReconcile={() => setReconcileOpen(true)}
                  onDemoAdded={(mockItem) =>
                    queryClient.setQueryData<
                      { pages: EventModel[][]; pageParams: number[] } | undefined
                    >(eventsQueryKey, (prev) =>
                      prev
                        ? {
                            ...prev,
                            pages: [[mockItem, ...(prev.pages[0] ?? [])], ...prev.pages.slice(1)],
                          }
                        : prev,
                    )
                  }
                  onServerAdded={() => queryClient.invalidateQueries({ queryKey: eventsQueryKey })}
                />
              ) : null}

              <div className="flex-between flex-wrap gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-muted-foreground">
                    已加载 {eventSummary.count} 条{hasMore ? ' (可继续加载)' : ''}
                  </span>
                  <Badge variant="secondary">人数 {eventSummary.uniqueUsers}</Badge>
                  <Badge variant="outline">金额合计 ¥{eventSummary.totalPrice}</Badge>
                  {selectedType === EventDataTypes.Guard ? (
                    <Badge variant="outline">数量合计 {eventSummary.totalNum}</Badge>
                  ) : null}
                </div>

                <ToggleGroup
                  value={[displayMode]}
                  onValueChange={(vals) => {
                    const next = vals[0] as 'grid' | 'column' | undefined
                    if (next) setDisplayMode(next)
                  }}
                >
                  <ToggleGroupItem
                    value="grid"
                    aria-label="网格视图"
                  >
                    <LayoutGrid className="size-3.5" />
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="column"
                    aria-label="列表视图"
                  >
                    <List className="size-3.5" />
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              {displayMode === 'grid' ? (
                selectedEvents.length === 0 && !isLoading ? (
                  <div className="py-12">
                    <Empty description="在选定时间范围内没有找到事件记录" />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {selectedEvents.map((item) => {
                      const badgeBg =
                        selectedType === EventDataTypes.Guard
                          ? getGuardTierBgClass(item.price)
                          : getScTierBgClass(item.price)
                      return (
                        <div
                          key={item.id ?? `${item.time}_${item.uid}_${item.price}`}
                          className="group relative p-3 rounded-lg border border-border bg-card/60 flex flex-col items-center text-center space-y-1.5 hover:border-brand/40 transition-colors min-h-40"
                        >
                          {selectedType === EventDataTypes.Guard && item.id ? (
                            <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <SimpleTooltip content="删除记录">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="删除记录"
                                  className="text-muted-foreground hover:text-destructive"
                                  onClick={() => void handleDeleteGuardEvent(item)}
                                >
                                  <Trash2 />
                                </Button>
                              </SimpleTooltip>
                            </div>
                          ) : null}

                          <Avatar className="size-12 border border-border">
                            <AvatarImage
                              src={
                                isDemoMode
                                  ? ''
                                  : item.uid
                                    ? `${AVATAR_URL}${item.uid}`
                                    : (item.uface ?? '')
                              }
                              alt={item.uname}
                              referrerPolicy="no-referrer"
                            />
                            <AvatarFallback>{item.uname.slice(0, 1)}</AvatarFallback>
                          </Avatar>

                          <div className="flex items-center gap-1">
                            {selectedType === EventDataTypes.Guard ? (
                              <Badge
                                variant="outline"
                                size="xs"
                              >
                                {item.msg}
                              </Badge>
                            ) : null}
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-full text-white font-mono font-bold ${badgeBg}`}
                            >
                              ¥{item.price}
                            </span>
                          </div>

                          <SimpleTooltip content={item.uname}>
                            <div className="font-semibold text-xs truncate max-w-full text-foreground">
                              {item.uname}
                            </div>
                          </SimpleTooltip>

                          <div className="text-[10px] text-muted-foreground">
                            {formatDateTimeShort(item.time)}
                          </div>

                          {selectedType === EventDataTypes.SC ? (
                            <div className="text-[11px] text-muted-foreground line-clamp-2 mt-1 px-1">
                              {item.msg}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                )
              ) : (
                <div className="rounded-md border border-border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>用户名</TableHead>
                        <TableHead>OUID / UID</TableHead>
                        <TableHead>时间</TableHead>
                        {selectedType === EventDataTypes.Guard ? <TableHead>类型</TableHead> : null}
                        <TableHead>价格</TableHead>
                        {selectedType === EventDataTypes.SC ? <TableHead>内容</TableHead> : null}
                        {selectedType === EventDataTypes.Guard ? (
                          <TableHead className="text-right">操作</TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedEvents.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={6}
                            className="py-8 text-center text-muted-foreground"
                          >
                            没有找到事件记录
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedEvents.map((item) => {
                          const badgeBg =
                            selectedType === EventDataTypes.Guard
                              ? getGuardTierBgClass(item.price)
                              : getScTierBgClass(item.price)
                          return (
                            <TableRow key={item.id ?? `${item.time}_${item.uid}_${item.price}`}>
                              <TableCell className="font-semibold">{item.uname}</TableCell>
                              <TableCell className="font-mono text-muted-foreground">
                                {formatOuidOrUid(item.ouId, item.uid)}
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {formatDateTime(item.time)}
                              </TableCell>
                              {selectedType === EventDataTypes.Guard ? (
                                <TableCell>{item.msg}</TableCell>
                              ) : null}
                              <TableCell>
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded-full text-white font-mono font-bold ${badgeBg}`}
                                >
                                  ¥{item.price}
                                </span>
                              </TableCell>
                              {selectedType === EventDataTypes.SC ? (
                                <TableCell className="text-muted-foreground max-w-xs truncate">
                                  {item.msg}
                                </TableCell>
                              ) : null}
                              {selectedType === EventDataTypes.Guard ? (
                                <TableCell className="text-right">
                                  {item.id ? (
                                    <Button
                                      size="icon-xs"
                                      variant="ghost"
                                      aria-label="删除记录"
                                      className="text-destructive"
                                      onClick={() => void handleDeleteGuardEvent(item)}
                                    >
                                      <Trash2 />
                                    </Button>
                                  ) : null}
                                </TableCell>
                              ) : null}
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              {hasMore ? (
                <div className="pt-2 flex justify-center">
                  <Button
                    variant="outline"
                    disabled={isLoadingMore}
                    onClick={() => void eventsQuery.fetchNextPage()}
                  >
                    {isLoadingMore ? <Loader2 className="animate-spin" /> : null}
                    加载更多
                  </Button>
                </div>
              ) : null}
            </TabsContent>

            <TabsContent
              value="current-captains"
              className="space-y-4"
            >
              <CurrentCaptainsTab
                accountId={account?.id ?? 0}
                enabled={isVerified && activeTab === 'current-captains'}
                isDemoMode={isDemoMode}
              />
            </TabsContent>
          </Tabs>
        </SurfaceCard>
      )}

      <GuardReconcileSheet
        open={reconcileOpen}
        onOpenChange={setReconcileOpen}
        initialStartDate={startDate}
        initialEndDate={endDate}
        isDemoMode={isDemoMode}
        reconcile={(request, signal) =>
          studioPost('/api/event/guard/reconcile', request, { signal })
        }
        sync={(request) => studioPost('/api/event/guard/reconcile-sync', request)}
        onSynced={() => void queryClient.invalidateQueries({ queryKey: eventsQueryKey })}
      />
    </div>
  )
}
