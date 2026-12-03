import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  CopyButton,
  Empty,
  Input,
  Spin,
  StatMetric,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  CalendarCheck,
  CheckCircle2,
  Flame,
  IdCard,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { lazy, Suspense, useState } from 'react'

import { performViewerCheckIn } from '../api/public-mutations'
import {
  fetchPublicCheckInKeyword,
  fetchPublicCheckInRanking,
  fetchViewerCheckInStatus,
} from '../api/public-queries'
import type { PublicCheckInRankItem, ViewerCheckInStatus } from '../api/types'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'

const ViewerFanCardDialog = lazy(() => import('../components/ViewerFanCardDialog'))

function getRangeStartMs(period: 'all' | 'today' | 'week' | 'month'): number | null {
  if (period === 'all') return null
  const now = new Date()
  if (period === 'today') {
    now.setHours(0, 0, 0, 0)
    return now.getTime()
  }
  if (period === 'week') {
    now.setDate(now.getDate() - ((now.getDay() || 7) - 1))
    now.setHours(0, 0, 0, 0)
    return now.getTime()
  }
  return new Date(now.getFullYear(), now.getMonth(), 1).getTime()
}

function formatDateTime(ts: number): string {
  const date = new Date(ts < 1e12 ? ts * 1000 : ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function CheckInPage() {
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback } = usePublicPage()
  const { viewer, isAuthed, openAuthDialog } = useViewerAuth()
  const [fanCard, setFanCard] = useState<{
    ouid: string
    name: string
    trigger: HTMLButtonElement
  } | null>(null)

  const [period, setPeriod] = useState<'all' | 'today' | 'week' | 'month'>('all')
  const [userFilter, setUserFilter] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 15

  const keywordQuery = useQuery({
    queryKey: ['public-page', 'checkin-keyword', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicCheckInKeyword(userInfo.id, isDemoFallback, signal),
  })

  const rankingQuery = useQuery({
    queryKey: ['public-page', 'checkin-ranking', userInfo.id, period === 'month', isDemoFallback],
    queryFn: ({ signal }) =>
      fetchPublicCheckInRanking(
        userInfo.id,
        isDemoFallback,
        { count: 100, monthly: period === 'month' },
        signal,
      ),
  })

  const statusKey = ['public-page', 'checkin-status', userInfo.id, viewer?.id, isDemoFallback]
  const statusQuery = useQuery({
    queryKey: statusKey,
    queryFn: ({ signal }) => fetchViewerCheckInStatus(userInfo.id, isDemoFallback, signal),
    enabled: isAuthed && userInfo.id > 0,
  })

  const checkInMutation = useMutation({
    mutationFn: () => performViewerCheckIn({ vId: userInfo.id, isDemo: isDemoFallback }),
    onSuccess: (res) => {
      if (!res.success) {
        toast.warning(res.message || '今日已完成签到')
        return
      }
      if (isDemoFallback) {
        queryClient.setQueryData<ViewerCheckInStatus>(statusKey, {
          hasCheckedInToday: true,
          consecutiveDays: res.consecutiveDays,
          totalDays: 25,
          points: res.points,
          todayRank: res.todayRank,
          lastCheckInTime: Date.now(),
        })
        queryClient.setQueryData<PublicCheckInRankItem[]>(
          ['public-page', 'checkin-ranking', userInfo.id, period === 'month', isDemoFallback],
          (prev) => {
            const name = viewer?.name ?? '星尘观测员'
            const existing = (prev ?? []).filter((r) => r.name !== name)
            const mine: PublicCheckInRankItem = {
              ouId: 'ou-demo-me',
              name,
              consecutiveDays: res.consecutiveDays,
              points: res.points,
              lastCheckInTime: Date.now(),
              isAuthed: true,
              monthlyCheckInCount: 12,
              totalCheckInCount: 25,
            }
            return [mine, ...existing].toSorted((a, b) => b.points - a.points)
          },
        )
      } else {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'checkin-status'] })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'checkin-ranking'] })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
      }
      toast.success(res.message || '今日签到成功')
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '签到失败')
    },
  })

  const keyword = keywordQuery.data ?? '签到'
  const rawItems = rankingQuery.data ?? []
  const rangeStart = getRangeStartMs(period)
  const kw = userFilter.trim().toLowerCase()

  const filteredItems = rawItems.filter((item) => {
    if (rangeStart !== null) {
      const ts = item.lastCheckInTime < 1e12 ? item.lastCheckInTime * 1000 : item.lastCheckInTime
      if (ts < rangeStart) return false
    }
    if (kw && !item.name.toLowerCase().includes(kw)) return false
    return true
  })

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize)

  const topStreak = rawItems.reduce((max, item) => Math.max(max, item.consecutiveDays), 0)
  const topPoints = rawItems.reduce((max, item) => Math.max(max, item.points), 0)
  const myStatus = statusQuery.data

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Trophy className="size-5 text-primary" />
            <span>每日打卡与签到排行</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            支持网页直接打卡或在直播间发送签到口令，累计连续签到天数与积分。
          </p>
        </div>

        <Tabs
          value={period}
          onValueChange={(v) => {
            setPeriod(v as 'all' | 'today' | 'week' | 'month')
            setPage(1)
          }}
        >
          <TabsList>
            <TabsTrigger value="all">全部</TabsTrigger>
            <TabsTrigger value="today">今日</TabsTrigger>
            <TabsTrigger value="week">本周</TabsTrigger>
            <TabsTrigger value="month">本月</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* 每日网页签到打卡卡片 */}
      <SurfaceCard className="flex flex-wrap items-center justify-between gap-3 border-primary/35 bg-primary/8">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-foreground">今日签到打卡</span>
            {myStatus?.hasCheckedInToday && (
              <Badge
                variant="default"
                className="gap-1"
              >
                <CheckCircle2 className="size-3" />
                <span>今日已打卡</span>
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            {isAuthed && myStatus
              ? `连续签到 ${myStatus.consecutiveDays} 天 · 累计 ${myStatus.totalDays} 天 · 当前积分 ${myStatus.points.toLocaleString()}`
              : '完成观众身份认证后即可一键网页签到并累计连签积分。'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAuthed ? (
            <Button
              disabled={Boolean(myStatus?.hasCheckedInToday) || checkInMutation.isPending}
              onClick={() => checkInMutation.mutate()}
            >
              <CalendarCheck className="size-3.5" />
              <span>
                {checkInMutation.isPending
                  ? '打卡中...'
                  : myStatus?.hasCheckedInToday
                    ? '今日已签到'
                    : '立即每日签到'}
              </span>
            </Button>
          ) : (
            <Button onClick={openAuthDialog}>认证 B站账号并签到</Button>
          )}
        </div>
      </SurfaceCard>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatMetric
          label="上榜人数"
          value={filteredItems.length}
          icon={<Trophy className="size-3.5" />}
        />
        <StatMetric
          label="最高连签"
          value={`${topStreak} 天`}
          icon={<Flame className="size-3.5" />}
        />
        <StatMetric
          label="最高积分"
          value={topPoints.toLocaleString()}
          icon={<Sparkles className="size-3.5" />}
        />
        <StatMetric
          label="弹幕口令"
          value={keyword}
          icon={<CalendarCheck className="size-3.5" />}
        />
      </div>

      <SurfaceCard className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-44 flex-1">
          <Input
            value={userFilter}
            onChange={(e) => {
              setUserFilter(e.target.value)
              setPage(1)
            }}
            placeholder="搜索榜单用户名..."
            aria-label="搜索签到用户"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton
            text={keyword}
            size="xs"
            label={`复制口令「${keyword}」`}
            copiedLabel="已复制口令"
            toastMessage={`已复制签到口令：${keyword}`}
          />
          <Button
            variant="outline"
            size="xs"
            disabled={rankingQuery.isFetching}
            onClick={() => void rankingQuery.refetch()}
          >
            <RefreshCw className="size-3.5" />
            <span>刷新</span>
          </Button>
        </div>
      </SurfaceCard>

      <SurfaceCard
        padding="none"
        className="overflow-hidden"
      >
        {rankingQuery.isLoading ? (
          <div className="flex-center py-12">
            <Spin label="加载签到榜单..." />
          </div>
        ) : pagedItems.length === 0 ? (
          <div className="p-6">
            <Empty
              icon={<Trophy className="size-5" />}
              title="暂无签到数据"
              description="当前筛选条件下还没有观众打卡记录。"
            />
          </div>
        ) : (
          <>
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">排名</TableHead>
                    <TableHead>观众</TableHead>
                    <TableHead className="text-right">连续签到</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">本月 / 累计</TableHead>
                    <TableHead className="hidden text-right md:table-cell">最近签到</TableHead>
                    <TableHead className="text-right">积分</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedItems.map((item, idx) => {
                    const rank = (safePage - 1) * pageSize + idx + 1
                    const ouid = isDemoFallback ? undefined : item.ouId
                    return (
                      <TableRow key={`${item.ouId ?? item.name}-${rank}`}>
                        <TableCell>
                          <Badge
                            variant={rank <= 3 ? 'default' : 'secondary'}
                            className="tabular-nums"
                          >
                            #{rank}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-0 items-center gap-2">
                            <Avatar className="size-6 shrink-0 border border-border">
                              {item.avatar && (
                                <AvatarImage
                                  src={item.avatar}
                                  alt={item.name}
                                />
                              )}
                              <AvatarFallback>{item.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            {ouid ? (
                              <Button
                                variant="ghost"
                                size="xs"
                                className="h-auto min-w-0 max-w-[140px] justify-start gap-1 px-0 py-0 font-medium sm:max-w-xs"
                                aria-label={`查看${item.name}的公开粉丝名片`}
                                onClick={(event) =>
                                  setFanCard({
                                    ouid,
                                    name: item.name,
                                    trigger: event.currentTarget,
                                  })
                                }
                              >
                                <span className="truncate">{item.name}</span>
                                <IdCard className="size-3.5 shrink-0 text-muted-foreground" />
                              </Button>
                            ) : (
                              <span className="max-w-[140px] truncate text-xs font-medium text-foreground sm:max-w-xs">
                                {item.name}
                              </span>
                            )}
                            {item.isAuthed && (
                              <Badge
                                variant="outline"
                                className="hidden sm:inline-flex"
                              >
                                已认证
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {item.consecutiveDays} 天
                        </TableCell>
                        <TableCell className="hidden text-right text-xs text-muted-foreground tabular-nums sm:table-cell">
                          {item.monthlyCheckInCount} / {item.totalCheckInCount}
                        </TableCell>
                        <TableCell className="hidden text-right text-[11px] text-muted-foreground tabular-nums md:table-cell">
                          {formatDateTime(item.lastCheckInTime)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold text-primary tabular-nums">
                          {item.points.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 border-t border-border/60 p-3">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={safePage <= 1}
                  onClick={() => setPage(Math.max(1, safePage - 1))}
                >
                  上一页
                </Button>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(Math.min(totalPages, safePage + 1))}
                >
                  下一页
                </Button>
              </div>
            )}
          </>
        )}
      </SurfaceCard>
      {fanCard && (
        <Suspense fallback={null}>
          <ViewerFanCardDialog
            {...fanCard}
            streamerId={userInfo.id}
            onClose={() => setFanCard(null)}
          />
        </Suspense>
      )}
    </div>
  )
}

export default CheckInPage
