import {
  CLASSIC_HOME_PREVIEW_MESSAGE,
  CLASSIC_HOME_PREVIEW_READY,
  type ClassicHomePreview,
} from '@vtsuru/scene-core/user-page'
import { useEffect, useState } from 'react'

export function useClassicHomePreview(enabled: boolean, userId: number) {
  const [preview, setPreview] = useState<ClassicHomePreview | null>(null)
  useEffect(() => {
    if (!enabled || window.parent === window) return
    const origin = window.location.origin
    const onMessage = (
      event: MessageEvent<{ type?: string; userId?: number; preview?: ClassicHomePreview } | null>,
    ) => {
      if (event.origin !== origin || event.source !== window.parent) return
      const message = event.data
      if (
        message?.type !== CLASSIC_HOME_PREVIEW_MESSAGE ||
        message.userId !== userId ||
        !message.preview
      )
        return
      setPreview(message.preview)
    }
    window.addEventListener('message', onMessage)
    window.parent.postMessage({ type: CLASSIC_HOME_PREVIEW_READY }, origin)
    return () => window.removeEventListener('message', onMessage)
  }, [enabled, userId])
  return enabled ? preview : null
}
