import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { createStore } from 'zustand/vanilla'

import {
  SONG_REQUEST_FROM,
  SONG_REQUEST_STATUS,
  type LiveRequestItem,
} from '../manage/live-request/types'
import { openLivePersistence } from './openLivePersistence'
import type { OpenLiveScope } from './openLiveScope'

interface OpenLiveRequestConfig {
  enabled: boolean
  orderPrefix: string
  queueMaxSize: number
  maxPerUser: number
  guardOnly: boolean
  minMedalLevel: number
  allowSC: boolean
  scMinPrice: number
  scIgnoreLimit: boolean
  blacklistText: string
}

const DEFAULT_CFG: OpenLiveRequestConfig = {
  enabled: true,
  orderPrefix: '点歌',
  queueMaxSize: 40,
  maxPerUser: 2,
  guardOnly: false,
  minMedalLevel: 0,
  allowSC: true,
  scMinPrice: 30,
  scIgnoreLimit: true,
  blacklistText: '',
}

type RequestState = {
  cfg: OpenLiveRequestConfig
  items: LiveRequestItem[]
  updateConfig: (update: (cfg: OpenLiveRequestConfig) => OpenLiveRequestConfig) => void
  updateItems: (update: (items: LiveRequestItem[]) => LiveRequestItem[]) => void
  receiveEvent: (event: DanmakuEventModel) => void
}

export function createRequestStore(scope: OpenLiveScope | null) {
  const persistence = openLivePersistence(
    scope,
    'live-request',
    { cfg: DEFAULT_CFG, items: [] as LiveRequestItem[] },
    { cfg: 'vtsuru:open-live:live-request:config', items: 'vtsuru:open-live:live-request:items' },
  )
  const store = createStore<RequestState>((set, get) => ({
    ...persistence.initial,
    updateConfig: (update) => set(({ cfg }) => ({ cfg: update(cfg) })),
    updateItems: (update) => set(({ items }) => ({ items: update(items) })),
    receiveEvent: (event) => {
      const { cfg: c, items, updateItems } = get()
      if (!c.enabled) return

      const isSc = event.kind === 'sc'
      if (event.kind !== 'danmaku' && !isSc) return
      if (isSc && !c.allowSC) return

      const rawMsg = (event.msg ?? '').trim()
      const prefix = c.orderPrefix.trim()
      if (!rawMsg.startsWith(prefix)) return
      const songName = rawMsg.slice(prefix.length).trim()
      if (!songName) return

      const blacklist = c.blacklistText
        .split(/\r?\n/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
      if (blacklist.some((kw) => songName.toLowerCase().includes(kw))) return

      const scBypass = isSc && c.scIgnoreLimit && (event.price ?? 0) >= c.scMinPrice
      if (!scBypass) {
        if (c.guardOnly && event.guardLevel === 0) return
        if (c.minMedalLevel > 0 && (event.fansMedalLevel ?? 0) < c.minMedalLevel) return
      }

      const active = items.filter(
        (i) => i.status === SONG_REQUEST_STATUS.Waiting || i.status === SONG_REQUEST_STATUS.Singing,
      )
      if (c.queueMaxSize > 0 && active.length >= c.queueMaxSize) return
      if (c.maxPerUser > 0) {
        const userCount = active.filter((i) => i.user?.name === event.uname).length
        if (userCount >= c.maxPerUser) return
      }

      const newItem: LiveRequestItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        songName,
        status: SONG_REQUEST_STATUS.Waiting,
        from: isSc ? SONG_REQUEST_FROM.SC : SONG_REQUEST_FROM.Danmaku,
        price: isSc ? (event.price ?? 0) : null,
        pointRefunded: false,
        priorityLevel: isSc ? 10 : 0,
        isPinned: false,
        user: {
          name: event.uname,
          uid: event.uid,
          guard_level: event.guardLevel,
          fans_medal_level: event.fansMedalLevel,
          fans_medal_name: event.fansMedalName,
        },
        createAt: Date.now(),
      }
      updateItems((prev) => [...prev, newItem])
    },
  }))
  return persistence.bind(store)
}
