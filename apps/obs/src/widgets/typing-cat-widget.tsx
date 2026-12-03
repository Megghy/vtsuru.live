import { Badge } from '@vtsuru/ui/lite'
import { useEffect, useRef, useState } from 'react'

import { asRecord, readBool, readNum, readStr } from '../lib/obs-params'
import type {
  TypingCatCoatId,
  TypingCatController,
  TypingCatDeskThemeId,
} from './typing-cat-engine'
import type { ObsWidgetRenderProps } from './widget-types'

function mouseButtonName(button: number) {
  return ['left', 'middle', 'right'][button] ?? `btn${button}`
}

export function TypingCatWidget({ config, subscribeFrame, subscribeAction }: ObsWidgetRenderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<TypingCatController | null>(null)
  const [kpm, setKpm] = useState(0)

  const coat = readStr(config, ['coat'], 'tuxedo') as TypingCatCoatId
  const deskTheme = readStr(config, ['deskTheme'], 'classic') as TypingCatDeskThemeId
  const showKeyboard = readBool(config, ['showKeyboard'], true)
  const followKeys = readBool(config, ['followKeys'], true)
  const showKeyChips = readBool(config, ['showKeyChips'], true)
  const showMouse = readBool(config, ['showMouse'], true)
  const leftMouse = readBool(config, ['leftMouse'], false)
  const showSpeedBadge = readBool(config, ['showSpeedBadge'], false)
  const showOutline = readBool(config, ['showOutline'], true)
  const mirror = readBool(config, ['mirror'], false)
  const scale = Math.max(60, Math.min(140, readNum(config, ['scale'], 100)))
  const opacity = Math.max(35, Math.min(100, readNum(config, ['opacity'], 100)))
  const cameraYaw = readNum(config, ['cameraYaw'], 0)
  const sleepMinutes = readNum(config, ['sleepMinutes'], 5)
  const autoTyping = readStr(config, ['autoTyping'], 'off')
  const idleActivity = readStr(config, ['idleActivity'], 'normal')
  const loafOnIdle = readBool(config, ['loafOnIdle'], true)
  const allowPetting = readBool(config, ['allowPetting'], true)
  const turboTailTyping = readBool(config, ['turboTailTyping'], true)
  const accRaw = asRecord(config.accessories) ?? {}
  const colorsRaw = asRecord(config.colors) ?? {}
  const shapeRaw = asRecord(config.shape) ?? {}

  const currentOpts = {
    coat,
    deskTheme,
    showKeyboard,
    followKeys,
    showKeyChips,
    showMouse,
    leftMouse,
    showOutline,
    mirror,
    cameraYaw,
    sleepMinutes,
    autoTyping,
    idleActivity,
    loafOnIdle,
    allowPetting,
    turboTailTyping,
    turboSensitivity: readStr(config, ['turboSensitivity'], 'normal'),
    accessories: {
      headphones: readBool(accRaw, ['headphones'], false),
      collar: readBool(accRaw, ['collar'], false),
      glasses: readBool(accRaw, ['glasses'], false),
      crown: readBool(accRaw, ['crown'], false),
    },
    colors: colorsRaw,
    shape: shapeRaw,
  }

  const optsRef = useRef(currentOpts)
  useEffect(() => {
    optsRef.current = currentOpts
    engineRef.current?.setOptions(currentOpts)
  })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    let disposed = false
    let ctrl: TypingCatController | null = null

    const init = async () => {
      const { mountTypingCatScene } = await import('./typing-cat-engine')
      if (disposed) return
      ctrl = mountTypingCatScene(el, optsRef.current, setKpm)
      engineRef.current = ctrl
    }
    void init()

    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.repeat) ctrl?.keyDown(e.code || e.key)
    }
    const onKeyUp = (e: KeyboardEvent) => {
      ctrl?.keyUp(e.code || e.key)
    }
    const onMouseDown = (e: MouseEvent) => ctrl?.mouseDown(mouseButtonName(e.button))
    const onMouseUp = (e: MouseEvent) => ctrl?.mouseUp(mouseButtonName(e.button))
    const onMouseMove = (e: MouseEvent) => ctrl?.mouseMove(e.movementX, e.movementY)
    const onBlur = () => ctrl?.clearInput()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseUp)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('blur', onBlur)

    const unsubFrame = subscribeFrame?.((payload) => {
      const code = readStr(payload, ['code', 'key'])
      if (code) ctrl?.tapKey(code)
    })

    const unsubAction = subscribeAction?.((action) => {
      const type = readStr(action, ['type'])
      if (type === 'KEY_DOWN') {
        ctrl?.keyDown(readStr(action, ['code']))
      } else if (type === 'KEY_UP') {
        ctrl?.keyUp(readStr(action, ['code']))
      } else if (type === 'KEY_TAP') {
        ctrl?.tapKey(readStr(action, ['code']))
      } else if (type === 'MOUSE_DOWN') {
        ctrl?.mouseDown(readStr(action, ['button'], 'left'))
      } else if (type === 'MOUSE_UP') {
        ctrl?.mouseUp(readStr(action, ['button'], 'left'))
      } else if (type === 'MOUSE_MOVE') {
        ctrl?.mouseMove(readNum(action, ['dx'], 0), readNum(action, ['dy'], 0))
      } else if (type) {
        ctrl?.triggerAction(type)
      }
    })

    return () => {
      disposed = true
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('blur', onBlur)
      unsubFrame?.()
      unsubAction?.()
      ctrl?.destroy()
      engineRef.current = null
    }
  }, [subscribeAction, subscribeFrame])

  return (
    <div
      className="relative flex h-[280px] w-[360px] items-center justify-center"
      style={{
        opacity: opacity / 100,
        transform: `scale(${scale / 100})`,
      }}
    >
      <div
        ref={containerRef}
        className="relative size-full"
      />
      {showSpeedBadge && (
        <Badge
          variant="secondary"
          className="pointer-events-none absolute bottom-2 right-2 border-white/15 bg-slate-900/80 font-mono text-[11px] text-amber-200 tabular-nums"
        >
          {kpm} KPM
        </Badge>
      )}
    </div>
  )
}
