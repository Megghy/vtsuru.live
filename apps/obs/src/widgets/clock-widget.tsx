import { cn } from '@vtsuru/ui/lite'
import { Heart, Leaf } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { readBool, readNum, readStr } from '../lib/obs-params'
import { useWidgetGoogleFont, type ObsWidgetRenderProps } from './widget-types'

type ClockMode = 'clock' | 'countdown' | 'stopwatch'
export type ClockTheme =
  | 'casio'
  | 'flip'
  | 'swiss'
  | 'tactical'
  | 'pill'
  | 'minimal'
  | 'cute'
  | 'vintage'
  | 'fresh'
  | 'pixel'
  | 'dotmatrix'
  | 'calculator'
  | 'nixie'

const VALID_THEMES = new Set<ClockTheme>([
  'casio',
  'flip',
  'swiss',
  'tactical',
  'pill',
  'minimal',
  'cute',
  'vintage',
  'fresh',
  'pixel',
  'dotmatrix',
  'calculator',
  'nixie',
])

const WEEKDAYS_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const WEEKDAYS_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

interface TimerRuntime {
  running: boolean
  startTime: number
  elapsed: number
  targetTimestamp: number
  countdownDuration: number
}

function resolveTheme(raw: string): ClockTheme {
  const normalized = raw.trim().toLowerCase() as ClockTheme
  return VALID_THEMES.has(normalized) ? normalized : 'casio'
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0')
}

export function ClockWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const modeRaw = readStr(config, ['mode'], 'clock').toLowerCase()
  const mode: ClockMode = modeRaw === 'countdown' || modeRaw === 'stopwatch' ? modeRaw : 'clock'
  const theme = resolveTheme(readStr(config, ['theme'], 'casio'))
  const accentColor = readStr(config, ['accentColor', 'color'], '#38bdf8')
  const textColor = readStr(config, ['textColor'], '')
  const bgColor = readStr(config, ['bgColor', 'backgroundColor'], '')
  const bgOpacity = Math.max(0, Math.min(100, readNum(config, ['bgOpacity'], 90)))
  const title = readStr(config, ['title'], '')
  const subtitle = readStr(config, ['subtitle'], '')
  const is24Hour = readBool(config, ['is24Hour'], true)
  const showSeconds = readBool(config, ['showSeconds', 'seconds'], true)
  const showMilliseconds = readBool(config, ['showMilliseconds'], false)
  const showDate = readBool(config, ['showDate', 'date'], true)
  const showDayOfWeek = readBool(config, ['showDayOfWeek'], true)
  const showProgress = readBool(config, ['showProgress'], true)
  const timerEndText = readStr(config, ['timerEndText'], 'LIVE NOW')

  const fontFamily = readStr(config, ['fontFamily'], '')
  const fontCss = useWidgetGoogleFont(fontFamily || (theme === 'vintage' ? 'Great Vibes' : ''))

  const [timerOverride, setTimerOverride] = useState<Partial<TimerRuntime>>({})

  const timerRef = useRef<TimerRuntime>({
    running: readBool(runtime, ['timerRunning'], readBool(config, ['timerRunning'], false)),
    startTime: readNum(runtime, ['timerStartTime'], readNum(config, ['timerStartTime'], 0)),
    elapsed: readNum(runtime, ['timerElapsed'], readNum(config, ['timerElapsed'], 0)),
    targetTimestamp: readNum(runtime, ['targetTimestamp'], readNum(config, ['targetTimestamp'], 0)),
    countdownDuration: Math.max(
      1,
      readNum(config, ['countdownDuration'], readNum(runtime, ['countdownDuration'], 300)),
    ),
  })

  useEffect(() => {
    timerRef.current = {
      running:
        timerOverride.running ??
        readBool(runtime, ['timerRunning'], readBool(config, ['timerRunning'], false)),
      startTime:
        timerOverride.startTime ??
        readNum(runtime, ['timerStartTime'], readNum(config, ['timerStartTime'], 0)),
      elapsed:
        timerOverride.elapsed ??
        readNum(runtime, ['timerElapsed'], readNum(config, ['timerElapsed'], 0)),
      targetTimestamp:
        timerOverride.targetTimestamp ??
        readNum(runtime, ['targetTimestamp'], readNum(config, ['targetTimestamp'], 0)),
      countdownDuration:
        timerOverride.countdownDuration ?? Math.max(1, readNum(config, ['countdownDuration'], 300)),
    }
  }, [config, runtime, timerOverride])

  useEffect(() => {
    return subscribeAction?.((action) => {
      const t = readStr(action, ['type'])
      const now = Date.now()
      const cur = timerRef.current
      if (t === 'START_TIMER') {
        const ts = readNum(action, ['timestamp'], now)
        if (mode === 'countdown') {
          const remainMs = Math.max(0, cur.countdownDuration * 1000 - cur.elapsed)
          setTimerOverride({
            running: true,
            startTime: ts,
            targetTimestamp: ts + remainMs,
          })
        } else {
          setTimerOverride({ running: true, startTime: ts })
        }
      } else if (t === 'PAUSE_TIMER') {
        const elapsed =
          readNum(action, ['elapsed'], Number.NaN) ||
          (cur.running && cur.startTime > 0 ? cur.elapsed + (now - cur.startTime) : cur.elapsed)
        setTimerOverride({ running: false, elapsed: Math.max(0, elapsed), startTime: 0 })
      } else if (t === 'RESET_TIMER') {
        const dur = readNum(action, ['duration'], cur.countdownDuration)
        setTimerOverride({
          running: false,
          elapsed: 0,
          startTime: 0,
          targetTimestamp: 0,
          countdownDuration: Math.max(1, dur),
        })
      } else if (t === 'SET_COUNTDOWN') {
        const sec = Math.max(1, readNum(action, ['seconds'], 300))
        setTimerOverride({
          running: false,
          elapsed: 0,
          startTime: 0,
          targetTimestamp: 0,
          countdownDuration: sec,
        })
      } else if (t === 'QUICK_ADD_TIME') {
        const addSec = readNum(action, ['seconds'], 60)
        setTimerOverride({
          countdownDuration: Math.max(1, cur.countdownDuration + addSec),
          targetTimestamp: cur.targetTimestamp > 0 ? cur.targetTimestamp + addSec * 1000 : 0,
        })
      }
    })
  }, [mode, subscribeAction])

  const hhRef = useRef<HTMLSpanElement | null>(null)
  const mmRef = useRef<HTMLSpanElement | null>(null)
  const ssRef = useRef<HTMLSpanElement | null>(null)
  const msRef = useRef<HTMLSpanElement | null>(null)
  const ampmRef = useRef<HTMLSpanElement | null>(null)
  const dateRef = useRef<HTMLSpanElement | null>(null)
  const weekRef = useRef<HTMLSpanElement | null>(null)
  const progressRef = useRef<HTMLDivElement | null>(null)
  const statusRef = useRef<HTMLSpanElement | null>(null)
  const [endedLabel, setEndedLabel] = useState('')

  useEffect(() => {
    let rafId = 0
    let lastEndState = false

    const tick = () => {
      const nowMs = Date.now()
      const timer = timerRef.current
      let h = 0
      let m = 0
      let s = 0
      let ms = 0
      let ampm = ''
      let progressPct = 0
      let isEnded = false

      if (mode === 'clock') {
        const d = new Date(nowMs)
        const rawH = d.getHours()
        h = is24Hour ? rawH : rawH % 12 || 12
        ampm = is24Hour ? '' : rawH >= 12 ? 'PM' : 'AM'
        m = d.getMinutes()
        s = d.getSeconds()
        ms = d.getMilliseconds()
        progressPct = ((rawH * 3600 + m * 60 + s) / 86400) * 100

        if (dateRef.current && showDate) {
          dateRef.current.textContent = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
        }
        if (weekRef.current && showDayOfWeek) {
          weekRef.current.textContent =
            theme === 'casio' || theme === 'swiss' || theme === 'tactical' || theme === 'dotmatrix'
              ? (WEEKDAYS_EN[d.getDay()] ?? '')
              : (WEEKDAYS_CN[d.getDay()] ?? '')
        }
      } else if (mode === 'countdown') {
        const totalMs = Math.max(1000, timer.countdownDuration * 1000)
        let remainMs = totalMs - timer.elapsed
        if (timer.running) {
          remainMs =
            timer.targetTimestamp > 0
              ? timer.targetTimestamp - nowMs
              : totalMs - (timer.elapsed + Math.max(0, nowMs - timer.startTime))
        }
        if (remainMs <= 0) {
          remainMs = 0
          isEnded = true
        }
        const totalSec = Math.floor(remainMs / 1000)
        h = Math.floor(totalSec / 3600)
        m = Math.floor((totalSec % 3600) / 60)
        s = totalSec % 60
        ms = remainMs % 1000
        progressPct = Math.max(0, Math.min(100, ((totalMs - remainMs) / totalMs) * 100))
      } else {
        const elapsedMs =
          timer.running && timer.startTime > 0
            ? timer.elapsed + Math.max(0, nowMs - timer.startTime)
            : timer.elapsed
        const totalSec = Math.floor(elapsedMs / 1000)
        h = Math.floor(totalSec / 3600)
        m = Math.floor((totalSec % 3600) / 60)
        s = totalSec % 60
        ms = elapsedMs % 1000
        progressPct = ((s + ms / 1000) / 60) * 100
      }

      if (hhRef.current) hhRef.current.textContent = pad2(h)
      if (mmRef.current) mmRef.current.textContent = pad2(m)
      if (ssRef.current) ssRef.current.textContent = pad2(s)
      if (msRef.current) msRef.current.textContent = `.${pad2(Math.floor(ms / 10))}`
      if (ampmRef.current) ampmRef.current.textContent = ampm
      if (progressRef.current) progressRef.current.style.width = `${progressPct.toFixed(2)}%`
      if (statusRef.current) {
        statusRef.current.textContent = mode === 'clock' ? 'CLOCK' : timer.running ? 'RUN' : 'PAUSE'
      }

      if (isEnded !== lastEndState) {
        lastEndState = isEnded
        setEndedLabel(isEnded ? timerEndText : '')
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [is24Hour, mode, showDate, showDayOfWeek, theme, timerEndText])

  const customRootStyle: CSSProperties = {
    ...(fontCss ? { fontFamily: fontCss } : {}),
    ...(textColor ? { color: textColor } : {}),
    ...(bgColor ? { backgroundColor: bgColor } : {}),
    ...(bgOpacity < 100 ? { opacity: Math.max(0.1, bgOpacity / 100) } : {}),
  }

  const timeBlock = (digitClass: string, colonClass?: string) => (
    <div className={cn('inline-flex items-baseline tabular-nums', digitClass)}>
      <span ref={hhRef}>00</span>
      <span className={colonClass}>:</span>
      <span ref={mmRef}>00</span>
      {showSeconds && (
        <>
          <span className={colonClass}>:</span>
          <span ref={ssRef}>00</span>
        </>
      )}
      {showMilliseconds && (
        <span
          ref={msRef}
          className="ml-1 text-[0.45em] opacity-80"
        >
          .00
        </span>
      )}
      {!is24Hour && mode === 'clock' && (
        <span
          ref={ampmRef}
          className="ml-1.5 text-[0.35em] font-semibold opacity-75"
        />
      )}
    </div>
  )

  const headerLine = (title || subtitle) && (
    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] opacity-80">
      <span className="truncate font-semibold">{title}</span>
      {subtitle && <span className="truncate opacity-75">{subtitle}</span>}
    </div>
  )

  const footerMeta = (showDate || showDayOfWeek) && mode === 'clock' && (
    <div className="mt-1 flex items-center gap-2 text-xs opacity-75">
      {showDate && <span ref={dateRef} />}
      {showDayOfWeek && (
        <span
          ref={weekRef}
          className="font-semibold"
        />
      )}
    </div>
  )

  if (endedLabel && mode === 'countdown') {
    return (
      <div
        className="inline-flex items-center justify-center rounded-2xl border border-white/15 bg-slate-900/90 px-6 py-4 text-2xl font-extrabold tracking-widest text-slate-50 shadow-xl"
        style={{ ...customRootStyle, color: textColor || accentColor }}
      >
        {endedLabel}
      </div>
    )
  }

  switch (theme) {
    case 'casio':
      return (
        <div
          className="inline-flex flex-col rounded-2xl border-4 border-slate-700 bg-slate-900 p-2.5 shadow-2xl"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center justify-between px-1 text-[9px] font-bold tracking-widest text-slate-400">
            <span>VTSURU QUARTZ</span>
            <span ref={statusRef}>CLOCK</span>
          </div>
          <div className="rounded-lg border-2 border-slate-800 bg-[#9ab88f] px-3.5 py-2.5 text-[#172116] shadow-inner">
            <div className="mb-1 flex items-center justify-between gap-3 font-mono text-[11px] font-bold">
              {showDayOfWeek && (
                <span
                  ref={weekRef}
                  className="border border-[#172116]/40 px-1"
                />
              )}
              {showDate && <span ref={dateRef} />}
            </div>
            {timeBlock('font-mono text-4xl font-black tracking-tight')}
          </div>
        </div>
      )

    case 'flip':
      return (
        <div
          className="inline-flex flex-col items-center gap-1.5 rounded-2xl border border-white/12 bg-slate-950/92 px-4 py-3.5 text-slate-50 shadow-2xl"
          style={customRootStyle}
        >
          {headerLine}
          <div className="flex items-center gap-1.5 font-mono text-4xl font-black tabular-nums">
            <span
              ref={hhRef}
              className="rounded-lg border border-white/10 bg-slate-800 px-3 py-2 shadow-inner"
            >
              00
            </span>
            <span style={{ color: accentColor }}>:</span>
            <span
              ref={mmRef}
              className="rounded-lg border border-white/10 bg-slate-800 px-3 py-2 shadow-inner"
            >
              00
            </span>
            {showSeconds && (
              <>
                <span style={{ color: accentColor }}>:</span>
                <span
                  ref={ssRef}
                  className="rounded-lg border border-white/10 bg-slate-800 px-3 py-2 shadow-inner"
                >
                  00
                </span>
              </>
            )}
          </div>
          {footerMeta}
        </div>
      )

    case 'swiss':
      return (
        <div
          className="inline-flex flex-col border-l-4 bg-white/95 px-5 py-3.5 text-slate-900 shadow-xl"
          style={{ borderLeftColor: accentColor, ...customRootStyle }}
        >
          {headerLine}
          {timeBlock('text-4xl font-black tracking-tighter')}
          <div className="mt-2 border-t border-slate-200 pt-1.5 text-[11px] font-bold tracking-widest text-slate-500">
            {showDate && <span ref={dateRef} />}
            {showDayOfWeek && (
              <span
                ref={weekRef}
                className="ml-2"
                style={{ color: accentColor }}
              />
            )}
          </div>
        </div>
      )

    case 'tactical':
      return (
        <div
          className="relative inline-flex flex-col border border-sky-400/40 bg-slate-950/88 px-5 py-3 font-mono text-sky-100 shadow-xl"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center justify-between gap-4 text-[10px] tracking-widest opacity-70">
            <span>SYS://TIME-SYNC</span>
            <span
              ref={statusRef}
              style={{ color: accentColor }}
            />
          </div>
          {timeBlock('text-3xl font-bold tracking-widest')}
          {showProgress && (
            <div className="mt-2 h-1 w-full bg-slate-800">
              <div
                ref={progressRef}
                className="h-full"
                style={{ backgroundColor: accentColor }}
              />
            </div>
          )}
          {footerMeta}
        </div>
      )

    case 'pill':
      return (
        <div
          className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-slate-900/88 px-4 py-2 text-slate-50 shadow-lg backdrop-blur-md"
          style={customRootStyle}
        >
          <span
            className="size-2.5 shrink-0 animate-pulse rounded-full"
            style={{ backgroundColor: accentColor }}
          />
          {timeBlock('text-xl font-bold tracking-wider')}
          {showDate && mode === 'clock' && (
            <span
              ref={dateRef}
              className="border-l border-white/15 pl-3 text-xs text-slate-300"
            />
          )}
        </div>
      )

    case 'minimal':
      return (
        <div
          className="inline-flex flex-col text-slate-50 [text-shadow:0_2px_6px_rgba(0,0,0,0.85)]"
          style={customRootStyle}
        >
          {headerLine}
          {timeBlock('font-mono text-4xl font-bold tracking-wider')}
          {footerMeta}
        </div>
      )

    case 'cute':
      return (
        <div
          className="inline-flex flex-col items-center rounded-3xl border-2 border-pink-300/70 bg-pink-50/95 px-5 py-3 text-pink-950 shadow-xl"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-pink-500">
            <Heart className="size-3.5 fill-current" />
            <span>{title || 'MEOW CLOCK'}</span>
          </div>
          {timeBlock('text-3xl font-extrabold tracking-wide')}
          {footerMeta}
        </div>
      )

    case 'vintage':
      return (
        <div
          className="inline-flex flex-col items-center text-amber-50 [text-shadow:0_2px_10px_rgba(0,0,0,0.75)]"
          style={customRootStyle}
        >
          {timeBlock('text-5xl font-normal tracking-wide')}
          {footerMeta}
        </div>
      )

    case 'fresh':
      return (
        <div
          className="inline-flex flex-col rounded-2xl border border-emerald-200/80 bg-emerald-50/92 px-5 py-3 text-emerald-950 shadow-lg"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
            <Leaf className="size-3.5" />
            <span>{title || 'FRESH TIME'}</span>
          </div>
          {timeBlock('text-3xl font-bold tracking-wide')}
          {footerMeta}
        </div>
      )

    case 'pixel':
      return (
        <div
          className="inline-flex flex-col border-4 border-slate-950 bg-indigo-950 px-4 py-3 font-mono text-amber-200 shadow-[4px_4px_0_#020617]"
          style={customRootStyle}
        >
          {headerLine}
          {timeBlock('text-3xl font-black tracking-widest')}
          {footerMeta}
        </div>
      )

    case 'dotmatrix':
      return (
        <div
          className="inline-flex flex-col rounded-lg border-2 border-zinc-700 bg-zinc-950 px-5 py-3 font-mono shadow-xl"
          style={{ color: textColor || accentColor, ...customRootStyle }}
        >
          <div className="mb-1 flex justify-between text-[10px] tracking-widest opacity-65">
            <span>LED-DOT</span>
            {showDayOfWeek && <span ref={weekRef} />}
          </div>
          {timeBlock('text-4xl font-black tracking-[0.14em]')}
          {footerMeta}
        </div>
      )

    case 'calculator':
      return (
        <div
          className="inline-flex flex-col rounded-xl border-2 border-zinc-600 bg-zinc-800 p-3 shadow-2xl"
          style={customRootStyle}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-zinc-300">VT-CALC</span>
            <div className="grid grid-cols-4 gap-0.5 rounded bg-amber-950/80 p-1">
              <span className="h-2.5 w-3 bg-amber-900/60" />
              <span className="h-2.5 w-3 bg-amber-900/60" />
              <span className="h-2.5 w-3 bg-amber-900/60" />
              <span className="h-2.5 w-3 bg-amber-900/60" />
            </div>
          </div>
          <div className="rounded bg-[#c4ceb0] px-3 py-2 text-right font-mono text-[#1f2419] shadow-inner">
            {timeBlock('text-3xl font-black tracking-wider')}
          </div>
        </div>
      )

    case 'nixie':
      return (
        <div
          className="inline-flex flex-col items-center rounded-xl border border-amber-500/35 bg-zinc-950/95 px-5 py-3.5 shadow-2xl"
          style={customRootStyle}
        >
          {headerLine}
          <div className="flex items-center gap-1.5 font-mono text-4xl font-bold text-amber-400 [text-shadow:0_0_12px_rgba(251,146,60,0.85)]">
            <span
              ref={hhRef}
              className="rounded-t-full border border-amber-500/30 bg-amber-950/35 px-2.5 py-1.5"
            >
              00
            </span>
            <span>:</span>
            <span
              ref={mmRef}
              className="rounded-t-full border border-amber-500/30 bg-amber-950/35 px-2.5 py-1.5"
            >
              00
            </span>
            {showSeconds && (
              <>
                <span>:</span>
                <span
                  ref={ssRef}
                  className="rounded-t-full border border-amber-500/30 bg-amber-950/35 px-2.5 py-1.5"
                >
                  00
                </span>
              </>
            )}
          </div>
          {footerMeta}
        </div>
      )
  }
}
