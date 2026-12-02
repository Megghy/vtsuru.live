import { Badge, Button, SimpleTooltip, SurfaceCard, cn } from '@vtsuru/ui'
import { ArrowDown, ArrowUp, GripVertical, X } from 'lucide-react'
import type { DragEvent, ReactNode } from 'react'

import type { PanelId } from './types'

export interface PanelFrameProps {
  panelId: PanelId
  title: string
  icon?: ReactNode
  badge?: ReactNode
  actions?: ReactNode
  canMoveUp?: boolean
  canMoveDown?: boolean
  onMoveUp?: () => void
  onMoveDown?: () => void
  onClose?: () => void
  onDragStart?: (panelId: PanelId, event: DragEvent<HTMLDivElement>) => void
  onDragOver?: (panelId: PanelId, event: DragEvent<HTMLDivElement>) => void
  onDrop?: (panelId: PanelId, event: DragEvent<HTMLDivElement>) => void
  isDragTarget?: boolean
  className?: string
  bodyClassName?: string
  children: ReactNode
}

export function PanelFrame({
  panelId,
  title,
  icon,
  badge,
  actions,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  onClose,
  onDragStart,
  onDragOver,
  onDrop,
  isDragTarget = false,
  className,
  bodyClassName,
  children,
}: PanelFrameProps) {
  return (
    <SurfaceCard
      padding="none"
      draggable={Boolean(onDragStart)}
      onDragStart={(event) => onDragStart?.(panelId, event)}
      onDragOver={(event) => {
        if (!onDragOver) return
        event.preventDefault()
        onDragOver(panelId, event)
      }}
      onDrop={(event) => {
        if (!onDrop) return
        event.preventDefault()
        onDrop(panelId, event)
      }}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden transition-colors',
        isDragTarget && 'border-primary ring-2 ring-primary/20',
        className,
      )}
    >
      <div className="flex-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {onDragStart && (
            <SimpleTooltip content="拖动调整面板顺序">
              <span className="inline-flex shrink-0 cursor-grab items-center text-muted-foreground active:cursor-grabbing">
                <GripVertical className="size-3.5" />
              </span>
            </SimpleTooltip>
          )}
          {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
          <span className="truncate text-xs font-semibold text-foreground">{title}</span>
          {badge !== undefined && badge !== null && (
            <Badge
              variant="secondary"
              className="tabular-nums"
            >
              {badge}
            </Badge>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {actions}
          {onMoveUp && (
            <SimpleTooltip content="前移面板">
              <Button
                variant="ghost"
                size="icon-xs"
                disabled={!canMoveUp}
                onClick={onMoveUp}
                aria-label="前移面板"
              >
                <ArrowUp />
              </Button>
            </SimpleTooltip>
          )}
          {onMoveDown && (
            <SimpleTooltip content="后移面板">
              <Button
                variant="ghost"
                size="icon-xs"
                disabled={!canMoveDown}
                onClick={onMoveDown}
                aria-label="后移面板"
              >
                <ArrowDown />
              </Button>
            </SimpleTooltip>
          )}
          {onClose && (
            <SimpleTooltip content="隐藏此面板">
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={onClose}
                aria-label="隐藏此面板"
              >
                <X />
              </Button>
            </SimpleTooltip>
          )}
        </div>
      </div>

      <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', bodyClassName)}>{children}</div>
    </SurfaceCard>
  )
}
