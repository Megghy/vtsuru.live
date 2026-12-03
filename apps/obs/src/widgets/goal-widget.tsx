import { getDefaultAuthSession, useAuthCredentialRevision } from '@vtsuru/api'
import { goalEventPatch, goalRemainingTime, normalizeObsStoreUserId } from '@vtsuru/shared'
import { Badge, cn } from '@vtsuru/ui/lite'
import { Target, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'

import { asRecord, readArray, readBool, readNum, readStr } from '../lib/obs-params'
import { useGoalOpenLive } from './use-goal-open-live'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

export function GoalWidget({
  config,
  runtime,
  userId,
  channel,
  embedded,
  mock,
}: ObsWidgetRenderProps) {
  const revision = useAuthCredentialRevision()
  const ownerId = normalizeObsStoreUserId(userId ?? '')
  const state = {
    ...config,
    current: readNum(runtime, ['current', 'value'], readNum(config, ['current'], 0)),
  }
  if (
    embedded ||
    mock ||
    !ownerId ||
    !readBool(config, ['directTrackOnObs'], false) ||
    !getDefaultAuthSession().token
  ) {
    return <GoalDisplay config={state} />
  }
  return (
    <DirectGoal
      key={`${ownerId}:${channel}:${revision}`}
      userId={ownerId}
      config={state}
    />
  )
}

function DirectGoal({ userId, config }: { userId: string; config: Record<string, unknown> }) {
  const baseline = JSON.stringify([
    config.current,
    config.countdownEndAt,
    config.countdownPaused,
    config.pausedRemainingMs,
    config.lastDeltaTick,
  ])
  const [local, setLocal] = useState<{ baseline: string; patch: Record<string, unknown> }>()
  useGoalOpenLive(userId, (event) => {
    const now = Date.now()
    setLocal((previous) => {
      const pending = previous?.baseline === baseline ? previous.patch : undefined
      const delta = goalEventPatch(
        { ...config, ...pending },
        {
          id: event.id,
          kind: event.kind,
          item: event.giftName,
          count: event.num,
          priceYuan: event.price,
          guardLevel: event.guardLevel,
        },
        now,
      )
      return delta ? { baseline, patch: { ...pending, ...delta } } : previous
    })
  })
  return (
    <GoalDisplay config={local?.baseline === baseline ? { ...config, ...local.patch } : config} />
  )
}

function GoalDisplay({ config }: { config: Record<string, unknown> }) {
  const theme = parseWidgetTheme(config.theme)
  const title = readStr(config, ['title', 'label'], '直播目标')
  const subtitle = readStr(config, ['subtitle'], '')
  const mode = readStr(config, ['mode'], 'combo').toLowerCase()
  const current = Math.max(0, readNum(config, ['current'], 0))
  const target = Math.max(1, readNum(config, ['target', 'goal', 'max'], 100))
  const unit = readStr(config, ['unit'], '')
  const accent = readStr(config, ['accentColor', 'color'], '#f43f5e')
  const allowOverflow = readBool(config, ['allowOverflow'], true)
  const showPercent = readBool(config, ['showPercent'], true)
  const countdownPaused = readBool(config, ['countdownPaused'], true)
  const showMilestones = readBool(config, ['showMilestones'], true)
  const fontCss = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))

  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 250)
    return () => window.clearInterval(timer)
  }, [])

  const lastDeltaTick = readNum(config, ['lastDeltaTick'], 0)
  const flashText = nowMs - lastDeltaTick < 2600 ? readStr(config, ['lastDeltaText']) : ''
  const rawPct = (current / target) * 100
  const pct = allowOverflow ? Math.max(0, rawPct) : Math.min(100, Math.max(0, rawPct))
  const barWidth = Math.min(100, Math.max(0, rawPct))

  const remainMs = goalRemainingTime(config, nowMs)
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
              className="h-full origin-left rounded-full transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${barWidth / 100})`, backgroundColor: accent }}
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
