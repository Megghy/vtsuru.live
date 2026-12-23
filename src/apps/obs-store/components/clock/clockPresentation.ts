import type { ClockState, ClockTheme } from './types'

export const MILLISECOND_SUPPORTED_THEMES = new Set<ClockTheme>(['casio', 'tactical', 'minimal'])
export const TRANSPARENT_CLOCK_THEMES = new Set<ClockTheme>(['minimal', 'vintage'])

export function resolveClockBgCss(bgColor: string | undefined, bgOpacity: number, defaultColor: string): string {
  const alpha = Math.max(0, Math.min(100, Number.isFinite(bgOpacity) ? bgOpacity : 100)) / 100
  const raw = (bgColor || '').trim() || defaultColor

  const hex = raw.startsWith('#') ? raw.slice(1) : ''
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    const r = Number.parseInt(hex[0] + hex[0], 16)
    const g = Number.parseInt(hex[1] + hex[1], 16)
    const b = Number.parseInt(hex[2] + hex[2], 16)
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  if (/^[0-9a-f]{6}$/i.test(hex) || /^[0-9a-f]{8}$/i.test(hex)) {
    const r = Number.parseInt(hex.slice(0, 2), 16)
    const g = Number.parseInt(hex.slice(2, 4), 16)
    const b = Number.parseInt(hex.slice(4, 6), 16)
    const baseAlpha = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1
    return `rgba(${r}, ${g}, ${b}, ${Number((baseAlpha * alpha).toFixed(3))})`
  }

  const rgbMatch = raw.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i)
  if (rgbMatch) {
    const baseAlpha = rgbMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbMatch[4]))) : 1
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${Number((baseAlpha * alpha).toFixed(3))})`
  }

  return `color-mix(in srgb, ${raw} ${Math.round(alpha * 100)}%, transparent)`
}

export interface ClockPresentationData {
  hours: string
  minutes: string
  seconds: string
  milliseconds: string
  ampm: string
  dateStr: string
  dateShort: string
  dayOfWeekZh: string
  dayOfWeekEn: string
}

export interface CountdownPresentationData {
  remainMs: number
  isFinished: boolean
  displayTime: string
  ms: string
  percent: number
}

export interface StopwatchPresentationData {
  elapsed: number
  displayTime: string
  ms: string
}

const DAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const
const DAYS_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const

export function computeClockData(state: Pick<ClockState, 'is24Hour'>, nowMs: number): ClockPresentationData {
  const d = new Date(nowMs)
  const rawHours = d.getHours()
  const minutes = d.getMinutes().toString().padStart(2, '0')
  const seconds = d.getSeconds().toString().padStart(2, '0')
  const milliseconds = Math.floor(d.getMilliseconds() / 10)
    .toString()
    .padStart(2, '0')

  let hoursStr = ''
  let ampm = ''

  if (state.is24Hour) {
    hoursStr = rawHours.toString().padStart(2, '0')
  } else {
    ampm = rawHours >= 12 ? 'PM' : 'AM'
    const h12 = rawHours % 12 || 12
    hoursStr = h12.toString().padStart(2, '0')
  }

  const year = d.getFullYear()
  const month = (d.getMonth() + 1).toString().padStart(2, '0')
  const date = d.getDate().toString().padStart(2, '0')

  return {
    hours: hoursStr,
    minutes,
    seconds,
    milliseconds,
    ampm,
    dateStr: `${year}-${month}-${date}`,
    dateShort: `${month}/${date}`,
    dayOfWeekZh: DAYS_ZH[d.getDay()],
    dayOfWeekEn: DAYS_EN[d.getDay()],
  }
}

export function computeTimerElapsedMs(
  state: Pick<ClockState, 'timerElapsed' | 'timerRunning' | 'timerStartTime'>,
  nowMs: number,
): number {
  if (state.timerRunning && state.timerStartTime > 0) {
    return state.timerElapsed + Math.max(0, nowMs - state.timerStartTime)
  }
  return state.timerElapsed
}

function formatDurationParts(durationMs: number): { displayTime: string; ms: string } {
  const safeMs = Math.max(0, durationMs)
  const totalSec = Math.floor(safeMs / 1000)
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
    .toString()
    .padStart(2, '0')
  const seconds = (totalSec % 60).toString().padStart(2, '0')
  const ms = Math.floor((safeMs % 1000) / 10)
    .toString()
    .padStart(2, '0')
  const hoursStr = hours > 0 ? `${hours.toString().padStart(2, '0')}:` : ''
  return { displayTime: `${hoursStr}${minutes}:${seconds}`, ms }
}

export function computeCountdownData(
  state: Pick<ClockState, 'countdownDuration' | 'timerElapsed' | 'timerRunning' | 'timerStartTime'>,
  nowMs: number,
): CountdownPresentationData {
  const totalMs = state.countdownDuration * 1000
  const remainMs = Math.max(0, totalMs - computeTimerElapsedMs(state, nowMs))
  const isFinished = remainMs <= 0
  const { displayTime, ms } = formatDurationParts(remainMs)
  const percent = totalMs > 0 ? Math.min(100, Math.max(0, ((totalMs - remainMs) / totalMs) * 100)) : 100

  return {
    remainMs,
    isFinished,
    displayTime,
    ms,
    percent,
  }
}

export function computeStopwatchData(
  state: Pick<ClockState, 'timerElapsed' | 'timerRunning' | 'timerStartTime'>,
  nowMs: number,
): StopwatchPresentationData {
  const elapsed = computeTimerElapsedMs(state, nowMs)
  const { displayTime, ms } = formatDurationParts(elapsed)

  return {
    elapsed,
    displayTime,
    ms,
  }
}
