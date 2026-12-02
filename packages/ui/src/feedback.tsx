import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from './lib/utils'

export function Spin({ label, className }: { label?: string; className?: string }) {
  return (
    <div className={cn('inline-flex-center gap-2 text-xs text-muted-foreground', className)}>
      <Loader2 className="size-4 animate-spin text-brand" />
      {label && <span>{label}</span>}
    </div>
  )
}

export function Empty({
  icon,
  title = '暂无数据',
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex-col-center gap-2 px-4 py-8 text-center', className)}>
      {icon && <div className="text-muted-foreground">{icon}</div>}
      <div className="text-xs font-medium text-foreground">{title}</div>
      {description && (
        <div className="max-w-xs text-[11px] text-muted-foreground">{description}</div>
      )}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}
