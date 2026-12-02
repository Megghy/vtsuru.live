export interface ScheduleDayItem {
  id?: string | null
  title?: string | null
  tag?: string | null
  time?: string | null
  tagColor?: string | null
}

export interface ScheduleWeekModel {
  year: number
  week: number
  version: string
  days: ScheduleDayItem[][]
}

interface BiliLiveReserveItem {
  sid: number
  name: string
  startTime: number
  reserveTotal: number
  state: number
  jumpUrl?: string | null
}

export interface BiliLiveReserveState {
  items: BiliLiveReserveItem[]
  fetchedAt: number
  intervalMinutes: number
  syncEnabled: boolean
}

export interface WeekMeta {
  year: number
  week: number
  startDate: Date
  endDate: Date
  rangeLabel: string
  dayLabels: string[]
}

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const

export const TAG_COLOR_SWATCHES = [
  '#18A058',
  '#2080F0',
  '#F0A020',
  '#D03050',
  '#9333EA',
  '#14B8A6',
] as const

export interface ScheduleTemplateInfo {
  key: string
  name: string
  badge: string
  desc: string
}

export const SCHEDULE_TEMPLATES: readonly ScheduleTemplateInfo[] = [
  {
    key: 'default',
    name: '默认周历卡片',
    badge: '默认',
    desc: '经典简洁周程网格布局，突出今日与本周场次统计。',
  },
  {
    key: 'pinky',
    name: '粉粉模板',
    badge: '主题定制',
    desc: '柔粉风格排版，支持立绘装饰、自定义配色与背景图。',
  },
  {
    key: 'magazine',
    name: '直播周刊',
    badge: '杂志风',
    desc: '周刊封面式排版与分类汇总栏，适合多场次展示。',
  },
  {
    key: 'kawaii',
    name: '梦色直播手帐',
    badge: '手帐',
    desc: '手帐贴纸视觉风格，支持角色立绘位置调节与装饰贴图。',
  },
  {
    key: 'neon',
    name: '信号播控台',
    badge: '赛博',
    desc: '夜间霓虹播控面板风格，高对比度展示每日直播时段。',
  },
  {
    key: 'liveposter',
    name: '直播海报',
    badge: '海报',
    desc: '适合直接导出分享的宣传海报布局，突出主视觉与重点场次。',
  },
  {
    key: 'prismstage',
    name: '七曜物候历',
    badge: '日历',
    desc: '七曜主题周历卡片，清爽明快的日期与时段编排。',
  },
  {
    key: 'kinari',
    name: '白和纸手帖',
    badge: '和风',
    desc: '素雅米白纸感版式，适合温和日系直播间。',
  },
  {
    key: 'retrodesktop',
    name: 'Schedule.exe',
    badge: '复古',
    desc: '桌面窗口复古风格日程表，支持多种复古皮肤预设。',
  },
  {
    key: 'timegrid',
    name: '时序周历',
    badge: '时间轴',
    desc: '按纵向时间刻度排布的周程视图，清晰对比每天开播时段。',
  },
]

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatMonthDay(d: Date): string {
  return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = copy.getDay()
  const diff = day === 0 ? -6 : 1 - day
  copy.setDate(copy.getDate() + diff)
  return copy
}

export function getAllWeeksForYear(year: number): WeekMeta[] {
  const jan1 = new Date(year, 0, 1)
  const dec31Time = new Date(year, 11, 31).getTime()
  let cursor = getMondayOfWeek(jan1)
  const result: WeekMeta[] = []
  let index = 0

  while (cursor.getTime() <= dec31Time) {
    const startDate = new Date(cursor)
    const endDate = new Date(cursor)
    endDate.setDate(endDate.getDate() + 6)
    const dayLabels = Array.from({ length: 7 }, (_, i) => {
      const dd = new Date(startDate)
      dd.setDate(dd.getDate() + i)
      return formatMonthDay(dd)
    })
    result.push({
      year,
      week: index + 1,
      startDate,
      endDate,
      rangeLabel: `${formatMonthDay(startDate)} - ${formatMonthDay(endDate)}`,
      dayLabels,
    })
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7)
    index += 1
  }

  return result
}

export function getCurrentYearAndWeek(refDate = new Date()): { year: number; week: number } {
  const targetMonday = getMondayOfWeek(refDate)
  const years = [refDate.getFullYear(), refDate.getFullYear() - 1, refDate.getFullYear() + 1]
  for (const yr of years) {
    const weeks = getAllWeeksForYear(yr)
    const found = weeks.find((w) => isSameDay(w.startDate, targetMonday))
    if (found) return { year: yr, week: found.week }
  }
  return { year: refDate.getFullYear(), week: 1 }
}

export function offsetYearAndWeek(
  year: number,
  week: number,
  deltaWeeks: number,
): { year: number; week: number } {
  const weeks = getAllWeeksForYear(year)
  const current = weeks.find((w) => w.week === week) ?? weeks[0]
  if (!current) return { year, week }
  const shiftedDate = new Date(current.startDate)
  shiftedDate.setDate(shiftedDate.getDate() + deltaWeeks * 7)
  return getCurrentYearAndWeek(shiftedDate)
}

function normalizeHexColor(color: unknown): string | null {
  if (typeof color !== 'string') return null
  const trimmed = color.trim()
  if (!trimmed) return null
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase()
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }
  return trimmed
}

export function createEmptyDays(): ScheduleDayItem[][] {
  return Array.from({ length: 7 }, () => [])
}

export function normalizeScheduleWeek(raw: Partial<ScheduleWeekModel>): ScheduleWeekModel {
  const days = Array.from({ length: 7 }, (_, idx) => {
    const list = raw.days?.[idx]
    if (!Array.isArray(list)) return []
    return list.filter(Boolean).map((item) => ({
      id: item?.id ?? null,
      title: item?.title ?? null,
      tag: item?.tag ?? null,
      time: item?.time ?? null,
      tagColor: normalizeHexColor(item?.tagColor),
    }))
  })
  const fallback = getCurrentYearAndWeek()
  return {
    year: typeof raw.year === 'number' ? raw.year : fallback.year,
    week: typeof raw.week === 'number' ? raw.week : fallback.week,
    version: raw.version ?? '',
    days,
  }
}

export function sanitizeScheduleDays(days: ScheduleDayItem[][]): ScheduleDayItem[][] {
  return Array.from({ length: 7 }, (_, idx) => {
    const list = days[idx] ?? []
    return list
      .filter((item) => Boolean(item.title?.trim() || item.tag?.trim() || item.time?.trim()))
      .map((item) => ({
        id: item.id ?? null,
        title: item.title?.trim() || null,
        tag: item.tag?.trim() || null,
        time: item.time?.trim() || null,
        tagColor: normalizeHexColor(item.tagColor),
      }))
  })
}

export function createDemoSchedules(): ScheduleWeekModel[] {
  const current = getCurrentYearAndWeek()
  const next = offsetYearAndWeek(current.year, current.week, 1)

  return [
    {
      year: current.year,
      week: current.week,
      version: 'demo-v1',
      days: [
        [
          {
            id: 'd1',
            time: '20:00',
            tag: '歌回',
            tagColor: '#2080F0',
            title: '晚间歌回与弹幕点播',
          },
        ],
        [],
        [
          {
            id: 'd2',
            time: '20:30',
            tag: '杂谈',
            tagColor: '#18A058',
            title: '棉花糖杂谈与近期动态',
          },
        ],
        [],
        [
          {
            id: 'd3',
            time: '21:00',
            tag: '游戏',
            tagColor: '#F0A020',
            title: '水友赛弹幕排队上车',
          },
        ],
        [
          {
            id: 'd4',
            time: '19:30',
            tag: '歌回',
            tagColor: '#9333EA',
            title: '周末长歌回与新歌练习',
          },
        ],
        [],
      ],
    },
    {
      year: next.year,
      week: next.week,
      version: 'demo-v1',
      days: [
        [
          {
            id: 'n1',
            time: '20:00',
            tag: '杂谈',
            tagColor: '#14B8A6',
            title: '下周预热闲聊与读信',
          },
        ],
        [],
        [],
        [{ id: 'n2', time: '20:00', tag: '歌回', tagColor: '#2080F0', title: '日语专场点歌回' }],
        [],
        [],
        [],
      ],
    },
  ]
}

export function createDemoBiliReserve(): BiliLiveReserveState {
  const nowSec = Math.floor(Date.now() / 1000)
  return {
    items: [
      {
        sid: 901234,
        name: '周末百歌纪念回 · 预约提前提醒',
        startTime: nowSec + 86400 * 2,
        reserveTotal: 428,
        state: 1,
      },
    ],
    fetchedAt: nowSec - 120,
    intervalMinutes: 15,
    syncEnabled: false,
  }
}
