import { cn, OverlaySurface } from '@vtsuru/ui/lite'
import { AlertTriangle, Bell, CheckCircle2, Info, XCircle } from 'lucide-react'

import { useObsNotification } from '../hooks/use-obs-notification'

export interface ObsNotificationOverlayProps {
  uid?: string | null
  enabled?: boolean
}

export function ObsNotificationOverlay({ uid, enabled = true }: ObsNotificationOverlayProps) {
  const notifications = useObsNotification(uid, enabled)
  if (notifications.length === 0) return null

  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-50 flex flex-col items-center gap-2">
      {notifications.map((item) => {
        const icon =
          item.type === 'success' ? (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
          ) : item.type === 'warning' ? (
            <AlertTriangle className="size-4 shrink-0 text-amber-400" />
          ) : item.type === 'error' ? (
            <XCircle className="size-4 shrink-0 text-rose-400" />
          ) : item.type === 'info' ? (
            <Info className="size-4 shrink-0 text-sky-400" />
          ) : (
            <Bell className="size-4 shrink-0 text-sky-400" />
          )

        return (
          <OverlaySurface
            key={item.id}
            overlayStyle="classic"
            padding="sm"
            className={cn(
              'flex w-full max-w-md items-start gap-2.5 px-3.5 py-2.5 animate-[obs-toast-in_180ms_ease-out]',
            )}
          >
            <span className="mt-0.5">{icon}</span>
            <div className="min-w-0 flex-1">
              {item.title ? (
                <div className="truncate text-xs font-semibold">{item.title}</div>
              ) : null}
              <div className="break-words text-xs text-zinc-200">{item.message}</div>
            </div>
          </OverlaySurface>
        )
      })}
    </div>
  )
}
