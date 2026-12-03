import { cn } from '@vtsuru/ui/lite'
import { useCallback, useEffect, useRef, type CSSProperties } from 'react'

import { readBool, readNum, readStr } from '../lib/obs-params'
import { parseWidgetTheme, useWidgetGoogleFont, type ObsWidgetRenderProps } from './widget-types'

const themes = {
  card: {
    frame:
      'rounded-xl border border-white/12 bg-[#121216]/88 px-7 py-3.5 shadow-[0_8px_24px_#0006] backdrop-blur-md',
    prefix: 'text-[11px] uppercase tracking-widest',
    title: 'text-[13px] font-semibold text-slate-200',
    digits: 'text-[42px] font-extrabold',
  },
  minimal: {
    frame: 'px-4 py-2 [text-shadow:0_2px_8px_#000e]',
    prefix: 'text-xs',
    title: 'text-sm font-semibold',
    digits: 'text-5xl font-extrabold',
  },
  neon: {
    frame:
      'rounded-lg border border-(--counter-accent) bg-[#0a0a0f]/95 px-7 py-3.5 shadow-[0_0_16px_var(--counter-accent),inset_0_0_8px_#0008]',
    prefix: 'text-[11px] tracking-[0.15em]',
    title: 'text-[13px] font-bold',
    digits: 'text-[44px] font-black [text-shadow:0_0_12px_var(--counter-accent)]',
  },
  glass: {
    frame:
      'rounded-2xl border border-white/25 bg-white/12 px-[26px] py-3.5 shadow-[0_8px_32px_#0004] backdrop-blur-[16px]',
    prefix: 'text-[11px]',
    title: 'text-[13px] font-semibold',
    digits: 'text-[42px] font-extrabold',
  },
}

function useCounterBump(count: number, subscribeAction: ObsWidgetRenderProps['subscribeAction']) {
  const digitsRef = useRef<HTMLDivElement>(null)
  const animation = useRef<Animation | undefined>(undefined)
  const previousCount = useRef(count)
  const bump = useCallback((up: boolean) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    animation.current?.cancel()
    animation.current = digitsRef.current?.animate(
      [
        { transform: up ? 'translateY(-2px) scale(1.15)' : 'translateY(2px) scale(0.92)' },
        { transform: 'none' },
      ],
      { duration: 200, easing: 'ease-out' },
    )
  }, [])

  useEffect(() => {
    const previous = previousCount.current
    previousCount.current = count
    if (count !== previous) bump(count > previous)
  }, [bump, count])

  useEffect(
    () =>
      subscribeAction?.((action) => {
        if (action.type === 'INCREMENT') bump(true)
        if (action.type === 'DECREMENT' || action.type === 'RESET') bump(false)
      }),
    [bump, subscribeAction],
  )
  useEffect(() => () => animation.current?.cancel(), [])

  return digitsRef
}

export function CounterWidget({ config, runtime, subscribeAction }: ObsWidgetRenderProps) {
  const theme = themes[parseWidgetTheme(config.theme)]
  const title = config.title === '' ? '' : readStr(config, ['title', 'label'], '计数器')
  const prefix = config.prefix === '' ? '' : readStr(config, ['prefix'])
  const suffix = config.suffix === '' ? '' : readStr(config, ['suffix', 'unit'])
  const count = Math.max(
    0,
    readNum(runtime, ['count', 'value'], readNum(config, ['count', 'value'])),
  )
  const target = readNum(config, ['target'])
  const showProgress = target > 0 && readBool(config, ['showProgress'])
  const fontFamily = useWidgetGoogleFont(readStr(config, ['fontFamily']))
  const style = {
    '--counter-accent': readStr(config, ['accentColor', 'color'], '#38bdf8'),
    fontFamily,
  } as CSSProperties
  const digitsRef = useCounterBump(count, subscribeAction)

  return (
    <div
      className={cn('inline-flex flex-col items-center text-white select-none', theme.frame)}
      style={style}
    >
      {(prefix || title) && (
        <div className="mb-0.5 flex items-center gap-1.5">
          {prefix && (
            <span className={cn('font-bold text-(--counter-accent)', theme.prefix)}>{prefix}</span>
          )}
          {title && <span className={theme.title}>{title}</span>}
        </div>
      )}
      <div
        ref={digitsRef}
        className="flex items-baseline gap-1.5 tabular-nums"
      >
        <span className={cn('leading-[1.1]', theme.digits)}>{count}</span>
        {target > 0 && <span className="text-lg font-semibold text-white/50">/ {target}</span>}
        {suffix && <span className="text-sm font-semibold text-white/70">{suffix}</span>}
      </div>
      {showProgress && (
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full origin-left rounded-full bg-(--counter-accent) transition-transform duration-200"
            style={{ transform: `scaleX(${Math.min(1, count / target)})` }}
          />
        </div>
      )}
    </div>
  )
}
