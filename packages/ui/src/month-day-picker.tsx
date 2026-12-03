import { X } from 'lucide-react'
import { useMemo } from 'react'

import { Button } from './primitives/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './primitives/select'
import { SimpleTooltip } from './simple-tooltip'

function getDaysInMonth(month: number | null | undefined): number {
  if (!month || month < 1 || month > 12) return 31
  if (month === 2) return 29
  if ([4, 6, 9, 11].includes(month)) return 30
  return 31
}

export function MonthDayPicker({
  month,
  day,
  disabled = false,
  onChange,
}: {
  month: number | null | undefined
  day: number | null | undefined
  disabled?: boolean
  onChange: (next: { month: number | null; day: number | null }) => void
}) {
  const maxDays = getDaysInMonth(month)
  const months = useMemo(() => Array.from({ length: 12 }, (_, idx) => idx + 1), [])
  const days = useMemo(() => Array.from({ length: maxDays }, (_, idx) => idx + 1), [maxDays])

  const monthValue = month && month >= 1 && month <= 12 ? String(month) : 'none'
  const dayValue = day && day >= 1 && day <= maxDays ? String(day) : 'none'

  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className="grid grid-cols-2 gap-2 flex-1 min-w-0">
        <Select
          value={monthValue}
          disabled={disabled}
          onValueChange={(val) => {
            if (!val || val === 'none') {
              onChange({ month: null, day: null })
              return
            }
            const nextMonth = Number(val)
            const nextDay = day ? Math.min(day, getDaysInMonth(nextMonth)) : 1
            onChange({ month: nextMonth, day: nextDay })
          }}
        >
          <SelectTrigger className="w-full min-w-0">
            <SelectValue placeholder="月份" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">未填写</SelectItem>
            {months.map((m) => (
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
          value={dayValue}
          disabled={disabled || !month}
          onValueChange={(val) => {
            if (!val || val === 'none') {
              onChange({ month: null, day: null })
              return
            }
            const nextDay = Number(val)
            const nextMonth = month && month >= 1 && month <= 12 ? month : 1
            onChange({ month: nextMonth, day: nextDay })
          }}
        >
          <SelectTrigger className="w-full min-w-0">
            <SelectValue placeholder="日期" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">未填写</SelectItem>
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

      {(month || day) && !disabled ? (
        <SimpleTooltip content="清空生日">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="清空生日"
            onClick={() => onChange({ month: null, day: null })}
          >
            <X className="size-3.5" />
          </Button>
        </SimpleTooltip>
      ) : null}
    </div>
  )
}
