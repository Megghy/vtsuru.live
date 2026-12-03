import { useQuery } from '@tanstack/react-query'
import { getDefaultApiEndpoints } from '@vtsuru/api'
import { getGetApiScheduleIdIcsUrl } from '@vtsuru/api/generated/schedule'
import {
  Badge,
  Button,
  buttonVariants,
  cn,
  CopyButton,
  Empty,
  Spin,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { CalendarDays, CalendarPlus, RefreshCw } from 'lucide-react'
import { type CSSProperties, useId } from 'react'

import { scheduleQueryOptions } from '../api/public-queries'
import type { PublicScheduleWeek } from '../api/types'
import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'
import { asRecord, type BlockRendererProps, boolProp, numProp, strProp } from './types'

const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function getScheduleRows(weeks: PublicScheduleWeek[], highlightToday: boolean) {
  const now = new Date()
  return weeks.flatMap(({ year, week, days }) => {
    const january4 = new Date(year, 0, 4)
    const firstMondayOffset = 5 - (january4.getDay() || 7)
    return days.flatMap((entries, day) => {
      const date = new Date(year, 0, firstMondayOffset + (week - 1) * 7 + day)
      const isToday = highlightToday && date.toDateString() === now.toDateString()
      return entries.flatMap((entry, index) => {
        if (!entry.title && !entry.tag && !entry.time) return []
        return [
          {
            ...entry,
            key: `${year}-${week}-${day}-${index}`,
            weekLabel: `${year} 年第 ${week} 周`,
            dayLabel: DAYS[day],
            isToday,
          },
        ]
      })
    })
  })
}

type ScheduleRow = ReturnType<typeof getScheduleRows>[number]

function ScheduleTag({ tag, tagColor }: Pick<ScheduleRow, 'tag' | 'tagColor'>) {
  return tag ? (
    <span
      className="wrap-anywhere text-[var(--vtsuru-schedule-tag,var(--muted-foreground))]"
      style={{ '--vtsuru-schedule-tag': tagColor || undefined } as CSSProperties}
    >
      #{tag}
    </span>
  ) : null
}

function TodayBadge() {
  return (
    <Badge
      variant="default"
      size="xs"
    >
      今天
    </Badge>
  )
}

function ScheduleList({ rows, showTag }: { rows: ScheduleRow[]; showTag: boolean }) {
  return (
    <ul className="timeline m-0 grid list-none gap-2 p-0">
      {rows.map((row) => (
        <li
          key={row.key}
          className={cn(
            'timeline-item grid min-w-0 grid-cols-[4rem_minmax(0,1fr)] gap-3 rounded-[var(--radius)] border-l-3 border-border bg-muted/40 p-3',
            row.isToday && 'border-l-primary bg-primary/10',
          )}
        >
          <div className="timeline-time flex min-w-0 flex-col justify-center text-right text-xs text-muted-foreground">
            <span>{row.dayLabel}</span>
            {row.time && (
              <strong className="font-mono font-semibold wrap-anywhere text-foreground">
                {row.time}
              </strong>
            )}
          </div>
          <div className="timeline-content min-w-0">
            <div className="item-heading flex min-w-0 flex-wrap items-center gap-2">
              <strong className="min-w-0 text-xs leading-relaxed font-semibold wrap-anywhere">
                {row.title}
              </strong>
              {row.isToday && <TodayBadge />}
            </div>
            <div className="item-meta mt-1 flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {showTag && (
                <ScheduleTag
                  tag={row.tag}
                  tagColor={row.tagColor}
                />
              )}
              <span>{row.weekLabel}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

function ScheduleTable({ rows, showTag }: { rows: ScheduleRow[]; showTag: boolean }) {
  return (
    <div className="table-wrap min-w-0 overflow-hidden rounded-[var(--radius)] border border-border">
      <Table aria-label="直播日程表">
        <TableHeader className="bg-muted">
          <TableRow>
            {['周次', '日期', '时间', '内容'].map((column) => (
              <TableHead
                key={column}
                scope="col"
                className="px-2.5"
              >
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.key}
              className={cn(row.isToday && 'bg-primary/10')}
            >
              <TableCell className="px-2.5 whitespace-normal">{row.weekLabel}</TableCell>
              <TableCell className="px-2.5 whitespace-normal">
                {row.dayLabel} {row.isToday && <TodayBadge />}
              </TableCell>
              <TableCell className="px-2.5 font-mono whitespace-normal">{row.time}</TableCell>
              <TableCell className="px-2.5 wrap-anywhere whitespace-normal">
                <div className="flex flex-wrap items-center gap-x-1.5">
                  <span>{row.title}</span>
                  {showTag && (
                    <ScheduleTag
                      tag={row.tag}
                      tagColor={row.tagColor}
                    />
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function ScheduleSubscription({ userId }: { userId: number }) {
  const url = new URL(
    getGetApiScheduleIdIcsUrl(String(userId), { remind: 5 }),
    getDefaultApiEndpoints().origin,
  ).href
  return (
    <aside
      aria-label="订阅直播日程"
      className="schedule-subscription-entry mx-4 mb-4 flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border bg-card p-3"
    >
      <p className="m-0 flex items-center gap-2 text-xs font-semibold">
        <CalendarPlus className="size-4 text-primary" />
        订阅直播日程
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={url.replace(/^https?:/, 'webcal:')}
          className={buttonVariants({ variant: 'outline' })}
        >
          打开日历
        </a>
        <CopyButton
          text={url}
          label="复制订阅链接"
        />
      </div>
    </aside>
  )
}

export function StreamScheduleBlock({ node }: BlockRendererProps) {
  const { userInfo, isDemoFallback } = usePublicPage()
  const p = asRecord(node.props)
  const query = useQuery(scheduleQueryOptions(userInfo.id, isDemoFallback))
  const weeksCount = Math.min(8, Math.max(1, Math.trunc(numProp(p, 'weeksCount', 1))))
  const highlightToday = boolProp(p, 'highlightToday', true)
  const showTag = boolProp(p, 'showTag', true)
  const showIcs = boolProp(p, 'showIcs', boolProp(p, 'showIcsAction', true))
  const rows = getScheduleRows((query.data ?? []).slice(0, weeksCount), highlightToday)
  const headingId = useId()

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      className="schedule-card"
      contentClassName="p-0"
    >
      <section
        aria-labelledby={headingId}
        className="min-w-0"
      >
        <header className="schedule-header flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 p-4">
          <h2
            id={headingId}
            className="header-title-wrap m-0 flex min-w-0 items-center gap-2 text-sm font-semibold"
          >
            <CalendarDays className="size-5 shrink-0 text-primary" />
            {strProp(p, 'title', '直播日程')}
          </h2>
          <span className="week-count text-xs text-muted-foreground">未来 {weeksCount} 周</span>
        </header>
        <div className="schedule-body min-h-[90px] min-w-0 p-4">
          {query.isLoading ? (
            <div className="flex-center py-6">
              <Spin label="加载日程表..." />
            </div>
          ) : query.isError ? (
            <Empty
              title="日程加载失败"
              action={
                <Button
                  variant="outline"
                  onClick={() => void query.refetch()}
                >
                  <RefreshCw className="size-3.5" />
                  重试
                </Button>
              }
            />
          ) : rows.length === 0 ? (
            <Empty title="暂无直播日程" />
          ) : p.layout === 'table' ? (
            <ScheduleTable
              rows={rows}
              showTag={showTag}
            />
          ) : (
            <ScheduleList
              rows={rows}
              showTag={showTag}
            />
          )}
        </div>
        {showIcs && userInfo.id > 0 && <ScheduleSubscription userId={userInfo.id} />}
      </section>
    </BlockCard>
  )
}
