import type { LiveLotteryUserInfo } from '@vtsuru/api/generated'
import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { createStore } from 'zustand/vanilla'

import {
  DEFAULT_LIVE_LOTTERY_OPTION,
  getLiveLotteryUserKey,
  isLiveUserValid,
  STORAGE_KEY_LIVE_HISTORY,
  STORAGE_KEY_LIVE_OPTION,
  type LiveLotteryHistoryItem,
  type LiveLotteryOption,
} from '../manage/lottery/types'
import { openLivePersistence } from './openLivePersistence'
import type { OpenLiveScope } from './openLiveScope'

type LotteryState = {
  option: LiveLotteryOption
  history: LiveLotteryHistoryItem[]
  users: LiveLotteryUserInfo[]
  winners: LiveLotteryUserInfo[]
  isCapturing: boolean
  updateOption: (update: (option: LiveLotteryOption) => LiveLotteryOption) => void
  updateUsers: (update: (users: LiveLotteryUserInfo[]) => LiveLotteryUserInfo[]) => void
  updateHistory: (update: (history: LiveLotteryHistoryItem[]) => LiveLotteryHistoryItem[]) => void
  setWinners: (winners: LiveLotteryUserInfo[]) => void
  toggleCapture: () => void
  resetPool: () => void
  receiveEvent: (event: DanmakuEventModel) => void
}

export function createLotteryStore(scope: OpenLiveScope | null) {
  const persistence = openLivePersistence(
    scope,
    'lottery',
    { option: DEFAULT_LIVE_LOTTERY_OPTION, history: [] as LiveLotteryHistoryItem[] },
    { option: STORAGE_KEY_LIVE_OPTION, history: STORAGE_KEY_LIVE_HISTORY },
  )
  const store = createStore<LotteryState>((set, get) => ({
    ...persistence.initial,
    users: [],
    winners: [],
    isCapturing: true,
    updateOption: (update) => set(({ option }) => ({ option: update(option) })),
    updateUsers: (update) => set(({ users }) => ({ users: update(users) })),
    updateHistory: (update) => set(({ history }) => ({ history: update(history) })),
    setWinners: (winners) => set({ winners }),
    toggleCapture: () => set(({ isCapturing }) => ({ isCapturing: !isCapturing })),
    resetPool: () => set({ users: [], winners: [] }),
    receiveEvent: (event) => {
      const { isCapturing, option, users } = get()
      if (!isCapturing) return
      if (option.type === 'danmaku' && event.kind !== 'danmaku') return
      if (option.type === 'gift' && event.kind !== 'gift') return

      const candidate: LiveLotteryUserInfo = {
        uId: event.uid,
        openId: event.openId ?? '',
        name: event.uname,
        avatar: event.uface ?? '',
        fans_medal_level: event.fansMedalLevel ?? 0,
        fans_medal_name: event.fansMedalName ?? '',
        fans_medal_wearing_status: Boolean(event.fansMedalWearing),
        guard_level: event.guardLevel ?? 0,
      }
      const key = getLiveLotteryUserKey(candidate)
      if (!key) return
      if (users.some((u) => getLiveLotteryUserKey(u) === key)) return
      if (!isLiveUserValid(candidate, event, option)) return

      set({ users: [...users, candidate] })
    },
  }))
  return persistence.bind(store)
}
