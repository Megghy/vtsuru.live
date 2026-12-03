import { SurfaceCard, type SurfaceCardProps } from '@vtsuru/ui'
import type { ReactNode } from 'react'

export interface SectionCardProps extends Omit<SurfaceCardProps, 'title'> {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
}

export function SectionCard({ title, description, actions, children, ...rest }: SectionCardProps) {
  return (
    <SurfaceCard {...rest}>
      {(title || description || actions) && (
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            {title && (
              <h3 className="text-sm font-semibold leading-snug text-foreground">{title}</h3>
            )}
            {description && (
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      {children}
    </SurfaceCard>
  )
}
