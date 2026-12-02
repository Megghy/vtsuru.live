import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ResponseLiveInfoModel } from '@vtsuru/api/generated'
import { readLocalPref, writeLocalPref } from '@vtsuru/platform'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Empty,
  Input,
  NumberField,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  StatMetric,
  SurfaceCard,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@vtsuru/ui'
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Clock,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  TrendingUp,
  Video,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioGet } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { DEMO_LIVES } from './demoData'
import { LiveInfoCard } from './LiveInfoCard'
import { EventFetcherStatusBadge } from './utils'

type StatusFilter = 'all' | 'live' | 'finished'
type SortKey = 'startAt' | 'danmakusCount' | 'totalIncome' | 'interactionCount'
type SortOrder = 'desc' | 'asc'

const KEY_PAGE_SIZE = 'vtsuru:manage-live:page-size'
const KEY_SORT_KEY = 'vtsuru:manage-live:sort-key'
const KEY_SORT_ORDER = 'vtsuru:manage-live:sort-order'
const KEY_AUTO_REFRESH = 'vtsuru:manage-live:auto-refresh'
const KEY_REFRESH_SEC = 'vtsuru:manage-live:refresh-sec'

export function LiveRecordsManagePage() {
  const navigate = useNavigate()
  const { account, isDemoMode } = useAccount()
  const isVerified = Boolean(account?.isBiliVerified || isDemoMode)

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(() => readLocalPref<number>(KEY_PAGE_SIZE, 10))
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortKey, setSortKey] = useState<SortKey>(() =>
    readLocalPref<SortKey>(KEY_SORT_KEY, 'startAt'),
  )
  const [sortOrder, setSortOrder] = useState<SortOrder>(() =>
    readLocalPref<SortOrder>(KEY_SORT_ORDER, 'desc'),
  )
  const [autoRefresh, setAutoRefresh] = useState(() =>
    readLocalPref<boolean>(KEY_AUTO_REFRESH, false),
  )
  const [refreshSeconds, setRefreshSeconds] = useState(() =>
    readLocalPref<number>(KEY_REFRESH_SEC, 60),
  )
  const [renderNowMs, setRenderNowMs] = useState(() => Date.now())

  const clampedRefreshMs = Math.max(10, Math.min(300, refreshSeconds || 60)) * 1000

  const livesQuery = useQuery({
    queryKey: ['analytics', 'lives', account?.id ?? 0, isDemoMode],
    enabled: isVerified,
    refetchInterval: isVerified && autoRefresh ? clampedRefreshMs : false,
    queryFn: async () => {
      setRenderNowMs(Date.now())
      if (isDemoMode) return DEMO_LIVES
      return studioGet<ResponseLiveInfoModel[]>('/api/live/get-all')
    },
  })

  const lives = useMemo<ResponseLiveInfoModel[]>(() => livesQuery.data ?? [], [livesQuery.data])

  const overviewStats = useMemo(() => {
    let livingCount = 0
    let totalMinutes = 0
    let totalDanmakus = 0
    let totalIncome = 0

    for (const item of lives) {
      if (!item.isFinish) livingCount++
      const start = Number(item.startAt) || 0
      const end = item.isFinish ? Number(item.stopAt) || start : renderNowMs
      if (start > 0 && end >= start) {
        totalMinutes += Math.floor((end - start) / 60000)
      }
      totalDanmakus += item.danmakusCount || 0
      totalIncome += item.totalIncome || 0
    }

    return {
      totalCount: lives.length,
      livingCount,
      totalHours: (totalMinutes / 60).toFixed(1),
      totalDanmakus,
      totalIncome,
    }
  }, [lives, renderNowMs])

  const filteredAndSortedLives = useMemo(() => {
    let arr = lives.filter((l) =>
      statusFilter === 'all' ? true : statusFilter === 'live' ? !l.isFinish : l.isFinish,
    )
    const trimmed = keyword.trim().toLowerCase()
    if (trimmed) {
      arr = arr.filter(
        (l) => l.title.toLowerCase().includes(trimmed) || l.liveId.toLowerCase().includes(trimmed),
      )
    }
    return arr.toSorted((a, b) => {
      const av = a[sortKey] ?? 0
      const bv = b[sortKey] ?? 0
      const diff = av > bv ? 1 : av < bv ? -1 : 0
      return sortOrder === 'asc' ? diff : -diff
    })
  }, [keyword, lives, sortKey, sortOrder, statusFilter])

  const totalFilteredCount = filteredAndSortedLives.length
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedLives = useMemo(() => {
    const start = Math.max(0, (safePage - 1) * pageSize)
    return filteredAndSortedLives.slice(start, start + pageSize)
  }, [filteredAndSortedLives, pageSize, safePage])

  const resetFilters = () => {
    setKeyword('')
    setStatusFilter('all')
    setSortKey('startAt')
    setSortOrder('desc')
    writeLocalPref(KEY_SORT_KEY, 'startAt')
    writeLocalPref(KEY_SORT_ORDER, 'desc')
    setPage(1)
  }

  return (
    <div className="space-y-4 w-full">
      <PageHeader
        title="直播记录"
        description="汇总历史直播场次，提供单场弹幕明细、打赏排行与语音转写切片复盘"
        badge={
          <EventFetcherStatusBadge
            account={account}
            isDemoMode={isDemoMode}
          />
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              onClick={() => void navigate({ to: '/manage/analyze' })}
            >
              <TrendingUp className="text-brand" />
              深度看板
            </Button>
            <Button
              variant="ghost"
              disabled={livesQuery.isFetching}
              onClick={resetFilters}
            >
              重置筛选
            </Button>
            <Button
              variant="brand"
              disabled={livesQuery.isFetching || !isVerified}
              onClick={() => void livesQuery.refetch()}
            >
              {livesQuery.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              刷新
            </Button>
          </div>
        }
      />

      {!isVerified ? (
        <Alert>
          <AlertTitle>未认证</AlertTitle>
          <AlertDescription>尚未进行 Bilibili 认证，请先在总览面板完成账号绑定。</AlertDescription>
        </Alert>
      ) : null}

      {isVerified && livesQuery.isError ? (
        <Alert variant="destructive">
          <AlertTitle>加载失败</AlertTitle>
          <AlertDescription className="flex-between gap-2">
            <span>
              {livesQuery.error instanceof Error ? livesQuery.error.message : '无法获取直播记录'}
            </span>
            <Button
              variant="outline"
              disabled={livesQuery.isFetching}
              onClick={() => void livesQuery.refetch()}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {isVerified ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatMetric
              label="总直播场次"
              value={
                <span className="inline-flex items-center gap-2">
                  <span>{overviewStats.totalCount} 场</span>
                  {overviewStats.livingCount > 0 ? (
                    <Badge
                      variant="destructive"
                      size="xs"
                    >
                      {overviewStats.livingCount} 场直播中
                    </Badge>
                  ) : null}
                </span>
              }
              hint={overviewStats.livingCount > 0 ? '正在实时同步' : '当前未开播'}
              icon={<Video className="size-3.5" />}
            />
            <StatMetric
              label="累计直播时长"
              value={`${overviewStats.totalHours} 小时`}
              hint="历史开播累计时长"
              icon={<Clock className="size-3.5" />}
            />
            <StatMetric
              label="累计互动弹幕"
              value={`${overviewStats.totalDanmakus.toLocaleString()} 条`}
              hint="弹幕与观众发言总量"
              icon={<MessageSquare className="size-3.5" />}
            />
            <StatMetric
              label="累计打赏收益"
              value={`¥${overviewStats.totalIncome.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`}
              hint="礼物 / SC / 舰长打赏"
              icon={<Wallet className="size-3.5 text-amber-500" />}
            />
          </div>

          <SurfaceCard
            padding="sm"
            className="space-y-2.5"
          >
            <div className="flex-between flex-wrap gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-56">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    value={keyword}
                    onChange={(e) => {
                      setKeyword(e.target.value)
                      setPage(1)
                    }}
                    placeholder="搜索标题或场次 ID..."
                    className="pl-8"
                  />
                </div>

                <ToggleGroup
                  value={[statusFilter]}
                  onValueChange={(vals) => {
                    const next = vals[0] as StatusFilter | undefined
                    if (next) {
                      setStatusFilter(next)
                      setPage(1)
                    }
                  }}
                >
                  <ToggleGroupItem value="all">全部</ToggleGroupItem>
                  <ToggleGroupItem value="live">直播中</ToggleGroupItem>
                  <ToggleGroupItem value="finished">已结束</ToggleGroupItem>
                </ToggleGroup>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span>排序</span>
                  <Select
                    value={sortKey}
                    onValueChange={(v) => {
                      if (v) {
                        const next = v as SortKey
                        setSortKey(next)
                        writeLocalPref(KEY_SORT_KEY, next)
                      }
                    }}
                  >
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="startAt">开播时间</SelectItem>
                      <SelectItem value="danmakusCount">弹幕总量</SelectItem>
                      <SelectItem value="interactionCount">互动人次</SelectItem>
                      <SelectItem value="totalIncome">打赏收益</SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    variant="outline"
                    onClick={() => {
                      const next: SortOrder = sortOrder === 'desc' ? 'asc' : 'desc'
                      setSortOrder(next)
                      writeLocalPref(KEY_SORT_ORDER, next)
                    }}
                  >
                    {sortOrder === 'desc' ? <ArrowDownWideNarrow /> : <ArrowUpNarrowWide />}
                    {sortOrder === 'desc' ? '降序' : '升序'}
                  </Button>
                </div>

                <div className="h-4 w-px bg-border mx-1" />

                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span>自动刷新</span>
                  <Switch
                    checked={autoRefresh}
                    onCheckedChange={(checked) => {
                      setAutoRefresh(checked)
                      writeLocalPref(KEY_AUTO_REFRESH, checked)
                    }}
                  />
                  {autoRefresh ? (
                    <NumberField
                      min={10}
                      max={300}
                      showButtons={false}
                      className="w-16"
                      value={refreshSeconds}
                      onValueChange={(val) => {
                        if (val !== null) {
                          setRefreshSeconds(val)
                          writeLocalPref(KEY_REFRESH_SEC, val)
                        }
                      }}
                    />
                  ) : null}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground pt-1.5 border-t border-border">
              共找到 <strong className="text-foreground font-mono">{totalFilteredCount}</strong>{' '}
              条直播场次
            </div>
          </SurfaceCard>

          {livesQuery.isLoading && lives.length === 0 ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton
                  key={idx}
                  className="h-24 rounded-lg"
                />
              ))}
            </div>
          ) : filteredAndSortedLives.length === 0 ? (
            <SurfaceCard
              padding="lg"
              className="flex-col-center gap-3 py-10"
            >
              <Empty description="未找到符合条件的直播记录" />
              <Button
                variant="outline"
                onClick={resetFilters}
              >
                清空筛选条件
              </Button>
            </SurfaceCard>
          ) : (
            <>
              <div className="space-y-2.5">
                {pagedLives.map((item) => (
                  <LiveInfoCard
                    key={item.liveId}
                    live={item}
                    onSelect={(liveId) =>
                      void navigate({ to: '/manage/live/$id', params: { id: liveId } })
                    }
                  />
                ))}
              </div>

              <div className="flex-between flex-wrap gap-2 text-xs text-muted-foreground pt-1">
                <div className="flex items-center gap-2">
                  <span>共 {totalFilteredCount} 条</span>
                  <Select
                    value={String(pageSize)}
                    onValueChange={(v) => {
                      if (v) {
                        const next = Number(v)
                        setPageSize(next)
                        writeLocalPref(KEY_PAGE_SIZE, next)
                        setPage(1)
                      }
                    }}
                  >
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10 条/页</SelectItem>
                      <SelectItem value="20">20 条/页</SelectItem>
                      <SelectItem value="50">50 条/页</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    上一页
                  </Button>
                  <span className="px-2 font-mono tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    下一页
                  </Button>
                </div>
              </div>
            </>
          )}
        </>
      ) : null}
    </div>
  )
}
