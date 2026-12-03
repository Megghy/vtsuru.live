import { queryOptions } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { ResponseBiliLiveReserveItem } from '@vtsuru/api/generated'
import { getApiUserConfigGetUser } from '@vtsuru/api/generated/config'
import { getApiScheduleBiliReserve } from '@vtsuru/api/generated/schedule'

import { resolveFileUrl } from '../../api/public-queries'
import type { PublicScheduleWeek } from '../../api/types'
import { asRecord, strProp } from '../../blocks/types'

const TEMPLATES = {
  default: { settingName: '', heading: '直播日程', accent: '' },
  pinky: { settingName: 'Pinky', heading: 'SCHEDULE', accent: '#e4518d', avatar: true },
  magazine: { settingName: 'Magazine', heading: '本周放送特刊', accent: '#b12f26' },
  kawaii: { settingName: 'Kawaii', heading: 'WEEKLY LIVE NOTE', accent: '#ee779e', avatar: true },
  neon: { settingName: 'NeonStage', heading: 'BROADCAST CONTROL', accent: '#b4ff3e' },
  liveposter: {
    settingName: 'LivePoster',
    heading: 'LIVE',
    accent: '#fa5633',
    subtitle: 'WEEKLY TOUR',
  },
  prismstage: { settingName: 'PrismStage', heading: '七曜物候', accent: '#d5a94c' },
  kinari: { settingName: 'Kinari', heading: '日和町放送便り', accent: '#a64735' },
  retrodesktop: { settingName: 'RetroDesktop', heading: 'Schedule.exe', accent: '#06198a' },
  timegrid: {
    settingName: 'TimeGrid',
    heading: '时序周历 · TimeGrid',
    accent: '#10b981',
    subtitle: '按周排期与每日开播时段一览',
  },
} as const

export type ScheduleTemplateId = keyof typeof TEMPLATES

export function resolveScheduleTemplate(requested?: string | null): ScheduleTemplateId {
  const id = requested?.toLowerCase()
  return id && Object.hasOwn(TEMPLATES, id) ? (id as ScheduleTemplateId) : 'default'
}

export function scheduleConfigOptions(
  template: ScheduleTemplateId,
  userId: number,
  isDemo: boolean,
) {
  const suffix = TEMPLATES[template].settingName
  return queryOptions({
    queryKey: ['public-page', 'schedule-config', userId, suffix],
    enabled: Boolean(suffix) && !isDemo,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const response = await getApiUserConfigGetUser(
        { id: userId, name: `Template.Schedule.${suffix}` },
        { signal },
      )
      if (response.code === 404) return {}
      const raw = unwrapOk(response, '日程模板配置加载失败')
      return asRecord(raw ? JSON.parse(raw) : null)
    },
  })
}

export function scheduleReserveOptions(userId: number, isDemo: boolean) {
  return queryOptions({
    queryKey: ['public-page', 'schedule-reserve', userId],
    enabled: !isDemo,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const response = await getApiScheduleBiliReserve({ id: String(userId) }, { signal })
      if (response.code === 404) return null
      return unwrapOk(response, 'B站预约加载失败')
    },
  })
}

function readColor(value: unknown): string | undefined {
  const { r, g, b, a = 1 } = asRecord(value)
  if (
    typeof r === 'number' &&
    typeof g === 'number' &&
    typeof b === 'number' &&
    typeof a === 'number'
  ) {
    return `rgba(${r}, ${g}, ${b}, ${a})`
  }
  return undefined
}

function readAsset(value: unknown): string {
  return resolveFileUrl(strProp(asRecord(Array.isArray(value) ? value[0] : null), 'path'))
}

export function getScheduleAppearance(
  template: ScheduleTemplateId,
  config: Record<string, unknown>,
  avatar: string,
) {
  const defaults = TEMPLATES[template]
  const accentKey =
    { neon: 'signalColor', prismstage: 'goldColor' }[template as 'neon' | 'prismstage'] ??
    'accentColor'
  const showAvatar = config.showAvatar ?? ('avatar' in defaults && defaults.avatar)
  return {
    heading: strProp(
      config,
      template === 'retrodesktop' ? 'windowTitle' : 'heading',
      defaults.heading,
    ),
    subheading: strProp(config, 'subheading', 'subtitle' in defaults ? defaults.subtitle : ''),
    accent: readColor(config[accentKey]) ?? defaults.accent,
    secondary: readColor(
      config[
        template === 'kinari'
          ? 'indigoColor'
          : template === 'prismstage'
            ? 'sealColor'
            : 'accentColor2'
      ],
    ),
    sheet: readColor(config.sheetColor),
    background: readAsset(config.backgroundFile),
    portrait: readAsset(config.portraitFile) || (showAvatar === true ? avatar : ''),
    portraitPosition: config.portraitPosition === 'left' ? 'left' : 'right',
    decorations:
      template === 'kawaii' && Array.isArray(config.decorativeFile)
        ? config.decorativeFile.map(asRecord)
        : [],
    desktopStyle: config.desktopStyle === 'checker' ? 'checker' : 'teal',
    titleBarStyle: config.titleBarStyle === 'pink' ? 'pink' : 'classic',
    halftone: template === 'liveposter' && config.halftone !== false,
    showNowIndicator: config.showNowIndicator !== false,
    autoFocusActiveTime: config.autoFocusActiveTime !== false,
  }
}

export function mergeScheduleReserves(
  weeks: PublicScheduleWeek[],
  items: ResponseBiliLiveReserveItem[],
) {
  if (!items.length) return weeks
  const byWeek = new Map(
    weeks.map((week) => [weekKey(week), { ...week, days: week.days.map((day) => [...day]) }]),
  )
  for (const item of items) {
    if (item.planStart < Date.now() / 1000 - 7200 || item.dayOfWeek < 0 || item.dayOfWeek > 6)
      continue
    const key = weekKey(item)
    const week = byWeek.get(key) ?? {
      year: item.year,
      week: item.week,
      days: Array.from({ length: 7 }, () => []),
    }
    const entries = (week.days[item.dayOfWeek] ??= [])
    if (
      !entries.some(
        (entry) =>
          entry.id === `bili-${item.sid}` ||
          (entry.tag === 'B站预约' && entry.title === item.title && entry.time === item.time),
      )
    ) {
      entries.push({ id: `bili-${item.sid}`, title: item.title, time: item.time, tag: 'B站预约' })
    }
    byWeek.set(key, week)
  }
  return [...byWeek.values()].sort((a, b) => b.year - a.year || b.week - a.week)
}

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const
const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  timeZone: 'UTC',
})

export function weekKey({ year, week }: { year: number; week: number }) {
  return `${year}-${week}`
}

export function localDateKey(now: Date) {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
}

export function dayOfWeek({ year, week }: PublicScheduleWeek, day = 0) {
  const jan4 = new Date(Date.UTC(year, 0, 4))
  jan4.setUTCDate(4 - (jan4.getUTCDay() || 7) + 1 + (week - 1) * 7 + day)
  return jan4
}

export function formatScheduleDate(date: Date) {
  return dateFormatter.format(date)
}

export function weekDateRange(week: PublicScheduleWeek) {
  return `${formatScheduleDate(dayOfWeek(week))} – ${formatScheduleDate(dayOfWeek(week, 6))}`
}

export function readScheduleTime(value?: string | null) {
  const match = value?.trim().match(/^(\d{1,2})[:：](\d{2})(?:$|\s|[-–—~～])/)
  if (!match) return undefined
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined
}
