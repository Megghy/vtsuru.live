import {
  Badge,
  Button,
  SurfaceCard,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { ChevronDown, ChevronUp, Table2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import type { ChartDayPoint } from './analyzeRange'
import { formatCurrency, formatNumber } from './utils'

type SortKey = 'date' | 'income' | 'danmaku' | 'duration' | 'interactions'

export function AnalyzeDailyTable({
  chartData,
  titlePrefix,
}: {
  chartData: ChartDayPoint[]
  titlePrefix: string
}) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [showOnlyLiveDays, setShowOnlyLiveDays] = useState(true)
  const [sortKey, setSortKey] = useState<SortKey>('date')
  const [sortAsc, setSortAsc] = useState(false)

  const tableRows = useMemo(() => {
    let list = chartData.map((p) => ({
      ...p,
      liveHours: Math.round(((p.liveMinutes || 0) / 60) * 10) / 10,
    }))
    if (showOnlyLiveDays) {
      list = list.filter(
        (p) => (p.liveMinutes || 0) > 0 || (p.income || 0) > 0 || (p.danmakuCount || 0) > 0,
      )
    }
    return list.toSorted((a, b) => {
      let diff = 0
      if (sortKey === 'date') diff = a.timestamp - b.timestamp
      else if (sortKey === 'income') diff = a.income - b.income
      else if (sortKey === 'danmaku') diff = a.danmakuCount - b.danmakuCount
      else if (sortKey === 'duration') diff = a.liveMinutes - b.liveMinutes
      else if (sortKey === 'interactions') diff = a.interactionCount - b.interactionCount
      return sortAsc ? diff : -diff
    })
  }, [chartData, showOnlyLiveDays, sortAsc, sortKey])

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v)
    } else {
      setSortKey(key)
      setSortAsc(false)
    }
  }

  const sortArrow = (key: SortKey) => (sortKey === key ? (sortAsc ? ' ↑' : ' ↓') : '')

  return (
    <SurfaceCard
      padding="md"
      className="space-y-3"
    >
      <div className="flex-between flex-wrap gap-2">
        <Button
          variant="ghost"
          className="px-1 font-semibold"
          onClick={() => setIsExpanded((v) => !v)}
        >
          <Table2 className="text-brand" />
          <span>
            {titlePrefix}每日明细复盘表 (共 {tableRows.length} 条记录)
          </span>
        </Button>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Switch
              checked={showOnlyLiveDays}
              onCheckedChange={(v) => setShowOnlyLiveDays(Boolean(v))}
            />
            <span>仅开播日</span>
          </div>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={isExpanded ? '收起明细表' : '展开明细表'}
            onClick={() => setIsExpanded((v) => !v)}
          >
            {isExpanded ? <ChevronUp /> : <ChevronDown />}
          </Button>
        </div>
      </div>

      {isExpanded ? (
        <div className="pt-2 border-t border-border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="px-1"
                    onClick={() => toggleSort('date')}
                  >
                    日期{sortArrow('date')}
                  </Button>
                </TableHead>
                <TableHead className="text-right">
                  <Button
                    variant="ghost"
                    size="xs"
                    className="px-1"
                    onClick={() => toggleSort('income')}
                  >
                    收益 (¥){sortArrow('income')}
                  </Button>
                </TableHead>
                <TableHead className="text-right">
                  <Button
                    variant="ghost"
                    size="xs"
                    className="px-1"
                    onClick={() => toggleSort('danmaku')}
                  >
                    弹幕数{sortArrow('danmaku')}
                  </Button>
                </TableHead>
                <TableHead className="text-right">
                  <Button
                    variant="ghost"
                    size="xs"
                    className="px-1"
                    onClick={() => toggleSort('interactions')}
                  >
                    互动人次{sortArrow('interactions')}
                  </Button>
                </TableHead>
                <TableHead className="text-right">付费人数</TableHead>
                <TableHead className="text-right">
                  <Button
                    variant="ghost"
                    size="xs"
                    className="px-1"
                    onClick={() => toggleSort('duration')}
                  >
                    开播时长{sortArrow('duration')}
                  </Button>
                </TableHead>
                <TableHead className="text-right">点赞数</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tableRows.map((row) => (
                <TableRow key={row.timestamp}>
                  <TableCell className="font-mono">{row.date}</TableCell>
                  <TableCell className="text-right font-mono font-semibold text-amber-500">
                    {row.income > 0 ? formatCurrency(row.income) : '-'}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {row.danmakuCount > 0 ? formatNumber(row.danmakuCount) : '-'}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {row.interactionCount > 0 ? formatNumber(row.interactionCount) : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    {row.payingUsers > 0 ? `${row.payingUsers} 人` : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    {row.liveMinutes > 0 ? (
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        {row.liveHours} h
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {row.likeCount > 0 ? formatNumber(row.likeCount) : '-'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </SurfaceCard>
  )
}
