import { numProp, strProp } from '@vtsuru/shared'
import { Calendar, Clock } from 'lucide-react'
import { type CSSProperties, type Ref, useState } from 'react'

import { Empty } from '../feedback'
import { Badge } from '../primitives/badge'
import {
  dayOfWeek,
  formatScheduleDate,
  getScheduleAppearance,
  localDateKey,
  readScheduleTime,
  type ScheduleTemplateId,
  type ResolveScheduleAsset,
  type SchedulePosterWeek,
  WEEKDAYS,
  weekDateRange,
  weekKey,
} from './schedule-model'
import { ScheduleTimeGrid } from './ScheduleTimeGrid'

import './schedule-posters.css'

type ScheduleEntry = SchedulePosterWeek['days'][number][number]

function ScheduleEvent({ entry }: { entry: ScheduleEntry }) {
  return (
    <div className="schedule-poster-event min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <time className="font-semibold tabular-nums">{entry.time || '时间待定'}</time>
        {entry.tag && (
          <span className="inline-flex min-w-0 items-center gap-1 break-words">
            {entry.tagColor && (
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.tagColor }}
              />
            )}
            {entry.tag}
          </span>
        )}
      </div>
      <strong className="block break-words">{entry.title || '未命名直播'}</strong>
      {entry.description && (
        <p className="m-0 whitespace-pre-wrap break-words opacity-85">{entry.description}</p>
      )}
    </div>
  )
}

function ScheduleDay({
  week,
  index,
  today,
  numbered = false,
}: {
  week: SchedulePosterWeek
  index: number
  today: number
  numbered?: boolean
}) {
  const date = dayOfWeek(week, index)
  const entries = (week.days[index] ?? []).filter((entry) => entry.title || entry.time || entry.tag)
  const isToday = date.getTime() === today
  return (
    <li
      className="schedule-poster-day min-w-0"
      data-today={isToday || undefined}
    >
      <header className="schedule-poster-day-header min-w-0">
        {numbered && (
          <span
            className="schedule-magazine-day-number"
            aria-hidden="true"
          >
            {String(index + 1).padStart(2, '0')}
          </span>
        )}
        <strong>{WEEKDAYS[index]}</strong>
        <time
          dateTime={date.toISOString().slice(0, 10)}
          className="tabular-nums"
        >
          {formatScheduleDate(date)}
        </time>
        {isToday && <span className="schedule-poster-today">今日</span>}
      </header>
      {entries.length ? (
        <div className="schedule-poster-events min-w-0">
          {entries.map((entry, i) => (
            <ScheduleEvent
              key={entry.id || i}
              entry={entry}
            />
          ))}
        </div>
      ) : (
        <div className="schedule-poster-rest">{numbered ? '本日休刊' : '暂无安排'}</div>
      )}
    </li>
  )
}

function ScheduleDays({ week, today }: { week: SchedulePosterWeek; today: number }) {
  return (
    <ol className="schedule-poster-days m-0 list-none p-0">
      {WEEKDAYS.map((day, index) => (
        <ScheduleDay
          key={day}
          week={week}
          index={index}
          today={today}
        />
      ))}
    </ol>
  )
}

const MAGAZINE_DAY_GROUPS = [
  [0, 1, 2],
  [3, 4, 5, 6],
] as const

function MagazineEdition({ week, today }: { week: SchedulePosterWeek; today: number }) {
  const tags = new Map<string, string>()
  for (const entry of week.days.flat()) {
    if (entry.tag) tags.set(entry.tag, entry.tagColor || 'var(--schedule-accent)')
  }
  return (
    <>
      {tags.size > 0 && (
        <div
          className="schedule-magazine-index"
          aria-label="节目索引"
        >
          {[...tags].map(([tag, color]) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1"
            >
              <i
                className="size-1.5"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              {tag}
            </span>
          ))}
        </div>
      )}
      <div className="schedule-magazine-columns">
        {MAGAZINE_DAY_GROUPS.map((column) => (
          <ol
            key={column[0]}
            start={column[0] + 1}
            className="m-0 list-none p-0"
          >
            {column.map((index) => (
              <ScheduleDay
                key={index}
                week={week}
                index={index}
                today={today}
                numbered
              />
            ))}
          </ol>
        ))}
      </div>
    </>
  )
}

function ScheduleDecorations({
  images,
  resolveFileUrl,
}: {
  images: Record<string, unknown>[]
  resolveFileUrl: ResolveScheduleAsset
}) {
  return images.map((image, index) => {
    const src = resolveFileUrl(strProp(image, 'url') || strProp(image, 'path'))
    if (!src) return null
    return (
      <img
        key={`${src}:${index}`}
        src={src}
        alt=""
        className="schedule-poster-decoration"
        style={{
          left: `${numProp(image, 'x', 50)}%`,
          top: `${numProp(image, 'y', 50)}%`,
          width: `${numProp(image, 'width', 20)}%`,
          transform: `translate(-50%, -50%) rotate(${numProp(image, 'rotation', 0)}deg)`,
          opacity: numProp(image, 'opacity', 1),
          zIndex: numProp(image, 'zIndex', 0),
        }}
      />
    )
  })
}

interface SchedulePosterProps {
  template: ScheduleTemplateId
  config: Record<string, unknown>
  resolveFileUrl: ResolveScheduleAsset
  name: string
  avatar: string
  week?: SchedulePosterWeek
  posterRef: Ref<HTMLElement>
}

export function SchedulePoster({
  template,
  config,
  resolveFileUrl,
  name,
  avatar,
  week,
  posterRef,
}: SchedulePosterProps) {
  const look = getScheduleAppearance(template, config, avatar, resolveFileUrl)
  const style = {
    '--schedule-accent': look.accent || undefined,
    '--schedule-secondary': look.secondary,
    '--schedule-sheet': look.sheet,
    '--schedule-art': look.background ? `url(${JSON.stringify(look.background)})` : undefined,
  } as CSSProperties
  const [now] = useState(() => new Date())
  const today = localDateKey(now)
  const isMagazine = template === 'magazine'
  const magazineWeek = isMagazine ? week : undefined
  const eventCount =
    magazineWeek?.days.flat().filter((entry) => entry.title || entry.tag || entry.time).length ?? 0
  return (
    <article
      ref={posterRef}
      className="schedule-poster"
      data-schedule-template={template}
      data-site-template-isolate={template !== 'timegrid' ? 'true' : undefined}
      data-desktop={look.desktopStyle}
      data-titlebar={look.titleBarStyle}
      data-halftone={look.halftone || undefined}
      style={style}
    >
      <header
        className="schedule-poster-header"
        data-portrait={look.portraitPosition}
      >
        {magazineWeek && (
          <div className="schedule-magazine-year">
            <span>直播周刊</span>
            <strong>{magazineWeek.year}</strong>
          </div>
        )}
        <div className="min-w-0">
          <p className="schedule-poster-author m-0 break-words">{name}</p>
          <h1 className="m-0 break-words">{look.heading}</h1>
          {look.subheading && (
            <p className="schedule-poster-subtitle m-0 break-words">{look.subheading}</p>
          )}
          {week && (
            <p className="schedule-poster-issue m-0 tabular-nums">
              {isMagazine
                ? `${weekDateRange(week)} · 本期 ${eventCount} 场`
                : `${week.year} 年第 ${week.week} 周 · ${weekDateRange(week)}`}
            </p>
          )}
        </div>
        {magazineWeek && (
          <div className="schedule-magazine-issue">
            <span>第 {magazineWeek.week} 期</span>
            <strong aria-hidden="true">{String(magazineWeek.week).padStart(2, '0')}</strong>
          </div>
        )}
        {look.portrait && (
          <img
            className="schedule-poster-portrait"
            src={look.portrait}
            alt={`${name}的封面`}
            referrerPolicy="no-referrer"
          />
        )}
      </header>
      {look.decorations.length > 0 && (
        <ScheduleDecorations
          images={look.decorations}
          resolveFileUrl={resolveFileUrl}
        />
      )}
      {week ? (
        isMagazine ? (
          <MagazineEdition
            week={week}
            today={today}
          />
        ) : template === 'timegrid' ? (
          <ScheduleTimeGrid
            week={week}
            now={now}
            showNow={look.showNowIndicator}
            autoFocus={look.autoFocusActiveTime}
            renderEvent={(entry) => <ScheduleEvent entry={entry} />}
          />
        ) : (
          <ScheduleDays
            week={week}
            today={today}
          />
        )
      ) : (
        <Empty
          icon={<Calendar className="size-5" />}
          title="还没有公开的日程"
        />
      )}
    </article>
  )
}

export function DefaultSchedule({
  weeks,
  name,
  posterRef,
}: {
  weeks: SchedulePosterWeek[]
  name: string
  posterRef?: Ref<HTMLElement>
}) {
  const [now] = useState(() => new Date())
  const today = localDateKey(now)
  const sorted = [...weeks].sort((a, b) => a.year - b.year || a.week - b.week)
  const first = sorted.findIndex((week) => dayOfWeek(week, 6).getTime() >= today)
  const featuredIndex = first < 0 ? sorted.length - 1 : first
  const ordered = [...sorted.slice(featuredIndex), ...sorted.slice(0, featuredIndex).reverse()]
  const graceMinutes = now.getHours() * 60 + now.getMinutes() - 120
  const next = sorted.flatMap((week) =>
    WEEKDAYS.flatMap((label, index) => {
      const date = dayOfWeek(week, index)
      if (date.getTime() < today) return []
      return (week.days[index] ?? [])
        .filter(
          (entry) =>
            entry.title &&
            (date.getTime() > today || (readScheduleTime(entry.time) ?? Infinity) >= graceMinutes),
        )
        .map((entry) => ({ label, date, entry }))
    }),
  )[0]
  return (
    <section
      className="grid min-w-0 gap-4"
      data-schedule-template="default"
      ref={posterRef}
    >
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 break-words">
          <h1 className="m-0 text-2xl font-bold">直播日程</h1>
          <p className="m-0 text-muted-foreground">{name} 的直播安排</p>
        </div>
        {next && (
          <div className="min-w-0 break-words rounded-[var(--radius)] border border-border bg-card px-4 py-3 text-card-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{next.date.getTime() === today ? '今日直播' : '下一场'}</Badge>
              <strong>{next.entry.title}</strong>
            </div>
            <p className="m-0 mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <Clock className="size-3.5" />
              {next.label} {formatScheduleDate(next.date)} · {next.entry.time || '时间待定'}
            </p>
          </div>
        )}
      </header>
      {!ordered.length && (
        <Empty
          icon={<Calendar className="size-5" />}
          title="还没有公开的日程"
        />
      )}
      {ordered.map((week) => (
        <article
          key={weekKey(week)}
          data-site-surface="card"
          className="schedule-poster schedule-default-week"
        >
          <header className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-lg font-bold tabular-nums">{weekDateRange(week)}</h2>
              <p className="m-0 text-sm tabular-nums text-muted-foreground">
                {week.year} 年第 {week.week} 周
              </p>
            </div>
            {dayOfWeek(week).getTime() <= today && dayOfWeek(week, 6).getTime() >= today && (
              <Badge>本周</Badge>
            )}
          </header>
          <ScheduleDays
            week={week}
            today={today}
          />
        </article>
      ))}
    </section>
  )
}
