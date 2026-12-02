import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes, ReactNode } from 'react'

import { cn } from './lib/utils'

const surfaceCardVariants = cva(
  'min-w-0 rounded-[var(--radius,6px)] border border-border bg-card text-card-foreground transition-[color,background-color,border-color,box-shadow] duration-150',
  {
    variants: {
      variant: {
        default: 'shadow-[var(--ui-shadow,var(--shadow-1))]',
        muted: 'bg-muted/50 border-border/70',
        glass: 'backdrop-blur-md bg-card/82 shadow-[var(--ui-shadow,var(--shadow-1))]',
        outline: 'bg-transparent',
        ghost: 'border-transparent bg-transparent shadow-none',
      },
      padding: {
        none: 'p-0',
        sm: 'p-2.5',
        md: 'p-3.5',
        lg: 'p-5',
      },
      interactive: {
        true: 'hover:border-input-hover hover:bg-surface-hover/35',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      padding: 'md',
      interactive: false,
    },
  },
)

export interface SurfaceCardProps
  extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof surfaceCardVariants> {}

export function SurfaceCard({
  className,
  variant,
  padding,
  interactive,
  ...props
}: SurfaceCardProps) {
  return (
    <div
      data-slot="surface-card"
      data-site-surface="card"
      className={cn(surfaceCardVariants({ variant, padding, interactive }), className)}
      {...props}
    />
  )
}

export interface StatMetricProps {
  label: string
  value: ReactNode
  icon?: ReactNode
  hint?: string
  className?: string
}

export function StatMetric({ label, value, icon, hint, className }: StatMetricProps) {
  return (
    <SurfaceCard
      padding="sm"
      className={cn('flex flex-col gap-1', className)}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="truncate">{label}</span>
        {icon ? <span className="shrink-0 opacity-75">{icon}</span> : null}
      </div>
      <div className="truncate text-base font-semibold tabular-nums leading-tight text-foreground">
        {value}
      </div>
      {hint ? <div className="truncate text-[11px] text-muted-foreground">{hint}</div> : null}
    </SurfaceCard>
  )
}

const overlaySurfaceVariants = cva('min-w-0 overflow-hidden transition-colors', {
  variants: {
    overlayStyle: {
      classic:
        'rounded-xl border border-white/15 bg-zinc-950/82 text-zinc-50 shadow-lg backdrop-blur-md',
      fresh:
        'rounded-2xl border border-sky-200/70 bg-white/88 text-slate-900 shadow-lg backdrop-blur-md',
      minimal: 'rounded-lg border border-white/12 bg-black/55 text-zinc-100 backdrop-blur-sm',
      glass:
        'rounded-2xl border border-white/25 bg-slate-900/45 text-white shadow-xl backdrop-blur-xl',
      transparent:
        'rounded-lg border border-transparent bg-transparent text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]',
      slate:
        'rounded-xl border border-slate-500/30 bg-slate-900/88 text-slate-50 shadow-lg backdrop-blur-md',
      champagne:
        'rounded-2xl border border-amber-300/35 bg-stone-950/85 text-amber-50 shadow-xl backdrop-blur-md',
    },
    padding: {
      none: 'p-0',
      sm: 'p-2.5',
      md: 'p-3.5',
    },
  },
  defaultVariants: {
    overlayStyle: 'classic',
    padding: 'md',
  },
})

export type OverlaySurfaceStyle = NonNullable<
  VariantProps<typeof overlaySurfaceVariants>['overlayStyle']
>

export interface OverlaySurfaceProps
  extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof overlaySurfaceVariants> {}

/**
 * OBS 浏览器源与透明叠加层统一视觉容器，收敛 classic/fresh/minimal/glass/transparent 等风格。
 */
export function OverlaySurface({
  className,
  overlayStyle,
  padding,
  ...props
}: OverlaySurfaceProps) {
  return (
    <div
      data-slot="overlay-surface"
      data-overlay-style={overlayStyle ?? 'classic'}
      className={cn(overlaySurfaceVariants({ overlayStyle, padding }), className)}
      {...props}
    />
  )
}
