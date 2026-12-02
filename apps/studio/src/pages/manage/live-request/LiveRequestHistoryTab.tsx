import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  confirm,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@vtsuru/ui'
import { Download, RotateCcw, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  formatFullDateTime,
  getFromLabel,
  getGuardLabel,
  getStatusLabel,
  isSameDayMs,
  SONG_REQUEST_FROM,
  SONG_REQUEST_STATUS,
  type LiveRequestItem,
  type LiveRequestStats,
} from './types'

function escCsvCell(v: string): string {
  return `"${v.replaceAll('"', '""')}"`
}

function exportHistoryCsv(items: LiveRequestItem[]) {
  const headers = ['ID', '歌曲名称', '点播观众', '来源', '状态', '金额', '点播时间', '完成时间']
  const rows = items.map((item) =>
    [
      String(item.id),
      item.songName,
      item.user?.name || '主播手动添加',
      getFromLabel(item),
      getStatusLabel(item.status),
      item.price ? String(item.price) : '0',
      formatFullDateTime(item.createAt),
      formatFullDateTime(item.finishAt),
    ]
      .map(escCsvCell)
      .join(','),
  )
  const content = `\uFEFF${[headers.map(escCsvCell).join(','), ...rows].join('\r\n')}`
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `弹幕点播记录_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function LiveRequestHistoryTab({
  items,
  stats,
  onDeleteIds,
  onRestoreToWaiting,
}: {
  items: LiveRequestItem[]
  stats: LiveRequestStats | null
  onDeleteIds: (ids: number[]) => Promise<void>
  onRestoreToWaiting: (item: LiveRequestItem) => Promise<void>
}) {
  const [songKeyword, setSongKeyword] = useState('')
  const [userKeyword, setUserKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromFilter, setFromFilter] = useState('all')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 12

  const computedStats = useMemo<LiveRequestStats>(() => {
    if (stats) return stats
    const songCount = new Map<string, number>()
    const userCount = new Map<string, number>()
    let totalScPrice = 0
    let totalPointCost = 0
    let todayRequestCount = 0
    let todayFinishedCount = 0
    let waitingCount = 0

    for (const item of items) {
      songCount.set(item.songName, (songCount.get(item.songName) ?? 0) + 1)
      if (item.user?.name) {
        userCount.set(item.user.name, (userCount.get(item.user.name) ?? 0) + 1)
      }
      if (item.from === SONG_REQUEST_FROM.SC && item.price) totalScPrice += item.price
      if (item.pointCost && !item.pointRefunded) totalPointCost += item.pointCost
      if (isSameDayMs(item.createAt)) todayRequestCount += 1
      if (item.status === SONG_REQUEST_STATUS.Finish && isSameDayMs(item.finishAt))
        todayFinishedCount += 1
      if (item.status === SONG_REQUEST_STATUS.Waiting) waitingCount += 1
    }

    const toRank = (m: Map<string, number>) =>
      Array.from(m.entries())
        .map(([name, count]) => ({ name, count }))
        .toSorted((a, b) => b.count - a.count)
        .slice(0, 6)

    return {
      totalCount: items.length,
      waitingCount,
      todayRequestCount,
      todayFinishedCount,
      totalScPrice,
      totalPointCost,
      topSongs: toRank(songCount),
      topRequesters: toRank(userCount),
    }
  }, [stats, items])

  const finishedTotal = useMemo(
    () => items.filter((i) => i.status === SONG_REQUEST_STATUS.Finish).length,
    [items],
  )
  const completionRate =
    computedStats.totalCount > 0 ? Math.round((finishedTotal / Math.max(items.length, 1)) * 100) : 0

  const filteredItems = useMemo(() => {
    const sq = songKeyword.trim().toLowerCase()
    const uq = userKeyword.trim().toLowerCase()
    return items
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== Number(statusFilter)) return false
        if (fromFilter !== 'all' && item.from !== Number(fromFilter)) return false
        if (sq && !item.songName.toLowerCase().includes(sq)) return false
        if (uq && !(item.user?.name || '主播手动添加').toLowerCase().includes(uq)) return false
        return true
      })
      .toSorted((a, b) => (b.finishAt || b.createAt) - (a.finishAt || a.createAt))
  }, [items, songKeyword, userKeyword, statusFilter, fromFilter])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize)

  const allPageSelected =
    pagedItems.length > 0 && pagedItems.every((item) => selectedIds.includes(item.id))

  const toggleSelectPage = (checked: boolean) => {
    const pageIds = pagedItems.map((i) => i.id)
    if (checked) {
      setSelectedIds(Array.from(new Set([...selectedIds, ...pageIds])))
    } else {
      const set = new Set(pageIds)
      setSelectedIds((prev) => prev.filter((id) => !set.has(id)))
    }
  }

  const toggleSelectRow = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id),
    )
  }

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return
    const ok = await confirm({
      title: `删除选中的 ${selectedIds.length} 条历史记录？`,
      description: '删除后将无法在点播记录中查回。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    await onDeleteIds(selectedIds)
    setSelectedIds([])
  }

  const handleSingleDelete = async (item: LiveRequestItem) => {
    const ok = await confirm({
      title: `删除记录「${item.songName}」？`,
      description: `点播人：${item.user?.name || '主播手动添加'}`,
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return
    await onDeleteIds([item.id])
    setSelectedIds((prev) => prev.filter((id) => id !== item.id))
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader className="p-3.5 pb-2">
          <CardTitle className="text-xs font-semibold">点播统计与热门排行</CardTitle>
        </CardHeader>
        <CardContent className="p-3.5 pt-1 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
            <div className="rounded-md border border-border/70 bg-muted/25 p-2.5">
              <div className="text-[11px] text-muted-foreground">累计点播</div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {computedStats.totalCount}
              </div>
            </div>
            <div className="rounded-md border border-border/70 bg-muted/25 p-2.5">
              <div className="text-[11px] text-muted-foreground">演唱完成率</div>
              <div className="text-base font-bold text-brand tabular-nums mt-0.5">
                {completionRate}%
              </div>
            </div>
            <div className="rounded-md border border-border/70 bg-muted/25 p-2.5">
              <div className="text-[11px] text-muted-foreground">今日新增</div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {computedStats.todayRequestCount}
              </div>
            </div>
            <div className="rounded-md border border-border/70 bg-muted/25 p-2.5">
              <div className="text-[11px] text-muted-foreground">今日已唱</div>
              <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {computedStats.todayFinishedCount}
              </div>
            </div>
            <div className="rounded-md border border-border/70 bg-muted/25 p-2.5">
              <div className="text-[11px] text-muted-foreground">累计 SC 金额</div>
              <div className="text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                ¥{Math.round(computedStats.totalScPrice)}
              </div>
            </div>
            <div className="rounded-md border border-border/70 bg-muted/25 p-2.5">
              <div className="text-[11px] text-muted-foreground">净消耗积分</div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {computedStats.totalPointCost}
              </div>
            </div>
          </div>

          {computedStats.topSongs.length > 0 || computedStats.topRequesters.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-xs">
              {computedStats.topSongs.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-muted-foreground shrink-0">热门曲目：</span>
                  {computedStats.topSongs.slice(0, 6).map((rank) => (
                    <Badge
                      key={rank.name}
                      variant="secondary"
                      size="xs"
                    >
                      {rank.name} ×{rank.count}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {computedStats.topRequesters.length > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-muted-foreground shrink-0">活跃观众：</span>
                  {computedStats.topRequesters.slice(0, 6).map((rank) => (
                    <Badge
                      key={rank.name}
                      variant="outline"
                      size="xs"
                    >
                      {rank.name} ×{rank.count}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-3.5 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-44">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={songKeyword}
                onChange={(e) => {
                  setSongKeyword(e.target.value)
                  setPage(1)
                }}
                placeholder="筛选歌曲名..."
                className="pl-8"
              />
            </div>

            <Input
              value={userKeyword}
              onChange={(e) => {
                setUserKeyword(e.target.value)
                setPage(1)
              }}
              placeholder="筛选点播观众..."
              className="w-40"
            />

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                if (v) {
                  setStatusFilter(v)
                  setPage(1)
                }
              }}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value={String(SONG_REQUEST_STATUS.Waiting)}>等待中</SelectItem>
                <SelectItem value={String(SONG_REQUEST_STATUS.Singing)}>正在演唱</SelectItem>
                <SelectItem value={String(SONG_REQUEST_STATUS.Finish)}>已完成</SelectItem>
                <SelectItem value={String(SONG_REQUEST_STATUS.Cancel)}>已取消</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={fromFilter}
              onValueChange={(v) => {
                if (v) {
                  setFromFilter(v)
                  setPage(1)
                }
              }}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="来源" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部来源</SelectItem>
                <SelectItem value={String(SONG_REQUEST_FROM.Danmaku)}>弹幕</SelectItem>
                <SelectItem value={String(SONG_REQUEST_FROM.SC)}>SuperChat</SelectItem>
                <SelectItem value={String(SONG_REQUEST_FROM.Gift)}>礼物</SelectItem>
                <SelectItem value={String(SONG_REQUEST_FROM.Web)}>网页点歌</SelectItem>
                <SelectItem value={String(SONG_REQUEST_FROM.Manual)}>主播手动</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5 ml-auto flex-wrap">
              {selectedIds.length > 0 ? (
                <Button
                  size="xs"
                  variant="destructive"
                  onClick={() => void handleBatchDelete()}
                >
                  <Trash2 />
                  删除所选 ({selectedIds.length})
                </Button>
              ) : null}

              <Button
                size="xs"
                variant="outline"
                disabled={filteredItems.length === 0}
                onClick={() => {
                  exportHistoryCsv(filteredItems)
                  toast.success(`已导出 ${filteredItems.length} 条点播记录`)
                }}
              >
                <Download />
                导出 CSV
              </Button>
            </div>
          </div>

          {pagedItems.length === 0 ? (
            <Empty
              title="暂无匹配的点播记录"
              description="调整筛选条件或等待直播间产生新点播。"
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-9">
                      <Checkbox
                        checked={allPageSelected}
                        onCheckedChange={(v) => toggleSelectPage(Boolean(v))}
                        aria-label="全选本页"
                      />
                    </TableHead>
                    <TableHead>歌曲名称</TableHead>
                    <TableHead>点播观众</TableHead>
                    <TableHead>来源</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>点播时间</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedItems.map((item) => {
                    const guard = getGuardLabel(item.user?.guard_level)
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.includes(item.id)}
                            onCheckedChange={(v) => toggleSelectRow(item.id, Boolean(v))}
                            aria-label={`选择 ${item.songName}`}
                          />
                        </TableCell>
                        <TableCell className="font-medium text-foreground max-w-52 truncate">
                          {item.songName}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-foreground">
                              {item.user?.name || '主播手动添加'}
                            </span>
                            {guard ? (
                              <Badge
                                variant="brand"
                                size="xs"
                              >
                                {guard}
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              item.from === SONG_REQUEST_FROM.SC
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
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              item.status === SONG_REQUEST_STATUS.Singing
                                ? 'success'
                                : item.status === SONG_REQUEST_STATUS.Waiting
                                  ? 'warning'
                                  : item.status === SONG_REQUEST_STATUS.Finish
                                    ? 'brand'
                                    : 'destructive'
                            }
                            size="xs"
                          >
                            {getStatusLabel(item.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {formatFullDateTime(item.createAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-0.5">
                            {item.status !== SONG_REQUEST_STATUS.Waiting &&
                            item.status !== SONG_REQUEST_STATUS.Singing ? (
                              <SimpleTooltip content="放回待唱队列">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="放回待唱队列"
                                  onClick={() => void onRestoreToWaiting(item)}
                                >
                                  <RotateCcw />
                                </Button>
                              </SimpleTooltip>
                            ) : null}
                            <SimpleTooltip content="删除记录">
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                aria-label="删除记录"
                                onClick={() => void handleSingleDelete(item)}
                              >
                                <Trash2 className="text-destructive" />
                              </Button>
                            </SimpleTooltip>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>

              {totalPages > 1 ? (
                <div className="flex-between pt-2 border-t border-border/60 text-xs text-muted-foreground">
                  <span>
                    共 {filteredItems.length} 条 · 第 {safePage} / {totalPages} 页
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      上一页
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
