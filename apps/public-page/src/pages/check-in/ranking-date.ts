export type CheckInPeriod = 'all' | 'today' | 'week' | 'month'

const chinaOffset = 8 * 60 * 60 * 1000

export function getCheckInRangeStart(period: CheckInPeriod, now = Date.now()): number {
  if (period === 'all') return 0
  // The check-in service resets its calendar days at midnight in China, not in the viewer's timezone.
  const local = new Date(now + chinaOffset)
  local.setUTCHours(0, 0, 0, 0)
  if (period === 'week') local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7))
  if (period === 'month') local.setUTCDate(1)
  return local.getTime() - chinaOffset
}

const exactTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'medium',
  hourCycle: 'h23',
})
const relativeTime = new Intl.RelativeTimeFormat('zh-CN', { numeric: 'auto' })

export function formatCheckInTime(timestamp: number, now = Date.now()) {
  const minutes = Math.round((timestamp - now) / 60_000)
  const hours = Math.round(minutes / 60)
  const days = Math.round(hours / 24)
  const label =
    Math.abs(minutes) < 60
      ? relativeTime.format(minutes, 'minute')
      : Math.abs(hours) < 24
        ? relativeTime.format(hours, 'hour')
        : relativeTime.format(days, 'day')
  return { label, exact: `${exactTime.format(timestamp)}（北京时间）` }
}
