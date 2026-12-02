import { type ReactElement, type ReactNode, useState } from 'react'

import { Button } from './primitives/button'
import { Popover, PopoverContent, PopoverTrigger } from './primitives/popover'

export interface PopconfirmProps {
  title: ReactNode
  description?: ReactNode
  confirmText?: string
  cancelText?: string
  destructive?: boolean
  onConfirm: () => void | Promise<void>
  children: ReactElement
}

export function Popconfirm({
  title,
  description,
  confirmText = '确认',
  cancelText = '取消',
  destructive = false,
  onConfirm,
  children,
}: PopconfirmProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const handleConfirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
    >
      <PopoverTrigger render={children} />
      <PopoverContent className="w-60 space-y-2.5 p-3">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-foreground">{title}</div>
          {description && <div className="text-[11px] text-muted-foreground">{description}</div>}
        </div>
        <div className="flex items-center justify-end gap-1.5">
          <Button
            size="xs"
            variant="outline"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            {cancelText}
          </Button>
          <Button
            size="xs"
            variant={destructive ? 'destructive' : 'default'}
            disabled={busy}
            onClick={() => void handleConfirm()}
          >
            {confirmText}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
