import { OverlaySurface } from '@vtsuru/ui/lite'
import { useEffect, useRef } from 'react'

import { readBool, readNum, readStr } from '../lib/obs-params'

export interface HighFreqWidgetProps {
  config: Record<string, unknown>
  runtime: Record<string, unknown>
  subscribeFrame?: (listener: (payload: Record<string, unknown>) => void) => () => void
  gamepadParams?: {
    type?: string
    bodyId?: string
    pressedColor?: string
    viewBox?: string
    stickSensitivity?: number
  }
}

/**
 * 60fps 零重渲染时钟挂件：rAF 直接写 DOM ref 文本与 SVG 指针旋转。
 */
export function ClockWidget({ config }: HighFreqWidgetProps) {
  const showSeconds = readBool(config, ['showSeconds', 'seconds'], true)
  const showDate = readBool(config, ['showDate', 'date'], true)
  const analog = readBool(config, ['analog'], false)
  const accent = readStr(config, ['accentColor', 'color'], '#38bdf8')
  const customBg = readStr(config, ['backgroundColor'], '')

  const timeRef = useRef<HTMLDivElement | null>(null)
  const msRef = useRef<HTMLSpanElement | null>(null)
  const dateRef = useRef<HTMLDivElement | null>(null)
  const hourHandRef = useRef<SVGLineElement | null>(null)
  const minHandRef = useRef<SVGLineElement | null>(null)
  const secHandRef = useRef<SVGLineElement | null>(null)

  useEffect(() => {
    let rafId = 0
    let lastSecond = -1
    const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

    const pad = (n: number) => String(n).padStart(2, '0')

    const tick = () => {
      const now = new Date()
      const h = now.getHours()
      const m = now.getMinutes()
      const s = now.getSeconds()
      const ms = now.getMilliseconds()

      if (s !== lastSecond) {
        lastSecond = s
        if (timeRef.current) {
          timeRef.current.textContent = showSeconds
            ? `${pad(h)}:${pad(m)}:${pad(s)}`
            : `${pad(h)}:${pad(m)}`
        }
        if (dateRef.current && showDate) {
          const wd = weekDays[now.getDay()] ?? ''
          dateRef.current.textContent = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${wd}`
        }
      }

      if (msRef.current) {
        msRef.current.textContent = `.${String(Math.floor(ms / 10)).padStart(2, '0')}`
      }

      if (analog) {
        const secAngle = (s + ms / 1000) * 6
        const minAngle = (m + s / 60) * 6
        const hourAngle = ((h % 12) + m / 60) * 30
        secHandRef.current?.setAttribute('transform', `rotate(${secAngle} 50 50)`)
        minHandRef.current?.setAttribute('transform', `rotate(${minAngle} 50 50)`)
        hourHandRef.current?.setAttribute('transform', `rotate(${hourAngle} 50 50)`)
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [analog, showDate, showSeconds])

  return (
    <OverlaySurface
      overlayStyle="classic"
      padding="none"
      className="inline-flex items-center gap-3.5 rounded-2xl px-4.5 py-3"
      style={customBg ? { background: customBg } : undefined}
    >
      {analog && (
        <svg
          width="58"
          height="58"
          viewBox="0 0 100 100"
          className="shrink-0"
        >
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="rgba(15, 23, 42, 0.65)"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="3"
          />
          <line
            ref={hourHandRef}
            x1="50"
            y1="50"
            x2="50"
            y2="26"
            stroke="#f8fafc"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <line
            ref={minHandRef}
            x1="50"
            y1="50"
            x2="50"
            y2="17"
            stroke="#cbd5e1"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            ref={secHandRef}
            x1="50"
            y1="54"
            x2="50"
            y2="14"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="50"
            cy="50"
            r="3.5"
            fill={accent}
          />
        </svg>
      )}
      <div>
        <div className="flex items-baseline tabular-nums">
          <div
            ref={timeRef}
            className="text-[32px] font-bold leading-none tracking-wider"
          >
            00:00:00
          </div>
          {showSeconds && (
            <span
              ref={msRef}
              className="ml-1 text-xs font-semibold"
              style={{ color: accent }}
            >
              .00
            </span>
          )}
        </div>
        {showDate && (
          <div
            ref={dateRef}
            className="mt-1 text-xs tracking-wide text-slate-300"
          />
        )}
      </div>
    </OverlaySurface>
  )
}

/**
 * 60fps 零重渲染按键显示挂件：使用预分配 DOM 槽位与 ref 直写实现零 React 提交。
 */
export function KeycastWidget({ config, subscribeFrame }: HighFreqWidgetProps) {
  const maxKeys = Math.max(2, Math.min(10, readNum(config, ['maxKeys'], 6)))
  const accent = readStr(config, ['accentColor', 'pressedColor'], '#38bdf8')
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const activeKeys = new Map<string, { el: HTMLSpanElement; releaseTimer?: number }>()

    const formatKey = (raw: string): string => {
      if (raw === ' ') return 'Space'
      if (raw === 'Control') return 'Ctrl'
      if (raw === 'Escape') return 'Esc'
      if (raw.length === 1) return raw.toUpperCase()
      return raw
    }

    const triggerKey = (rawKey: string, pressed: boolean) => {
      const label = formatKey(rawKey)
      if (!label) return

      const existing = activeKeys.get(label)
      if (pressed) {
        if (existing) {
          if (existing.releaseTimer) window.clearTimeout(existing.releaseTimer)
          existing.releaseTimer = undefined
          existing.el.style.transform = 'translate3d(0, 0, 0) scale(1.06)'
          existing.el.style.borderColor = accent
          existing.el.style.backgroundColor = 'rgba(56, 189, 248, 0.25)'
          return
        }

        if (activeKeys.size >= maxKeys) {
          const oldestKey = activeKeys.keys().next().value
          if (oldestKey !== undefined) {
            const oldest = activeKeys.get(oldestKey)
            if (oldest?.releaseTimer) window.clearTimeout(oldest.releaseTimer)
            oldest?.el.remove()
            activeKeys.delete(oldestKey)
          }
        }

        const el = document.createElement('span')
        el.textContent = label
        el.className =
          'inline-flex h-10 min-w-[42px] items-center justify-center rounded-[10px] border-[1.5px] bg-slate-900/90 px-3 text-sm font-bold text-slate-50 shadow-md transition-[transform,opacity,background-color] duration-150'
        el.style.borderColor = accent
        el.style.transform = 'translate3d(0, 0, 0) scale(1.04)'
        container.append(el)
        activeKeys.set(label, { el })
      } else if (existing) {
        existing.el.style.transform = 'translate3d(0, 0, 0) scale(0.96)'
        existing.el.style.backgroundColor = 'rgba(15, 23, 42, 0.72)'
        existing.el.style.borderColor = 'rgba(148, 163, 184, 0.35)'
        existing.releaseTimer = window.setTimeout(() => {
          existing.el.style.opacity = '0'
          window.setTimeout(() => {
            existing.el.remove()
            activeKeys.delete(label)
          }, 160)
        }, 900)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => triggerKey(e.key, true)
    const onKeyUp = (e: KeyboardEvent) => triggerKey(e.key, false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)

    const unsub = subscribeFrame?.((payload) => {
      const key = typeof payload.key === 'string' ? payload.key : ''
      if (!key) return
      triggerKey(key, payload.pressed !== false)
    })

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      unsub?.()
      for (const item of activeKeys.values()) {
        if (item.releaseTimer) window.clearTimeout(item.releaseTimer)
        item.el.remove()
      }
      activeKeys.clear()
    }
  }, [accent, maxKeys, subscribeFrame])

  return (
    <div className="flex min-h-14 flex-col gap-1.5 p-2">
      <div
        ref={containerRef}
        className="flex min-h-10.5 items-center gap-2"
      />
    </div>
  )
}

/**
 * 60fps 零重渲染手柄挂件：rAF 轮询 navigator.getGamepads() 或桥接帧，直写 SVG ref。
 */
export function GamepadWidget({ config, subscribeFrame, gamepadParams }: HighFreqWidgetProps) {
  const pressedColor =
    gamepadParams?.pressedColor ?? readStr(config, ['pressedColor', 'accentColor'], '#38bdf8')
  const sensitivity = gamepadParams?.stickSensitivity ?? readNum(config, ['stickSensitivity'], 1)
  const viewBox = gamepadParams?.viewBox || '0 0 320 190'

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
    const idleFill = 'rgba(148, 163, 184, 0.28)'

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

      const lx = Math.max(-1, Math.min(1, (axes[0] ?? 0) * sensitivity)) * 12
      const ly = Math.max(-1, Math.min(1, (axes[1] ?? 0) * sensitivity)) * 12
      const rx = Math.max(-1, Math.min(1, (axes[2] ?? 0) * sensitivity)) * 12
      const ry = Math.max(-1, Math.min(1, (axes[3] ?? 0) * sensitivity)) * 12

      if (leftStickRef.current) {
        leftStickRef.current.style.transform = `translate3d(${lx}px, ${ly}px, 0)`
      }
      if (rightStickRef.current) {
        rightStickRef.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`
      }

      const lt = buttons[6] ?? 0
      const rt = buttons[7] ?? 0
      if (ltRef.current) {
        ltRef.current.style.fill = lt > 0.15 ? pressedColor : idleFill
      }
      if (rtRef.current) {
        rtRef.current.style.fill = rt > 0.15 ? pressedColor : idleFill
      }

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
  }, [pressedColor, sensitivity, subscribeFrame])

  const bindBtn = (idx: number) => (el: SVGCircleElement | SVGRectElement | null) => {
    btnRefs.current[idx] = el
  }

  return (
    <svg
      viewBox={viewBox}
      className="block h-full max-h-[200px] w-full max-w-[340px]"
    >
      <rect
        x="46"
        y="12"
        width="54"
        height="14"
        rx="7"
        ref={ltRef}
        fill="rgba(148,163,184,0.28)"
      />
      <rect
        x="220"
        y="12"
        width="54"
        height="14"
        rx="7"
        ref={rtRef}
        fill="rgba(148,163,184,0.28)"
      />
      <rect
        x="48"
        y="30"
        width="50"
        height="10"
        rx="5"
        ref={bindBtn(4)}
        fill="rgba(148,163,184,0.28)"
      />
      <rect
        x="222"
        y="30"
        width="50"
        height="10"
        rx="5"
        ref={bindBtn(5)}
        fill="rgba(148,163,184,0.28)"
      />

      <path
        d="M66 44 H254 C282 44 298 68 294 106 L284 156 C280 174 264 182 248 176 L216 144 H104 L72 176 C56 182 40 174 36 156 L26 106 C22 68 38 44 66 44 Z"
        fill="rgba(15, 23, 42, 0.88)"
        stroke="rgba(148, 163, 184, 0.35)"
        strokeWidth="2.5"
      />

      <rect
        x="74"
        y="90"
        width="14"
        height="14"
        rx="3"
        ref={bindBtn(12)}
        fill="rgba(148,163,184,0.28)"
      />
      <rect
        x="74"
        y="118"
        width="14"
        height="14"
        rx="3"
        ref={bindBtn(13)}
        fill="rgba(148,163,184,0.28)"
      />
      <rect
        x="60"
        y="104"
        width="14"
        height="14"
        rx="3"
        ref={bindBtn(14)}
        fill="rgba(148,163,184,0.28)"
      />
      <rect
        x="88"
        y="104"
        width="14"
        height="14"
        rx="3"
        ref={bindBtn(15)}
        fill="rgba(148,163,184,0.28)"
      />

      <circle
        cx="118"
        cy="82"
        r="20"
        fill="rgba(30, 41, 59, 0.9)"
        stroke="rgba(148,163,184,0.3)"
        strokeWidth="2"
      />
      <circle
        ref={leftStickRef}
        cx="118"
        cy="82"
        r="12"
        fill="#cbd5e1"
      />

      <circle
        cx="202"
        cy="112"
        r="20"
        fill="rgba(30, 41, 59, 0.9)"
        stroke="rgba(148,163,184,0.3)"
        strokeWidth="2"
      />
      <circle
        ref={rightStickRef}
        cx="202"
        cy="112"
        r="12"
        fill="#cbd5e1"
      />

      <circle
        cx="242"
        cy="96"
        r="10"
        ref={bindBtn(0)}
        fill="rgba(148,163,184,0.28)"
      />
      <circle
        cx="262"
        cy="80"
        r="10"
        ref={bindBtn(1)}
        fill="rgba(148,163,184,0.28)"
      />
      <circle
        cx="222"
        cy="80"
        r="10"
        ref={bindBtn(2)}
        fill="rgba(148,163,184,0.28)"
      />
      <circle
        cx="242"
        cy="64"
        r="10"
        ref={bindBtn(3)}
        fill="rgba(148,163,184,0.28)"
      />
    </svg>
  )
}

/**
 * 60fps 零重渲染 PNGTuber 挂件：rAF 根据音量/说话状态驱动弹跳位移与口型层切换。
 */
export function PngTuberWidget({ config, runtime, subscribeFrame }: HighFreqWidgetProps) {
  const idleUrl = readStr(config, ['idleImage', 'idleUrl'])
  const talkUrl = readStr(config, ['talkImage', 'talkingUrl', 'openImage'])
  const name = readStr(config, ['name', 'label'], 'PNGTuber')
  const bounceHeight = readNum(config, ['bounceHeight'], 12)
  const threshold = readNum(config, ['threshold'], 0.08)
  const initialSpeaking = readBool(runtime, ['speaking', 'isTalking'], false)

  const avatarWrapRef = useRef<HTMLDivElement | null>(null)
  const idleImgRef = useRef<HTMLImageElement | null>(null)
  const talkImgRef = useRef<HTMLImageElement | null>(null)
  const ringRef = useRef<HTMLDivElement | null>(null)
  const levelRef = useRef(initialSpeaking ? 0.6 : 0)

  useEffect(() => {
    levelRef.current = initialSpeaking ? 0.6 : 0
  }, [initialSpeaking])

  useEffect(() => {
    const unsub = subscribeFrame?.((payload) => {
      if (typeof payload.level === 'number') {
        levelRef.current = Math.max(0, Math.min(1, payload.level))
      } else if (typeof payload.speaking === 'boolean') {
        levelRef.current = payload.speaking ? 0.65 : 0
      }
    })

    let rafId = 0
    let currentY = 0
    let phase = 0

    const tick = () => {
      const level = levelRef.current
      const talking = level > threshold
      phase += talking ? 0.28 : 0.04
      const targetY = talking ? -Math.abs(Math.sin(phase)) * bounceHeight * (0.6 + level * 0.6) : 0
      currentY += (targetY - currentY) * 0.25

      if (avatarWrapRef.current) {
        avatarWrapRef.current.style.transform = `translate3d(0, ${currentY.toFixed(2)}px, 0)`
      }
      if (idleImgRef.current && talkImgRef.current) {
        idleImgRef.current.style.opacity = talking ? '0' : '1'
        talkImgRef.current.style.opacity = talking ? '1' : '0'
      }
      if (ringRef.current) {
        ringRef.current.style.boxShadow = talking
          ? '0 0 0 3px rgba(52, 211, 153, 0.85), 0 10px 24px rgba(16, 185, 129, 0.35)'
          : '0 0 0 2px rgba(148, 163, 184, 0.3)'
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      unsub?.()
    }
  }, [bounceHeight, subscribeFrame, threshold])

  return (
    <div className="flex h-full w-full flex-col items-center justify-center p-3">
      <div
        ref={avatarWrapRef}
        className="relative size-42 will-change-transform"
      >
        {idleUrl ? (
          <>
            <img
              ref={idleImgRef}
              src={idleUrl}
              alt={name}
              className="absolute inset-0 size-full object-contain opacity-100 transition-opacity duration-75"
            />
            <img
              ref={talkImgRef}
              src={talkUrl || idleUrl}
              alt={name}
              className="absolute inset-0 size-full object-contain opacity-0 transition-opacity duration-75"
            />
          </>
        ) : (
          <div
            ref={ringRef}
            className="flex size-full items-center justify-center rounded-full bg-gradient-to-br from-slate-800/92 to-slate-950/95 text-[22px] font-bold tracking-wide text-slate-50"
          >
            {name.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  )
}
