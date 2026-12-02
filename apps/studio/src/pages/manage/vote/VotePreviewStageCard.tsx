import type { VoteOBSData, VoteOptionDto } from '@vtsuru/api/generated'
import { acquireGoogleFont, getGoogleFontFamilyCss } from '@vtsuru/shared'
import { Badge, OverlaySurface, type OverlaySurfaceStyle } from '@vtsuru/ui'
import { Clock, Infinity as InfinityIcon, Pause } from 'lucide-react'
import { useEffect, useMemo } from 'react'

import {
  formatContribution,
  formatCountdown,
  getVoteStandings,
  remainingMs,
  voteOutcomeLabel,
} from './types'

function getPositionClasses(position: string): string {
  switch (position) {
    case 'top-left':
      return 'items-start justify-start'
    case 'top-center':
      return 'items-start justify-center'
    case 'top-right':
      return 'items-start justify-end'
    case 'center-left':
      return 'items-center justify-start'
    case 'center-right':
      return 'items-center justify-end'
    case 'bottom-left':
      return 'items-end justify-start'
    case 'bottom-center':
      return 'items-end justify-center'
    case 'bottom-right':
      return 'items-end justify-end'
    case 'fill':
      return 'items-stretch justify-stretch'
    default:
      return 'items-center justify-center'
  }
}

function mapThemeToSurface(theme: string): OverlaySurfaceStyle {
  if (theme === 'light') return 'fresh'
  if (theme === 'minimal') return 'minimal'
  if (theme === 'transparent') return 'transparent'
  return 'glass'
}

export function VotePreviewStageCard({
  data,
  theme,
  position,
  layout,
  maxDisplay,
  nowMs,
}: {
  data: VoteOBSData
  theme: string
  position: string
  layout: 'auto' | 'card' | 'banner'
  maxDisplay: number
  nowMs: number
}) {
  useEffect(() => {
    if (!data.fontFamily?.trim()) return
    return acquireGoogleFont(data.fontFamily.trim())
  }, [data.fontFamily])

  const effectiveShowResults = data.isEnding ? true : data.showResults
  const standings = useMemo(
    () =>
      getVoteStandings(data.options, data.resultMode, data.winnerByDraw ? data.winnerOption : null),
    [data.options, data.resultMode, data.winnerByDraw, data.winnerOption],
  )

  const originalOptions = useMemo(
    () => [...data.options].toSorted((a, b) => a.index - b.index),
    [data.options],
  )
  const isDuel = theme === 'duel' && originalOptions.length === 2
  const isBanner =
    isDuel && (layout === 'banner' || (layout === 'auto' && position.startsWith('top')))

  const timeLeftMs = data.isUnlimited || data.isPaused ? null : remainingMs(data.endTime, nowMs)
  const isUrgent = Boolean(
    data.isActive &&
    !data.isPaused &&
    !data.isUnlimited &&
    timeLeftMs !== null &&
    timeLeftMs > 0 &&
    timeLeftMs <= 10_000,
  )

  const displayed = (effectiveShowResults ? standings.ordered : originalOptions).slice(
    0,
    maxDisplay,
  )
  const hiddenCount = Math.max(0, originalOptions.length - displayed.length)
  const outcome = voteOutcomeLabel(standings, data.isEnding, {
    isPaused: data.isPaused,
    winnerByDraw: data.winnerByDraw,
  })

  const fontCss = data.fontFamily?.trim()
    ? getGoogleFontFamilyCss(data.fontFamily.trim())
    : undefined
  const dynamicStyle = {
    ...(fontCss ? { fontFamily: fontCss } : {}),
    borderRadius: `${data.roundedCorners === false ? 0 : (data.borderRadius ?? 20)}px`,
    opacity: Math.max(0.2, Math.min(1, data.cardOpacity ?? 0.88)),
  }

  const ratioOf = (opt: VoteOptionDto) => {
    if (standings.useContribution && standings.totalContribution > 0) {
      return ((opt.contribution ?? 0) / standings.totalContribution) * 100
    }
    return standings.total > 0 ? (opt.count / standings.total) * 100 : 0
  }

  return (
    <div className={`flex h-full w-full ${getPositionClasses(position)}`}>
      <OverlaySurface
        overlayStyle={mapThemeToSurface(theme)}
        padding="none"
        className={`flex flex-col gap-2.5 p-3.5 transition-all ${
          position === 'fill'
            ? 'w-full h-full'
            : isBanner
              ? 'w-full max-w-[560px]'
              : 'w-full max-w-[360px]'
        } ${isUrgent ? 'ring-1 ring-rose-500/70' : ''}`}
        style={dynamicStyle}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`size-2 rounded-full shrink-0 ${
                data.isEnding
                  ? 'bg-amber-400'
                  : data.isPaused
                    ? 'bg-amber-500'
                    : 'bg-emerald-500 animate-pulse'
              }`}
            />
            <span className="text-sm font-bold truncate">{data.title}</span>
          </div>
          <Badge
            variant={isUrgent ? 'destructive' : 'secondary'}
            size="xs"
          >
            {data.isEnding ? (
              '已结算'
            ) : data.isPaused ? (
              <>
                <Pause className="size-2.5" />
                已暂停
              </>
            ) : data.isUnlimited ? (
              <>
                <InfinityIcon className="size-2.5" />
                不限时
              </>
            ) : timeLeftMs !== null ? (
              <>
                <Clock className="size-2.5" />
                {formatCountdown(timeLeftMs)}
              </>
            ) : (
              '进行中'
            )}
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] opacity-80">
          <span>
            总投票 <strong className="font-semibold">{data.totalVotes}</strong> 票
            {effectiveShowResults && standings.totalContribution > 0
              ? ` · ${formatContribution(standings.totalContribution)}`
              : ''}
          </span>
          <span>{!effectiveShowResults ? '结果未公开' : outcome}</span>
        </div>

        {isDuel && originalOptions[0] && originalOptions[1] ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {[originalOptions[0], originalOptions[1]].map((side, i) => {
                const isLead = effectiveShowResults && standings.leader?.index === side.index
                const sideColor =
                  i === 0
                    ? data.duelLeftColor?.trim() || '#60a5fa'
                    : data.duelRightColor?.trim() || '#f87171'
                return (
                  <div
                    key={side.index}
                    className={`rounded-md border px-2.5 py-2 text-xs ${
                      isLead ? 'border-amber-400/70 bg-white/10' : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold truncate">
                        {side.index}. {side.text}
                      </span>
                      {isLead ? (
                        <Badge
                          variant="warning"
                          size="xs"
                        >
                          {data.isEnding ? '胜出' : '领先'}
                        </Badge>
                      ) : null}
                    </div>
                    {effectiveShowResults ? (
                      <div className="mt-1 flex items-baseline justify-between tabular-nums">
                        <strong
                          className="text-base"
                          style={{ color: sideColor }}
                        >
                          {side.count} 票
                        </strong>
                        <span className="text-[11px] opacity-75">{ratioOf(side).toFixed(1)}%</span>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
            {effectiveShowResults ? (
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/15 flex">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${standings.total > 0 ? ratioOf(originalOptions[0]) : 50}%`,
                    backgroundColor: data.duelLeftColor?.trim() || '#60a5fa',
                  }}
                />
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${standings.total > 0 ? ratioOf(originalOptions[1]) : 50}%`,
                    backgroundColor: data.duelRightColor?.trim() || '#f87171',
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            {displayed.map((option) => {
              const pct = ratioOf(option)
              const isLeader =
                effectiveShowResults && standings.leaders.some((l) => l.index === option.index)
              const barColor = isLeader
                ? data.leadingColor?.trim() || '#f59e0b'
                : data.accentColor?.trim() || '#38bdf8'
              return (
                <div
                  key={option.index}
                  className={`relative overflow-hidden rounded-md border px-2.5 py-1.5 text-xs ${
                    isLeader ? 'border-amber-400/60 bg-amber-500/10' : 'border-white/10 bg-white/5'
                  }`}
                >
                  {effectiveShowResults ? (
                    <div
                      className="absolute inset-y-0 left-0 opacity-20 transition-all duration-300"
                      style={{ width: `${Math.min(100, pct)}%`, backgroundColor: barColor }}
                    />
                  ) : null}
                  <div className="relative flex items-center justify-between gap-2">
                    <span className="font-medium truncate">
                      {option.index}. {option.text}
                    </span>
                    {effectiveShowResults ? (
                      <span className="shrink-0 tabular-nums text-[11px]">
                        {option.count} 票 ({pct.toFixed(1)}%)
                      </span>
                    ) : null}
                  </div>
                </div>
              )
            })}
            {hiddenCount > 0 ? (
              <div className="text-[11px] opacity-70 text-center">
                另有 {hiddenCount} 个选项未展开
              </div>
            ) : null}
          </div>
        )}

        {data.showRecentVoter && data.recentVoterName ? (
          <div className="text-[11px] opacity-75 truncate border-t border-white/10 pt-1.5">
            最新投票：{data.recentVoterName}
            {effectiveShowResults && data.recentVoterOption ? ` → ${data.recentVoterOption}` : ''}
          </div>
        ) : null}
      </OverlaySurface>
    </div>
  )
}
