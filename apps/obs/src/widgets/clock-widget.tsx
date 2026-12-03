import { cn } from '@vtsuru/ui/lite'
import { Heart, Leaf } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { readBool, readNum, readStr } from '../lib/obs-params'
import { ClockDotMatrix, updateClockMatrix } from './clock-dot-matrix'
import { ClockFlipFace, updateClockFlip } from './clock-flip-face'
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
const ENGLISH_WEEKDAY_THEMES = new Set(['casio', 'swiss', 'tactical', 'pill', 'dotmatrix', 'nixie'])

function resolveTheme(raw: string): ClockTheme {
  const normalized = raw.trim().toLowerCase() as ClockTheme
  return VALID_THEMES.has(normalized) ? normalized : 'casio'
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0')
}

export function ClockWidget(props: ObsWidgetRenderProps) {
  const theme = resolveTheme(readStr(props.config, ['theme'], 'casio'))
  // Digits are DOM-driven, so a different face must start with fresh text nodes.
  return (
    <ClockFace
      key={theme}
      theme={theme}
      config={props.config}
      runtime={props.runtime}
    />
  )
}

function ClockFace({
  config,
  runtime,
  theme,
}: Pick<ObsWidgetRenderProps, 'config' | 'runtime'> & { theme: ClockTheme }) {
  const modeRaw = readStr(config, ['mode'], 'clock').toLowerCase()
  const mode: ClockMode = modeRaw === 'countdown' || modeRaw === 'stopwatch' ? modeRaw : 'clock'
  const accentColor = readStr(config, ['accentColor', 'color'], '#38bdf8')
  const textColor = readStr(config, ['textColor'], '')
  const bgColor = readStr(config, ['bgColor', 'backgroundColor'], '')
  const bgOpacity = Math.max(0, Math.min(100, readNum(config, ['bgOpacity'], 90)))
  const title = readStr(config, ['title'], '')
  const subtitle = readStr(config, ['subtitle'], '')
  const is24Hour = readBool(config, ['is24Hour'], true)
  const showSeconds = mode !== 'clock' || readBool(config, ['showSeconds', 'seconds'], true)
  const showMilliseconds = readBool(config, ['showMilliseconds'], false)
  const showDate = readBool(config, ['showDate', 'date'], true)
  const showDayOfWeek = readBool(config, ['showDayOfWeek'], true)
  const showProgress = mode === 'countdown' && readBool(config, ['showProgress'], true)
  const timerEndText = readStr(config, ['timerEndText'], 'LIVE NOW')

  const fontFamily = readStr(config, ['fontFamily'], '')
  const fontCss = useWidgetGoogleFont(fontFamily || (theme === 'vintage' ? 'Great Vibes' : ''))

  const timerRunning = readBool(runtime, ['timerRunning'], readBool(config, ['timerRunning']))
  const timerStartTime = readNum(runtime, ['timerStartTime'], readNum(config, ['timerStartTime']))
  const timerElapsed = readNum(runtime, ['timerElapsed'], readNum(config, ['timerElapsed']))
  const targetTimestamp = readNum(
    runtime,
    ['targetTimestamp'],
    readNum(config, ['targetTimestamp']),
  )
  const countdownDuration = readNum(
    runtime,
    ['countdownDuration'],
    readNum(config, ['countdownDuration'], 300),
  )

  const hoursRef = useRef<HTMLSpanElement>(null)
  const hhRef = useRef<HTMLSpanElement | null>(null)
  const mmRef = useRef<HTMLSpanElement | null>(null)
  const ssRef = useRef<HTMLSpanElement | null>(null)
  const msRef = useRef<HTMLSpanElement | null>(null)
  const ampmRef = useRef<HTMLSpanElement | null>(null)
  const dateRef = useRef<HTMLSpanElement | null>(null)
  const weekRef = useRef<HTMLSpanElement | null>(null)
  const progressRef = useRef<HTMLDivElement | null>(null)
  const statusRef = useRef<HTMLSpanElement | null>(null)
  const matrixRef = useRef<HTMLDivElement>(null)
  const flipRef = useRef<HTMLDivElement>(null)
  const [ended, setEnded] = useState(false)

  useEffect(() => {
    const tick = () => {
      const now = Date.now()
      const date = new Date(now)
      let time = date.getMilliseconds()
      let progress = 0
      let countdownEnded = false

      if (mode !== 'clock') {
        const elapsed =
          timerElapsed +
          (timerRunning && timerStartTime > 0 ? Math.max(0, now - timerStartTime) : 0)
        const duration = Math.max(0, countdownDuration * 1000)
        time = elapsed
        if (mode === 'countdown') {
          const remaining =
            timerRunning && targetTimestamp > 0 ? targetTimestamp - now : duration - elapsed
          time = Math.max(0, remaining)
          countdownEnded = time === 0
          progress = duration > 0 ? Math.min(1, Math.max(0, 1 - time / duration)) : 1
        }
      }

      const hours = mode === 'clock' ? date.getHours() : Math.floor(time / 3_600_000)
      const minutes = mode === 'clock' ? date.getMinutes() : Math.floor(time / 60_000) % 60
      const seconds = mode === 'clock' ? date.getSeconds() : Math.floor(time / 1000) % 60
      if (hoursRef.current) hoursRef.current.hidden = mode !== 'clock' && hours === 0
      const hh = pad2(mode === 'clock' && !is24Hour ? hours % 12 || 12 : hours)
      const mm = pad2(minutes)
      const ss = pad2(seconds)
      const ms = `.${pad2(Math.floor((time % 1000) / 10))}`
      if (hhRef.current) hhRef.current.textContent = hh
      if (mmRef.current) mmRef.current.textContent = mm
      if (ssRef.current) ssRef.current.textContent = ss
      if (msRef.current) msRef.current.textContent = ms
      if (matrixRef.current) {
        const hourPrefix = mode === 'clock' || hours > 0 ? `${hh}:` : ''
        const digits = `${hourPrefix}${mm}${showSeconds ? `:${ss}` : ''}${showMilliseconds ? ms : ''}`
        updateClockMatrix(matrixRef.current, countdownEnded ? timerEndText : digits)
      }
      const period = hours >= 12 ? 'PM' : 'AM'
      if (flipRef.current && !countdownEnded) {
        updateClockFlip(flipRef.current, {
          hours: mode === 'clock' || hours > 0 ? hh : '',
          minutes: mm,
          seconds: showSeconds ? ss : '',
          fraction: showMilliseconds ? ms : '',
          period: mode === 'clock' && !is24Hour ? period : '',
        })
      }
      if (ampmRef.current) ampmRef.current.textContent = period
      if (showDate && dateRef.current)
        dateRef.current.textContent = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
      if (showDayOfWeek && weekRef.current) {
        const weekdays = ENGLISH_WEEKDAY_THEMES.has(theme) ? WEEKDAYS_EN : WEEKDAYS_CN
        const day = date.getDay()
        weekRef.current.textContent =
          theme === 'flip' ? `${WEEKDAYS_EN[day]} (${WEEKDAYS_CN[day]})` : (weekdays[day] ?? '')
      }
      if (showProgress && progressRef.current)
        progressRef.current.style.transform = `scaleX(${progress})`
      if (statusRef.current)
        statusRef.current.textContent = mode === 'clock' ? 'CLOCK' : timerRunning ? 'RUN' : 'PAUSE'
      if (ended !== countdownEnded) setEnded(countdownEnded)
    }

    tick()
    if (!showMilliseconds) {
      const interval = window.setInterval(tick, 250)
      return () => window.clearInterval(interval)
    }
    let frameId = requestAnimationFrame(function update() {
      tick()
      frameId = requestAnimationFrame(update)
    })
    return () => cancelAnimationFrame(frameId)
  }, [
    is24Hour,
    mode,
    showDate,
    showDayOfWeek,
    showMilliseconds,
    showSeconds,
    showProgress,
    theme,
    countdownDuration,
    targetTimestamp,
    timerElapsed,
    timerRunning,
    timerStartTime,
    ended,
    timerEndText,
  ])

  const customRootStyle = {
    '--clock-accent': accentColor,
    fontFamily: fontCss,
    color: textColor || undefined,
    backgroundColor: `color-mix(in srgb, ${bgColor || 'var(--clock-theme-bg, transparent)'} ${bgOpacity}%, transparent)`,
  } as CSSProperties

  const timeBlock = (digitClass: string, digitSurface?: string, colonClass?: string) => (
    <div
      className={cn('inline-flex items-baseline tabular-nums', digitClass)}
      style={{ fontFamily: fontCss, color: textColor || undefined }}
    >
      {ended && mode === 'countdown' ? (
        <span
          key="countdown-ended"
          className="text-[0.65em] tracking-wide"
          style={{ color: textColor || accentColor }}
        >
          {timerEndText}
        </span>
      ) : (
        <>
          <span ref={hoursRef}>
            <span
              ref={hhRef}
              className={digitSurface}
            >
              00
            </span>
            <span className={colonClass}>:</span>
          </span>
          <span
            ref={mmRef}
            className={digitSurface}
          >
            00
          </span>
          {showSeconds && (
            <>
              <span className={colonClass}>:</span>
              <span
                ref={ssRef}
                className={digitSurface}
              >
                00
              </span>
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
        </>
      )}
    </div>
  )

  const progressBar = showProgress && (
    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-current/15">
      <div
        ref={progressRef}
        className="h-full origin-left rounded-full"
        style={{ backgroundColor: accentColor }}
      />
    </div>
  )

  const headerLine = (title || subtitle) && (
    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] opacity-80">
      <span className="truncate font-semibold">{title}</span>
      {subtitle && <span className="truncate opacity-75">{subtitle}</span>}
    </div>
  )

  const footerMeta = (showDate || showDayOfWeek) && (mode === 'clock' || theme === 'flip') && (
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

  switch (theme) {
    case 'casio':
      return (
        <div
          className="inline-flex flex-col rounded-2xl border-4 border-slate-700 [--clock-theme-bg:var(--color-slate-900)] p-2.5 shadow-2xl"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center justify-between px-1 text-[9px] font-bold tracking-widest text-slate-400">
            <span>{title || 'VTSURU QUARTZ'}</span>
            <span ref={statusRef}>CLOCK</span>
          </div>
          {subtitle && <span className="mb-1 px-1 text-xs text-slate-300">{subtitle}</span>}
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
            {progressBar}
          </div>
        </div>
      )

    case 'flip':
      return (
        <div
          className="inline-flex max-w-full flex-col items-center gap-1.5 rounded-2xl border border-white/12 [--clock-theme-bg:var(--color-slate-950)] px-4 py-3.5 font-mono text-slate-50 shadow-2xl"
          style={customRootStyle}
        >
          {headerLine}
          {ended && mode === 'countdown' ? (
            <span
              className="text-center text-2xl font-black [overflow-wrap:anywhere]"
              style={{ color: textColor || accentColor }}
            >
              {timerEndText}
            </span>
          ) : (
            <ClockFlipFace
              faceRef={flipRef}
              showSeconds={showSeconds}
            />
          )}
          {progressBar}
          {footerMeta}
        </div>
      )

    case 'swiss':
      return (
        <div
          className="inline-flex flex-col border-l-4 [--clock-theme-bg:white] px-5 py-3.5 text-slate-900 shadow-xl"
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
          className="relative inline-flex flex-col border border-sky-400/40 [--clock-theme-bg:var(--color-slate-950)] px-5 py-3 font-mono text-sky-100 shadow-xl"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center justify-between gap-4 text-[10px] tracking-widest opacity-70">
            <span>{title || 'SYS://TIME-SYNC'}</span>
            <span
              ref={statusRef}
              style={{ color: accentColor }}
            />
          </div>
          {subtitle && <span className="text-xs opacity-75">{subtitle}</span>}
          {timeBlock('text-3xl font-bold tracking-widest')}
          {progressBar}
          {footerMeta}
        </div>
      )

    case 'pill':
      return (
        <div
          className="inline-flex items-center gap-3 rounded-full border border-white/15 [--clock-theme-bg:var(--color-slate-900)] px-4 py-2 text-slate-50 shadow-lg backdrop-blur-md"
          style={customRootStyle}
        >
          <span
            className="size-2.5 shrink-0 animate-pulse rounded-full"
            style={{ backgroundColor: accentColor }}
          />
          {headerLine}
          {timeBlock('text-xl font-bold tracking-wider')}
          {footerMeta}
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
          className="inline-flex flex-col items-center rounded-3xl border-2 border-pink-300/70 [--clock-theme-bg:var(--color-pink-50)] px-5 py-3 text-pink-950 shadow-xl"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-pink-500">
            <Heart className="size-3.5 fill-current" />
            <span>{title || 'MEOW CLOCK'}</span>
            {subtitle && <span className="opacity-75">{subtitle}</span>}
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
          {headerLine}
          {timeBlock('text-5xl font-normal tracking-wide')}
          {footerMeta}
        </div>
      )

    case 'fresh':
      return (
        <div
          className="inline-flex flex-col rounded-2xl border border-emerald-200/80 [--clock-theme-bg:var(--color-emerald-50)] px-5 py-3 text-emerald-950 shadow-lg"
          style={customRootStyle}
        >
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
            <Leaf className="size-3.5" />
            <span>{title || 'FRESH TIME'}</span>
            {subtitle && <span className="opacity-75">{subtitle}</span>}
          </div>
          {timeBlock('text-3xl font-bold tracking-wide')}
          {footerMeta}
        </div>
      )

    case 'pixel':
      return (
        <div
          className="inline-flex flex-col border-4 border-slate-950 [--clock-theme-bg:var(--color-indigo-950)] px-4 py-3 font-mono text-amber-200 shadow-[4px_4px_0_#020617]"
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
          className="inline-flex min-w-0 max-w-full flex-col rounded-lg border-2 border-stone-800 [--clock-theme-bg:var(--color-stone-950)] px-3.5 py-2.5 font-mono shadow-xl"
          style={{ ...customRootStyle, '--clock-ink': textColor || accentColor } as CSSProperties}
        >
          <div className="mb-1.5 flex justify-between gap-2 text-[10px] font-bold tracking-widest text-(--clock-accent)">
            <span className="truncate">{title || 'LED MATRIX DISPLAY'}</span>
            {subtitle && <span className="truncate">{subtitle}</span>}
            <span
              ref={statusRef}
              className="shrink-0"
            />
          </div>
          <ClockDotMatrix displayRef={matrixRef} />
          {(showDate || showDayOfWeek || (!is24Hour && mode === 'clock')) && (
            <div className="mt-1.5 flex flex-wrap justify-between gap-x-2 text-[10px] tracking-wide text-stone-400">
              {showDate && <span ref={dateRef} />}
              {showDayOfWeek && <span ref={weekRef} />}
              {!is24Hour && mode === 'clock' && <span ref={ampmRef} />}
            </div>
          )}
        </div>
      )

    case 'calculator':
      return (
        <div
          className="inline-flex flex-col rounded-xl border-2 border-zinc-600 [--clock-theme-bg:var(--color-zinc-800)] p-3 shadow-2xl"
          style={customRootStyle}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-zinc-300">{title || 'VT-CALC'}</span>
            <div className="grid grid-cols-4 gap-0.5 rounded bg-amber-950/80 p-1">
              <span className="h-2.5 w-3 bg-amber-900/60" />
              <span className="h-2.5 w-3 bg-amber-900/60" />
              <span className="h-2.5 w-3 bg-amber-900/60" />
              <span className="h-2.5 w-3 bg-amber-900/60" />
            </div>
          </div>
          {subtitle && <span className="mb-1 text-xs text-zinc-300">{subtitle}</span>}
          <div className="rounded bg-[#c4ceb0] px-3 py-2 text-right font-mono text-[#1f2419] shadow-inner">
            {timeBlock('text-3xl font-black tracking-wider')}
            {footerMeta}
          </div>
        </div>
      )

    case 'nixie':
      return (
        <div
          className="inline-flex flex-col items-center rounded-xl border border-amber-500/35 [--clock-theme-bg:var(--color-zinc-950)] px-5 py-3.5 text-amber-100 shadow-2xl"
          style={customRootStyle}
        >
          {headerLine}
          {timeBlock(
            'gap-1.5 font-mono text-4xl font-bold text-amber-400 [text-shadow:0_0_12px_rgba(251,146,60,0.85)]',
            'rounded-t-full border border-amber-500/30 bg-amber-950/35 px-2.5 py-1.5',
            'px-0.5',
          )}
          {footerMeta}
        </div>
      )
  }
}
