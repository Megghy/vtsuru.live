import { Input, ToggleGroup, ToggleGroupItem, cn } from '@vtsuru/ui'

export interface DatePresetOption {
  value: string
  label: string
}

export interface DateRangeBarProps {
  preset: string
  presets: DatePresetOption[]
  startDate: string
  endDate: string
  onPresetChange: (value: string) => void
  onDateRangeChange: (start: string, end: string) => void
  className?: string
  disabled?: boolean
}

/**
 * 统一日期预设与起止日期筛选条。
 */
export function DateRangeBar({
  preset,
  presets,
  startDate,
  endDate,
  onPresetChange,
  onDateRangeChange,
  className,
  disabled,
}: DateRangeBarProps) {
  return (
    <div className={cn('flex items-center flex-wrap gap-2', className)}>
      <ToggleGroup
        disabled={disabled}
        value={preset ? [preset] : []}
        onValueChange={(values) => {
          const next = values[0]
          if (next) onPresetChange(next)
        }}
      >
        {presets.map((item) => (
          <ToggleGroupItem
            key={item.value}
            value={item.value}
          >
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="flex items-center gap-1.5">
        <Input
          disabled={disabled}
          type="date"
          aria-label="开始日期"
          className="w-36"
          value={startDate}
          onChange={(e) => onDateRangeChange(e.target.value, endDate)}
        />
        <span className="text-xs text-muted-foreground">至</span>
        <Input
          disabled={disabled}
          type="date"
          aria-label="结束日期"
          className="w-36"
          value={endDate}
          onChange={(e) => onDateRangeChange(startDate, e.target.value)}
        />
      </div>
    </div>
  )
}
