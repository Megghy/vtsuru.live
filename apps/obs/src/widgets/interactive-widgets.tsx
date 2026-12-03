import { isSafeHttpUrl } from '@vtsuru/shared'
import { cn } from '@vtsuru/ui/lite'
import { Bell } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { asRecord, readBool, readNum, readStr } from '../lib/obs-params'
import { playWebAudioChime } from './web-audio-chime'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

interface QueuedAlert {
  id: string
  kind: string
  title: string
  message: string
  accentColor: string
  avatar?: string
  mediaUrl?: string
  priceLabel?: string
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

function readQueuedAlert(config: Record<string, unknown>, payload: unknown): QueuedAlert | null {
  const data = asRecord(payload)
  if (!data) return null
  const id = readStr(data, ['id'])
  if (!id) return null
  const kind = readStr(data, ['kind'], 'gift')
  const price = readNum(data, ['price'], 0)
  const rule = asRecord(asRecord(config.rules)?.[kind])
  if (rule?.enabled === false) return null
  if (kind === 'gift' && price < readNum(config, ['minGiftYuan'], 10)) return null
  const template = readStr(rule, ['template'], '{user} 触发了互动提醒')
  const priceUnit = kind === 'point_redeem' || kind === 'checkin' ? ' 积分' : ' 元'
  return {
    id,
    kind,
    title: readStr(rule, ['title'], '直播提醒'),
    message: interpolateTemplate(template, data),
    accentColor: readStr(rule, ['accentColor'], '#f59e0b'),
    avatar: readStr(data, ['avatar']),
    mediaUrl: readStr(rule, ['mediaUrl']),
    priceLabel: price > 0 ? `${price}${priceUnit}` : undefined,
  }
}

export function AlertBoxWidget({
  config,
  runtime,
  subscribeAction,
  mock,
  embedded,
  debug,
}: ObsWidgetRenderProps) {
  const theme = parseWidgetTheme(config.theme)
  const animation = readStr(config, ['animation'], 'pop')
  const durationMs = Math.max(1000, Math.min(20_000, readNum(config, ['durationMs'], 4500)))
  const showAvatar = readBool(config, ['showAvatar'], true)
  const showProgressBar = readBool(config, ['showProgressBar'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const seen = useRef(new Set<string>())
  const [queue, setQueue] = useState<QueuedAlert[]>([])
  const [inGap, setInGap] = useState(false)
  const activeAlert = inGap ? null : (queue[0] ?? null)

  useEffect(
    () =>
      subscribeAction?.((action) => {
        const type = readStr(action, ['type'])
        if (type === 'CLEAR_QUEUE') {
          setQueue([])
          setInGap(false)
        } else if (type === 'TRIGGER_ALERT') {
          const incoming = readQueuedAlert(config, action.payload)
          if (!incoming || seen.current.has(incoming.id)) return
          seen.current.add(incoming.id)
          if (seen.current.size > 200) seen.current.delete(seen.current.values().next().value!)
          setQueue(([first, ...rest]) =>
            first ? [first, ...rest.slice(-24), incoming] : [incoming],
          )
        }
      }),
    [config, subscribeAction],
  )

  const playAlertSound = useEffectEvent((kind: string) => {
    const volume = readNum(config, ['soundVolume'], 45)
    if (readBool(config, ['playSound'], true) && volume > 0) {
      playWebAudioChime(volume, kind === 'sc' ? 780 : 620)
    }
  })
  useEffect(() => {
    if (activeAlert) playAlertSound(activeAlert.kind)
  }, [activeAlert])

  useEffect(() => {
    if (inGap) {
      const timer = window.setTimeout(() => setInGap(false), 240)
      return () => window.clearTimeout(timer)
    }
    if (!activeAlert) return
    const timer = window.setTimeout(() => {
      setInGap(true)
      setQueue((previous) => previous.slice(1))
    }, durationMs)
    return () => window.clearTimeout(timer)
  }, [activeAlert, durationMs, inGap])

  const fallbackTitle = readStr(runtime, ['title', 'uname'], '')
  const fallbackMsg = readStr(runtime, ['message', 'text'], '')

  if (!activeAlert && !fallbackTitle && !fallbackMsg) {
    if (!mock && !embedded && !debug) return null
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
              {shown.avatar && isSafeHttpUrl(shown.avatar) ? (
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
          {shown.priceLabel && <div className="mt-1 text-xs tabular-nums">{shown.priceLabel}</div>}
        </div>
      </div>
      {showProgressBar && activeAlert && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left animate-[obs-alert-countdown_linear_forwards]"
            style={{ backgroundColor: shown.accentColor, animationDuration: `${durationMs}ms` }}
          />
        </div>
      )}
    </div>
  )
}
