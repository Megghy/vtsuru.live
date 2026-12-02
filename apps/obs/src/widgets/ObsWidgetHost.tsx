import { useRef } from 'react'

import { parseStrParam } from '../lib/obs-params'
import { ObsWidgetRenderer } from './renderers'
import { useObsStoreBridge } from './use-obs-store-bridge'

export interface ObsWidgetEmbedProps {
  widgetId: string
  userId?: string
  channel?: string
  scaleMode?: 'fit' | 'native'
  gamepadParams?: {
    type?: string
    bodyId?: string
    pressedColor?: string
    viewBox?: string
    stickSensitivity?: number
  }
}

export function ObsWidgetEmbed({
  widgetId,
  userId = '',
  channel = 'default',
  gamepadParams,
}: ObsWidgetEmbedProps) {
  const frameListenersRef = useRef<Set<(payload: Record<string, unknown>) => void>>(new Set())
  const subscribeFrame = (listener: (payload: Record<string, unknown>) => void) => {
    frameListenersRef.current.add(listener)
    return () => {
      frameListenersRef.current.delete(listener)
    }
  }

  const { state } = useObsStoreBridge(userId, widgetId, channel, (payload) => {
    for (const listener of frameListenersRef.current) {
      listener(payload)
    }
  })

  return (
    <div className="flex h-full w-full items-center justify-center p-2">
      <ObsWidgetRenderer
        widgetId={widgetId}
        config={state.config}
        runtime={state.runtime}
        subscribeFrame={subscribeFrame}
        gamepadParams={gamepadParams}
      />
    </div>
  )
}

export interface ObsWidgetHostProps {
  componentId?: string
  widgetId?: string
  params: URLSearchParams
}

export default function ObsWidgetHost({ componentId, widgetId, params }: ObsWidgetHostProps) {
  const resolvedWidgetId = componentId ?? widgetId ?? ''
  const userId =
    parseStrParam(params, 'uid') || parseStrParam(params, 'userId') || parseStrParam(params, 'id')
  const channel = parseStrParam(params, 'channel', 'default')
  const pressedColor = parseStrParam(params, 'pressedColor') || undefined
  const stickSensitivityRaw = params.get('stickSensitivity')
  const stickSensitivity = stickSensitivityRaw ? Number(stickSensitivityRaw) : undefined

  return (
    <ObsWidgetEmbed
      widgetId={resolvedWidgetId}
      userId={userId}
      channel={channel}
      gamepadParams={
        pressedColor || (stickSensitivity !== undefined && Number.isFinite(stickSensitivity))
          ? {
              pressedColor,
              stickSensitivity,
            }
          : undefined
      }
    />
  )
}
