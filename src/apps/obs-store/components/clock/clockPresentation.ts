import type { ClockState } from './types'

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

function computeTimerElapsedMs(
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
