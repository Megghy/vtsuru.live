import { useEffect, useState } from 'react'

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './primitives/alert-dialog'
import { Button } from './primitives/button'

export interface ConfirmOptions {
  title: string
  description?: string
  confirmText?: string
  cancelText?: string
  destructive?: boolean
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (accepted: boolean) => void
}

type ConfirmListener = (pending: PendingConfirm | null) => void

let currentListener: ConfirmListener | null = null

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (!currentListener) {
      resolve(false)
      return
    }
    currentListener({ ...options, resolve })
  })
}

export function ConfirmHost() {
  const [pending, setPending] = useState<PendingConfirm | null>(null)

  useEffect(() => {
    currentListener = setPending
    return () => {
      if (currentListener === setPending) {
        currentListener = null
      }
    }
  }, [])

  const finish = (accepted: boolean) => {
    if (!pending) return
    const { resolve } = pending
    setPending(null)
    resolve(accepted)
  }

  return (
    <AlertDialog
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open) finish(false)
      }}
    >
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{pending?.title}</AlertDialogTitle>
          {pending?.description && (
            <AlertDialogDescription>{pending.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button
            variant="outline"
            onClick={() => finish(false)}
          >
            {pending?.cancelText ?? '取消'}
          </Button>
          <Button
            variant={pending?.destructive ? 'destructive' : 'default'}
            onClick={() => finish(true)}
          >
            {pending?.confirmText ?? '确认'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
