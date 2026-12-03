import { asRecord, strProp } from '@vtsuru/shared'

interface SchedulePosterEntry {
  id?: string | null
  title?: string | null
  tag?: string | null
  time?: string | null
  tagColor?: string | null
  description?: string | null
}

export interface SchedulePosterWeek {
  year: number
  week: number
  version?: string
  days: SchedulePosterEntry[][]
}

export type ResolveScheduleAsset = (path: string) => string

const TEMPLATES = {
  default: { settingName: '', heading: '直播日程', accent: '' },
  pinky: { settingName: 'Pinky', heading: 'SCHEDULE', accent: '#dba2a2', avatar: true },
  magazine: { settingName: 'Magazine', heading: '本周放送特刊', accent: '#b12f26' },
  kawaii: { settingName: 'Kawaii', heading: 'WEEKLY LIVE NOTE', accent: '#ee779e', avatar: true },
  neon: { settingName: 'NeonStage', heading: 'BROADCAST CONTROL', accent: '#b4ff3e' },
  liveposter: {
    settingName: 'LivePoster',
    heading: 'LIVE',
    accent: '#cd2b2d',
    subtitle: 'WEEKLY TOUR',
  },
  prismstage: { settingName: 'PrismStage', heading: '七曜物候', accent: '#d5a94c' },
  kinari: { settingName: 'Kinari', heading: '日和町放送便り', accent: '#e05c39' },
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

export function scheduleConfigName(template: ScheduleTemplateId): string | undefined {
  const suffix = TEMPLATES[template].settingName
  return suffix ? `Template.Schedule.${suffix}` : undefined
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

function readAsset(value: unknown, resolveFileUrl: ResolveScheduleAsset): string {
  return resolveFileUrl(strProp(asRecord(Array.isArray(value) ? value[0] : null), 'path'))
}

export function getScheduleAppearance(
  template: ScheduleTemplateId,
  config: Record<string, unknown>,
  avatar: string,
  resolveFileUrl: ResolveScheduleAsset,
) {
  const defaults = TEMPLATES[template]
  const accentKey =
    { neon: 'signalColor', prismstage: 'goldColor' }[template as 'neon' | 'prismstage'] ??
    'accentColor'
  const secondaryDefaults = {
    liveposter: '#f6dd9d',
    kinari: '#23435e',
    prismstage: '#be4337',
  } as Partial<Record<ScheduleTemplateId, string>>
  const showAvatar = config.showAvatar ?? ('avatar' in defaults && defaults.avatar)
  return {
    heading: strProp(
      config,
      template === 'retrodesktop' ? 'windowTitle' : 'heading',
      defaults.heading,
    ),
    subheading: strProp(config, 'subheading', 'subtitle' in defaults ? defaults.subtitle : ''),
    accent: readColor(config[accentKey]) ?? defaults.accent,
    secondary:
      readColor(
        config[
          template === 'kinari'
            ? 'indigoColor'
            : template === 'prismstage'
              ? 'sealColor'
              : 'accentColor2'
        ],
      ) ?? secondaryDefaults[template],
    sheet:
      readColor(config.sheetColor) ??
      (template === 'kawaii' ? 'rgba(255, 249, 250, 0.9)' : undefined),
    background: readAsset(config.backgroundFile, resolveFileUrl),
    portrait: readAsset(config.portraitFile, resolveFileUrl) || (showAvatar === true ? avatar : ''),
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

export function dayOfWeek({ year, week }: SchedulePosterWeek, day = 0) {
  const jan4 = new Date(Date.UTC(year, 0, 4))
  jan4.setUTCDate(4 - (jan4.getUTCDay() || 7) + 1 + (week - 1) * 7 + day)
  return jan4
}

export function formatScheduleDate(date: Date) {
  return dateFormatter.format(date)
}

export function weekDateRange(week: SchedulePosterWeek) {
  return `${formatScheduleDate(dayOfWeek(week))} – ${formatScheduleDate(dayOfWeek(week, 6))}`
}

export function readScheduleTime(value?: string | null) {
  const match = value?.trim().match(/^(\d{1,2})[:：](\d{2})(?:$|\s|[-–—~～])/)
  if (!match) return undefined
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined
}
