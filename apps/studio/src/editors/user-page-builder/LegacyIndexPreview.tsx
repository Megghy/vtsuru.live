import {
  CLASSIC_HOME_PREVIEW_MESSAGE,
  CLASSIC_HOME_PREVIEW_READY,
  type ClassicHomePreview,
} from '@vtsuru/scene-core/user-page'
import { useEffect, useRef } from 'react'

export function LegacyIndexPreview({
  name,
  userId,
  isDemo,
  preview,
  viewportClass,
}: {
  name: string
  userId: number
  isDemo: boolean
  preview: ClassicHomePreview
  viewportClass: string
}) {
  const iframe = useRef<HTMLIFrameElement>(null)
  const src = `/@${encodeURIComponent(isDemo ? 'demo' : name)}?builder=classic${isDemo ? '&preview=demo' : ''}`

  useEffect(() => {
    const target = iframe.current?.contentWindow
    if (!target) return
    const origin = window.location.origin
    const send = () =>
      target.postMessage({ type: CLASSIC_HOME_PREVIEW_MESSAGE, userId, preview }, origin)
    const onMessage = (event: MessageEvent<{ type?: string } | null>) => {
      if (
        event.origin === origin &&
        event.source === target &&
        event.data?.type === CLASSIC_HOME_PREVIEW_READY
      )
        send()
    }
    window.addEventListener('message', onMessage)
    send()
    return () => window.removeEventListener('message', onMessage)
  }, [preview, userId])

  return (
    <iframe
      ref={iframe}
      src={src}
      aria-label="经典主页预览"
      className={`size-full min-h-[540px] rounded-xl border border-border bg-background shadow-lg ${viewportClass}`}
      sandbox="allow-scripts allow-same-origin"
    />
  )
}
