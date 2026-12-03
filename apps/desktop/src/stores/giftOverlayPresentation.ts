import { useEffect, useState } from 'react'

import type { AggregatedGiftEntry, GiftWindowSettings } from './overlayWindowStore'

function visibleGiftEntries(
  gifts: AggregatedGiftEntry[],
  settings: GiftWindowSettings,
  now: number,
) {
  const threshold = now - settings.autoDisappearTime * 1000
  const visible = gifts.filter(
    (gift) =>
      settings.filterTypes.includes(gift.type) &&
      gift.totalPrice >= settings.minPrice &&
      (!settings.autoDisappearTime || gift.timestamp >= threshold),
  )
  return visible
    .toSorted((a, b) => {
      const bySetting =
        settings.sortBy === 'price'
          ? b.totalPrice - a.totalPrice
          : settings.sortBy === 'num'
            ? b.count - a.count
            : 0
      const order = bySetting || b.timestamp - a.timestamp
      return settings.reverseOrder ? -order : order
    })
    .slice(0, settings.maxItemCount)
}

export function useGiftOverlayEntries(gifts: AggregatedGiftEntry[], settings: GiftWindowSettings) {
  const [clock, setClock] = useState(Date.now)
  const showAge = settings.showTime || settings.autoDisappearTime > 0
  useEffect(() => {
    if (!showAge) return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [showAge])
  return { clock, displayedGifts: visibleGiftEntries(gifts, settings, clock) }
}
