import { useQuery } from '@tanstack/react-query'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  CopyButton,
  Empty,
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
} from '@vtsuru/ui'
import { CalendarCheck, Flame, Sparkles, Trophy } from 'lucide-react'
import { useState } from 'react'

import { fetchPublicCheckInKeyword, fetchPublicCheckInRanking } from '../api/public-queries'
import { usePublicPage } from '../context/public-page-context'

function CheckInPage() {
  const { userInfo, isDemoFallback } = usePublicPage()
  const [period, setPeriod] = useState<'total' | 'monthly'>('total')

  const keywordQuery = useQuery({
    queryKey: ['public-page', 'checkin-keyword', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicCheckInKeyword(userInfo.id, isDemoFallback, signal),
  })

  const rankingQuery = useQuery({
    queryKey: ['public-page', 'checkin-ranking', userInfo.id, period, isDemoFallback],
    queryFn: ({ signal }) =>
      fetchPublicCheckInRanking(
        userInfo.id,
        isDemoFallback,
        { count: 50, monthly: period === 'monthly' },
        signal,
      ),
  })

  const keyword = keywordQuery.data ?? '签到'
  const items = rankingQuery.data ?? []
  const topStreak = items.reduce((max, item) => Math.max(max, item.consecutiveDays), 0)
  const topPoints = items.reduce((max, item) => Math.max(max, item.points), 0)

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Trophy className="size-5 text-primary" />
            <span>签到排行榜</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            在直播间发送签到关键词即可累计连续签到天数与积分。
          </p>
        </div>
        <Tabs
          value={period}
          onValueChange={(v) => setPeriod(v as 'total' | 'monthly')}
        >
          <TabsList>
            <TabsTrigger value="total">总排行</TabsTrigger>
            <TabsTrigger value="monthly">本月排行</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatMetric
          label="上榜人数"
          value={items.length}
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
          label="签到关键词"
          value={keyword}
          icon={<CalendarCheck className="size-3.5" />}
        />
      </div>

      <SurfaceCard className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-foreground">
          在 B站直播间弹幕发送{' '}
          <Badge
            variant="secondary"
            className="mx-1 font-mono"
          >
            {keyword}
          </Badge>{' '}
          即可完成每日打卡。
        </div>
        <CopyButton
          text={keyword}
          size="xs"
          label="复制签到口令"
          copiedLabel="已复制口令"
          toastMessage={`已复制签到口令：${keyword}`}
        />
      </SurfaceCard>

      <SurfaceCard
        padding="none"
        className="overflow-hidden"
      >
        {rankingQuery.isLoading ? (
          <div className="flex-center py-12">
            <Spin label="加载签到榜单..." />
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <Empty
              icon={<Trophy className="size-5" />}
              title="暂无签到数据"
              description="当前周期还没有观众打卡记录。"
            />
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">排名</TableHead>
                  <TableHead>观众</TableHead>
                  <TableHead className="text-right">连续签到</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">本月 / 累计</TableHead>
                  <TableHead className="text-right">积分</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item, idx) => (
                  <TableRow key={`${item.ouId ?? item.name}-${idx}`}>
                    <TableCell>
                      <Badge
                        variant={idx < 3 ? 'default' : 'secondary'}
                        className="tabular-nums"
                      >
                        #{idx + 1}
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
                        <span className="max-w-[140px] truncate text-xs font-medium text-foreground sm:max-w-xs">
                          {item.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {item.consecutiveDays} 天
                    </TableCell>
                    <TableCell className="hidden text-right text-xs text-muted-foreground tabular-nums sm:table-cell">
                      {item.monthlyCheckInCount} / {item.totalCheckInCount}
                    </TableCell>
                    <TableCell className="text-right text-xs font-semibold text-primary tabular-nums">
                      {item.points.toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SurfaceCard>
    </div>
  )
}

export default CheckInPage
