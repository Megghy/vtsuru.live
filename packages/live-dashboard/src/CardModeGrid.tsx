import { Button, Popover, PopoverContent, PopoverTrigger, SimpleTooltip, cn } from '@vtsuru/ui'
import dayjs from 'dayjs'
import { EyeOff } from 'lucide-react'
import { useState, type MouseEvent } from 'react'

import type { CardGrid } from './cardGrid'
import { DanmakuMessageContent, EventBadges } from './DanmakuMessageContent'
import type { EmojiMap } from './message'
import type { DashboardEvent } from './types'
import type { FanInlineMeta } from './useFanProfiles'

export function CardModeGrid({
  grid,
  emojis,
  showMedal,
  translations,
  getFanMeta,
  onOpenUserMenu,
  onOpenContextMenu,
  onHideSlot,
}: {
  grid: CardGrid
  emojis: EmojiMap
  showMedal: boolean
  translations: ReadonlyMap<string, string>
  getFanMeta: (event: DashboardEvent) => FanInlineMeta
  onOpenUserMenu: (event: DashboardEvent, e: MouseEvent) => void
  onOpenContextMenu: (event: DashboardEvent, e: MouseEvent) => void
  onHideSlot: (index: number) => void
}) {
  const [protectedIdx, setProtectedIdx] = useState<number | undefined>(undefined)
  const victim = grid.nextVictim(protectedIdx)

  return (
    <div className="scrollbar-thin grid h-full content-start grid-cols-[repeat(auto-fill,minmax(180px,1fr))] auto-rows-[minmax(72px,auto)] gap-1.5 overflow-y-auto p-2">
      {grid.slots.map((card, index) => {
        const isVictim = index === victim
        if (!card) {
          return (
            <div
              key={`empty-${index}`}
              className="rounded-md border border-dashed border-border/60 bg-transparent p-2 opacity-40"
            />
          )
        }

        const meta = getFanMeta(card.display)
        const usersSorted = Array.from(card.users.entries()).toSorted(
          (a, b) => b[1].count - a[1].count,
        )

        return (
          <div
            key={`${index}-${card.text}`}
            onMouseEnter={() => {
              grid.protectedIndex = index
              setProtectedIdx(index)
            }}
            onMouseLeave={() => {
              grid.protectedIndex = undefined
              setProtectedIdx(undefined)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              onOpenContextMenu(card.display, e)
            }}
            className={cn(
              'group/slot min-w-0 rounded-md border border-border bg-popover px-2 py-1.5 transition-opacity duration-200',
              isVictim && 'opacity-45',
            )}
          >
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <EventBadges
                event={card.display}
                showMedal={showMedal}
              />
              <Button
                variant="link"
                size="xs"
                className={cn(
                  'min-w-0 justify-start px-0 font-normal text-muted-foreground',
                  meta.hasProfile && 'font-medium text-brand',
                )}
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenUserMenu(card.display, e)
                }}
              >
                <span className="truncate">{meta.nickname || card.display.username}</span>
              </Button>

              {card.count > 1 && (
                <Popover>
                  <PopoverTrigger
                    render={
                      <Button
                        variant="secondary"
                        size="xs"
                        className="ml-auto rounded-full tabular-nums"
                      />
                    }
                  >
                    ×{card.count}
                  </PopoverTrigger>
                  <PopoverContent className="w-auto max-h-64 overflow-y-auto p-2">
                    <div className="grid min-w-[180px] gap-1 text-xs">
                      {usersSorted.map(([uKey, u]) => (
                        <div
                          key={uKey}
                          className="flex-between gap-3"
                        >
                          <span className="truncate font-medium">{u.uname}</span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            ×{u.count} · {dayjs(u.lastAt).format('HH:mm:ss')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              )}

              <SimpleTooltip content="暂时隐藏该卡片内容">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className={cn(
                    'opacity-0 transition-opacity group-hover/slot:opacity-90',
                    card.count <= 1 && 'ml-auto',
                  )}
                  onClick={() => onHideSlot(index)}
                  aria-label="隐藏卡片"
                >
                  <EyeOff />
                </Button>
              </SimpleTooltip>
            </div>

            <div className="mt-1 text-xs font-semibold">
              <DanmakuMessageContent
                message={card.display.message}
                emojiUrl={card.display.emojiUrl}
                emojis={emojis}
                translation={translations.get(card.display.id)}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
