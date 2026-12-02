import { Badge, Button, Empty } from '@vtsuru/ui'
import { Calendar, CalendarPlus, ChevronLeft, ChevronRight, Clock, Radio } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'

import type { PublicLiveReserve, PublicScheduleWeek } from '../api/types'

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

const CATEGORY_COLOR_FALLBACKS: Record<string, string> = {
  歌回: '#ec4899',
  杂谈: '#0ea5e9',
  游戏: '#8b5cf6',
  联动: '#10b981',
  电台: '#06b6d4',
  特别企划: '#f59e0b',
}

function getMondayOfIsoWeek(year: number, week: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4))
  const day = jan4.getUTCDay() || 7
  const monday = new Date(jan4)
  monday.setUTCDate(jan4.getUTCDate() - day + 1 + (week - 1) * 7)
  return monday
}

function formatDateShort(date: Date): string {
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`
}

function resolveTagColor(tag?: string | null, explicit?: string | null): string {
  if (explicit && explicit.trim()) return explicit.trim()
  if (tag && CATEGORY_COLOR_FALLBACKS[tag]) return CATEGORY_COLOR_FALLBACKS[tag]
  return 'var(--primary)'
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function getTodayDateKey(): string {
  const today = new Date()
  return `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`
}

function buildIcsContent(week: PublicScheduleWeek, streamerName: string): string {
  const monday = getMondayOfIsoWeek(week.year, week.week)
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//VTsuru//Schedule ${streamerName}//CN`]
  week.days.forEach((entries, dayIdx) => {
    const dayDate = new Date(monday)
    dayDate.setUTCDate(monday.getUTCDate() + dayIdx)
    const ymd = `${dayDate.getUTCFullYear()}${pad2(dayDate.getUTCMonth() + 1)}${pad2(dayDate.getUTCDate())}`
    entries.forEach((entry, idx) => {
      if (!entry.title) return
      const match = entry.time?.match(/(\d{1,2}):(\d{2})/)
      const hh = match ? pad2(Number(match[1])) : '20'
      const mm = match ? match[2] : '00'
      const endH = pad2(Math.min(23, Number(hh) + 2))
      lines.push(
        'BEGIN:VEVENT',
        `UID:${week.year}w${week.week}d${dayIdx}e${idx}@vtsuru`,
        `DTSTART:${ymd}T${hh}${mm}00`,
        `DTEND:${ymd}T${endH}${mm}00`,
        `SUMMARY:${entry.tag ? `[${entry.tag}] ` : ''}${entry.title}`,
        'END:VEVENT',
      )
    })
  })
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export interface ScheduleWeekBoardProps {
  weeks: PublicScheduleWeek[]
  reserve?: PublicLiveReserve | null
  streamerName: string
  compact?: boolean
  showIcsAction?: boolean
  extraActions?: ReactNode
}

export function ScheduleWeekBoard({
  weeks,
  reserve,
  streamerName,
  compact = false,
  showIcsAction = true,
  extraActions,
}: ScheduleWeekBoardProps) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [todayKey] = useState(getTodayDateKey)

  if (weeks.length === 0) {
    return (
      <Empty
        icon={<Calendar className="size-5" />}
        title="暂无排班日程"
        description="主播尚未发布本周直播计划，请稍后再来查看。"
      />
    )
  }

  const safeIndex = Math.min(selectedIndex, weeks.length - 1)
  const activeWeek = weeks[safeIndex]!
  const monday = getMondayOfIsoWeek(activeWeek.year, activeWeek.week)
  const sunday = new Date(monday)
  sunday.setUTCDate(monday.getUTCDate() + 6)

  const categories = new Map<string, string>()
  for (const day of activeWeek.days) {
    for (const item of day) {
      if (item.tag) {
        categories.set(item.tag, resolveTagColor(item.tag, item.tagColor))
      }
    }
  }

  const handleDownloadIcs = () => {
    const content = buildIcsContent(activeWeek, streamerName)
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `schedule-${activeWeek.year}-W${activeWeek.week}.ics`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-foreground tabular-nums">
            {activeWeek.year} 年第 {activeWeek.week} 周
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateShort(monday)} - {formatDateShort(sunday)}
          </span>
        </div>

        {weeks.length > 1 && (
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="outline"
              size="icon-xs"
              aria-label="上一周"
              disabled={safeIndex <= 0}
              onClick={() => setSelectedIndex((idx) => Math.max(0, idx - 1))}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            {weeks.map((wk, idx) => (
              <Button
                key={`${wk.year}-${wk.week}`}
                variant={idx === safeIndex ? 'default' : 'outline'}
                size="xs"
                onClick={() => setSelectedIndex(idx)}
                className="tabular-nums"
              >
                W{wk.week}
              </Button>
            ))}
            <Button
              variant="outline"
              size="icon-xs"
              aria-label="下一周"
              disabled={safeIndex >= weeks.length - 1}
              onClick={() => setSelectedIndex((idx) => Math.min(weeks.length - 1, idx + 1))}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {reserve && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border bg-primary/8 px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Radio className="size-3.5 shrink-0 text-primary" />
            <span className="font-medium text-foreground">B站直播预约：</span>
            <span className="truncate text-foreground">{reserve.title}</span>
          </div>
          {reserve.time && (
            <Badge
              variant="secondary"
              className="tabular-nums"
            >
              {reserve.time}
            </Badge>
          )}
        </div>
      )}

      {categories.size > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {Array.from(categories.entries()).map(([tag, color]) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] text-foreground"
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span>{tag}</span>
            </span>
          ))}
        </div>
      )}

      <div
        className={
          compact
            ? 'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7'
            : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7'
        }
      >
        {WEEKDAY_LABELS.map((label, dayIdx) => {
          const entries = activeWeek.days[dayIdx] ?? []
          const dayDate = new Date(monday)
          dayDate.setUTCDate(monday.getUTCDate() + dayIdx)
          const dateKey = `${dayDate.getUTCFullYear()}-${dayDate.getUTCMonth()}-${dayDate.getUTCDate()}`
          const isToday = dateKey === todayKey

          return (
            <div
              key={label}
              data-site-surface="card"
              className={`flex min-w-0 flex-col gap-2 rounded-[var(--radius)] border p-2.5 transition-colors ${
                isToday ? 'border-primary bg-primary/8' : 'border-border bg-card'
              }`}
            >
              <div className="flex-between gap-1 border-b border-border/70 pb-1.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-semibold ${isToday ? 'text-primary' : 'text-foreground'}`}
                  >
                    {label}
                  </span>
                  {isToday && (
                    <Badge
                      variant="default"
                      className="px-1 py-0 text-[9px]"
                    >
                      今日
                    </Badge>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {formatDateShort(dayDate)}
                </span>
              </div>

              {entries.length === 0 ? (
                <div className="flex-1 py-3 text-center text-[11px] text-muted-foreground">
                  休息日
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {entries.map((entry, idx) => {
                    const color = resolveTagColor(entry.tag, entry.tagColor)
                    return (
                      <div
                        key={entry.id ?? idx}
                        className="min-w-0 rounded-md border border-border/70 bg-muted/40 p-2"
                        style={{ borderLeftWidth: '3px', borderLeftColor: color }}
                      >
                        {entry.time && (
                          <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-primary tabular-nums">
                            <Clock className="size-3 shrink-0" />
                            <span>{entry.time}</span>
                          </div>
                        )}
                        <div className="break-words text-xs font-medium text-foreground">
                          {entry.title || '待定安排'}
                        </div>
                        {entry.description && (
                          <div className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                            {entry.description}
                          </div>
                        )}
                        {entry.tag && (
                          <div className="mt-1">
                            <span
                              className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium"
                              style={{
                                backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`,
                                color,
                              }}
                            >
                              {entry.tag}
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {(showIcsAction || extraActions) && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-2">
          {extraActions}
          {showIcsAction && (
            <Button
              variant="outline"
              size="xs"
              onClick={handleDownloadIcs}
            >
              <CalendarPlus className="size-3.5" />
              <span>导出本周 ICS 日历</span>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
