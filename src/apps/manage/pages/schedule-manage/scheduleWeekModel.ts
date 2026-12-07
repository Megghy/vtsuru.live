import { getISOWeek, getISOWeeksInYear, getISOWeekYear } from 'date-fns'

import type { ResponseScheduleDayModel, ResponseScheduleModel } from '@/api/generated/model'
import { getWeekDateRange } from '@/domains/schedule/templates/scheduleTemplateUtils'

export function normalizeColor(color: any): string | null {
  if (color == null) return null

  const hslToHex = (hue360: number, s: number, l: number) => {
    const hue = (((hue360 % 360) + 360) % 360) / 360
    const saturation = Math.min(Math.max(s / 100, 0), 1)
    const lightness = Math.min(Math.max(l / 100, 0), 1)

    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1
      if (t > 1) t -= 1
      if (t < 1 / 6) return p + (q - p) * 6 * t
      if (t < 1 / 2) return q
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
      return p
    }

    let r: number, g: number, b: number
    if (saturation === 0) {
      r = g = b = lightness
    } else {
      const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation
      const p = 2 * lightness - q
      r = hue2rgb(p, q, hue + 1 / 3)
      g = hue2rgb(p, q, hue)
      b = hue2rgb(p, q, hue - 1 / 3)
    }

    const toHex = (c: number) => {
      const hex = Math.round(Math.min(Math.max(c, 0), 1) * 255).toString(16)
      return hex.length === 1 ? `0${hex}` : hex
    }

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
  }

  if (typeof color === 'string') {
    const str = color.trim()
    if (str.startsWith('#')) {
      const hex = str.replace('#', '')
      if (hex.length === 3) {
        const r = hex[0]
        const g = hex[1]
        const b = hex[2]
        return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
      }
      if (hex.length >= 6) {
        return `#${hex.substring(0, 6)}`.toUpperCase()
      }
      return str.toUpperCase()
    }

    const hslMatch = str.match(
      /^hsla?\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)%\s*,\s*([+-]?\d+(?:\.\d+)?)%(?:\s*,\s*([+-]?\d+(?:\.\d+)?))?\s*\)$/i,
    )
    if (hslMatch) {
      const hue = Number.parseFloat(hslMatch[1])
      const s = Number.parseFloat(hslMatch[2])
      const l = Number.parseFloat(hslMatch[3])
      return hslToHex(hue, s, l)
    }

    const rgbMatch = str.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([+-]?\d+(?:\.\d+)?))?\s*\)$/i)
    if (rgbMatch) {
      const r = Math.min(255, Math.max(0, Number.parseInt(rgbMatch[1])))
      const g = Math.min(255, Math.max(0, Number.parseInt(rgbMatch[2])))
      const b = Math.min(255, Math.max(0, Number.parseInt(rgbMatch[3])))
      const toHex = (n: number) => n.toString(16).padStart(2, '0')
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
    }

    return str
  }

  if (Array.isArray(color) && color.length >= 3) {
    const [hue, s, l] = color
    return hslToHex(Number(hue), Number(s), Number(l))
  }

  return null
}

export function createEmptyDay(): ResponseScheduleDayModel {
  return {
    title: null,
    tag: null,
    tagColor: null,
    time: null,
    id: null,
  }
}

function createEmptyDays(): ResponseScheduleDayModel[][] {
  return Array.from({ length: 7 }, () => [] as ResponseScheduleDayModel[])
}

export function normalizeWeek(week?: ResponseScheduleModel): ResponseScheduleModel {
  const normalizedDays = Array.from({ length: 7 }, (_, index) => {
    const list = week?.days?.[index]
    if (!Array.isArray(list)) return [] as ResponseScheduleDayModel[]
    return list.filter(Boolean).map((item) => ({
      title: item?.title ?? null,
      tag: item?.tag ?? null,
      tagColor: normalizeColor(item?.tagColor),
      time: item?.time ?? null,
      id: item?.id ?? null,
    }))
  })

  return {
    year: week?.year ?? getISOWeekYear(new Date()),
    week: week?.week ?? getISOWeek(new Date()),
    version: week?.version ?? '',
    days: normalizedDays,
  }
}

export function cloneWeek(week: ResponseScheduleModel, options: { resetIds?: boolean } = {}): ResponseScheduleModel {
  const deepCloned = JSON.parse(JSON.stringify(week))
  const normalized = normalizeWeek(deepCloned)
  return {
    year: normalized.year,
    week: normalized.week,
    version: normalized.version,
    days: normalized.days.map((dayList) =>
      dayList.map((item) => ({
        title: item.title ?? null,
        tag: item.tag ?? null,
        tagColor: normalizeColor(item.tagColor),
        time: item.time ?? null,
        id: options.resetIds ? null : (item.id ?? null),
      })),
    ),
  }
}

export function createEmptyWeek(year?: number, week?: number): ResponseScheduleModel {
  return {
    year: year ?? getISOWeekYear(new Date()),
    week: week ?? getISOWeek(new Date()),
    version: '',
    days: createEmptyDays(),
  }
}

export function ensureDayInitialized(target: ResponseScheduleModel, dayIndex: number) {
  if (!target.days || !Array.isArray(target.days)) {
    target.days = createEmptyDays()
  }
  if (!Array.isArray(target.days[dayIndex])) {
    target.days[dayIndex] = []
  }
  if (target.days[dayIndex].length === 0) {
    target.days[dayIndex].push(createEmptyDay())
  }
}

export function sanitizeDays(days?: ResponseScheduleDayModel[][]): ResponseScheduleDayModel[][] {
  return Array.from({ length: 7 }, (_, index) => {
    const list = days?.[index] ?? []
    return list
      .filter((item) => Boolean(item) && Boolean(item.title?.trim() || item.tag?.trim() || item.time?.trim()))
      .map((item) => ({
        title: item.title?.trim() || null,
        tag: item.tag?.trim() || null,
        tagColor: normalizeColor(item.tagColor),
        time: item.time?.trim() || null,
        id: item.id ?? null,
      }))
  })
}

export function getAllWeeks(year: number) {
  return Array.from({ length: getISOWeeksInYear(new Date(year, 6, 1)) }, (_, index): [number, string] => [
    index,
    getWeekDateRange(year, index + 1),
  ])
}
