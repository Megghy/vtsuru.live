import { toast } from '@vtsuru/ui'
import { useEffect, useMemo, useState } from 'react'

import { createPngtuberMembership, type PngtuberRoom } from './pngtuber-room'

function report(error: unknown) {
  toast.error(error instanceof Error ? error.message : String(error))
}

export function usePngtuberRoom(userId: string, demo: boolean, config: Record<string, unknown>) {
  const [room, setRoom] = useState<PngtuberRoom>()
  const membership = useMemo(
    () =>
      createPngtuberMembership({
        userId: Number(userId),
        demo,
        onRoom: setRoom,
        onError: report,
      }),
    [userId, demo],
  )

  useEffect(
    () => () => {
      void membership.leave().catch(report)
    },
    [membership],
  )
  useEffect(() => {
    void membership.updateConfig(config).catch(report)
  }, [membership, config])

  return { room, ...membership }
}
