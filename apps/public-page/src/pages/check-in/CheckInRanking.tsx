import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Empty,
  Pagination,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Spin,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { IdCard, Trophy } from 'lucide-react'

import type { PublicCheckInRankItem } from '../../api/types'
import { formatCheckInTime } from './ranking-date'

type OpenFanCard = (ouid: string, name: string, trigger: HTMLButtonElement) => void

function RankingRow({
  item,
  rank,
  onFanCard,
}: {
  item: PublicCheckInRankItem
  rank: number
  onFanCard?: OpenFanCard
}) {
  const { ouId, name } = item
  const time = item.lastCheckInTime > 0 ? formatCheckInTime(item.lastCheckInTime) : null
  return (
    <TableRow>
      <TableCell className="px-2 sm:px-3">
        <Badge
          variant={rank <= 3 ? 'default' : 'secondary'}
          className="tabular-nums"
        >
          #{rank}
        </Badge>
      </TableCell>
      <TableCell className="px-2 sm:px-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <Avatar className="hidden size-6 shrink-0 border border-border sm:inline-flex">
            {item.avatar && (
              <AvatarImage
                src={item.avatar}
                alt=""
              />
            )}
            <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
          </Avatar>
          {ouId && onFanCard ? (
            <Button
              variant="ghost"
              size="xs"
              className="min-w-0 shrink justify-start gap-1 px-0 font-medium"
              aria-label={`查看${name}的公开粉丝名片`}
              onClick={(event) => onFanCard(ouId, name, event.currentTarget)}
            >
              <span className="truncate">{name}</span>
              <IdCard className="shrink-0 text-muted-foreground" />
            </Button>
          ) : (
            <span className="truncate font-medium">{name}</span>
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
      <TableCell className="px-2 text-right tabular-nums sm:px-3">
        {item.consecutiveDays} 天
      </TableCell>
      <TableCell className="hidden text-right tabular-nums sm:table-cell">
        {item.monthlyCheckInCount} 次
      </TableCell>
      <TableCell className="px-2 text-right tabular-nums sm:px-3">
        {item.totalCheckInCount} 次
      </TableCell>
      <TableCell className="hidden text-right tabular-nums sm:table-cell">
        {time ? (
          <SimpleTooltip content={time.exact}>
            <Button
              variant="ghost"
              size="xs"
            >
              {time.label}
            </Button>
          </SimpleTooltip>
        ) : (
          '—'
        )}
      </TableCell>
    </TableRow>
  )
}

function RankingPagination({
  page,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  page: number
  total: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}) {
  return (
    <Pagination
      aria-label="签到榜分页"
      className="flex-wrap justify-between gap-2 border-t border-border p-3"
    >
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          上一页
        </Button>
        <span
          className="tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {page} / {total}
        </span>
        <Button
          variant="outline"
          disabled={page >= total}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
        </Button>
      </div>
      <Select
        value={pageSize}
        onValueChange={(size) => {
          if (size !== null) onPageSizeChange(size)
        }}
      >
        <SelectTrigger aria-label="每页条数">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[10, 20, 50].map((size) => (
            <SelectItem
              key={size}
              value={size}
            >
              {size} 条/页
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Pagination>
  )
}

export function CheckInRanking({
  items,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  loading,
  error,
  onRetry,
  onFanCard,
}: {
  items: PublicCheckInRankItem[]
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  loading: boolean
  error?: string
  onRetry: () => void
  onFanCard?: OpenFanCard
}) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const currentPage = Math.min(pageCount, page)
  const offset = (currentPage - 1) * pageSize
  if (loading)
    return (
      <SurfaceCard className="flex-center py-12">
        <Spin label="加载签到榜单" />
      </SurfaceCard>
    )
  if (error)
    return (
      <SurfaceCard>
        <Empty
          title="无法获取签到榜单"
          description={error}
          action={
            <Button
              onClick={onRetry}
              variant="outline"
            >
              重试
            </Button>
          }
        />
      </SurfaceCard>
    )
  if (!items.length)
    return (
      <SurfaceCard>
        <Empty
          icon={<Trophy />}
          title="暂无签到数据"
          description="当前筛选条件下没有签到记录。"
        />
      </SurfaceCard>
    )
  return (
    <SurfaceCard
      padding="none"
      className="overflow-hidden"
    >
      <Table
        aria-label="签到排行榜"
        className="table-fixed"
      >
        <TableHeader>
          <TableRow>
            <TableHead className="w-12 px-2 sm:px-3">排名</TableHead>
            <TableHead className="px-2 sm:px-3">观众</TableHead>
            <TableHead className="w-16 px-2 text-right sm:w-20 sm:px-3">连续签到</TableHead>
            <TableHead className="hidden w-20 text-right sm:table-cell">本月签到</TableHead>
            <TableHead className="w-16 px-2 text-right sm:w-20 sm:px-3">累计签到</TableHead>
            <TableHead className="hidden w-24 text-right sm:table-cell">最近签到</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.slice(offset, offset + pageSize).map((item, i) => (
            <RankingRow
              key={item.ouId ?? `${item.name}-${offset + i}`}
              item={item}
              rank={offset + i + 1}
              onFanCard={onFanCard}
            />
          ))}
        </TableBody>
      </Table>
      <RankingPagination
        page={currentPage}
        total={pageCount}
        pageSize={pageSize}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </SurfaceCard>
  )
}
