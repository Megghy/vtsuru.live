import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import type { PublicScheduleWeek } from '../../api/types'
import {
  dayOfWeek,
  formatScheduleDate,
  localDateKey,
  readScheduleTime,
  WEEKDAYS,
} from './schedule-model'

type ScheduleEntry = PublicScheduleWeek['days'][number][number]
const MINUTES_PER_HOUR = 60

interface ScheduleTimeGridProps {
  week: PublicScheduleWeek
  now: Date
  showNow: boolean
  autoFocus: boolean
  renderEvent: (entry: ScheduleEntry) => ReactNode
}

function timeLabel(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:00`
}

function groupEventsByHour(entries: ScheduleEntry[]) {
  const groups = new Map<number | undefined, ScheduleEntry[]>()
  for (const entry of entries) {
    if (!entry.title && !entry.tag && !entry.time) continue
    const time = readScheduleTime(entry.time)
    const hour = time === undefined ? undefined : Math.floor(time / MINUTES_PER_HOUR)
    const items = groups.get(hour) ?? []
    items.push(entry)
    groups.set(hour, items)
  }
  return groups
}

export function ScheduleTimeGrid({
  week,
  now,
  showNow,
  autoFocus,
  renderEvent,
}: ScheduleTimeGridProps) {
  const [clock, setClock] = useState(now)
  const scrollRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLDivElement>(null)
  const today = localDateKey(clock)
  const inCurrentWeek = dayOfWeek(week).getTime() <= today && dayOfWeek(week, 6).getTime() >= today
  const activeHour = clock.getHours()
  const days = WEEKDAYS.map((_, index) => groupEventsByHour(week.days[index] ?? []))
  const eventHours = days.flatMap((items) => [...items.keys()].filter((hour) => hour !== undefined))
  const currentHours = inCurrentWeek && (showNow || autoFocus) ? [activeHour] : []
  const firstHour = Math.min(18, ...currentHours, ...eventHours)
  const lastHour = Math.max(22, ...currentHours, ...eventHours)
  const rows = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i)
  const hasUnscheduled = days.some((day) => day.has(undefined))
  const displayedRows = hasUnscheduled ? [...rows, undefined] : rows

  useEffect(() => {
    if (!showNow) return
    const timer = window.setInterval(() => setClock(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [showNow])

  useEffect(() => {
    const viewport = scrollRef.current
    const active = activeRef.current
    if (autoFocus && viewport && active) {
      viewport.scrollTop +=
        active.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 56
    }
  }, [autoFocus, week])

  return (
    <div
      ref={scrollRef}
      className="schedule-timegrid min-w-0"
    >
      <div
        className="schedule-timegrid-row schedule-timegrid-header"
        aria-hidden="true"
      >
        <span>时段</span>
        {WEEKDAYS.map((day, i) => (
          <strong key={day}>
            {day} <time>{formatScheduleDate(dayOfWeek(week, i))}</time>
          </strong>
        ))}
      </div>
      {displayedRows.map((hour) => {
        const current = inCurrentWeek && hour === activeHour
        const itemsByDay = days.map((day) => day.get(hour) ?? [])
        return (
          <div
            key={hour ?? 'unscheduled'}
            className="schedule-timegrid-row"
            data-empty={itemsByDay.every((items) => !items.length) || undefined}
            ref={current ? activeRef : undefined}
          >
            <span className="schedule-timegrid-hour">
              {hour === undefined ? '时间待定' : timeLabel(hour * MINUTES_PER_HOUR)}
            </span>
            {WEEKDAYS.map((day, i) => {
              const isToday = dayOfWeek(week, i).getTime() === today
              const entries = itemsByDay[i] ?? []
              return (
                <div
                  key={day}
                  className="schedule-timegrid-cell"
                  data-today={isToday || undefined}
                  data-empty={!entries.length || undefined}
                >
                  {showNow && current && isToday && (
                    <span
                      className="schedule-timegrid-now"
                      style={
                        {
                          '--schedule-minute': `${(clock.getMinutes() / 60) * 100}%`,
                        } as CSSProperties
                      }
                    >
                      现在
                    </span>
                  )}
                  {entries.length > 0 && (
                    <strong className="schedule-timegrid-mobile-day">
                      {day} {formatScheduleDate(dayOfWeek(week, i))}
                    </strong>
                  )}
                  {entries.map((entry, index) => (
                    <div key={entry.id ?? index}>{renderEvent(entry)}</div>
                  ))}
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
