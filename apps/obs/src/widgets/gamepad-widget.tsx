import { normalizeStoredGamepadViewBox, resolveGamepadBody } from '@vtsuru/scene-core/obs-scene'
import { useEffect, useRef, useState } from 'react'

import { readNum, readStr } from '../lib/obs-params'
import { bindGamepadSvg, type GamepadFrame } from './gamepad-svg'
import type { ObsWidgetRenderProps } from './widget-types'

const IDLE_FRAME: GamepadFrame = { axes: [], buttons: [] }
const SVG_NS = 'http://www.w3.org/2000/svg'

function readFrameValues(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  return value.map((entry) => {
    const parsed = Number(entry)
    return Number.isFinite(parsed) ? parsed : 0
  })
}

async function loadGamepadSvg(id: string, signal: AbortSignal): Promise<SVGSVGElement> {
  const response = await fetch(`${import.meta.env.BASE_URL}gamepad/${id}.svg`, { signal })
  if (!response.ok) throw new Error(`Gamepad SVG ${id}: ${response.status}`)
  const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || root.namespaceURI !== SVG_NS) {
    throw new Error(`Invalid gamepad SVG: ${id}`)
  }
  return document.importNode(root, true) as unknown as SVGSVGElement
}

export function GamepadWidget({ config, subscribeFrame, gamepadParams }: ObsWidgetRenderProps) {
  const type = (gamepadParams?.type || readStr(config, ['type'], 'xbox')).toLowerCase()
  const body = resolveGamepadBody(type, gamepadParams?.bodyId || readStr(config, ['bodyId']))
  const storedViewBox = normalizeStoredGamepadViewBox(body, readStr(config, ['viewBox']))
  const viewBox = gamepadParams?.viewBox || storedViewBox || body.defaultViewBox
  const color = gamepadParams?.pressedColor ?? readStr(config, ['pressedColor', 'accentColor'])
  const pressedColor = color === 'null' ? '' : color
  // Standalone URLs and scene layers carry SVG travel, while the widget settings use a multiplier.
  const sensitivity =
    gamepadParams?.stickSensitivity ?? readNum(config, ['stickSensitivity'], 1) * 15
  const deadzone = gamepadParams?.deadzone ?? readNum(config, ['deadzone'], 0.08)
  const containerRef = useRef<HTMLDivElement>(null)
  const remoteFrame = useRef<GamepadFrame>(IDLE_FRAME)
  const [failedBody, setFailedBody] = useState('')

  useEffect(
    () =>
      subscribeFrame?.((payload) => {
        remoteFrame.current = {
          axes: readFrameValues(payload.axes),
          buttons: readFrameValues(payload.buttons),
        }
      }),
    [subscribeFrame],
  )

  useEffect(() => {
    const container = containerRef.current!
    // VSCView skins share IDs and class names. Isolate their gradients and styles per instance.
    const shadow = container.shadowRoot ?? container.attachShadow({ mode: 'open' })
    const request = new AbortController()
    let animation = 0

    async function start() {
      const svg = await loadGamepadSvg(body.id, request.signal)
      if (request.signal.aborted) return
      svg.setAttribute('width', '100%')
      svg.setAttribute('height', '100%')
      svg.setAttribute('viewBox', viewBox)
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
      shadow.replaceChildren(svg)
      setFailedBody('')
      const render = bindGamepadSvg(svg, body.type, pressedColor, sensitivity, deadzone)
      function tick() {
        const pad = navigator.getGamepads?.().find((item) => item?.connected)
        render(
          pad
            ? {
                axes: pad.axes,
                buttons: pad.buttons.map((button) => button.value || Number(button.pressed)),
              }
            : remoteFrame.current,
        )
        animation = requestAnimationFrame(tick)
      }
      animation = requestAnimationFrame(tick)
    }

    void start().catch((error: unknown) => {
      if (request.signal.aborted) return
      console.error(error)
      setFailedBody(body.id)
    })
    return () => {
      request.abort()
      cancelAnimationFrame(animation)
      shadow.replaceChildren()
    }
  }, [body, deadzone, pressedColor, sensitivity, viewBox])

  return (
    <>
      <div
        ref={containerRef}
        className="pointer-events-none size-full"
        aria-label={body.name}
      />
      {failedBody === body.id && (
        <p
          role="alert"
          className="absolute text-destructive"
        >
          手柄皮肤加载失败
        </p>
      )}
    </>
  )
}
