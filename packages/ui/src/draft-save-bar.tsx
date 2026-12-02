import { RotateCcw, Save } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from './lib/utils'
import { Button } from './primitives/button'

export interface DraftSaveBarProps {
  isDirty: boolean
  isSaving?: boolean
  canEdit?: boolean
  onSave: () => void | Promise<unknown>
  onReset: () => void
  statusText?: ReactNode
  saveLabel?: string
  resetLabel?: string
  extra?: ReactNode
  className?: string
}

export function DraftSaveBar({
  isDirty,
  isSaving = false,
  canEdit = true,
  onSave,
  onReset,
  statusText,
  saveLabel = '保存修改',
  resetLabel = '撤销更改',
  extra,
  className,
}: DraftSaveBarProps) {
  if (!isDirty && !extra) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/95 px-4 py-2.5 shadow-md backdrop-blur-md',
        className,
      )}
    >
      <div className="flex items-center gap-2 min-w-0 text-xs text-muted-foreground">
        {isDirty ? (
          <>
            <span
              className="size-2 rounded-full bg-amber-500 shrink-0"
              aria-hidden="true"
            />
            <span className="text-foreground font-medium truncate">
              {statusText ?? '存在尚未保存的更改'}
            </span>
          </>
        ) : (
          <span className="truncate">{statusText ?? '所有更改已同步'}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {extra}
        {isDirty ? (
          <>
            <Button
              variant="outline"
              disabled={isSaving || !canEdit}
              onClick={onReset}
            >
              <RotateCcw className="size-3.5" />
              {resetLabel}
            </Button>
            <Button
              variant="brand"
              disabled={isSaving || !canEdit}
              onClick={() => void onSave()}
            >
              <Save className="size-3.5" />
              {isSaving ? '保存中...' : saveLabel}
            </Button>
          </>
        ) : null}
      </div>
    </div>
  )
}
