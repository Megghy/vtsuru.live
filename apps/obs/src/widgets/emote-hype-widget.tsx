import { isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, cn } from '@vtsuru/ui/lite'
import { Sparkles } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

const FEVER_HOLD_MS = 2200
const FEVER_DURATION_MS = 4500

interface Heat {
  value: number
  at: number
  feverStartedAt: number
}

interface Particle {
  id: string
  content: string
  isImage: boolean
  color: string
  scale: number
  travel: number
  lift: number
  spin: number
}

function heatAt(heat: Heat, now: number, decayPerSec: number) {
  const decayStart = Math.max(heat.at, heat.feverStartedAt + FEVER_HOLD_MS)
  return Math.min(
    100,
    Math.max(0, heat.value - (Math.max(0, now - decayStart) * decayPerSec) / 1000),
  )
}

function readParticles(items: unknown[], accent: string): Particle[] {
  return items.flatMap((item) => {
    const raw = asRecord(item)
    const content = readStr(raw, ['content'])
    const isImage = readStr(raw, ['kind']) === 'image'
    if (!content || (isImage && !isSafeHttpUrl(content))) return []
    return [
      {
        id: crypto.randomUUID(),
        content,
        isImage,
        color: readStr(raw, ['color'], accent),
        scale: Math.max(0.5, Math.min(2, readNum(raw, ['scale'], 1))),
        travel: (Math.random() - 0.5) * 240,
        lift: 24 + Math.random() * 55,
        spin: (Math.random() - 0.5) * 80,
      },
    ]
  })
}

function sparks(count: number) {
  return Array.from({ length: count }, () => ({ content: '✦', color: '#fbbf24' }))
}

export function EmoteHypeWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title'], '直播间氛围热度')
  const mode = readStr(config, ['mode'], 'combo')
  const accent = readStr(config, ['accentColor'], '#f43f5e')
  const decayPerSec = Math.max(0, readNum(config, ['decayPerSec'], 3.5))
  const feverText = readStr(config, ['feverText'], 'FEVER 高能满槽')
  const maxParticles = Math.max(1, Math.min(200, readNum(config, ['maxParticles'], 64)))
  const particleScale = Math.max(0.5, Math.min(2, readNum(config, ['particleScale'], 1)))
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [now, setNow] = useState(() => Date.now())
  const [heat, setHeat] = useState<Heat>(() => ({
    value: readNum(runtime, ['count', 'combo'], 0),
    at: Date.now(),
    feverStartedAt: 0,
  }))
  const [particles, setParticles] = useState<Particle[]>([])
  const value = heatAt(heat, now, decayPerSec)
  const isFever = heat.feverStartedAt > 0 && now - heat.feverStartedAt < FEVER_DURATION_MS
  const running = (value > 0 && decayPerSec > 0) || isFever

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(timer)
  }, [running])

  useEffect(
    () =>
      subscribeAction?.((action) => {
        const type = readStr(action, ['type'])
        const at = Date.now()
        setNow(at)
        if (type === 'RESET_HYPE') {
          setHeat({ value: 0, at, feverStartedAt: 0 })
          setParticles([])
          return
        }
        if (type !== 'HYPE_ADD' && type !== 'TRIGGER_FEVER' && type !== 'FOUNTAIN_BURST') return
        if (type === 'TRIGGER_FEVER') setHeat({ value: 100, at, feverStartedAt: at })
        if (type === 'HYPE_ADD') {
          const delta = readNum(action, ['delta'], 0)
          setHeat((previous) => {
            const current = heatAt(previous, at, decayPerSec)
            const next = Math.min(100, Math.max(0, current + delta))
            const feverStartedAt = next === 100 && current < 100 ? at : previous.feverStartedAt
            return { value: next, at, feverStartedAt }
          })
        }
        if (mode !== 'meter') {
          const items = readArray(action, ['particles'])
          const extra =
            type === 'TRIGGER_FEVER' ? sparks(12) : readBool(action, ['isHot']) ? sparks(4) : []
          const added = readParticles([...items, ...extra].slice(0, maxParticles), accent)
          if (added.length) setParticles((previous) => [...previous, ...added].slice(-maxParticles))
        }
      }),
    [accent, decayPerSec, maxParticles, mode, subscribeAction],
  )

  return (
    <div
      className={cn(
        'relative w-full max-w-[360px]',
        mode !== 'fountain' && 'rounded-2xl border p-3.5 text-slate-50',
        mode !== 'fountain' && getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      {mode !== 'fountain' && (
        <>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Sparkles
                className="size-4 shrink-0"
                style={{ color: accent }}
              />
              <span>{title}</span>
            </div>
            <Badge
              variant="secondary"
              className="border-white/15 bg-white/10 tabular-nums text-slate-100"
            >
              {isFever ? feverText : `${Math.round(value)}%`}
            </Badge>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-slate-400/20">
            <div
              className="h-full origin-left rounded-full transition-transform duration-150"
              style={{ transform: `scaleX(${value / 100})`, backgroundColor: accent }}
            />
          </div>
        </>
      )}
      {mode !== 'meter' && (
        <div className={cn('relative', mode === 'fountain' ? 'h-36' : 'h-16')}>
          {particles.map((particle) => (
            <div
              key={particle.id}
              className="obs-hype-particle pointer-events-none absolute bottom-0 left-1/2 whitespace-nowrap font-semibold"
              style={
                {
                  '--particle-travel': `${particle.travel}px`,
                  '--particle-lift': `-${particle.lift}px`,
                  '--particle-spin': `${particle.spin}deg`,
                  '--particle-scale': particle.scale * particleScale,
                  color: particle.color,
                } as CSSProperties
              }
              onAnimationEnd={() =>
                setParticles((previous) => previous.filter(({ id }) => id !== particle.id))
              }
            >
              {particle.isImage ? (
                <img
                  src={particle.content}
                  alt=""
                  className="size-7 object-contain"
                />
              ) : (
                particle.content
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
