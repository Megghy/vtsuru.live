import type { GetApiPointHistoriesParams } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  StatMetric,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { ExternalLink, RefreshCw, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { studioGet, updateEnableFunctions } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { getStudioOrigin } from '../_helpers'
import { createDemoCheckInUsers, createDemoGlobalHistories } from './demoData'
import {
  formatDateTime,
  formatRelativeTime,
  PointFrom,
  type ResponseGlobalPointHistoriesResult,
  type ResponseUserCheckInModel,
} from './types'

type QuickRange = 'all' | 'today' | '7d' | '30d'
type CheckInSortKey = 'consecutive' | 'total' | 'monthly' | 'recent'

function toDateInputString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function getSourceMeta(from: PointFrom) {
  switch (from) {
    case PointFrom.Danmaku:
      return { label: '直播互动', variant: 'secondary' as const }
    case PointFrom.Manual:
      return { label: '手动/结算', variant: 'outline' as const }
    case PointFrom.Use:
      return { label: '积分消耗', variant: 'destructive' as const }
    case PointFrom.CheckIn:
      return { label: '每日签到', variant: 'success' as const }
    case PointFrom.DailyFirstInteraction:
      return { label: '首次互动', variant: 'secondary' as const }
  }
}

export function PointGlobalHistoryView({ isDemoMode }: { isDemoMode: boolean }) {
  const [isLoading, setIsLoading] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 30
  const [fromFilter, setFromFilter] = useState('all')
  const [quickRange, setQuickRange] = useState<QuickRange>('7d')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [startDateInput, setStartDateInput] = useState(() => {
    const start = new Date()
    start.setDate(start.getDate() - 6)
    return toDateInputString(start)
  })
  const [endDateInput, setEndDateInput] = useState(() => toDateInputString(new Date()))
  const [result, setResult] = useState<ResponseGlobalPointHistoriesResult>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 30,
    totalEarned: 0,
    totalSpent: 0,
    netChange: 0,
  })

  const applyQuickRange = (range: QuickRange) => {
    setQuickRange(range)
    const now = new Date()
    if (range === 'all') {
      setStartDateInput('')
      setEndDateInput('')
    } else if (range === 'today') {
      const today = toDateInputString(now)
      setStartDateInput(today)
      setEndDateInput(today)
    } else if (range === '7d') {
      const start = new Date(now)
      start.setDate(start.getDate() - 6)
      setStartDateInput(toDateInputString(start))
      setEndDateInput(toDateInputString(now))
    } else {
      const start = new Date(now)
      start.setDate(start.getDate() - 29)
      setStartDateInput(toDateInputString(start))
      setEndDateInput(toDateInputString(now))
    }
    setPage(1)
  }

  const loadHistories = useCallback(async () => {
    setIsLoading(true)
    try {
      const startMs = startDateInput ? new Date(`${startDateInput}T00:00:00`).getTime() : undefined
      const endMs = endDateInput ? new Date(`${endDateInput}T23:59:59.999`).getTime() : undefined

      if (isDemoMode) {
        const demo = createDemoGlobalHistories()
        const kw = searchKeyword.trim().toLowerCase()
        const filtered = demo.items.filter((item) => {
          if (fromFilter !== 'all' && item.from !== Number(fromFilter)) return false
          if (startMs && item.createAt < startMs) return false
          if (endMs && item.createAt > endMs) return false
          if (kw) {
            const hit =
              item.userName.toLowerCase().includes(kw) ||
              (item.reason ?? '').toLowerCase().includes(kw) ||
              (item.goodsName ?? '').toLowerCase().includes(kw)
            if (!hit) return false
          }
          return true
        })
        const earned = filtered.filter((i) => i.point > 0).reduce((s, i) => s + i.point, 0)
        const spent = filtered.filter((i) => i.point < 0).reduce((s, i) => s + Math.abs(i.point), 0)
        setResult({
          items: filtered.slice((page - 1) * pageSize, page * pageSize),
          total: filtered.length,
          page,
          pageSize,
          totalEarned: earned,
          totalSpent: spent,
          netChange: earned - spent,
        })
        return
      }

      const data = await studioGet<ResponseGlobalPointHistoriesResult>('/api/point/histories', {
        params: {
          page,
          pageSize,
          from: fromFilter === 'all' ? undefined : (Number(fromFilter) as PointFrom),
          keyword: searchKeyword.trim() || undefined,
          startTime: startMs && Number.isFinite(startMs) ? startMs : undefined,
          endTime: endMs && Number.isFinite(endMs) ? endMs : undefined,
        } satisfies GetApiPointHistoriesParams,
      })
      setResult(data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载积分流水失败')
    } finally {
      setIsLoading(false)
    }
  }, [isDemoMode, page, fromFilter, searchKeyword, startDateInput, endDateInput])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistories()
    }, 200)
    return () => window.clearTimeout(timer)
  }, [loadHistories])

  const totalPages = Math.max(1, Math.ceil((result.total || 0) / pageSize))

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatMetric
          label="区间总发放"
          value={`+${Number((result.totalEarned ?? 0).toFixed(2))}`}
        />
        <StatMetric
          label="区间总消耗"
          value={`-${Number((result.totalSpent ?? 0).toFixed(2))}`}
        />
        <StatMetric
          label="区间净变动"
          value={`${result.netChange >= 0 ? '+' : ''}${Number((result.netChange ?? 0).toFixed(2))}`}
        />
        <StatMetric
          label="流水记录数"
          value={result.total}
        />
      </div>

      <div className="p-3 rounded-lg border border-border/80 bg-card flex-between flex-wrap gap-2.5 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-52 max-w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={searchKeyword}
              onChange={(e) => {
                setSearchKeyword(e.target.value)
                setPage(1)
              }}
              placeholder="搜索用户名或备注"
              className="pl-8"
            />
          </div>

          <Select
            value={fromFilter}
            onValueChange={(v) => {
              if (!v) return
              setFromFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue placeholder="来源" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部来源</SelectItem>
              <SelectItem value={String(PointFrom.Danmaku)}>直播互动</SelectItem>
              <SelectItem value={String(PointFrom.CheckIn)}>每日签到</SelectItem>
              <SelectItem value={String(PointFrom.DailyFirstInteraction)}>首次互动</SelectItem>
              <SelectItem value={String(PointFrom.Use)}>积分消耗</SelectItem>
              <SelectItem value={String(PointFrom.Manual)}>手动/结算</SelectItem>
            </SelectContent>
          </Select>

          <ToggleGroup
            value={[quickRange]}
            onValueChange={(vals) => {
              const next = vals[vals.length - 1] as QuickRange | undefined
              if (next) applyQuickRange(next)
            }}
          >
            <ToggleGroupItem value="today">今天</ToggleGroupItem>
            <ToggleGroupItem value="7d">近7天</ToggleGroupItem>
            <ToggleGroupItem value="30d">近30天</ToggleGroupItem>
            <ToggleGroupItem value="all">全部</ToggleGroupItem>
          </ToggleGroup>

          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              value={startDateInput}
              onChange={(e) => {
                setStartDateInput(e.target.value)
                setPage(1)
              }}
              className="w-36"
            />
            <span className="text-muted-foreground">-</span>
            <Input
              type="date"
              value={endDateInput}
              onChange={(e) => {
                setEndDateInput(e.target.value)
                setPage(1)
              }}
              className="w-36"
            />
          </div>
        </div>

        <Button
          variant="outline"
          disabled={isLoading}
          onClick={() => void loadHistories()}
        >
          <RefreshCw className={isLoading ? 'size-3.5 animate-spin' : 'size-3.5'} />
          刷新
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 flex-center">
              <Spin />
            </div>
          ) : result.items.length === 0 ? (
            <Empty
              description="该筛选条件下暂无积分流水"
              className="py-12"
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-40">时间</TableHead>
                      <TableHead className="w-40">观众</TableHead>
                      <TableHead className="w-28">来源</TableHead>
                      <TableHead className="w-28 text-right">变动积分</TableHead>
                      <TableHead>详情 / 原因</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.items.map((item) => {
                      const meta = getSourceMeta(item.from)
                      return (
                        <TableRow key={item.id}>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {formatDateTime(item.createAt)}
                          </TableCell>
                          <TableCell className="font-medium text-xs text-foreground">
                            {item.userName}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={meta.variant}
                              size="xs"
                            >
                              {meta.label}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={`text-right font-mono font-semibold text-xs ${
                              item.point >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-destructive'
                            }`}
                          >
                            {item.point >= 0 ? '+' : ''}
                            {Number(item.point.toFixed(2))}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {item.goodsName
                              ? `兑换「${item.goodsName}」`
                              : item.reason
                                ? item.reason
                                : item.count && item.count > 1
                                  ? `x ${item.count}`
                                  : '--'}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex-between px-4 py-3 border-t text-xs">
                <span className="text-muted-foreground">
                  共 {result.total} 条，第 {page} / {totalPages} 页
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    上一页
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    下一页
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export function PointCheckInOverview({ isDemoMode }: { isDemoMode: boolean }) {
  const { account, patchLocalSettings } = useAccount()
  const [isLoading, setIsLoading] = useState(false)
  const [isSavingPublic, setIsSavingPublic] = useState(false)
  const [records, setRecords] = useState<ResponseUserCheckInModel[]>(() =>
    isDemoMode ? createDemoCheckInUsers() : [],
  )
  const [todayStartMs] = useState(() => {
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    return todayStart.getTime()
  })
  const [searchKeyword, setSearchKeyword] = useState('')
  const [sortBy, setSortBy] = useState<CheckInSortKey>('consecutive')

  const enabledFunctions = account?.settings.enableFunctions ?? []
  const isRankingPublic = enabledFunctions.includes('CheckInRanking')
  const publicRankingUrl = account?.name
    ? `${getStudioOrigin()}/@${account.name}/checkin-ranking`
    : ''

  const loadRecords = async () => {
    setIsLoading(true)
    try {
      if (isDemoMode) {
        setRecords(createDemoCheckInUsers())
      } else {
        const list = await studioGet<ResponseUserCheckInModel[]>('/api/checkin/admin/users')
        setRecords(Array.isArray(list) ? list : [])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '加载签到记录失败')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const fetchInitial = async () => {
      try {
        const list = await studioGet<ResponseUserCheckInModel[]>('/api/checkin/admin/users')
        if (!cancelled) {
          setRecords(Array.isArray(list) ? list : [])
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '加载签到记录失败')
        }
      }
    }
    void fetchInitial()
    return () => {
      cancelled = true
    }
  }, [isDemoMode])

  const stats = useMemo(() => {
    return {
      users: records.length,
      todayCount: records.filter((u) => u.lastCheckInTime >= todayStartMs).length,
      maxStreak: records.reduce((max, u) => Math.max(max, u.consecutiveDays), 0),
      totalCheckIns: records.reduce((sum, u) => sum + u.totalCheckInCount, 0),
    }
  }, [records, todayStartMs])

  const filteredRecords = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    return records
      .filter((item) => !kw || item.name?.toLowerCase().includes(kw))
      .sort((a, b) => {
        if (sortBy === 'total') return b.totalCheckInCount - a.totalCheckInCount
        if (sortBy === 'monthly') return b.monthlyCheckInCount - a.monthlyCheckInCount
        if (sortBy === 'recent') return b.lastCheckInTime - a.lastCheckInTime
        return b.consecutiveDays - a.consecutiveDays || b.totalCheckInCount - a.totalCheckInCount
      })
  }, [records, searchKeyword, sortBy])

  const togglePublicRanking = async (enabled: boolean) => {
    if (isSavingPublic) return
    setIsSavingPublic(true)
    try {
      const next = enabled
        ? Array.from(new Set([...enabledFunctions, 'CheckInRanking']))
        : enabledFunctions.filter((item) => item !== 'CheckInRanking')
      await updateEnableFunctions(next, isDemoMode)
      patchLocalSettings('enableFunctions', next)
      toast.success(enabled ? '已开启公开签到排行榜' : '已关闭公开签到排行榜')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    } finally {
      setIsSavingPublic(false)
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatMetric
          label="累计签到观众"
          value={stats.users}
        />
        <StatMetric
          label="今日已签到"
          value={stats.todayCount}
        />
        <StatMetric
          label="最高连续天数"
          value={`${stats.maxStreak} 天`}
        />
        <StatMetric
          label="总签到次数"
          value={stats.totalCheckIns}
        />
      </div>

      <div className="p-3 rounded-lg border border-border/80 bg-card flex-between flex-wrap gap-2.5 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-52 max-w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="搜索观众昵称"
              className="pl-8"
            />
          </div>

          <Select
            value={sortBy}
            onValueChange={(v) => v && setSortBy(v as CheckInSortKey)}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="consecutive">按连续签到天数</SelectItem>
              <SelectItem value="total">按累计签到次数</SelectItem>
              <SelectItem value="monthly">按本月签到次数</SelectItem>
              <SelectItem value="recent">按最近签到时间</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-md border border-border/70 bg-muted/20">
            <span className="text-foreground">公开签到排行榜</span>
            <Switch
              checked={isRankingPublic}
              disabled={isSavingPublic}
              onCheckedChange={(v) => void togglePublicRanking(Boolean(v))}
            />
            {isRankingPublic && publicRankingUrl && (
              <Button
                variant="ghost"
                size="xs"
                className="text-primary"
                onClick={() => window.open(publicRankingUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                查看公开榜
              </Button>
            )}
          </div>

          <Button
            variant="outline"
            disabled={isLoading}
            onClick={() => void loadRecords()}
          >
            <RefreshCw className={isLoading ? 'size-3.5 animate-spin' : 'size-3.5'} />
            刷新
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-12 flex-center">
              <Spin />
            </div>
          ) : filteredRecords.length === 0 ? (
            <Empty
              description="暂无签到用户记录"
              className="py-12"
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16 text-center">排名</TableHead>
                    <TableHead>观众</TableHead>
                    <TableHead className="w-28 text-right">连续签到</TableHead>
                    <TableHead className="w-28 text-right">本月次数</TableHead>
                    <TableHead className="w-28 text-right">累计次数</TableHead>
                    <TableHead className="w-28 text-right">当前积分</TableHead>
                    <TableHead className="w-52">最近签到</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.slice(0, 100).map((item, idx) => (
                    <TableRow key={`${item.ouId ?? item.name}-${idx}`}>
                      <TableCell className="text-center font-mono font-semibold text-xs">
                        {idx < 3 ? (
                          <Badge
                            variant={idx === 0 ? 'warning' : 'secondary'}
                            size="xs"
                          >
                            #{idx + 1}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">{idx + 1}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-foreground">
                            {item.name || '未知用户'}
                          </span>
                          {item.isAuthed && (
                            <Badge
                              variant="success"
                              size="xs"
                            >
                              已认证
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-primary text-xs">
                        {item.consecutiveDays} 天
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {item.monthlyCheckInCount}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {item.totalCheckInCount}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {Number((item.points ?? 0).toFixed(1))}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.lastCheckInTime ? formatRelativeTime(item.lastCheckInTime) : '未记录'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
