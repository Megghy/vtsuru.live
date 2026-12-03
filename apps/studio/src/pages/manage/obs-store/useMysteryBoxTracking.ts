import { useRealtimeTopic } from '@vtsuru/api'
import { EventDataTypes, type DanmakuModel } from '@vtsuru/api/generated'
import { applyMysteryBoxPull, readMysteryBoxStats } from '@vtsuru/shared'
import { useCallback, useRef } from 'react'

interface Gift {
  id: string
  userKey: string
  uname: string
  uface?: string
  giftName?: string | null
  name?: string | null
  totalCost?: number | null
  num?: number
  value?: number | null
  timestamp: number
}

interface Options {
  topic: string | null
  scope: string
  updateLocal: (updater: (previous: Record<string, unknown>) => Record<string, unknown>) => void
  pushPatch: (patch: Record<string, unknown>, silent: boolean) => Promise<void>
  sendAction: (action: Record<string, unknown>) => void
}

function getPull(gift: Gift, state: Record<string, unknown>) {
  const keywords = String(state.boxKeywords ?? '')
    .toLowerCase()
    .split(/[,，\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
  const boxName = gift.name?.trim() ?? ''
  const giftName = gift.giftName?.trim() ?? ''
  if (
    !(boxName && !keywords.length) &&
    !keywords.some((word) =>
      [boxName, giftName].some((label) => label.toLowerCase().includes(word)),
    )
  )
    return
  const num = Math.max(1, Math.trunc(gift.num ?? 1))
  const unit = typeof state.fallbackBoxPrice === 'number' ? state.fallbackBoxPrice : 15
  return applyMysteryBoxPull(readMysteryBoxStats(state), {
    userKey: gift.userKey,
    uname: gift.uname,
    uface: gift.uface,
    boxName,
    giftName,
    num,
    cost: gift.totalCost && gift.totalCost > 0 ? gift.totalCost : unit * num,
    value: gift.value ?? 0,
    timestamp: gift.timestamp,
  })
}

export function useMysteryBoxTracking({
  topic,
  scope,
  updateLocal,
  pushPatch,
  sendAction,
}: Options) {
  const tracked = useRef({ scope, ids: new Set<string>() })
  const track = useCallback(
    (gift: Gift) => {
      if (tracked.current.scope !== scope) tracked.current = { scope, ids: new Set() }
      const { ids } = tracked.current
      if (ids.has(gift.id)) return
      let result: ReturnType<typeof getPull>
      updateLocal((state) => {
        result = getPull(gift, state)
        return result ? { ...state, ...result.patch } : state
      })
      if (!result) return
      ids.add(gift.id)
      if (ids.size > 500) ids.delete(ids.values().next().value!)
      void pushPatch(result.patch, true)
      sendAction({ type: 'PULL_FLASH', pull: result.pull })
    },
    [pushPatch, scope, sendAction, updateLocal],
  )

  useRealtimeTopic(topic, 'NewDanmaku', (value) => {
    const event = value as DanmakuModel
    if (event.type !== EventDataTypes.Gift) return
    const userKey = event.ouId || String(event.uId ?? event.uName)
    track({
      id: JSON.stringify([
        userKey,
        event.time,
        event.msg,
        event.num,
        event.price,
        event.mysteryBoxName,
      ]),
      userKey,
      uname: event.uName,
      giftName: event.msg,
      name: event.mysteryBoxName,
      totalCost: event.mysteryBoxPrice,
      value: event.price,
      num: event.num,
      timestamp: event.time,
    })
  })

  return track
}
