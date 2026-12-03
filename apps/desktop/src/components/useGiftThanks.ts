import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import type { ResponseLiveRankingEntryModel } from '@vtsuru/api/generated'
import { getApiLiveCurrent, getApiLiveRanking } from '@vtsuru/api/generated/live'
import { useEffect, useState } from 'react'

import { useDesktopAuth } from '../stores/desktopAuthStore'
import { buildGiftThanks } from '../stores/giftThanks'
import { overlayWindowStore, useOverlayWindowStore } from '../stores/overlayWindowStore'

function useCurrentGiftRanking() {
  const account = useDesktopAuth((state) => state.account)
  const demo = useDesktopAuth((state) => state.isDemoMode)
  return useQuery({
    queryKey: ['desktop-current-gift-ranking', account?.id],
    enabled: Boolean(account) && !demo,
    refetchInterval: 15_000,
    queryFn: async ({ signal }) => {
      const { live } = unwrapOk(await getApiLiveCurrent({ signal }), '读取本场直播失败')
      if (!live) return null
      const entries = unwrapOk(
        await getApiLiveRanking({ liveId: live.liveId, limit: 100 }, { signal }),
        '读取本场榜单失败',
      )
      return { since: live.startAt * 1000, entries }
    },
  })
}

export function useGiftThanks({ keepDuplicates = false }: { keepDuplicates?: boolean } = {}) {
  const { rankDisplayCount, onlineThresholdMinutes, dedupeThankList } = useOverlayWindowStore(
    (state) => state.giftSettings,
  )
  const activity = useOverlayWindowStore((state) => state.giftActivity)
  const gold = useOverlayWindowStore((state) => state.giftGoldViewers)
  const roomId = useDesktopAuth((state) => state.account?.biliRoomId)
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const giftList = useOverlayWindowStore((state) => state.giftList)
  const rank = useCurrentGiftRanking()
  const [clock, setClock] = useState(Date.now)

  useEffect(() => {
    if (demo || roomId) void overlayWindowStore.getState().refreshOnlineGoldRank()
  }, [roomId, demo])
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const viewers = [
    ...(roomId === activity.roomId ? activity.viewers.values() : []),
    ...(roomId === gold.roomId ? gold.viewers : []),
  ]
  const demoEntries = new Map<number, ResponseLiveRankingEntryModel>()
  if (demo) {
    for (const gift of giftList) {
      const previous = demoEntries.get(gift.uid)
      demoEntries.set(gift.uid, {
        ouId: String(gift.uid),
        uName: gift.uname,
        uFace: gift.uface,
        totalPaid: Math.round(((previous?.totalPaid ?? 0) + gift.totalPrice) * 100) / 100,
      })
    }
  }
  const cutoff = clock - onlineThresholdMinutes * 60_000
  const sections = buildGiftThanks(
    demo ? [...demoEntries.values()] : (rank.data?.entries ?? []),
    viewers,
    {
      since: rank.data?.since ?? 0,
      cutoff,
      dedupe: dedupeThankList && !keepDuplicates,
      limit: rankDisplayCount,
    },
  )
  return { rank, sections, cutoff, rankDisplayCount, onlineThresholdMinutes, dedupeThankList, demo }
}
