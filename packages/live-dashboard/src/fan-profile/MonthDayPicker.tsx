import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@vtsuru/ui'

const MONTHS = Array.from({ length: 12 }, (_, idx) => idx + 1)

function daysInMonth(month: number | null): number {
  if (!month) return 31
  if (month === 2) return 29
  if ([4, 6, 9, 11].includes(month)) return 30
  return 31
}

export function MonthDayPicker({
  month,
  day,
  onChange,
}: {
  month: number | null
  day: number | null
  onChange: (nextMonth: number | null, nextDay: number | null) => void
}) {
  const maxDay = daysInMonth(month)
  const days = Array.from({ length: maxDay }, (_, idx) => idx + 1)

  return (
    <div className="flex items-center gap-2">
      <Select
        value={month ? String(month) : '__none__'}
        onValueChange={(val) => {
          if (!val || val === '__none__') {
            onChange(null, null)
            return
          }
          const m = Number(val)
          const cappedDay = day ? Math.min(day, daysInMonth(m)) : 1
          onChange(m, cappedDay)
        }}
      >
        <SelectTrigger className="flex-1">
          <SelectValue placeholder="月份" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">未设置</SelectItem>
          {MONTHS.map((m) => (
            <SelectItem
              key={m}
              value={String(m)}
            >
              {m} 月
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={day ? String(day) : '__none__'}
        disabled={!month}
        onValueChange={(val) => {
          if (!val || val === '__none__') {
            onChange(month, null)
            return
          }
          onChange(month, Number(val))
        }}
      >
        <SelectTrigger className="flex-1">
          <SelectValue placeholder="日期" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">日期</SelectItem>
          {days.map((d) => (
            <SelectItem
              key={d}
              value={String(d)}
            >
              {d} 日
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/* ── 1. 粉丝自填名片设置弹窗 ─────────────────────────────────────────── */
