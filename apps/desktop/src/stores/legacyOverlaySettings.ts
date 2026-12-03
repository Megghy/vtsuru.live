import type { DanmakuWindowSettings, GiftWindowSettings } from './overlayWindowStore'

type LegacyDanmakuSettings = Omit<Partial<DanmakuWindowSettings>, 'filterTypes'> & {
  filterTypes?: string[]
  displayStyle?: string
  showFansMedal?: boolean
  showGuardIcon?: boolean
  autoDisappearTime?: number
}

type LegacyGiftSettings = Omit<
  Partial<GiftWindowSettings>,
  'filterTypes' | 'rankViewMode' | 'sortBy'
> & {
  filterTypes?: string[]
  rankViewMode?: 'thank_summary' | 'rank' | 'online_guard' | 'online_viewers'
  sortBy?: 'time' | 'price' | 'num'
}

export function migrateDanmakuSettings(
  saved: LegacyDanmakuSettings | null,
): Partial<DanmakuWindowSettings> | null {
  if (!saved) return null
  const { filterTypes, displayStyle, showFansMedal, showGuardIcon, autoDisappearTime, ...common } =
    saved
  return {
    ...common,
    ...(displayStyle && { style: displayStyle === 'text' ? 'text' : 'card' }),
    ...(showFansMedal !== undefined && { showMedal: showFansMedal }),
    ...(showGuardIcon !== undefined && { showGuardBadge: showGuardIcon }),
    ...(autoDisappearTime !== undefined && { autoDisappearSeconds: autoDisappearTime }),
    ...(filterTypes && {
      filterTypes: {
        danmaku: filterTypes.includes('Message'),
        gift: filterTypes.includes('Gift'),
        sc: filterTypes.includes('SC'),
        guard: filterTypes.includes('Guard'),
        enter: filterTypes.includes('Enter'),
        like: filterTypes.includes('Like'),
      },
    }),
  }
}

const LEGACY_RANK_MODE = {
  thank_summary: 'thank',
  rank: 'rank',
  online_guard: 'guard',
  online_viewers: 'online',
} as const

export function migrateGiftSettings(
  saved: LegacyGiftSettings | null,
): Partial<GiftWindowSettings> | null {
  if (!saved) return null
  const { filterTypes, rankViewMode, sortBy, ...common } = saved
  return {
    ...common,
    ...(rankViewMode && { rankViewMode: LEGACY_RANK_MODE[rankViewMode] }),
    ...(sortBy && { sortBy: sortBy === 'price' ? 'price' : 'time' }),
    ...(filterTypes && {
      filterTypes: (['gift', 'sc', 'guard'] as const).filter((type) =>
        filterTypes.some((legacy) => legacy.toLowerCase() === type),
      ),
    }),
  }
}
