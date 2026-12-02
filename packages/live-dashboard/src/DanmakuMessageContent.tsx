import { SimpleTooltip, cn } from '@vtsuru/ui'
import { useState } from 'react'

import { getGuardBadgeColor, getMedalColor, parseMessageSegments, type EmojiMap } from './message'
import { guardLevelLabel, type DashboardEvent } from './types'

export function EventBadges({
  event,
  showMedal,
}: {
  event: Pick<
    DashboardEvent,
    'medalName' | 'medalLevel' | 'medalWearing' | 'guardLevel' | 'isAdmin'
  >
  showMedal: boolean
}) {
  const medalLevel = event.medalLevel ?? 0
  const medalColor = getMedalColor(medalLevel)
  const guardColor = getGuardBadgeColor(event.guardLevel)
  const guardText = guardLevelLabel(event.guardLevel)

  return (
    <>
      {showMedal && event.medalName && medalLevel > 0 && (
        <span
          className={cn(
            'inline-flex shrink-0 items-stretch overflow-hidden rounded border text-[10px] leading-tight align-middle',
            event.medalWearing === false && 'opacity-55',
          )}
          style={{ borderColor: medalColor }}
        >
          <span
            className="px-1 py-0.5 text-white"
            style={{ backgroundColor: medalColor }}
          >
            {event.medalName}
          </span>
          <span
            className="bg-background px-1 py-0.5 font-semibold tabular-nums"
            style={{ color: medalColor }}
          >
            {medalLevel}
          </span>
        </span>
      )}
      {guardText && guardColor && (
        <span
          className="inline-block shrink-0 rounded px-1 py-0.5 text-[10px] font-medium leading-tight text-white align-middle"
          style={{ backgroundColor: guardColor }}
        >
          {guardText}
        </span>
      )}
      {event.isAdmin && (
        <span className="inline-block shrink-0 rounded border border-border bg-secondary px-1 py-0.5 text-[10px] leading-tight text-secondary-foreground align-middle">
          房管
        </span>
      )}
    </>
  )
}

export function DanmakuMessageContent({
  message,
  emojiUrl,
  emojis,
  translation,
}: {
  message?: string
  emojiUrl?: string
  emojis: EmojiMap
  translation?: string
}) {
  const [revealedMap, setRevealedMap] = useState<Record<number, boolean>>({})

  if (emojiUrl) {
    return (
      <img
        src={emojiUrl}
        alt={message || '表情'}
        referrerPolicy="no-referrer"
        loading="lazy"
        className="block max-h-16 max-w-28 rounded object-contain"
      />
    )
  }

  if (!message) return null

  const segments = parseMessageSegments(message, emojis)

  return (
    <div className="space-y-1">
      <p className="m-0 break-words leading-relaxed text-foreground/95">
        {segments.map((seg, idx) => {
          if (seg.kind === 'emoji') {
            return (
              <img
                key={`${seg.name}-${idx}`}
                src={seg.url}
                alt={seg.name}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="mx-0.5 inline-block h-[1.35em] align-[-0.3em]"
              />
            )
          }
          if (seg.kind === 'spoiler') {
            const revealed = Boolean(revealedMap[idx])
            return (
              <SimpleTooltip
                key={`spoiler-${idx}`}
                content={revealed ? '点击隐藏剧透内容' : '剧透/敏感内容，悬停或点击查看'}
              >
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation()
                    setRevealedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setRevealedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                  }}
                  className={cn(
                    'cursor-pointer rounded bg-muted/60 px-1 transition-[filter] duration-150',
                    revealed ? 'blur-none' : 'blur-[5px] hover:blur-none',
                  )}
                >
                  {seg.text}
                </span>
              </SimpleTooltip>
            )
          }
          return <span key={`text-${idx}`}>{seg.text}</span>
        })}
      </p>
      {translation && (
        <div className="border-t border-dashed border-border pt-0.5 text-[11px] font-normal text-muted-foreground">
          {translation}
        </div>
      )}
    </div>
  )
}
