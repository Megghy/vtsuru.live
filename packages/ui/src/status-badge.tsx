import type { ReactNode } from 'react'

import { cn } from './lib/utils'
import { Badge } from './primitives/badge'

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const TONE_DOT_CLASS: Record<StatusTone, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-destructive',
  info: 'bg-[var(--brand)]',
  neutral: 'bg-muted-foreground/60',
}

const TONE_BADGE_CLASS: Record<StatusTone, string> = {
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  danger: 'border-destructive/30 bg-destructive/10 text-destructive',
  info: 'border-[var(--brand)]/30 bg-[var(--brand)]/10 text-[var(--brand)]',
  neutral: 'border-border bg-muted text-muted-foreground',
}

export interface StatusBadgeProps {
  tone?: StatusTone
  pulse?: boolean
  children: ReactNode
  className?: string
}

export function StatusBadge({
  tone = 'neutral',
  pulse = false,
  children,
  className,
}: StatusBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn('gap-1.5 font-normal', TONE_BADGE_CLASS[tone], className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-full shrink-0',
          TONE_DOT_CLASS[tone],
          pulse && 'animate-pulse',
        )}
      />
      <span className="inline-flex items-center gap-1">{children}</span>
    </Badge>
  )
}
