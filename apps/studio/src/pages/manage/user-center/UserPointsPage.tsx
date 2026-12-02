import { useQuery } from '@tanstack/react-query'
import type { ResponseAllPointsModel } from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  StatMetric,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  ArrowRight,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Flame,
  Gift,
  RefreshCw,
  Search,
  Wallet,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { biliGet } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage, formatFullDate, formatMonthDay } from './userCenterApi'
import { createDemoPoints } from './userDemoData'

type PointSortMode = 'default' | 'balance-desc' | 'streak-desc'

export function UserPointsPage() {
  const { account, biliAuth, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [keyword, setKeyword] = useState('')
  const [sortMode, setSortMode] = useState<PointSortMode>('default')
  const [expandedOwnerId, setExpandedOwnerId] = useState<number | null>(null)

  const pointsQuery = useQuery({
    queryKey: ['user-center', 'points', account?.id ?? 0, biliAuth?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoPoints()
      return biliGet<ResponseAllPointsModel[]>(
        '/api/point/user/get-all-point',
        undefined,
        hasStationSession,
      )
    },
    staleTime: 30_000,
  })

  const rawPoints = useMemo(() => pointsQuery.data ?? [], [pointsQuery.data])

  const filteredPoints = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const list = q
      ? rawPoints.filter((item) => item.owner.name.toLowerCase().includes(q))
      : rawPoints
    if (sortMode === 'balance-desc') {
      return list.toSorted((a, b) => b.points - a.points)
    }
    if (sortMode === 'streak-desc') {
      return list.toSorted(
        (a, b) => (b.consecutiveCheckInDays ?? 0) - (a.consecutiveCheckInDays ?? 0),
      )
    }
    return list
  }, [rawPoints, keyword, sortMode])

  const totalPoints = useMemo(
    () => rawPoints.reduce((sum, item) => sum + item.points, 0),
    [rawPoints],
  )
  const maxStreak = useMemo(
    () => rawPoints.reduce((max, item) => Math.max(max, item.consecutiveCheckInDays ?? 0), 0),
    [rawPoints],
  )
  const totalCheckIns = useMemo(
    () => rawPoints.reduce((sum, item) => sum + (item.totalCheckInDays ?? 0), 0),
    [rawPoints],
  )

  const handleRefresh = async () => {
    try {
      await pointsQuery.refetch()
    } catch (err) {
      toast.error(`获取积分失败：${extractErrorMessage(err)}`)
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="我的积分与签到"
        description="查看你在各主播频道的积分余额、连签进度与兑换入口。"
        actions={
          <Button
            variant="outline"
            disabled={pointsQuery.isFetching}
            onClick={() => void handleRefresh()}
          >
            <RefreshCw className={`size-3.5 ${pointsQuery.isFetching ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatMetric
          label="积分总计"
          value={totalPoints.toLocaleString()}
          icon={<Wallet className="size-3.5" />}
        />
        <StatMetric
          label="已加入频道"
          value={rawPoints.length}
          icon={<Gift className="size-3.5" />}
        />
        <StatMetric
          label={`累计签到 ${totalCheckIns} 天`}
          value={`最高连签 ${maxStreak} 天`}
          icon={<Flame className="size-3.5 text-amber-500" />}
        />
      </div>

      <SurfaceCard
        padding="md"
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
          <div>
            <h2 className="text-sm font-semibold text-foreground">频道积分与打卡</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              进入各主播频道即可签到打卡或前往商城兑换礼物与特权。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-48">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索主播频道"
                className="pl-8"
              />
            </div>
            <div className="w-full sm:w-40">
              <Select
                value={sortMode}
                onValueChange={(val) => setSortMode((val as PointSortMode) || 'default')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">默认排序</SelectItem>
                  <SelectItem value="balance-desc">按积分余额</SelectItem>
                  <SelectItem value="streak-desc">按连签天数</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {pointsQuery.isPending ? (
          <div className="py-12 flex-center">
            <Spin label="正在加载积分数据..." />
          </div>
        ) : pointsQuery.isError ? (
          <Empty
            icon={<Wallet className="size-7" />}
            title="获取积分失败"
            description={extractErrorMessage(pointsQuery.error)}
            action={
              <Button
                variant="outline"
                onClick={() => void handleRefresh()}
              >
                重试
              </Button>
            }
          />
        ) : filteredPoints.length === 0 ? (
          <Empty
            icon={<Wallet className="size-7" />}
            title={rawPoints.length === 0 ? '暂无任何频道的积分' : '未找到匹配的主播频道'}
            description={
              rawPoints.length === 0
                ? '在已开通积分的主播直播间互动、签到或赠送礼物后，即可在此查看积分与打卡记录。'
                : '请尝试更换搜索关键词。'
            }
          />
        ) : (
          <div className="divide-y divide-border/60">
            {filteredPoints.map((item) => {
              const isExpanded = expandedOwnerId === item.owner.id
              const checkInDates = item.recentCheckInDates ?? []
              return (
                <article
                  key={item.owner.id}
                  className="py-3 first:pt-0 last:pb-0 space-y-2.5"
                >
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <Avatar className="size-10 shrink-0 border border-border/60">
                        <AvatarImage src={item.owner.faceUrl ?? undefined} />
                        <AvatarFallback>{item.owner.name.slice(0, 1)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <strong className="text-sm font-medium text-foreground truncate">
                            {item.owner.name}
                          </strong>
                          {(item.consecutiveCheckInDays ?? 0) > 0 ? (
                            <Badge
                              variant="secondary"
                              size="xs"
                              className="gap-1"
                            >
                              <Flame className="size-3 text-amber-500" />
                              连签 {item.consecutiveCheckInDays} 天
                            </Badge>
                          ) : null}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                          <span>频道专属积分</span>
                          {(item.totalCheckInDays ?? 0) > 0 ? (
                            <>
                              <span>· 累计签到 {item.totalCheckInDays} 天</span>
                              {item.lastCheckInAt ? (
                                <span>· 最近 {formatFullDate(item.lastCheckInAt)}</span>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 ml-auto">
                      <div className="text-right">
                        <strong className="text-base font-bold font-mono tabular-nums text-foreground">
                          {item.points.toLocaleString()}
                        </strong>
                        <span className="text-xs text-muted-foreground ml-1">分</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {checkInDates.length > 0 ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setExpandedOwnerId(isExpanded ? null : item.owner.id)}
                          >
                            <CalendarCheck className="size-3.5" />
                            打卡
                            {isExpanded ? (
                              <ChevronUp className="size-3" />
                            ) : (
                              <ChevronDown className="size-3" />
                            )}
                          </Button>
                        ) : null}
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            window.open(
                              `/@${encodeURIComponent(item.owner.name)}/goods`,
                              '_blank',
                              'noopener,noreferrer',
                            )
                          }
                        >
                          前往兑换
                          <ArrowRight className="size-3" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && checkInDates.length > 0 ? (
                    <div className="pl-13 pt-1 flex flex-col gap-2">
                      <div className="flex-between gap-2 text-xs text-muted-foreground">
                        <span>近期签到记录（最近 {checkInDates.length} 次）</span>
                        <Button
                          variant="link"
                          size="xs"
                          className="h-auto p-0"
                          onClick={() =>
                            window.open(
                              `/@${encodeURIComponent(item.owner.name)}/check-in`,
                              '_blank',
                              'noopener,noreferrer',
                            )
                          }
                        >
                          查看频道签到榜
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {checkInDates.map((ts) => (
                          <Badge
                            key={ts}
                            variant="outline"
                            size="xs"
                            className="font-mono tabular-nums"
                          >
                            {formatMonthDay(ts)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
      </SurfaceCard>
    </div>
  )
}
