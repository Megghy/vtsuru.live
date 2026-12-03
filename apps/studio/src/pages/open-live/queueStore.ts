import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { createStore } from 'zustand/vanilla'

import { readLocalJson } from '../manage/lottery/types'

export const STORAGE_KEY_QUEUE = 'vtsuru:open-live:queue:items'
export const STORAGE_KEY_QUEUE_CFG = 'vtsuru:open-live:queue:config'

type LocalQueueStatus = 'waiting' | 'active' | 'completed' | 'cancelled'

export interface OpenLiveQueueMember {
  id: number
  uname: string
  uid: number
  guardLevel: number
  fansMedalLevel: number
  fansMedalName: string
  note: string
  status: LocalQueueStatus
  joinedAt: number
  finishedAt?: number
}

interface OpenLiveQueueConfig {
  enabled: boolean
  keyword: string
  leaveKeyword: string
  teamSize: 1 | 2 | 3 | 4 | 5
  maxQueueSize: number
  guardOnly: boolean
  minMedalLevel: number
  allowGift: boolean
  minGiftPrice: number
  isReverse: boolean
}

const DEFAULT_QUEUE_CFG: OpenLiveQueueConfig = {
  enabled: true,
  keyword: '排队',
  leaveKeyword: '取消排队',
  teamSize: 1,
  maxQueueSize: 50,
  guardOnly: false,
  minMedalLevel: 0,
  allowGift: false,
  minGiftPrice: 1,
  isReverse: false,
}

type QueueState = {
  cfg: OpenLiveQueueConfig
  items: OpenLiveQueueMember[]
  updateConfig: (update: (cfg: OpenLiveQueueConfig) => OpenLiveQueueConfig) => void
  updateItems: (update: (items: OpenLiveQueueMember[]) => OpenLiveQueueMember[]) => void
  receiveEvent: (event: DanmakuEventModel) => void
}

function queueNote(
  event: DanmakuEventModel,
  cfg: OpenLiveQueueConfig,
  count: number,
): string | undefined {
  if (event.kind === 'gift' && cfg.allowGift && (event.price ?? 0) >= cfg.minGiftPrice) {
    return `礼物 ${event.giftName ?? ''} x${event.num ?? 1}`
  }
  if (event.kind !== 'danmaku') return
  const msg = (event.msg ?? '').trim()
  const keyword = cfg.keyword.trim()
  if (!msg || !msg.startsWith(keyword)) return
  if (cfg.guardOnly && event.guardLevel === 0) return
  if (cfg.minMedalLevel > 0 && (event.fansMedalLevel ?? 0) < cfg.minMedalLevel) return
  if (cfg.maxQueueSize > 0 && count >= cfg.maxQueueSize) return
  return msg.slice(keyword.length).trim()
}

export function createQueueStore() {
  return createStore<QueueState>((set, get) => ({
    cfg: {
      ...DEFAULT_QUEUE_CFG,
      ...readLocalJson<Partial<OpenLiveQueueConfig>>(STORAGE_KEY_QUEUE_CFG, {}),
    },
    items: readLocalJson<OpenLiveQueueMember[]>(STORAGE_KEY_QUEUE, []),
    updateConfig: (update) => set(({ cfg }) => ({ cfg: update(cfg) })),
    updateItems: (update) => set(({ items }) => ({ items: update(items) })),
    receiveEvent: (event) => {
      const { cfg, items, updateItems } = get()
      if (!cfg.enabled) return
      const leave = cfg.leaveKeyword.trim()
      if (event.kind === 'danmaku' && leave && event.msg?.trim() === leave) {
        if (!items.some((item) => item.uname === event.uname && item.status === 'waiting')) return
        const finishedAt = Date.now()
        updateItems((prev) =>
          prev.map((item) =>
            item.uname === event.uname && item.status === 'waiting'
              ? { ...item, status: 'cancelled', finishedAt }
              : item,
          ),
        )
        return
      }
      const active = items.filter((item) => item.status === 'waiting' || item.status === 'active')
      if (active.some((item) => item.uname === event.uname)) return
      const note = queueNote(event, cfg, active.length)
      if (note === undefined) return
      updateItems((prev) => [
        ...prev,
        {
          id: Date.now() + Math.floor(Math.random() * 1000),
          uname: event.uname,
          uid: event.uid,
          guardLevel: event.guardLevel,
          fansMedalLevel: event.fansMedalLevel ?? 0,
          fansMedalName: event.fansMedalName ?? '',
          note,
          status: 'waiting',
          joinedAt: Date.now(),
        },
      ])
    },
  }))
}
