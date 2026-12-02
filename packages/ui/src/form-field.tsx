import type { ReactNode } from 'react'

import { cn } from './lib/utils'

export interface FormFieldProps {
  label?: ReactNode
  extra?: ReactNode
  description?: ReactNode
  error?: ReactNode
  required?: boolean
  htmlFor?: string
  className?: string
  children: ReactNode
}

export function FormField({
  label,
  extra,
  description,
  error,
  required = false,
  htmlFor,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {(label || extra) && (
        <div className="flex-between gap-2">
          {label ? (
            <label
              htmlFor={htmlFor}
              className="text-xs font-medium text-foreground"
            >
              {label}
              {required && <span className="ml-0.5 text-destructive">*</span>}
            </label>
          ) : (
            <span />
          )}
          {extra && <span className="text-[11px] tabular-nums text-muted-foreground">{extra}</span>}
        </div>
      )}
      {children}
      {error ? (
        <p className="m-0 text-[11px] text-destructive">{error}</p>
      ) : description ? (
        <p className="m-0 text-[11px] text-muted-foreground">{description}</p>
      ) : null}
    </div>
  )
}

export type SettingRowVariant = 'card' | 'compact' | 'line' | 'none'

const settingRowVariants: Record<SettingRowVariant, string> = {
  card: 'panel-surface px-3.5 py-2.5',
  compact: 'rounded-[var(--radius,6px)] border border-border/70 bg-muted/25 px-3 py-2',
  line: 'border-b border-border/70 py-2.5 last:border-b-0',
  none: 'py-1',
}

export interface SettingRowProps {
  title: ReactNode
  description?: ReactNode
  variant?: SettingRowVariant
  className?: string
  children: ReactNode
}

export function SettingRow({
  title,
  description,
  variant = 'card',
  className,
  children,
}: SettingRowProps) {
  return (
    <div className={cn('flex-between gap-3', settingRowVariants[variant], className)}>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-xs font-medium text-foreground">{title}</div>
        {description && <div className="text-[11px] text-muted-foreground">{description}</div>}
      </div>
      <div className="shrink-0 flex items-center gap-2">{children}</div>
    </div>
  )
}
