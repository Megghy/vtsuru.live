import { useQuery } from '@tanstack/react-query'
import {
  EventDataTypes,
  PointFrom,
  type ResponsePointGoodsModel,
  type ResponsePointHistoryModel,
  type ResponseSelectedSubItemOrderInfo,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SimpleTooltip,
  Spin,
  StatMetric,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import {
  CalendarCheck,
  Download,
  Gift,
  History,
  MessageSquare,
  RefreshCw,
  Star,
  User,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { biliGet } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage, formatFullDateTime, formatRelativeTime } from './userCenterApi'
import { PaginationBar } from './UserCenterPrimitives'
import { createDemoHistories } from './userDemoData'

function escapeCsvCell(val: unknown): string {
  return `"${String(val ?? '').replaceAll('"', '""')}"`
}

interface HistoryExtraShape {
  user?: { id?: number; name?: string }
  goods?: ResponsePointGoodsModel
  selectedSubItems?: ResponseSelectedSubItemOrderInfo[]
  danmaku?: { msg?: string; num?: number; price?: number; mysteryBoxName?: string }
  interactionType?: string
  reason?: string
  remark?: string
  balanceAfter?: number
  afterPoint?: number
}

function getExtra(row: ResponsePointHistoryModel): HistoryExtraShape {
  if (row.extra && typeof row.extra === 'object') {
    return row.extra as HistoryExtraShape
  }
  return {}
}

function getBalanceAfter(row: ResponsePointHistoryModel): number | undefined {
  const extra = getExtra(row)
  if (typeof extra.balanceAfter === 'number') return extra.balanceAfter
  if (typeof extra.afterPoint === 'number') return extra.afterPoint
  return undefined
}

const SOURCE_LABELS: Record<PointFrom, string> = {
  [PointFrom.Danmaku]: '直播互动',
  [PointFrom.Manual]: '主播调整',
  [PointFrom.Use]: '礼物兑换',
  [PointFrom.CheckIn]: '签到',
  [PointFrom.DailyFirstInteraction]: '每日首次互动',
}

function getSourceMeta(row: ResponsePointHistoryModel) {
  switch (row.from) {
    case PointFrom.Danmaku:
      return { label: '直播互动', variant: 'secondary' as const, Icon: MessageSquare }
    case PointFrom.Manual:
      return {
        label: row.point >= 0 ? '主播赠予' : '主播扣除',
        variant: (row.point >= 0 ? 'default' : 'destructive') as 'default' | 'destructive',
        Icon: User,
      }
    case PointFrom.Use:
      return { label: '礼物兑换', variant: 'secondary' as const, Icon: Gift }
    case PointFrom.CheckIn:
      return { label: '签到', variant: 'default' as const, Icon: CalendarCheck }
    case PointFrom.DailyFirstInteraction:
      return { label: '首次互动', variant: 'secondary' as const, Icon: Star }
  }
}

function getDetailText(row: ResponsePointHistoryModel): string {
  const extra = getExtra(row)
  switch (row.from) {
    case PointFrom.Danmaku:
      if (row.type === EventDataTypes.Guard) {
        return `上舰 · ${extra.danmaku?.msg || '舰长支持'}`
      }
      if (row.type === EventDataTypes.Gift) {
        const count = row.count ?? extra.danmaku?.num ?? 1
        const name = extra.danmaku?.msg || '礼物'
        const price = extra.danmaku?.price
        return [count > 1 ? `${count} × ${name}` : name, price ? `价值 ￥${price}` : '']
          .filter(Boolean)
          .join(' · ')
      }
      if (row.type === EventDataTypes.SC) {
        return `SC ￥${extra.danmaku?.price ?? 0}`
      }
      return extra.danmaku?.msg || '直播互动'
    case PointFrom.Manual:
      return extra.reason || '未填写调整备注'
    case PointFrom.Use: {
      const variants = extra.selectedSubItems
        ?.map((item) => `${item.nameSnapshot} × ${item.quantity}`)
        .join(' / ')
      return [extra.goods?.name || '礼物兑换', variants, extra.remark].filter(Boolean).join(' · ')
    }
    case PointFrom.CheckIn:
      return '每日签到奖励'
    case PointFrom.DailyFirstInteraction:
      return extra.danmaku?.msg || '每日首次互动奖励'
  }
}

export function UserHistoryPage() {
  const { account, biliAuth, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [streamerFilter, setStreamerFilter] = useState<string>('all')
  const [sourceFilter, setSourceFilter] = useState<string>('all')
  const [direction, setDirection] = useState<'all' | 'increase' | 'decrease'>('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 15

  const [snapshotRow, setSnapshotRow] = useState<ResponsePointHistoryModel | null>(null)

  const historiesQuery = useQuery({
    queryKey: ['user-center', 'histories', account?.id ?? 0, biliAuth?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return createDemoHistories()
      return biliGet<ResponsePointHistoryModel[]>(
        '/api/point/user/get-histories',
        undefined,
        hasStationSession,
      )
    },
    staleTime: 30_000,
  })

  const histories = useMemo(() => historiesQuery.data ?? [], [historiesQuery.data])

  const streamerOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of histories) {
      const name = getExtra(item).user?.name
      if (name) names.add(name)
    }
    return Array.from(names).toSorted((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [histories])

  const filteredHistories = useMemo(() => {
    const startMs = startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0
    const endMs = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : Infinity

    return histories.filter((item) => {
      const streamerName = getExtra(item).user?.name
      if (streamerFilter !== 'all' && streamerName !== streamerFilter) return false
      if (sourceFilter !== 'all' && item.from !== Number(sourceFilter)) return false
      if (direction === 'increase' && item.point <= 0) return false
      if (direction === 'decrease' && item.point >= 0) return false
      if (startDate || endDate) {
        const ts = item.createAt < 1e12 ? item.createAt * 1000 : item.createAt
        if (ts < startMs || ts > endMs) return false
      }
      return true
    })
  }, [histories, streamerFilter, sourceFilter, direction, startDate, endDate])

  const pagedHistories = useMemo(
    () => filteredHistories.slice((page - 1) * pageSize, page * pageSize),
    [filteredHistories, page],
  )

  const stats = useMemo(() => {
    const increase = filteredHistories.reduce((s, item) => s + Math.max(item.point, 0), 0)
    const decrease = Math.abs(filteredHistories.reduce((s, item) => s + Math.min(item.point, 0), 0))
    return {
      count: filteredHistories.length,
      increase: Number(increase.toFixed(1)),
      decrease: Number(decrease.toFixed(1)),
      net: Number((increase - decrease).toFixed(1)),
    }
  }, [filteredHistories])

  const handleExportCsv = () => {
    if (filteredHistories.length === 0) return
    const header = ['时间', '积分变动', '来源', '主播', '详情', '变动后余额']
    const rows = filteredHistories.map((item) => {
      const extra = getExtra(item)
      const after = getBalanceAfter(item)
      return [
        formatFullDateTime(item.createAt),
        Number(item.point.toFixed(1)),
        SOURCE_LABELS[item.from],
        extra.user?.name || '-',
        getDetailText(item),
        after !== undefined ? after : '-',
      ]
    })
    const csv = `\uFEFF${[header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `积分记录_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success(`已导出 ${filteredHistories.length} 条记录`)
  }

  const snapshotExtra = snapshotRow ? getExtra(snapshotRow) : null

  return (
    <div className="space-y-4">
      <PageHeader
        title="积分流水"
        description="追溯在所有主播频道的积分获取、消耗明细与时间流水。"
        actions={
          <>
            <Button
              variant="outline"
              disabled={filteredHistories.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="size-3.5" />
              导出 CSV
            </Button>
            <Button
              variant="outline"
              disabled={historiesQuery.isFetching}
              onClick={() => void historiesQuery.refetch()}
            >
              <RefreshCw
                className={`size-3.5 ${historiesQuery.isFetching ? 'animate-spin' : ''}`}
              />
              刷新
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="筛选记录"
          value={stats.count}
          icon={<History className="size-3.5" />}
        />
        <StatMetric
          label="获得积分"
          value={`+${stats.increase.toLocaleString()}`}
        />
        <StatMetric
          label="消耗积分"
          value={`-${stats.decrease.toLocaleString()}`}
        />
        <StatMetric
          label="净变化"
          value={stats.net >= 0 ? `+${stats.net}` : String(stats.net)}
        />
      </div>

      <SurfaceCard
        padding="md"
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-36">
              <Select
                value={streamerFilter}
                onValueChange={(val) => {
                  setStreamerFilter(val || 'all')
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="全部主播" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部主播</SelectItem>
                  {streamerOptions.map((name) => (
                    <SelectItem
                      key={name}
                      value={name}
                    >
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-36">
              <Select
                value={sourceFilter}
                onValueChange={(val) => {
                  setSourceFilter(val || 'all')
                  setPage(1)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="全部来源" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部来源</SelectItem>
                  {Object.entries(SOURCE_LABELS).map(([k, label]) => (
                    <SelectItem
                      key={k}
                      value={k}
                    >
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <ToggleGroup
              value={[direction]}
              onValueChange={(vals) => {
                const next = vals[0] as 'all' | 'increase' | 'decrease' | undefined
                if (next) {
                  setDirection(next)
                  setPage(1)
                }
              }}
            >
              <ToggleGroupItem value="all">全部</ToggleGroupItem>
              <ToggleGroupItem value="increase">增加</ToggleGroupItem>
              <ToggleGroupItem value="decrease">减少</ToggleGroupItem>
            </ToggleGroup>

            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value)
                  setPage(1)
                }}
                aria-label="开始日期"
              />
              <span className="text-xs text-muted-foreground">至</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value)
                  setPage(1)
                }}
                aria-label="结束日期"
              />
            </div>
          </div>

          <span className="text-xs text-muted-foreground font-mono">
            显示 {filteredHistories.length} / {histories.length} 条
          </span>
        </div>

        {historiesQuery.isPending ? (
          <div className="py-14 flex-center">
            <Spin label="正在加载积分流水..." />
          </div>
        ) : historiesQuery.isError ? (
          <Empty
            icon={<History className="size-7" />}
            title="获取积分流水失败"
            description={extractErrorMessage(historiesQuery.error)}
          />
        ) : filteredHistories.length === 0 ? (
          <Empty
            icon={<History className="size-7" />}
            title="暂无积分明细记录"
            description="在已开通积分的主播直播间互动、签到或进行礼物兑换后，每笔流水变动都会记录在此。"
          />
        ) : (
          <>
            <div className="max-md:hidden overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-32">时间</TableHead>
                    <TableHead className="w-28">积分变动</TableHead>
                    <TableHead className="w-28">变动后余额</TableHead>
                    <TableHead className="w-48">来源与频道</TableHead>
                    <TableHead>详情</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedHistories.map((row) => {
                    const extra = getExtra(row)
                    const sMeta = getSourceMeta(row)
                    const SourceIcon = sMeta.Icon
                    const balanceAfter = getBalanceAfter(row)
                    const detail = getDetailText(row)

                    return (
                      <TableRow key={`${row.id}-${row.createAt}-${row.from}`}>
                        <TableCell className="text-muted-foreground whitespace-nowrap">
                          <SimpleTooltip content={formatFullDateTime(row.createAt)}>
                            <span className="cursor-help">{formatRelativeTime(row.createAt)}</span>
                          </SimpleTooltip>
                        </TableCell>
                        <TableCell className="font-mono font-bold whitespace-nowrap">
                          <span
                            className={
                              row.point < 0
                                ? 'text-destructive'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {row.point > 0
                              ? `+${Number(row.point.toFixed(1))}`
                              : Number(row.point.toFixed(1))}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono tabular-nums text-muted-foreground">
                          {balanceAfter !== undefined ? balanceAfter.toLocaleString() : '-'}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge
                              variant={sMeta.variant}
                              size="xs"
                              className="gap-1"
                            >
                              <SourceIcon className="size-3" />
                              {sMeta.label}
                            </Badge>
                            {extra.user?.name ? (
                              <Button
                                variant="link"
                                size="xs"
                                className="h-auto p-0 text-xs"
                                onClick={() =>
                                  window.open(
                                    `/@${encodeURIComponent(extra.user?.name ?? '')}`,
                                    '_blank',
                                    'noopener,noreferrer',
                                  )
                                }
                              >
                                {extra.user.name}
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.from === PointFrom.Use && extra.goods ? (
                            <Button
                              variant="link"
                              size="xs"
                              className="h-auto p-0 text-left"
                              onClick={() => setSnapshotRow(row)}
                            >
                              {detail}
                            </Button>
                          ) : (
                            <span className="text-muted-foreground break-words">{detail}</span>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="hidden max-md:flex flex-col gap-2.5">
              {pagedHistories.map((row) => {
                const extra = getExtra(row)
                const sMeta = getSourceMeta(row)
                const SourceIcon = sMeta.Icon
                const balanceAfter = getBalanceAfter(row)
                return (
                  <SurfaceCard
                    key={`${row.id}-${row.createAt}-${row.from}`}
                    padding="sm"
                    className="space-y-1.5 text-xs"
                  >
                    <div className="flex-between">
                      <Badge
                        variant={sMeta.variant}
                        size="xs"
                        className="gap-1"
                      >
                        <SourceIcon className="size-3" />
                        {sMeta.label}
                      </Badge>
                      <strong
                        className={`font-mono ${row.point < 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'}`}
                      >
                        {row.point > 0
                          ? `+${Number(row.point.toFixed(1))}`
                          : Number(row.point.toFixed(1))}
                      </strong>
                    </div>
                    <p className="text-foreground break-words">{getDetailText(row)}</p>
                    <div className="flex-between text-muted-foreground pt-1 border-t border-border/50">
                      <span>
                        {extra.user?.name || '-'}
                        {balanceAfter !== undefined ? ` · 余额 ${balanceAfter}` : ''}
                      </span>
                      <span>{formatRelativeTime(row.createAt)}</span>
                    </div>
                  </SurfaceCard>
                )
              })}
            </div>

            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={filteredHistories.length}
              onPageChange={setPage}
            />
          </>
        )}
      </SurfaceCard>

      {/* 礼物快照弹窗 */}
      <Dialog
        open={Boolean(snapshotRow)}
        onOpenChange={(open) => !open && setSnapshotRow(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>礼物兑换快照</DialogTitle>
          </DialogHeader>
          {snapshotExtra ? (
            <div className="space-y-3 text-xs">
              {snapshotExtra.goods ? (
                <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-1">
                  <div className="font-semibold text-foreground">{snapshotExtra.goods.name}</div>
                  {snapshotExtra.goods.description ? (
                    <p className="text-muted-foreground">{snapshotExtra.goods.description}</p>
                  ) : null}
                </div>
              ) : null}

              {snapshotExtra.selectedSubItems?.length ? (
                <>
                  <Separator />
                  <div className="space-y-1.5">
                    <span className="font-medium text-muted-foreground block">已选款式</span>
                    {snapshotExtra.selectedSubItems.map((sub) => (
                      <div
                        key={sub.subItemId}
                        className="flex-between p-2 rounded bg-muted/40"
                      >
                        <strong className="text-foreground">{sub.nameSnapshot}</strong>
                        <span className="text-muted-foreground font-mono">
                          × {sub.quantity} · {sub.priceSnapshot} 积分
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}

              {snapshotExtra.goods?.content ? (
                <>
                  <Separator />
                  <div className="space-y-1">
                    <span className="font-medium text-muted-foreground block">礼物内容</span>
                    <Textarea
                      value={snapshotExtra.goods.content}
                      readOnly
                      rows={3}
                      className="resize-none"
                    />
                  </div>
                </>
              ) : null}

              {snapshotExtra.remark ? (
                <>
                  <Separator />
                  <div className="space-y-1">
                    <span className="font-medium text-muted-foreground block">兑换留言</span>
                    <p className="bg-muted/30 p-2 rounded text-foreground">
                      {snapshotExtra.remark}
                    </p>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
