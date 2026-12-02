import {
  QueueFrom,
  QueueStatus,
  type ResponseQueueModel,
  type ResponseQueueStatsModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Empty,
  Input,
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatMetric,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { RotateCcw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { formatQueueDateTime, getQueueSourceText, QUEUE_STATUS_LABELS } from './types'

const PAGE_SIZE = 10

const STATUS_OPTIONS = [
  { label: '全部状态', value: 'all' },
  { label: '已完成', value: String(QueueStatus.Finish) },
  { label: '已取消', value: String(QueueStatus.Cancel) },
]

const FROM_OPTIONS = [
  { label: '全部来源', value: 'all' },
  { label: '弹幕排队', value: String(QueueFrom.Danmaku) },
  { label: '礼物排队', value: String(QueueFrom.Gift) },
  { label: 'SC 排队', value: String(QueueFrom.SC) },
  { label: '网页排队', value: String(QueueFrom.Web) },
  { label: '主播手动', value: String(QueueFrom.Manual) },
]

function getFromBadgeVariant(from: QueueFrom) {
  switch (from) {
    case QueueFrom.Danmaku:
      return 'outline' as const
    case QueueFrom.Gift:
      return 'destructive' as const
    case QueueFrom.SC:
      return 'warning' as const
    case QueueFrom.Web:
      return 'success' as const
    default:
      return 'secondary' as const
  }
}

export function QueueHistoryTab({
  historyItems,
  stats,
  isLoading,
  onRestoreToWaiting,
  onDeleteItems,
}: {
  historyItems: ResponseQueueModel[]
  stats: ResponseQueueStatsModel | null
  isLoading: boolean
  onRestoreToWaiting: (item: ResponseQueueModel) => Promise<void>
  onDeleteItems: (items: ResponseQueueModel[]) => Promise<boolean>
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [fuzzyMatch, setFuzzyMatch] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromFilter, setFromFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [showStats, setShowStats] = useState(true)
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  const filteredHistory = useMemo(() => {
    let list = historyItems
    if (statusFilter !== 'all') {
      const target = Number(statusFilter)
      list = list.filter((q) => q.status === target)
    }
    if (fromFilter !== 'all') {
      const target = Number(fromFilter)
      list = list.filter((q) => q.from === target)
    }
    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase()
      list = list.filter((q) => {
        const name = (q.user?.name ?? '').toLowerCase()
        return fuzzyMatch ? name.includes(term) : name === term
      })
    }
    return list
  }, [fromFilter, fuzzyMatch, historyItems, searchTerm, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedHistory = useMemo(
    () => filteredHistory.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredHistory, safePage],
  )

  const validSelectedIds = useMemo(() => {
    const valid = new Set(historyItems.map((q) => q.id))
    return selectedIds.filter((id) => valid.has(id))
  }, [historyItems, selectedIds])

  const isPageAllSelected =
    paginatedHistory.length > 0 && paginatedHistory.every((r) => validSelectedIds.includes(r.id))

  return (
    <div className="space-y-3">
      {stats && showStats ? (
        <Card>
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-semibold">排队统计概览</CardTitle>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setShowStats(false)}
            >
              收起
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <StatMetric
                label="累计排队人次"
                value={stats.totalCount}
              />
              <StatMetric
                label="今日新增"
                value={stats.todayJoinCount}
              />
              <StatMetric
                label="今日已完成"
                value={stats.todayFinishedCount}
              />
              <StatMetric
                label="累计礼物收益"
                value={`¥${Number(stats.totalGiftPrice ?? 0).toFixed(1)}`}
              />
              <StatMetric
                label="净消耗积分"
                value={stats.totalPointCost}
              />
            </div>

            {stats.topUsers.length > 0 ? (
              <div className="flex items-center gap-1.5 flex-wrap text-xs pt-1">
                <span className="text-muted-foreground shrink-0">常驻排队观众:</span>
                {stats.topUsers.slice(0, 6).map((u) => (
                  <Badge
                    key={u.name}
                    variant="secondary"
                    size="xs"
                  >
                    {u.name} ×{u.count}
                  </Badge>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* 筛选栏 */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <div className="flex items-center gap-1.5 w-56">
          <Input
            value={searchTerm}
            placeholder="搜索历史用户..."
            className="flex-1"
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setPage(1)
            }}
          />
          <label className="flex items-center gap-1 cursor-pointer text-xs shrink-0 select-none">
            <Checkbox
              checked={fuzzyMatch}
              onCheckedChange={(v) => {
                setFuzzyMatch(Boolean(v))
                setPage(1)
              }}
            />
            <span>模糊</span>
          </label>
        </div>

        <div className="w-32">
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              if (v !== null) {
                setStatusFilter(String(v))
                setPage(1)
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="状态筛选" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-32">
          <Select
            value={fromFilter}
            onValueChange={(v) => {
              if (v !== null) {
                setFromFilter(String(v))
                setPage(1)
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="来源筛选" />
            </SelectTrigger>
            <SelectContent>
              {FROM_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                >
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {stats && !showStats ? (
            <Button
              variant="outline"
              onClick={() => setShowStats(true)}
            >
              显示统计
            </Button>
          ) : null}

          {validSelectedIds.length > 0 ? (
            <Popconfirm
              title={`确认删除选中的 ${validSelectedIds.length} 条记录？`}
              description="此操作不可恢复。"
              destructive
              onConfirm={async () => {
                const set = new Set(validSelectedIds)
                const items = historyItems.filter((q) => set.has(q.id))
                const ok = await onDeleteItems(items)
                if (ok) setSelectedIds([])
              }}
            >
              <Button
                variant="outline"
                className="border-destructive/40 text-destructive hover:bg-destructive/10"
                disabled={isLoading}
              >
                <Trash2 className="size-3.5" />
                删除选中 ({validSelectedIds.length})
              </Button>
            </Popconfirm>
          ) : null}
        </div>
      </div>

      {/* 历史表格 */}
      <div className="border rounded-md overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={isPageAllSelected}
                  aria-label="全选当前页"
                  onCheckedChange={(checked) => {
                    const pageIds = paginatedHistory.map((r) => r.id)
                    if (checked) {
                      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])))
                    } else {
                      const pageSet = new Set(pageIds)
                      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)))
                    }
                  }}
                />
              </TableHead>
              <TableHead>观众</TableHead>
              <TableHead>来源与消费</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>加入时间</TableHead>
              <TableHead className="text-right w-24">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedHistory.length > 0 ? (
              paginatedHistory.map((item) => (
                <TableRow
                  key={item.id}
                  className="text-xs"
                >
                  <TableCell>
                    <Checkbox
                      checked={validSelectedIds.includes(item.id)}
                      aria-label="选择历史记录"
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedIds((prev) =>
                            prev.includes(item.id) ? prev : [...prev, item.id],
                          )
                        } else {
                          setSelectedIds((prev) => prev.filter((id) => id !== item.id))
                        }
                      }}
                    />
                  </TableCell>
                  <TableCell className="font-medium">
                    <div>{item.user?.name || '未知用户'}</div>
                    {item.content ? (
                      <div className="text-[11px] text-muted-foreground truncate max-w-44">
                        {item.content}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1 flex-wrap">
                      <Badge
                        variant={getFromBadgeVariant(item.from)}
                        size="xs"
                      >
                        {getQueueSourceText(item)}
                      </Badge>
                      {(item.pointCost ?? 0) > 0 ? (
                        <Badge
                          variant="secondary"
                          size="xs"
                        >
                          {item.pointCost} 积分
                        </Badge>
                      ) : null}
                      {item.pointRefunded ? (
                        <Badge
                          variant="success"
                          size="xs"
                        >
                          已退积分
                        </Badge>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={item.status === QueueStatus.Finish ? 'success' : 'destructive'}
                      size="xs"
                    >
                      {QUEUE_STATUS_LABELS[item.status] || '未知'}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-muted-foreground whitespace-nowrap">
                    {formatQueueDateTime(item.createAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <SimpleTooltip content="重新放回等待队列">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          disabled={isLoading}
                          aria-label="放回等待队列"
                          onClick={() => void onRestoreToWaiting(item)}
                        >
                          <RotateCcw className="size-3.5 text-sky-600" />
                        </Button>
                      </SimpleTooltip>

                      <Popconfirm
                        title="确认删除"
                        description="确定删除此条历史排队记录？"
                        destructive
                        onConfirm={async () => {
                          await onDeleteItems([item])
                        }}
                      >
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          disabled={isLoading}
                          aria-label="删除历史记录"
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </Popconfirm>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center py-8"
                >
                  <Empty title="暂无符合条件的历史排队记录" />
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 ? (
        <div className="flex justify-end pt-1">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  href="#"
                  text="上一页"
                  onClick={(e) => {
                    e.preventDefault()
                    setPage((p) => Math.max(1, p - 1))
                  }}
                />
              </PaginationItem>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <PaginationItem key={p}>
                  <PaginationLink
                    href="#"
                    isActive={p === safePage}
                    onClick={(e) => {
                      e.preventDefault()
                      setPage(p)
                    }}
                  >
                    {p}
                  </PaginationLink>
                </PaginationItem>
              ))}
              <PaginationItem>
                <PaginationNext
                  href="#"
                  text="下一页"
                  onClick={(e) => {
                    e.preventDefault()
                    setPage((p) => Math.min(totalPages, p + 1))
                  }}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      ) : null}
    </div>
  )
}
