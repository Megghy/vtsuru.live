import { cn } from './lib/utils'

export interface ColorPickerProps {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  className?: string
  ariaLabel?: string
}

export function ColorPicker({
  value,
  onChange,
  disabled = false,
  className,
  ariaLabel = '颜色选择',
}: ColorPickerProps) {
  const normalizedHex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#23ade5'

  return (
    <div
      className={cn(
        'flex h-control-sm items-center gap-1.5 rounded-md border border-input bg-control px-2',
        disabled && 'opacity-50 pointer-events-none',
        className,
      )}
    >
      <input
        type="color"
        aria-label={ariaLabel}
        value={normalizedHex}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="size-4 shrink-0 cursor-pointer rounded-sm border-0 bg-transparent p-0"
      />
      <input
        type="text"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="w-20 min-w-0 flex-1 bg-transparent font-mono text-xs text-foreground outline-none"
      />
    </div>
  )
}
