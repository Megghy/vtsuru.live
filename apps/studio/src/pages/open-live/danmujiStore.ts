import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { createStore } from 'zustand/vanilla'

import type { DanmujiPreset } from '../manage/danmuji/types'
import { openLivePersistence } from './openLivePersistence'
import type { OpenLiveScope } from './openLiveScope'

export interface OpenLiveDanmujiConfig {
  preset: DanmujiPreset
  fontSize: number
  opacity: number
  textColor: string
  bubbleColor: string
  showMedal: boolean
  showGift: boolean
  showSc: boolean
  showEnter: boolean
  maxMessages: number
  blockKeywords: string
}

const DEFAULT_DANMUJI: OpenLiveDanmujiConfig = {
  preset: 'classic',
  fontSize: 14,
  opacity: 0.95,
  textColor: '#F8FAFC',
  bubbleColor: '#0F172A',
  showMedal: true,
  showGift: true,
  showSc: true,
  showEnter: false,
  maxMessages: 60,
  blockKeywords: '',
}

type PreviewMessage = Pick<
  DanmakuEventModel,
  | 'id'
  | 'kind'
  | 'uname'
  | 'msg'
  | 'giftName'
  | 'num'
  | 'price'
  | 'fansMedalLevel'
  | 'fansMedalName'
>

type DanmujiState = {
  cfg: OpenLiveDanmujiConfig
  feed: PreviewMessage[]
  updateConfig: (update: (cfg: OpenLiveDanmujiConfig) => OpenLiveDanmujiConfig) => void
  clear: () => void
  receiveEvent: (event: DanmakuEventModel) => void
}

export function createDanmujiStore(scope: OpenLiveScope | null) {
  const persistence = openLivePersistence(
    scope,
    'danmuji',
    { cfg: DEFAULT_DANMUJI },
    { cfg: 'vtsuru:open-live:danmuji:config' },
  )
  const store = createStore<DanmujiState>((set, get) => ({
    ...persistence.initial,
    feed: [],
    updateConfig: (update) => set(({ cfg }) => ({ cfg: update(cfg) })),
    clear: () => set({ feed: [] }),
    receiveEvent: (ev) => {
      const { cfg: c, feed } = get()
      if (ev.kind === 'gift' && !c.showGift) return
      if (ev.kind === 'sc' && !c.showSc) return
      if (ev.kind === 'enter' && !c.showEnter) return

      const blocked = c.blockKeywords
        .split(/\r?\n/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
      const content = `${ev.uname} ${ev.msg ?? ''} ${ev.giftName ?? ''}`.toLowerCase()
      if (blocked.some((kw) => content.includes(kw))) return

      const { id, kind, uname, msg, giftName, num, price, fansMedalLevel, fansMedalName } = ev
      const message: PreviewMessage = {
        id,
        kind,
        uname,
        msg,
        giftName,
        num,
        price,
        fansMedalLevel,
        fansMedalName,
      }
      set({ feed: [...feed, message].slice(-Math.max(10, c.maxMessages)) })
    },
  }))
  return persistence.bind(store)
}
