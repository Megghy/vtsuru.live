import { useCallback, useRef } from 'react'

import { parseBoolParam, parseNumParam, parseStrParam } from '../lib/obs-params'
import { ObsWidgetRenderer } from './renderers'
import { useObsStoreBridge } from './use-obs-store-bridge'

export interface ObsWidgetEmbedProps {
  widgetId: string
  userId?: string
  channel?: string
  scaleMode?: 'fit' | 'native'
  roomCode?: string
  debug?: boolean
  embedded?: boolean
  mock?: boolean
  gamepadParams?: {
    type?: string
    bodyId?: string
    pressedColor?: string
    viewBox?: string
    stickSensitivity?: number
    deadzone?: number
  }
}

export function ObsWidgetEmbed({
  widgetId,
  userId = '',
  channel = 'default',
  scaleMode = 'fit',
  roomCode,
  debug,
  embedded,
  mock,
  gamepadParams,
}: ObsWidgetEmbedProps) {
  const frameListenersRef = useRef<Set<(payload: Record<string, unknown>) => void>>(new Set())
  const actionListenersRef = useRef<Set<(action: Record<string, unknown>) => void>>(new Set())

  const subscribeFrame = useCallback((listener: (payload: Record<string, unknown>) => void) => {
    frameListenersRef.current.add(listener)
    return () => {
      frameListenersRef.current.delete(listener)
    }
  }, [])

  const subscribeAction = useCallback((listener: (action: Record<string, unknown>) => void) => {
    actionListenersRef.current.add(listener)
    return () => {
      actionListenersRef.current.delete(listener)
    }
  }, [])

  const { state, connected, hash } = useObsStoreBridge(
    userId,
    widgetId,
    channel,
    (payload) => {
      for (const listener of frameListenersRef.current) {
        listener(payload)
      }
    },
    (action) => {
      for (const listener of actionListenersRef.current) {
        listener(action)
      }
    },
    mock,
  )

  return (
    <div
      className={
        scaleMode === 'native'
          ? 'flex h-full w-full items-start justify-start overflow-auto p-2'
          : 'flex h-full w-full items-center justify-center overflow-hidden p-2'
      }
    >
      <ObsWidgetRenderer
        widgetId={widgetId}
        userId={userId}
        channel={channel}
        connected={connected}
        isReady={Boolean(hash) || Object.keys(state.raw).length > 0}
        roomCode={roomCode}
        debug={debug}
        embedded={embedded}
        mock={mock}
        config={state.config}
        runtime={state.runtime}
        subscribeFrame={subscribeFrame}
        subscribeAction={subscribeAction}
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
    parseStrParam(params, 'id') || parseStrParam(params, 'uid') || parseStrParam(params, 'userId')
  const channel = parseStrParam(params, 'channel', 'default')
  const roomCode = parseStrParam(params, 'room').toUpperCase() || undefined
  const debug = parseBoolParam(params, 'debug', false)
  const embedded = parseBoolParam(params, 'embedded', false)
  const scaleMode = params.get('scaleMode') === 'native' ? 'native' : 'fit'
  const mock = parseBoolParam(params, 'mock', false) || parseBoolParam(params, 'demo', false)

  const type = parseStrParam(params, 'type') || undefined
  const bodyId = parseStrParam(params, 'bodyId') || undefined
  const pressedColor = parseStrParam(params, 'pressedColor') || undefined
  const viewBox = parseStrParam(params, 'viewBox') || undefined
  const stickSensitivityRaw = params.get('stickSensitivity')
  const stickSensitivity =
    stickSensitivityRaw !== null && stickSensitivityRaw.trim() !== ''
      ? parseNumParam(params, 'stickSensitivity', 15, 1, 100)
      : undefined
  const deadzoneRaw = params.get('deadzone')
  const deadzone =
    deadzoneRaw !== null && deadzoneRaw.trim() !== ''
      ? parseNumParam(params, 'deadzone', 0.08, 0, 0.5)
      : undefined

  const hasGamepadParams = Boolean(
    type ||
    bodyId ||
    pressedColor ||
    viewBox ||
    stickSensitivity !== undefined ||
    deadzone !== undefined,
  )

  return (
    <ObsWidgetEmbed
      widgetId={resolvedWidgetId}
      userId={userId}
      channel={channel}
      roomCode={roomCode}
      debug={debug}
      embedded={embedded}
      scaleMode={scaleMode}
      mock={mock}
      gamepadParams={
        hasGamepadParams
          ? {
              type,
              bodyId,
              pressedColor,
              viewBox,
              stickSensitivity,
              deadzone,
            }
          : undefined
      }
    />
  )
}
