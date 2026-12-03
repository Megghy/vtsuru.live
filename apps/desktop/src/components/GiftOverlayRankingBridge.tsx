import { useEffect } from 'react'

import type { buildGiftThanks } from '../stores/giftThanks'
import { useDesktopSettings } from '../stores/settingsStore'
import { useGiftThanks } from './useGiftThanks'

export const GIFT_OVERLAY_RANKING_CHANNEL = 'channel.gift.window.ranking'
export interface GiftRankingSnapshot {
  sections: ReturnType<typeof buildGiftThanks>
  cutoff: number
  hideIncome: boolean
}

export function GiftOverlayRankingBridge() {
  const { sections, cutoff } = useGiftThanks({ keepDuplicates: true })
  const hideIncome = useDesktopSettings((state) => state.settings.hideIncomeAmount)

  useEffect(() => {
    const channel = new BroadcastChannel(GIFT_OVERLAY_RANKING_CHANNEL)
    const sendSnapshot = () =>
      channel.postMessage({ sections, cutoff, hideIncome } satisfies GiftRankingSnapshot)
    channel.addEventListener('message', sendSnapshot)
    sendSnapshot()
    return () => channel.close()
  }, [sections, cutoff, hideIncome])

  return null
}
