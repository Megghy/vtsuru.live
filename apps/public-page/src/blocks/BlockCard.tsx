import { Badge, Button, SurfaceCard } from '@vtsuru/ui'
import { ExternalLink } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'

import { safeExternalHref } from './types'

export interface BlockCardProps {
  framed?: boolean
  backgrounded?: boolean
  borderTitle?: string
  borderTitleAlign?: 'left' | 'center' | 'right'
  header?: ReactNode
  headerExtra?: ReactNode
  footer?: ReactNode
  className?: string
  contentClassName?: string
  style?: CSSProperties
  children: ReactNode
}

export function BlockCard({
  framed = true,
  backgrounded = true,
  borderTitle,
  borderTitleAlign = 'left',
  header,
  headerExtra,
  footer,
  className,
  contentClassName,
  style,
  children,
}: BlockCardProps) {
  const isUnframed = framed === false
  const isUnbackgrounded = backgrounded === false
  const titleText = typeof borderTitle === 'string' ? borderTitle.trim() : ''
  const showBorderTitle = !isUnframed && titleText.length > 0

  const derivedScopeStyle: CSSProperties | undefined = isUnbackgrounded
    ? style
    : ({
        '--foreground': 'var(--card-foreground)',
        '--muted-foreground': 'color-mix(in srgb, var(--card-foreground) 75%, transparent)',
        '--muted': 'var(--secondary)',
        ...style,
      } as CSSProperties)

  const alignClass =
    borderTitleAlign === 'center'
      ? 'justify-center'
      : borderTitleAlign === 'right'
        ? 'justify-end pr-4'
        : 'justify-start pl-4'

  return (
    <div
      data-site-surface={isUnframed || isUnbackgrounded ? undefined : 'card'}
      className={[
        'relative flex h-full min-w-0 flex-col rounded-[var(--radius)] border border-border bg-card shadow-[var(--ui-shadow,none)] backdrop-blur-[var(--user-page-card-blur,12px)]',
        isUnbackgrounded
          ? 'bg-transparent text-foreground shadow-none backdrop-blur-none'
          : 'text-card-foreground',
        isUnframed ? 'border-0 shadow-none' : '',
        showBorderTitle ? 'overflow-visible' : 'overflow-hidden',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={derivedScopeStyle}
    >
      {showBorderTitle && (
        <div
          className={`pointer-events-none absolute top-0 right-0 left-0 z-10 flex -translate-y-1/2 ${alignClass}`}
        >
          <span className="rounded bg-card px-2 text-xs font-semibold tracking-wide text-foreground">
            {titleText}
          </span>
        </div>
      )}

      {(header || headerExtra) && (
        <div className="flex-between gap-2 border-b border-border p-[var(--vtsuru-page-spacing,16px)]">
          <div className="min-w-0 flex-1">{header}</div>
          {headerExtra && <div className="shrink-0">{headerExtra}</div>}
        </div>
      )}

      <div
        className={`min-w-0 flex-1 p-[var(--vtsuru-page-spacing,16px)] ${contentClassName ?? ''}`}
      >
        {children}
      </div>

      {footer && (
        <div className="border-t border-border p-[var(--vtsuru-page-spacing,16px)]">{footer}</div>
      )}
    </div>
  )
}

export interface ShowcaseItemCardProps {
  title: string
  subtitle?: string
  description?: string
  coverUrl?: string | null
  badge?: string
  meta?: string
  href?: string | null
  action?: ReactNode
  onClick?: () => void
}

export function ShowcaseItemCard({
  title,
  subtitle,
  description,
  coverUrl,
  badge,
  meta,
  href,
  action,
  onClick,
}: ShowcaseItemCardProps) {
  const safeHref = safeExternalHref(href)

  const inner = (
    <SurfaceCard
      padding="none"
      interactive={Boolean(safeHref || onClick)}
      className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-card/90"
    >
      {coverUrl && (
        <div className="aspect-video w-full overflow-hidden bg-muted">
          <img
            src={coverUrl}
            alt={title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-foreground">{title}</div>
            {subtitle && (
              <div className="truncate text-[11px] text-muted-foreground">{subtitle}</div>
            )}
          </div>
          {badge && (
            <Badge
              variant="secondary"
              className="shrink-0"
            >
              {badge}
            </Badge>
          )}
        </div>
        {description && (
          <p className="m-0 line-clamp-2 text-xs text-muted-foreground">{description}</p>
        )}
        {(meta || action || safeHref) && (
          <div className="mt-auto flex items-center justify-between gap-2 pt-1.5 text-[11px] text-muted-foreground">
            <span className="truncate tabular-nums">{meta ?? ''}</span>
            {action ?? (safeHref ? <ExternalLink className="size-3 shrink-0" /> : null)}
          </div>
        )}
      </div>
    </SurfaceCard>
  )

  if (safeHref) {
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        className="block h-full min-w-0 no-underline"
      >
        {inner}
      </a>
    )
  }

  if (onClick) {
    return (
      <Button
        variant="ghost"
        onClick={onClick}
        className="block h-full w-full min-w-0 p-0 text-left font-normal whitespace-normal hover:bg-transparent"
      >
        {inner}
      </Button>
    )
  }

  return inner
}
