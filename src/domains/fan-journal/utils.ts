import { addDays, endOfDay, format, getDay, startOfDay, startOfMonth, subMonths, subYears } from 'date-fns'

import type { FanJournalCalendarDay } from '@/api/fanJournal'
import { loadProxiedBiliImage, waitForProxiedImagesIdle } from '@/api/thank-you'
import { ensureThankYouTemplateFonts, waitForThankYouFonts } from '@/domains/thank-you/fonts'

import type { FanJournalRangePreset } from './types'

export const JOURNAL_FONT_FAMILIES = [
  'Noto+Serif+SC:wght@500;700',
  'Noto+Sans+SC:wght@400;500;700',
]

export function sanitizeFileName(raw: string): string {
  return (raw || 'vtsuru').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 48)
}

export function formatYuan(price: number): string {
  if (!Number.isFinite(price)) return '¥0'
  if (Math.abs(price - Math.round(price)) < 0.01) return `¥${Math.round(price)}`
  return `¥${price.toFixed(1)}`
}

export function formatJournalDate(ts: number | null | undefined, pattern = 'yyyy.MM.dd'): string {
  if (!ts || !Number.isFinite(ts)) return ''
  return format(new Date(ts), pattern)
}

export function formatJournalDateTime(ts: number | null | undefined): string {
  if (!ts || !Number.isFinite(ts)) return ''
  return format(new Date(ts), 'yyyy.MM.dd HH:mm')
}

export function getGuardLevelLabel(level: number): string {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return '守护'
}

export function getGuardTierColor(level: number, isDark = false): string {
  if (level === 1) return isDark ? '#f08694' : '#be3448'
  if (level === 2) return isDark ? '#c19cf2' : '#7448ab'
  return isDark ? '#7cbbf0' : '#2a6cb0'
}

export function parseLocalYmd(ymd: string): Date | null {
  const match = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

export function computeRangeForPreset(preset: Exclude<FanJournalRangePreset, 'custom'>): [number, number] {
  const now = new Date()
  let start: Date
  let end: Date = endOfDay(now)

  if (preset === '30d') {
    start = startOfDay(addDays(now, -29))
  } else if (preset === 'thisMonth') {
    start = startOfMonth(now)
  } else if (preset === 'lastMonth') {
    const prev = subMonths(now, 1)
    start = startOfMonth(prev)
    end = endOfDay(addDays(startOfMonth(now), -1))
  } else {
    start = startOfDay(subYears(now, 1))
  }

  return [start.getTime(), end.getTime()]
}

export interface CalendarCell {
  date: string
  dayNum: number
  isBlank: boolean
  visited: boolean
  gifted: boolean
  guarded: boolean
  danmakuCount: number
  giftPrice: number
}

export interface CalendarMonthBlock {
  key: string
  label: string
  cells: CalendarCell[]
  visitedCount: number
  giftedCount: number
  guardedCount: number
}

/**
 * 将后端返回的日历打卡数据按月份切分并补齐周一至周日网格对齐。
 */
export function buildCalendarMonths(days: readonly FanJournalCalendarDay[], maxMonths = 12): CalendarMonthBlock[] {
  if (!days || days.length === 0) return []

  const byDate = new Map<string, FanJournalCalendarDay>()
  const monthKeys = new Set<string>()
  for (const d of days) {
    if (!d.date || d.date.length < 10) continue
    byDate.set(d.date.slice(0, 10), d)
    monthKeys.add(d.date.slice(0, 7))
  }

  const sortedMonths = Array.from(monthKeys).toSorted()
  const activeMonths = sortedMonths.slice(-maxMonths)

  return activeMonths.map((ym) => {
    const [yearStr, monthStr] = ym.split('-')
    const year = Number(yearStr)
    const monthIdx = Number(monthStr) - 1
    const first = new Date(year, monthIdx, 1)
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate()
    const jsWeekday = getDay(first) // 0=Sun..6=Sat
    const mondayOffset = (jsWeekday + 6) % 7

    const cells: CalendarCell[] = []
    for (let i = 0; i < mondayOffset; i++) {
      cells.push({
        date: `${ym}-blank-${i}`,
        dayNum: 0,
        isBlank: true,
        visited: false,
        gifted: false,
        guarded: false,
        danmakuCount: 0,
        giftPrice: 0,
      })
    }

    let visitedCount = 0
    let giftedCount = 0
    let guardedCount = 0

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${yearStr}-${monthStr}-${String(day).padStart(2, '0')}`
      const rec = byDate.get(dateStr)
      const visited = Boolean(rec?.visited)
      const gifted = Boolean(rec?.gifted)
      const guarded = Boolean(rec?.guarded)
      if (visited) visitedCount++
      if (gifted) giftedCount++
      if (guarded) guardedCount++
      cells.push({
        date: dateStr,
        dayNum: day,
        isBlank: false,
        visited,
        gifted,
        guarded,
        danmakuCount: rec?.danmakuCount ?? 0,
        giftPrice: rec?.giftPrice ?? 0,
      })
    }

    return {
      key: ym,
      label: `${yearStr}.${monthStr}`,
      cells,
      visitedCount,
      giftedCount,
      guardedCount,
    }
  })
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读取本地文件失败'))
    reader.readAsDataURL(file)
  })
}

export async function resolveExportableImage(rawUrl: string | null | undefined): Promise<string> {
  if (!rawUrl) return ''
  const trimmed = rawUrl.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed
  try {
    return await loadProxiedBiliImage(trimmed)
  } catch {
    return ''
  }
}

export function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export async function waitForJournalExportReady(root: HTMLElement): Promise<void> {
  await ensureThankYouTemplateFonts(JOURNAL_FONT_FAMILIES)
  await waitForThankYouFonts()
  await waitForProxiedImagesIdle()

  const imgs = Array.from(root.querySelectorAll('img'))
  if (imgs.length > 0) {
    const waitOne = (img: HTMLImageElement) => {
      if (img.complete) return Promise.resolve()
      return new Promise<void>((resolve) => {
        const done = () => resolve()
        img.addEventListener('load', done, { once: true })
        img.addEventListener('error', done, { once: true })
      })
    }
    await Promise.race([
      Promise.all(imgs.map(waitOne)),
      new Promise<void>((resolve) => window.setTimeout(resolve, 4_000)),
    ])
  }

  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
}
