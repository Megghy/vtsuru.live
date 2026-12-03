import { isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, cn, OverlaySurface } from '@vtsuru/ui/lite'
import { Bell, Gift, Mic, Music2, Package, Sparkles, Target, Timer, TrendingUp } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

function playWebAudioChime(volumePct = 45, freq = 660) {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.4, ctx.currentTime + 0.14)
    const vol = Math.max(0.02, Math.min(0.6, (volumePct / 100) * 0.35))
    gain.gain.setValueAtTime(vol, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.26)
    osc.onended = () => {
      void ctx.close().catch(() => {})
    }
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function GoalWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title', 'label'], '直播目标')
  const subtitle = readStr(config, ['subtitle'], '')
  const mode = readStr(config, ['mode'], 'combo').toLowerCase()
  const baseCurrent = readNum(runtime, ['current', 'value'], readNum(config, ['current'], 0))
  const target = Math.max(1, readNum(config, ['target', 'goal', 'max'], 100))
  const unit = readStr(config, ['unit'], '')
  const accent = readStr(config, ['accentColor', 'color'], '#f43f5e')
  const allowOverflow = readBool(config, ['allowOverflow'], true)
  const showPercent = readBool(config, ['showPercent'], true)
  const showMilestones = readBool(config, ['showMilestones'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const countdownEndAt = readNum(config, ['countdownEndAt'], 0)
  const pausedRemainingMs = readNum(config, ['pausedRemainingMs'], 3600_000)
  const countdownPaused = readBool(config, ['countdownPaused'], true)

  const [deltaProgress, setDeltaProgress] = useState(0)
  const [deltaSec, setDeltaSec] = useState(0)
  const [flashText, setFlashText] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 250)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let flashTimer = 0
    const unsub = subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'DELTA_PROGRESS') {
        setDeltaProgress((v) => v + readNum(action, ['amount'], 0))
        const lbl = readStr(action, ['label'])
        if (lbl) {
          setFlashText(lbl)
          window.clearTimeout(flashTimer)
          flashTimer = window.setTimeout(() => setFlashText(''), 2600)
        }
      } else if (t === 'DELTA_TIME') {
        setDeltaSec((v) => v + readNum(action, ['seconds'], 0))
        const lbl = readStr(action, ['label'])
        if (lbl) {
          setFlashText(lbl)
          window.clearTimeout(flashTimer)
          flashTimer = window.setTimeout(() => setFlashText(''), 2600)
        }
      } else if (t === 'RESET') {
        setDeltaProgress(0)
        setDeltaSec(0)
        setFlashText('')
      }
    })
    return () => {
      window.clearTimeout(flashTimer)
      unsub?.()
    }
  }, [subscribeAction])

  const current = Math.max(0, baseCurrent + deltaProgress)
  const rawPct = (current / target) * 100
  const pct = allowOverflow ? Math.max(0, rawPct) : Math.min(100, Math.max(0, rawPct))
  const barWidth = Math.min(100, Math.max(0, rawPct))

  const remainMs = Math.max(
    0,
    (countdownPaused
      ? pausedRemainingMs
      : countdownEndAt > 0
        ? countdownEndAt - nowMs
        : pausedRemainingMs) +
      deltaSec * 1000,
  )
  const totalSec = Math.floor(remainMs / 1000)
  const ch = Math.floor(totalSec / 3600)
  const cm = Math.floor((totalSec % 3600) / 60)
  const cs = totalSec % 60
  const timerStr = `${String(ch).padStart(2, '0')}:${String(cm).padStart(2, '0')}:${String(cs).padStart(2, '0')}`

  const milestones = readArray(config, ['milestones']).map((m, idx) => {
    const r = asRecord(m)
    return {
      id: readStr(r, ['id'], `ms-${idx}`),
      target: readNum(r, ['target'], 0),
      label: readStr(r, ['label'], `阶段 ${idx + 1}`),
    }
  })

  return (
    <div
      className={cn(
        'w-full max-w-[460px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Target
              className="size-4 shrink-0"
              style={{ color: accent }}
            />
            <span className="truncate">{title}</span>
          </div>
          {subtitle && <div className="mt-0.5 truncate text-[11px] text-slate-400">{subtitle}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {flashText && (
            <Badge className="obs-anim-toast bg-amber-400/20 text-amber-200">{flashText}</Badge>
          )}
          {showPercent && mode !== 'subathon' && (
            <Badge
              variant="secondary"
              className="border-white/15 bg-white/10 tabular-nums text-slate-100"
            >
              {Math.round(pct)}%
            </Badge>
          )}
        </div>
      </div>

      {mode !== 'subathon' && (
        <>
          <div className="mb-1.5 flex items-baseline justify-between text-xs tabular-nums">
            <span className="text-base font-extrabold">
              {current}
              {unit}
            </span>
            <span className="text-slate-400">
              目标 {target}
              {unit}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-400/20">
            <div
              className="h-full rounded-full transition-[width] duration-250 ease-out"
              style={{ width: `${barWidth}%`, backgroundColor: accent }}
            />
          </div>
        </>
      )}

      {(mode === 'subathon' || mode === 'combo') && (
        <div className="mt-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
            <Timer
              className="size-3.5"
              style={{ color: accent }}
            />
            {countdownPaused ? '耐久已暂停' : '耐久剩余时间'}
          </span>
          <span className="font-mono text-lg font-extrabold tabular-nums">{timerStr}</span>
        </div>
      )}

      {showMilestones && milestones.length > 0 && mode !== 'subathon' && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {milestones.map((ms) => {
            const reached = current >= ms.target
            return (
              <span
                key={ms.id}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10px]',
                  reached
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-white/5 text-slate-400',
                )}
              >
                {ms.target}
                {unit} · {ms.label}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

interface QueuedAlert {
  id: string
  kind: string
  title: string
  message: string
  accentColor: string
  avatar?: string
  mediaUrl?: string
}

function interpolateTemplate(tpl: string, payload: Record<string, unknown>): string {
  const vars: Record<string, string> = {
    '{user}': readStr(payload, ['user', 'uname'], '神秘观众'),
    '{item}': readStr(payload, ['item', 'giftName'], ''),
    '{count}': String(readNum(payload, ['count', 'num'], 1)),
    '{price}': String(readNum(payload, ['price'], 0)),
    '{extra}': readStr(payload, ['extra', 'message'], ''),
  }
  let out = tpl
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(k).join(v)
  }
  return out.replace(/\s+/g, ' ').trim()
}

export function AlertBoxWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const animation = readStr(config, ['animation'], 'pop')
  const durationMs = Math.max(1500, Math.min(15_000, readNum(config, ['durationMs'], 4500)))
  const playSound = readBool(config, ['playSound'], true)
  const soundVolume = readNum(config, ['soundVolume'], 45)
  const showAvatar = readBool(config, ['showAvatar'], true)
  const showProgressBar = readBool(config, ['showProgressBar'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [queue, setQueue] = useState<QueuedAlert[]>([])
  const activeAlert = queue[0] ?? null

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'CLEAR_QUEUE') {
        setQueue([])
        return
      }
      if (t === 'TRIGGER_ALERT') {
        const p = asRecord(action.payload)
        if (!p) return
        const kind = readStr(p, ['kind'], 'gift')
        const rules = asRecord(config.rules)
        const rule = asRecord(rules?.[kind])
        if (rule && rule.enabled === false) return

        const tpl = readStr(rule, ['template'], '{user} 触发了互动提醒')
        const alertItem: QueuedAlert = {
          id: readStr(p, ['id'], `al-${Date.now()}`),
          kind,
          title: readStr(rule, ['title'], '直播提醒'),
          message: interpolateTemplate(tpl, p),
          accentColor: readStr(rule, ['accentColor'], '#f59e0b'),
          avatar: readStr(p, ['avatar']) || undefined,
          mediaUrl: readStr(rule, ['mediaUrl']),
        }
        setQueue((prev) => [...prev, alertItem])
        if (playSound) playWebAudioChime(soundVolume, kind === 'sc' ? 780 : 620)
      }
    })
  }, [config.rules, playSound, soundVolume, subscribeAction])

  useEffect(() => {
    if (!activeAlert) return
    const timer = window.setTimeout(() => {
      setQueue((prev) => prev.slice(1))
    }, durationMs)
    return () => window.clearTimeout(timer)
  }, [activeAlert, durationMs])

  const fallbackTitle = readStr(runtime, ['title', 'uname'], '')
  const fallbackMsg = readStr(runtime, ['message', 'text'], '')

  if (!activeAlert && !fallbackTitle && !fallbackMsg) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-400/35 bg-slate-900/45 px-3 py-2 text-xs text-slate-300">
        <Bell className="size-3.5 text-sky-400" />
        <span>提醒盒待命</span>
      </div>
    )
  }

  const shown: QueuedAlert = activeAlert ?? {
    id: 'rt',
    kind: 'alert',
    title: fallbackTitle || '新事件提醒',
    message: fallbackMsg,
    accentColor: '#f59e0b',
  }

  const animClass =
    animation === 'slide'
      ? 'obs-anim-slide-up'
      : animation === 'scale'
        ? 'obs-anim-scale'
        : 'obs-anim-toast'

  return (
    <div
      key={shown.id}
      className={cn(
        'w-full max-w-[440px] overflow-hidden rounded-2xl border p-4 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
        animClass,
      )}
      style={{ borderColor: shown.accentColor, ...(fontCss ? { fontFamily: fontCss } : {}) }}
    >
      <div className="flex items-center gap-3">
        {shown.mediaUrl && isSafeHttpUrl(shown.mediaUrl) ? (
          <img
            src={shown.mediaUrl}
            alt=""
            className="size-14 shrink-0 rounded-lg object-contain"
          />
        ) : (
          showAvatar && (
            <div
              className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-slate-800"
              style={{ borderColor: shown.accentColor }}
            >
              {shown.avatar ? (
                <img
                  src={shown.avatar}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <Bell
                  className="size-5"
                  style={{ color: shown.accentColor }}
                />
              )}
            </div>
          )
        )}
        <div className="min-w-0 flex-1">
          <div
            className="text-xs font-bold uppercase tracking-wide"
            style={{ color: shown.accentColor }}
          >
            {shown.title}
          </div>
          <div className="mt-0.5 text-sm font-semibold leading-snug">{shown.message}</div>
        </div>
      </div>
      {showProgressBar && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left animate-[obs-fade-in_200ms_ease-out]"
            style={{ backgroundColor: shown.accentColor }}
          />
        </div>
      )}
    </div>
  )
}

export function WheelWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const title = readStr(config, ['title'], '幸运转盘')
  const theme = readStr(config, ['theme'], 'classic')
  const pointerColor = readStr(config, ['pointerColor'], '#f43f5e')
  const proportional = readBool(config, ['proportionalAngles'], true)
  const sizePx = Math.max(220, Math.min(680, readNum(config, ['sizePx'], 340)))
  const soundEnabled = readBool(config, ['soundEnabled'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const rawSegs = readArray(config, ['segments', 'items', 'options'])
  const fallbackColors = ['#f43f5e', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#06b6d4']
  const segments =
    rawSegs.length > 0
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
            weight: Math.max(0.1, readNum(rec, ['weight'], 1)),
          }
        })
      : [
          { id: '1', label: '再来一次', color: '#f43f5e', weight: 2 },
          { id: '2', label: '唱一首歌', color: '#3b82f6', weight: 3 },
          { id: '3', label: '猫耳 5 分钟', color: '#8b5cf6', weight: 2 },
          { id: '4', label: '水杯干杯', color: '#06b6d4', weight: 3 },
        ]

  const [spinState, setSpinState] = useState<{
    angle: number
    durationMs: number
    winner: string
  }>({
    angle: readNum(runtime, ['angle', 'rotation'], 0),
    durationMs: 0,
    winner: readStr(runtime, ['winner', 'result'], ''),
  })

  useEffect(() => {
    let winnerTimer = 0
    const unsub = subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'SPIN') {
        const spin = asRecord(action.spin) ?? action
        const targetDeg = readNum(spin, ['targetAngleDeg', 'angle'], 1800)
        const dur = Math.max(1000, readNum(spin, ['durationMs'], 4500))
        const winLabel = readStr(spin, ['winnerLabel', 'winner'], '')
        setSpinState({ angle: targetDeg, durationMs: dur, winner: '' })
        window.clearTimeout(winnerTimer)
        winnerTimer = window.setTimeout(() => {
          setSpinState((prev) => ({ ...prev, winner: winLabel }))
          if (soundEnabled) playWebAudioChime(50, 880)
        }, dur)
      } else if (t === 'RESET_ROTATION') {
        window.clearTimeout(winnerTimer)
        setSpinState({ angle: 0, durationMs: 300, winner: '' })
      }
    })
    return () => {
      window.clearTimeout(winnerTimer)
      unsub?.()
    }
  }, [soundEnabled, subscribeAction])

  const weights = segments.map((s) => (proportional ? s.weight : 1))
  const totalWeight = weights.reduce((a, b) => a + b, 0)

  const arcs = segments.reduce<
    Array<{
      id: string
      label: string
      color: string
      weight: number
      start: number
      end: number
      mid: number
    }>
  >((acc, seg, idx) => {
    const start = acc.length > 0 ? acc[acc.length - 1]!.end : 0
    const span = ((weights[idx] ?? 1) / totalWeight) * 360
    const end = idx === segments.length - 1 ? 360 : start + span
    acc.push({ ...seg, start, end, mid: (start + end) / 2 })
    return acc
  }, [])

  const polar = (deg: number, r: number) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return { x: 100 + Math.cos(rad) * r, y: 100 + Math.sin(rad) * r }
  }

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
          viewBox="0 0 200 200"
          className={cn(
            'size-full rounded-full shadow-2xl',
            theme === 'neon' && 'drop-shadow-[0_0_16px_rgba(56,189,248,0.45)]',
          )}
          style={{
            transform: `rotate(${spinState.angle}deg)`,
            transition:
              spinState.durationMs > 0
                ? `transform ${spinState.durationMs}ms cubic-bezier(0.15, 0.85, 0.25, 1)`
                : undefined,
          }}
        >
          {arcs.map((arc) => {
            const large = arc.end - arc.start > 180 ? 1 : 0
            const p1 = polar(arc.start, 94)
            const p2 = polar(arc.end, 94)
            const d = `M 100 100 L ${p1.x} ${p1.y} A 94 94 0 ${large} 1 ${p2.x} ${p2.y} Z`
            return (
              <g key={arc.id}>
                <path
                  d={d}
                  fill={arc.color}
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="1.2"
                />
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
      {spinState.winner && (
        <OverlaySurface
          overlayStyle="classic"
          padding="none"
          className="obs-anim-toast rounded-full border-amber-400/55 px-4 py-1 text-xs font-bold text-amber-200"
        >
          结果：{spinState.winner}
        </OverlaySurface>
      )}
    </div>
  )
}

export function EmoteHypeWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title'], '直播间氛围热度')
  const mode = readStr(config, ['mode'], 'combo').toLowerCase()
  const accent = readStr(config, ['accentColor'], '#f43f5e')
  const decayPerSec = Math.max(0, readNum(config, ['decayPerSec'], 3.5))
  const feverText = readStr(config, ['feverText'], 'FEVER 高能满槽')
  const maxParticles = Math.max(8, Math.min(120, readNum(config, ['maxParticles'], 64)))
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [hype, setHype] = useState(() => readNum(runtime, ['count', 'combo'], 0))
  const [particles, setParticles] = useState<
    Array<{ id: string; content: string; x: number; isImg: boolean }>
  >([])

  useEffect(() => {
    if (decayPerSec <= 0) return
    const timer = window.setInterval(() => {
      setHype((v) => Math.max(0, Number((v - decayPerSec * 0.5).toFixed(1))))
    }, 500)
    return () => window.clearInterval(timer)
  }, [decayPerSec])

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'RESET_HYPE') {
        setHype(0)
        setParticles([])
        return
      }
      if (t === 'HYPE_ADD' || t === 'TRIGGER_FEVER' || t === 'FOUNTAIN_BURST') {
        const delta = t === 'TRIGGER_FEVER' ? 100 : readNum(action, ['delta'], 10)
        setHype((v) => Math.min(100, v + delta))
        const rawParts = readArray(action, ['particles'])
        if (rawParts.length > 0) {
          const added = rawParts.map((p, i) => {
            const r = asRecord(p)
            const content = readStr(r, ['content'], 'HYPE')
            const kind = readStr(r, ['kind'], 'text')
            return {
              id: `p-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
              content,
              x: 10 + Math.random() * 80,
              isImg: kind === 'image',
            }
          })
          setParticles((prev) => [...prev, ...added].slice(-maxParticles))
        }
      }
    })
  }, [maxParticles, subscribeAction])

  const isFever = hype >= 95

  return (
    <div
      className={cn(
        'relative w-full max-w-[360px] overflow-hidden rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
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
          {isFever ? feverText : `${Math.round(hype)}%`}
        </Badge>
      </div>

      {mode !== 'fountain' && (
        <div className="h-3 overflow-hidden rounded-full bg-slate-400/20">
          <div
            className="h-full rounded-full transition-[width] duration-200 ease-out"
            style={{
              width: `${Math.min(100, Math.max(0, hype))}%`,
              backgroundColor: accent,
            }}
          />
        </div>
      )}

      {particles.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {particles.slice(-12).map((p) =>
            p.isImg ? (
              <img
                key={p.id}
                src={p.content}
                alt=""
                className="obs-anim-slide-up size-7 object-contain"
              />
            ) : (
              <span
                key={p.id}
                className="obs-anim-slide-up rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold"
              >
                {p.content}
              </span>
            ),
          )}
        </div>
      )}
    </div>
  )
}

export function MysteryBoxWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title'], '盲盒盈亏统计')
  const viewMode = readStr(config, ['viewMode'], 'full')
  const accent = readStr(config, ['accentColor'], '#f59e0b')
  const showRankings = readBool(config, ['showRankings'], true)
  const showGiftStats = readBool(config, ['showGiftStats'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const totalOpens = readNum(config, ['totalOpens'], readNum(runtime, ['totalOpens'], 0))
  const totalCost = readNum(config, ['totalCost'], readNum(runtime, ['totalCost'], 0))
  const totalValue = readNum(config, ['totalValue'], readNum(runtime, ['totalValue'], 0))
  const netProfit = totalValue - totalCost

  const [flashPull, setFlashPull] = useState<{
    uname: string
    giftName: string
    profit: number
  } | null>(null)

  useEffect(() => {
    let timer = 0
    const unsub = subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'RESET') {
        setFlashPull(null)
      } else if (t === 'PULL_FLASH') {
        const pull = asRecord(action.pull)
        if (!pull) return
        setFlashPull({
          uname: readStr(pull, ['uname'], '观众'),
          giftName: readStr(pull, ['giftName'], '盲盒礼物'),
          profit: readNum(pull, ['profit'], 0),
        })
        window.clearTimeout(timer)
        timer = window.setTimeout(() => setFlashPull(null), 3500)
      }
    })
    return () => {
      window.clearTimeout(timer)
      unsub?.()
    }
  }, [subscribeAction])

  const userStats = readArray(config, ['userStats'])
    .map((u, idx) => {
      const r = asRecord(u)
      return {
        key: readStr(r, ['key'], String(idx)),
        uname: readStr(r, ['uname'], `用户 ${idx + 1}`),
        netProfit: readNum(r, ['netProfit'], 0),
      }
    })
    .sort((a, b) => b.netProfit - a.netProfit)

  const giftStats = readArray(config, ['giftStats']).map((g, idx) => {
    const r = asRecord(g)
    return {
      name: readStr(r, ['name'], `礼物 ${idx + 1}`),
      count: readNum(r, ['count'], 0),
    }
  })

  return (
    <div
      className={cn(
        'w-full max-w-[400px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Package
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          <span>{title}</span>
        </div>
        <Badge
          variant="secondary"
          className="border-white/15 bg-white/10 tabular-nums text-slate-100"
        >
          {totalOpens} 盒 ·{' '}
          {netProfit >= 0 ? `+¥${netProfit.toFixed(1)}` : `-¥${Math.abs(netProfit).toFixed(1)}`}
        </Badge>
      </div>

      {flashPull && (
        <div className="obs-anim-toast mb-2 flex items-center justify-between rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-xs">
          <span className="truncate font-semibold">
            {flashPull.uname} 开出 {flashPull.giftName}
          </span>
          <span
            className={cn(
              'shrink-0 font-bold tabular-nums',
              flashPull.profit >= 0 ? 'text-emerald-300' : 'text-rose-300',
            )}
          >
            {flashPull.profit >= 0 ? `+¥${flashPull.profit}` : `-¥${Math.abs(flashPull.profit)}`}
          </span>
        </div>
      )}

      {viewMode === 'full' && showRankings && userStats.length > 0 && (
        <div className="mb-2 space-y-1">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <TrendingUp className="size-3" />
            <span>欧皇榜</span>
          </div>
          {userStats.slice(0, 3).map((u) => (
            <div
              key={u.key}
              className="flex justify-between rounded bg-white/6 px-2 py-1 text-xs"
            >
              <span className="truncate">{u.uname}</span>
              <span
                className={cn(
                  'tabular-nums font-semibold',
                  u.netProfit >= 0 ? 'text-emerald-300' : 'text-rose-300',
                )}
              >
                {u.netProfit >= 0 ? `+¥${u.netProfit}` : `-¥${Math.abs(u.netProfit)}`}
              </span>
            </div>
          ))}
        </div>
      )}

      {viewMode === 'full' && showGiftStats && giftStats.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {giftStats.slice(0, 6).map((g) => (
            <Badge
              key={g.name}
              variant="secondary"
              className="border-white/10 bg-white/8 text-[11px] text-slate-200"
            >
              <Gift className="mr-1 size-3 text-amber-300" />
              {g.name} ×{g.count}
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}

export function SongPickerWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title'], '随机歌单抽选')
  const mode = readStr(config, ['mode'], 'marquee')
  const accent = readStr(config, ['accentColor'], '#38bdf8')
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const initialLastDraw = asRecord(config.lastDraw)
  const initialSong = asRecord(initialLastDraw?.song)
  const [drawn, setDrawn] = useState<{ name: string; artist: string }>(() => ({
    name: readStr(initialSong, ['name'], readStr(runtime, ['picked', 'songName'], '')),
    artist: readArray(initialSong, ['author']).join(' / ') || readStr(runtime, ['artist'], ''),
  }))
  const [rolling, setRolling] = useState(false)

  useEffect(() => {
    let rollTimer = 0
    const unsub = subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'CLEAR_DRAW') {
        setDrawn({ name: '', artist: '' })
      } else if (t === 'DRAW_SONG') {
        const song = asRecord(action.song)
        if (!song) return
        setRolling(true)
        window.clearTimeout(rollTimer)
        rollTimer = window.setTimeout(() => {
          setRolling(false)
          setDrawn({
            name: readStr(song, ['name'], '未知曲目'),
            artist: readArray(song, ['author']).join(' / '),
          })
        }, 900)
      }
    })
    return () => {
      window.clearTimeout(rollTimer)
      unsub?.()
    }
  }, [subscribeAction])

  return (
    <div
      className={cn(
        'w-full max-w-[380px] rounded-2xl border p-3.5 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={fontCss ? { fontFamily: fontCss } : undefined}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Music2
            className="size-4 shrink-0"
            style={{ color: accent }}
          />
          <span>{title}</span>
        </div>
        <Badge
          variant="secondary"
          className="border-white/15 bg-white/10 text-[10px] text-slate-200"
        >
          {mode === 'gacha' ? '盲抽揭晓' : '滚动曲库'}
        </Badge>
      </div>
      {rolling ? (
        <div
          className="animate-pulse text-base font-bold"
          style={{ color: accent }}
        >
          正在抽取曲目…
        </div>
      ) : drawn.name ? (
        <div>
          <div className="text-base font-bold">{drawn.name}</div>
          {drawn.artist && <div className="mt-0.5 text-xs text-slate-400">{drawn.artist}</div>}
        </div>
      ) : (
        <div className="text-xs text-slate-400">等待抽取下一首演唱曲目</div>
      )}
    </div>
  )
}

export function VoiceAvatarsWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const layout = readStr(config, ['layout'], 'row')
  const shape = readStr(config, ['shape'], 'circle')
  const avatarSize = Math.max(40, Math.min(160, readNum(config, ['avatarSize'], 78)))
  const gap = Math.max(4, Math.min(64, readNum(config, ['gap'], 20)))
  const hideMuted = readBool(config, ['hideMuted'], false)
  const showName = readBool(config, ['showName'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const raw =
    readArray(config, ['members', 'users']).length > 0
      ? readArray(config, ['members', 'users'])
      : readArray(runtime, ['members', 'users'])

  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({})

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      if (t === 'RESET_ALL_SPEAKING') {
        setSpeakingMap({})
      } else if (t === 'SPEAKING_STATE') {
        const id = readStr(action, ['memberId'])
        if (id) {
          setSpeakingMap((prev) => ({ ...prev, [id]: readBool(action, ['speaking'], false) }))
        }
      }
    })
  }, [subscribeAction])

  const users = raw.map((u, i) => {
    const rec = asRecord(u)
    const id = readStr(rec, ['id'], String(i))
    return {
      id,
      name: readStr(rec, ['name', 'uname'], `语音成员 ${i + 1}`),
      avatar: readStr(rec, ['avatarUrl', 'avatar', 'uface']),
      accentColor: readStr(rec, ['accentColor'], '#34d399'),
      speaking: speakingMap[id] ?? readBool(rec, ['speaking', 'active'], false),
    }
  })

  const displayed = hideMuted ? users.filter((u) => u.speaking) : users

  if (displayed.length === 0) {
    return (
      <OverlaySurface
        overlayStyle="classic"
        padding="none"
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-slate-300"
      >
        <Mic className="size-3.5 text-emerald-400" />
        <span>语音频道等待发言</span>
      </OverlaySurface>
    )
  }

  const containerClass =
    layout === 'column'
      ? 'flex flex-col items-center'
      : layout === 'grid'
        ? 'grid grid-cols-2 place-items-center'
        : 'flex flex-wrap items-center'

  return (
    <div
      className={containerClass}
      style={{ gap, ...(fontCss ? { fontFamily: fontCss } : {}) }}
    >
      {displayed.map((u) => {
        const boxStyle: CSSProperties = {
          width: avatarSize,
          height: avatarSize,
          borderColor: u.speaking ? u.accentColor : 'rgba(148, 163, 184, 0.3)',
          boxShadow: u.speaking ? `0 0 0 3px ${u.accentColor}44` : undefined,
        }
        return (
          <div
            key={u.id}
            className={cn(
              'flex flex-col items-center gap-1.5 transition-transform duration-150 ease-out',
              u.speaking ? '-translate-y-1.5' : 'translate-y-0',
            )}
          >
            <div
              className={cn(
                'flex items-center justify-center overflow-hidden border-2 bg-slate-900/90 font-bold text-slate-50',
                shape === 'rounded' ? 'rounded-2xl' : 'rounded-full',
              )}
              style={boxStyle}
            >
              {u.avatar ? (
                <img
                  src={u.avatar}
                  alt={u.name}
                  className="size-full object-cover"
                />
              ) : (
                u.name.slice(0, 1).toUpperCase()
              )}
            </div>
            {showName && (
              <Badge
                variant="secondary"
                className="border-white/10 bg-slate-900/80 text-slate-50"
              >
                {u.name}
              </Badge>
            )}
          </div>
        )
      })}
    </div>
  )
}
