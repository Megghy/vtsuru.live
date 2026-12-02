import { useEffect, useRef } from 'react'

import { readNum, readStr } from '../lib/obs-params'
import type { ObsWidgetRenderProps } from './widget-types'

interface GamepadSkinStyle {
  shellFill: string
  shellStroke: string
  gripFill: string
  detailFill: string
  touchpadFill?: string
  family: 'xbox' | 'ps5' | 'ps4' | 'switch'
}

const SKIN_STYLES: Record<string, GamepadSkinStyle> = {
  'xsx-black': {
    shellFill: '#181a1f',
    shellStroke: '#334155',
    gripFill: '#0f1115',
    detailFill: '#2b303a',
    family: 'xbox',
  },
  'xsx-white': {
    shellFill: '#f1f5f9',
    shellStroke: '#cbd5e1',
    gripFill: '#e2e8f0',
    detailFill: '#cbd5e1',
    family: 'xbox',
  },
  'xsx-blue': {
    shellFill: '#1d4ed8',
    shellStroke: '#60a5fa',
    gripFill: '#1e3a8a',
    detailFill: '#2563eb',
    family: 'xbox',
  },
  'xsx-red': {
    shellFill: '#b91c1c',
    shellStroke: '#f87171',
    gripFill: '#7f1d1d',
    detailFill: '#dc2626',
    family: 'xbox',
  },
  'xb1-black': {
    shellFill: '#111827',
    shellStroke: '#374151',
    gripFill: '#030712',
    detailFill: '#1f2937',
    family: 'xbox',
  },
  'xb1-white': {
    shellFill: '#f8fafc',
    shellStroke: '#94a3b8',
    gripFill: '#e2e8f0',
    detailFill: '#cbd5e1',
    family: 'xbox',
  },
  'xb1s-blue': {
    shellFill: '#2563eb',
    shellStroke: '#93c5fd',
    gripFill: '#1d4ed8',
    detailFill: '#3b82f6',
    family: 'xbox',
  },
  'xb1s-red': {
    shellFill: '#dc2626',
    shellStroke: '#fca5a5',
    gripFill: '#991b1b',
    detailFill: '#ef4444',
    family: 'xbox',
  },
  'ps5-white': {
    shellFill: '#f8fafc',
    shellStroke: '#94a3b8',
    gripFill: '#1e293b',
    detailFill: '#cbd5e1',
    touchpadFill: '#e2e8f0',
    family: 'ps5',
  },
  'ps5-black': {
    shellFill: '#111827',
    shellStroke: '#475569',
    gripFill: '#090d16',
    detailFill: '#1f2937',
    touchpadFill: '#1e293b',
    family: 'ps5',
  },
  'ps5-red': {
    shellFill: '#881337',
    shellStroke: '#fb7185',
    gripFill: '#18181b',
    detailFill: '#9f1239',
    touchpadFill: '#4c0519',
    family: 'ps5',
  },
  'ps5-purple': {
    shellFill: '#581c87',
    shellStroke: '#c084fc',
    gripFill: '#18181b',
    detailFill: '#6b21a8',
    touchpadFill: '#3b0764',
    family: 'ps5',
  },
  'ps5-pink': {
    shellFill: '#be185d',
    shellStroke: '#f472b6',
    gripFill: '#18181b',
    detailFill: '#db2777',
    touchpadFill: '#831843',
    family: 'ps5',
  },
  'ps4-black': {
    shellFill: '#18181b',
    shellStroke: '#3f3f46',
    gripFill: '#09090b',
    detailFill: '#27272a',
    touchpadFill: '#27272a',
    family: 'ps4',
  },
  'ps4-front': {
    shellFill: '#1e293b',
    shellStroke: '#475569',
    gripFill: '#0f172a',
    detailFill: '#334155',
    touchpadFill: '#334155',
    family: 'ps4',
  },
  'ps4-v2-black': {
    shellFill: '#18181b',
    shellStroke: '#52525b',
    gripFill: '#09090b',
    detailFill: '#27272a',
    touchpadFill: '#27272a',
    family: 'ps4',
  },
  'ps4-v2-white': {
    shellFill: '#f1f5f9',
    shellStroke: '#cbd5e1',
    gripFill: '#e2e8f0',
    detailFill: '#cbd5e1',
    touchpadFill: '#cbd5e1',
    family: 'ps4',
  },
  'ps4-v2-red': {
    shellFill: '#b91c1c',
    shellStroke: '#fca5a5',
    gripFill: '#7f1d1d',
    detailFill: '#991b1b',
    touchpadFill: '#450a0a',
    family: 'ps4',
  },
  'ps4-v2-blue': {
    shellFill: '#1d4ed8',
    shellStroke: '#93c5fd',
    gripFill: '#1e3a8a',
    detailFill: '#1e40af',
    touchpadFill: '#172554',
    family: 'ps4',
  },
  'ps4-v2-gold': {
    shellFill: '#ca8a04',
    shellStroke: '#fde047',
    gripFill: '#854d0e',
    detailFill: '#a16207',
    touchpadFill: '#713f12',
    family: 'ps4',
  },
  'switch-pro': {
    shellFill: '#1e293b',
    shellStroke: '#475569',
    gripFill: '#0f172a',
    detailFill: '#334155',
    family: 'switch',
  },
}

function resolveSkin(type: string, bodyId: string): GamepadSkinStyle {
  if (bodyId && SKIN_STYLES[bodyId]) return SKIN_STYLES[bodyId]!
  if (type === 'ps') return SKIN_STYLES['ps5-white']!
  if (type === 'nintendo') return SKIN_STYLES['switch-pro']!
  return SKIN_STYLES['xsx-black']!
}

export function GamepadWidget({ config, subscribeFrame, gamepadParams }: ObsWidgetRenderProps) {
  const gpType = (gamepadParams?.type || readStr(config, ['type'], 'xbox')).toLowerCase()
  const bodyId = gamepadParams?.bodyId || readStr(config, ['bodyId'], '')
  const pressedColor =
    gamepadParams?.pressedColor ?? readStr(config, ['pressedColor', 'accentColor'], '#38bdf8')
  const sensitivity = gamepadParams?.stickSensitivity ?? readNum(config, ['stickSensitivity'], 1)
  const deadzone = gamepadParams?.deadzone ?? readNum(config, ['deadzone'], 0.08)
  const viewBox = gamepadParams?.viewBox || readStr(config, ['viewBox'], '0 0 320 200')

  const skin = resolveSkin(gpType, bodyId)
  const isPs = skin.family === 'ps5' || skin.family === 'ps4'

  const leftStickRef = useRef<SVGCircleElement | null>(null)
  const rightStickRef = useRef<SVGCircleElement | null>(null)
  const ltRef = useRef<SVGRectElement | null>(null)
  const rtRef = useRef<SVGRectElement | null>(null)
  const btnRefs = useRef<Array<SVGCircleElement | SVGRectElement | null>>([])
  const remoteStateRef = useRef<{ axes: number[]; buttons: number[] } | null>(null)

  useEffect(() => {
    const unsub = subscribeFrame?.((payload) => {
      const axes = Array.isArray(payload.axes) ? payload.axes.map(Number) : []
      const buttons = Array.isArray(payload.buttons) ? payload.buttons.map(Number) : []
      remoteStateRef.current = { axes, buttons }
    })

    let rafId = 0
    const idleFill = 'rgba(148, 163, 184, 0.34)'

    const applyDeadzone = (v: number) => (Math.abs(v) < deadzone ? 0 : v)

    const tick = () => {
      const pads =
        typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []
      const activePad = Array.from(pads).find((p): p is Gamepad => Boolean(p && p.connected))

      const axes = activePad
        ? Array.from(activePad.axes)
        : (remoteStateRef.current?.axes ?? [0, 0, 0, 0])
      const buttons = activePad
        ? activePad.buttons.map((b) => (b.pressed ? 1 : b.value))
        : (remoteStateRef.current?.buttons ?? [])

      const lx = Math.max(-1, Math.min(1, applyDeadzone(axes[0] ?? 0) * sensitivity)) * 11
      const ly = Math.max(-1, Math.min(1, applyDeadzone(axes[1] ?? 0) * sensitivity)) * 11
      const rx = Math.max(-1, Math.min(1, applyDeadzone(axes[2] ?? 0) * sensitivity)) * 11
      const ry = Math.max(-1, Math.min(1, applyDeadzone(axes[3] ?? 0) * sensitivity)) * 11

      if (leftStickRef.current) {
        leftStickRef.current.style.transform = `translate3d(${lx}px, ${ly}px, 0)`
        leftStickRef.current.style.fill = (buttons[10] ?? 0) > 0.5 ? pressedColor : '#cbd5e1'
      }
      if (rightStickRef.current) {
        rightStickRef.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`
        rightStickRef.current.style.fill = (buttons[11] ?? 0) > 0.5 ? pressedColor : '#cbd5e1'
      }

      const lt = buttons[6] ?? 0
      const rt = buttons[7] ?? 0
      if (ltRef.current) ltRef.current.style.fill = lt > 0.12 ? pressedColor : idleFill
      if (rtRef.current) rtRef.current.style.fill = rt > 0.12 ? pressedColor : idleFill

      for (let i = 0; i < btnRefs.current.length; i += 1) {
        const el = btnRefs.current[i]
        if (!el) continue
        const pressed = (buttons[i] ?? 0) > 0.5
        el.style.fill = pressed ? pressedColor : idleFill
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      unsub?.()
    }
  }, [deadzone, pressedColor, sensitivity, subscribeFrame])

  const bindBtn = (idx: number) => (el: SVGCircleElement | SVGRectElement | null) => {
    btnRefs.current[idx] = el
  }

  const leftStickX = isPs ? 116 : 88
  const leftStickY = isPs ? 120 : 88
  const dpadX = isPs ? 78 : 114
  const dpadY = isPs ? 76 : 114

  return (
    <svg
      viewBox={viewBox}
      className="block h-full max-h-[240px] w-full max-w-[380px] drop-shadow-xl"
    >
      {/* LT / RT */}
      <rect
        x="48"
        y="12"
        width="54"
        height="14"
        rx="7"
        ref={ltRef}
        fill="rgba(148,163,184,0.34)"
      />
      <rect
        x="218"
        y="12"
        width="54"
        height="14"
        rx="7"
        ref={rtRef}
        fill="rgba(148,163,184,0.34)"
      />
      {/* LB / RB */}
      <rect
        x="50"
        y="30"
        width="50"
        height="10"
        rx="5"
        ref={bindBtn(4)}
        fill="rgba(148,163,184,0.34)"
      />
      <rect
        x="220"
        y="30"
        width="50"
        height="10"
        rx="5"
        ref={bindBtn(5)}
        fill="rgba(148,163,184,0.34)"
      />

      {/* Body shell */}
      <path
        d="M66 44 H254 C282 44 298 68 294 108 L284 162 C280 180 264 188 248 182 L214 148 H106 L72 182 C56 188 40 180 36 162 L26 108 C22 68 38 44 66 44 Z"
        fill={skin.shellFill}
        stroke={skin.shellStroke}
        strokeWidth="2.5"
      />

      {/* Side grips */}
      <path
        d="M36 112 L52 108 L64 176 C52 178 40 170 36 154 Z"
        fill={skin.gripFill}
        opacity="0.7"
      />
      <path
        d="M284 112 L268 108 L256 176 C268 178 280 170 284 154 Z"
        fill={skin.gripFill}
        opacity="0.7"
      />

      {/* PS Touchpad / Xbox-Switch Center */}
      {isPs ? (
        <rect
          x="124"
          y="50"
          width="72"
          height="38"
          rx="8"
          fill={skin.touchpadFill ?? skin.detailFill}
          stroke={skin.shellStroke}
          strokeWidth="1.5"
        />
      ) : (
        <circle
          cx="160"
          cy="72"
          r="10"
          ref={bindBtn(16)}
          fill="rgba(148,163,184,0.34)"
        />
      )}

      {/* Back / Start */}
      <rect
        x="130"
        y="94"
        width="16"
        height="8"
        rx="4"
        ref={bindBtn(8)}
        fill="rgba(148,163,184,0.34)"
      />
      <rect
        x="174"
        y="94"
        width="16"
        height="8"
        rx="4"
        ref={bindBtn(9)}
        fill="rgba(148,163,184,0.34)"
      />

      {/* D-Pad */}
      <rect
        x={dpadX - 6}
        y={dpadY - 18}
        width="12"
        height="12"
        rx="2.5"
        ref={bindBtn(12)}
        fill="rgba(148,163,184,0.34)"
      />
      <rect
        x={dpadX - 6}
        y={dpadY + 6}
        width="12"
        height="12"
        rx="2.5"
        ref={bindBtn(13)}
        fill="rgba(148,163,184,0.34)"
      />
      <rect
        x={dpadX - 18}
        y={dpadY - 6}
        width="12"
        height="12"
        rx="2.5"
        ref={bindBtn(14)}
        fill="rgba(148,163,184,0.34)"
      />
      <rect
        x={dpadX + 6}
        y={dpadY - 6}
        width="12"
        height="12"
        rx="2.5"
        ref={bindBtn(15)}
        fill="rgba(148,163,184,0.34)"
      />

      {/* Left Stick */}
      <circle
        cx={leftStickX}
        cy={leftStickY}
        r="19"
        fill={skin.detailFill}
        stroke={skin.shellStroke}
        strokeWidth="2"
      />
      <circle
        ref={leftStickRef}
        cx={leftStickX}
        cy={leftStickY}
        r="11.5"
        fill="#cbd5e1"
      />

      {/* Right Stick */}
      <circle
        cx="204"
        cy="120"
        r="19"
        fill={skin.detailFill}
        stroke={skin.shellStroke}
        strokeWidth="2"
      />
      <circle
        ref={rightStickRef}
        cx="204"
        cy="120"
        r="11.5"
        fill="#cbd5e1"
      />

      {/* Face Buttons (A/B/X/Y or Cross/Circle/Square/Triangle) */}
      <circle
        cx="242"
        cy="104"
        r="9.5"
        ref={bindBtn(0)}
        fill="rgba(148,163,184,0.34)"
      />
      <circle
        cx="262"
        cy="88"
        r="9.5"
        ref={bindBtn(1)}
        fill="rgba(148,163,184,0.34)"
      />
      <circle
        cx="222"
        cy="88"
        r="9.5"
        ref={bindBtn(2)}
        fill="rgba(148,163,184,0.34)"
      />
      <circle
        cx="242"
        cy="72"
        r="9.5"
        ref={bindBtn(3)}
        fill="rgba(148,163,184,0.34)"
      />
    </svg>
  )
}
