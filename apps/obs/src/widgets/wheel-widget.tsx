import { DEFAULT_WHEEL_SEGMENTS, readWheelSpin, wheelArcs } from '@vtsuru/shared'
import { Badge, cn, OverlaySurface } from '@vtsuru/ui/lite'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import { playWebAudioChime } from './web-audio-chime'
import { useWidgetGoogleFont, type ObsWidgetRenderProps } from './widget-types'

function useWheelSpin(
  snapshot: unknown,
  subscribeAction: ObsWidgetRenderProps['subscribeAction'],
  soundEnabled: boolean,
) {
  const face = useRef<SVGSVGElement>(null)
  const frame = useRef(0)
  const latest = useRef({ id: '', startedAt: 0 })
  const [winner, setWinner] = useState(() => {
    const spin = readWheelSpin(snapshot)
    return spin && Date.now() - spin.startedAt >= spin.durationMs ? spin.winnerLabel : ''
  })
  const chime = useEffectEvent(() => {
    if (soundEnabled) playWebAudioChime(50, 880)
  })

  const play = useEffectEvent((value: unknown) => {
    const element = face.current
    if (!element) return
    if (value === null) {
      cancelAnimationFrame(frame.current)
      element.style.transform = 'rotate(0deg)'
      frame.current = requestAnimationFrame(() => setWinner(''))
      return
    }
    const spin = readWheelSpin(value)
    if (!spin || spin.spinId === latest.current.id || spin.startedAt < latest.current.startedAt)
      return
    latest.current = { id: spin.spinId, startedAt: spin.startedAt }
    cancelAnimationFrame(frame.current)
    const elapsed = Date.now() - spin.startedAt
    if (elapsed >= spin.durationMs) {
      element.style.transform = `rotate(${spin.targetAngleDeg}deg)`
      frame.current = requestAnimationFrame(() => setWinner(spin.winnerLabel))
      return
    }

    const startAngle = spin.startAngleDeg ?? Math.max(0, spin.targetAngleDeg - 2160)
    const startTime = performance.now() - Math.max(0, elapsed)
    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / spin.durationMs)
      const eased = 1 - (1 - progress) ** 4
      const angle = startAngle + (spin.targetAngleDeg - startAngle) * eased
      element.style.transform = `rotate(${angle}deg)`
      if (progress < 1) {
        frame.current = requestAnimationFrame(step)
      } else {
        setWinner(spin.winnerLabel)
        chime()
      }
    }
    frame.current = requestAnimationFrame((now) => {
      setWinner('')
      step(now)
    })
  })

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      latest.current = { id: '', startedAt: 0 }
    },
    [],
  )
  useEffect(() => {
    play(snapshot)
  }, [snapshot])
  useEffect(
    () =>
      subscribeAction?.((action) => {
        if (action.type === 'SPIN') play(action.spin)
        if (action.type === 'RESET_ROTATION') play(null)
      }),
    [subscribeAction],
  )
  return { face, winner }
}

function polar(deg: number, radius: number) {
  const rad = ((deg - 90) * Math.PI) / 180
  return { x: 100 + Math.cos(rad) * radius, y: 100 + Math.sin(rad) * radius }
}

export function WheelWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const title = readStr(config, ['title'], '幸运转盘')
  const theme = readStr(config, ['theme'], 'classic')
  const pointerColor = readStr(config, ['pointerColor'], '#f43f5e')
  const proportional = readBool(config, ['proportionalAngles'], true)
  const sizePx = Math.max(220, Math.min(680, readNum(config, ['sizePx'], 340)))
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const configuredSegments = config.segments ?? config.items ?? config.options
  const rawSegs = readArray(config, ['segments', 'items', 'options'])
  const fallbackColors = ['#f43f5e', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#06b6d4']
  const segments = Array.isArray(configuredSegments)
    ? rawSegs.map((entry, idx) => {
        if (typeof entry === 'string') {
          return {
            id: String(idx),
            label: entry,
            color: fallbackColors[idx % fallbackColors.length]!,
            weight: 1,
          }
        }
        const rec = asRecord(entry)
        return {
          id: readStr(rec, ['id'], String(idx)),
          label: readStr(rec, ['label', 'name', 'text'], `选项 ${idx + 1}`),
          color: readStr(rec, ['color'], fallbackColors[idx % fallbackColors.length]!),
          weight: readNum(rec, ['weight'], 1),
        }
      })
    : DEFAULT_WHEEL_SEGMENTS

  const { face, winner } = useWheelSpin(
    runtime.lastSpin,
    subscribeAction,
    readBool(config, ['soundEnabled'], true),
  )
  const arcs = wheelArcs(segments, proportional)

  return (
    <div
      className="flex flex-col items-center gap-2.5 select-none"
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      {title && (
        <Badge
          variant="secondary"
          className="border-white/15 bg-slate-900/80 text-xs text-slate-100"
        >
          {title}
        </Badge>
      )}
      <div
        className="relative"
        style={{ width: sizePx, height: sizePx }}
      >
        <div
          className="absolute -top-2.5 left-1/2 z-20 h-0 w-0 -translate-x-1/2 border-x-[10px] border-t-[18px] border-x-transparent drop-shadow-md"
          style={{ borderTopColor: pointerColor }}
        />
        <svg
          ref={face}
          aria-label="转盘盘面"
          viewBox="0 0 200 200"
          className={cn(
            'size-full rounded-full shadow-2xl',
            theme === 'neon' && 'drop-shadow-[0_0_16px_rgba(56,189,248,0.45)]',
          )}
        >
          {arcs.map((arc) => {
            const large = arc.end - arc.start > 180 ? 1 : 0
            const p1 = polar(arc.start, 94)
            const p2 = polar(arc.end, 94)
            const d = `M 100 100 L ${p1.x} ${p1.y} A 94 94 0 ${large} 1 ${p2.x} ${p2.y} Z`
            return (
              <g key={arc.id}>
                {arcs.length === 1 ? (
                  <circle
                    cx="100"
                    cy="100"
                    r="94"
                    fill={arc.color}
                  />
                ) : (
                  <path
                    d={d}
                    fill={arc.color}
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="1.2"
                  />
                )}
                <text
                  x="100"
                  y="100"
                  fill="#ffffff"
                  fontSize="8.5"
                  fontWeight="700"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${arc.mid - 90} 100 100) translate(58 0)`}
                >
                  {arc.label.slice(0, 8)}
                </text>
              </g>
            )
          })}
          <circle
            cx="100"
            cy="100"
            r="14"
            fill="#0f172a"
            stroke="#f8fafc"
            strokeWidth="2.5"
          />
        </svg>
      </div>
      {winner && (
        <OverlaySurface
          overlayStyle="classic"
          padding="none"
          className="obs-anim-toast rounded-full border-amber-400/55 px-4 py-1 text-xs font-bold text-amber-200"
        >
          结果：{winner}
        </OverlaySurface>
      )}
    </div>
  )
}
