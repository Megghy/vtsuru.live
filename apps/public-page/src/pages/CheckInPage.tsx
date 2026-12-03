import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge,
  Button,
  CopyButton,
  Input,
  StatMetric,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { CalendarCheck, CheckCircle2, Flame, RefreshCw, Trophy } from 'lucide-react'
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
import { CheckInRanking } from './check-in/CheckInRanking'
import { getCheckInRangeStart, type CheckInPeriod } from './check-in/ranking-date'

const ViewerFanCardDialog = lazy(() => import('../components/ViewerFanCardDialog'))

function CheckInPage() {
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback } = usePublicPage()
  const { viewer, isAuthed, openAuthDialog } = useViewerAuth()
  const [fanCard, setFanCard] = useState<{
    ouid: string
    name: string
    trigger: HTMLButtonElement
  } | null>(null)

  const [period, setPeriod] = useState<CheckInPeriod>('all')
  const [userFilter, setUserFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const rankingKey = ['public-page', 'checkin-ranking', userInfo.id, isDemoFallback]

  const keywordQuery = useQuery({
    queryKey: ['public-page', 'checkin-keyword', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicCheckInKeyword(userInfo.id, isDemoFallback, signal),
  })

  const rankingQuery = useQuery({
    queryKey: rankingKey,
    queryFn: ({ signal }) =>
      fetchPublicCheckInRanking(userInfo.id, isDemoFallback, { count: 100 }, signal),
    retry: false,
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
        queryClient.setQueryData<PublicCheckInRankItem[]>(rankingKey, (prev) => {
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
          return [mine, ...existing].toSorted((a, b) => b.consecutiveDays - a.consecutiveDays)
        })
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
  const rangeStart = getCheckInRangeStart(period)
  const kw = userFilter.trim().toLowerCase()

  const filteredItems = rawItems.filter(
    (item) => item.lastCheckInTime >= rangeStart && item.name.toLowerCase().includes(kw),
  )
  const topStreak = rawItems.reduce((max, item) => Math.max(max, item.consecutiveDays), 0)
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
            setPeriod(v as CheckInPeriod)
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

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
            onClick={() => {
              setPage(1)
              void rankingQuery.refetch()
            }}
          >
            <RefreshCw className="size-3.5" />
            <span>刷新</span>
          </Button>
        </div>
      </SurfaceCard>

      <CheckInRanking
        items={filteredItems}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
        loading={rankingQuery.isLoading}
        error={rankingQuery.error?.message}
        onRetry={() => void rankingQuery.refetch()}
        onFanCard={
          isDemoFallback ? undefined : (ouid, name, trigger) => setFanCard({ ouid, name, trigger })
        }
      />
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
