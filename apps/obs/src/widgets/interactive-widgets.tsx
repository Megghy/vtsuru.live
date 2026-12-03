import { isSafeHttpUrl } from '@vtsuru/shared'
import { Badge, cn } from '@vtsuru/ui/lite'
import { Bell, Sparkles, Target, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import { playWebAudioChime } from './web-audio-chime'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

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
