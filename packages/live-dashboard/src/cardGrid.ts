import { createStore } from 'zustand/vanilla'

import { userKeyOf, type DashboardEvent } from './types'

interface CardUser {
  uname: string
  count: number
  lastAt: number
}

interface DanmakuCard {
  text: string
  display: DashboardEvent
  count: number
  lastAt: number
  users: Map<string, CardUser>
}

interface CardGridOptions {
  autoHide: boolean
  autoHideThreshold: number
  autoHideSeconds: number
}

function normalizeCardText(msg: string): string {
  return msg.trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * 卡片模式：固定槽位，相同内容原地累加，满格时覆盖最早沉寂槽位（悬停保护槽除外）。
 */
class CardGrid {
  slots: Array<DanmakuCard | null>
  muted = new Map<string, number>()
  hidden = new Set<string>()
  protectedIndex: number | undefined

  constructor(size: number) {
    this.slots = Array.from({ length: Math.max(4, size) }, () => null)
  }

  resize(size: number): void {
    const safeSize = Math.max(4, size)
    if (safeSize === this.slots.length) return
    this.slots =
      safeSize < this.slots.length
        ? this.slots.slice(0, safeSize)
        : [...this.slots, ...Array.from({ length: safeSize - this.slots.length }, () => null)]
  }

  nextVictim(protectedIdx = this.protectedIndex): number | undefined {
    if (this.slots.includes(null)) return undefined
    let victim: number | undefined
    this.slots.forEach((card, index) => {
      if (index === protectedIdx || !card) return
      const victimCard = victim !== undefined ? this.slots[victim] : undefined
      if (victim === undefined || !victimCard || card.lastAt < victimCard.lastAt) {
        victim = index
      }
    })
    return victim
  }

  ingest(event: DashboardEvent, options: CardGridOptions): void {
    const rawMsg = event.message ?? ''
    const text = normalizeCardText(event.emojiUrl ? `[表情]${rawMsg}` : rawMsg)
    if (!text || this.hidden.has(text)) return

    const mutedUntil = this.muted.get(text)
    if (mutedUntil !== undefined) {
      if (mutedUntil > event.timestamp) return
      this.muted.delete(text)
    }

    const existingIdx = this.slots.findIndex((card) => card?.text === text)
    if (existingIdx >= 0) {
      const card = this.slots[existingIdx]
      if (!card) return
      const users = new Map(card.users)
      const userKey = userKeyOf(event)
      const user = users.get(userKey)
      users.set(userKey, {
        uname: event.username,
        count: (user?.count ?? 0) + 1,
        lastAt: event.timestamp,
      })
      const count = card.count + 1
      if (options.autoHide && count >= options.autoHideThreshold) {
        this.muted.set(text, event.timestamp + options.autoHideSeconds * 1000)
        this.slots[existingIdx] = null
      } else {
        this.slots[existingIdx] = { ...card, count, lastAt: event.timestamp, display: event, users }
      }
      return
    }

    const emptyIdx = this.slots.indexOf(null)
    const targetIdx = emptyIdx >= 0 ? emptyIdx : this.nextVictim()
    if (targetIdx === undefined) return
    this.slots[targetIdx] = {
      text,
      display: event,
      count: 1,
      lastAt: event.timestamp,
      users: new Map([
        [userKeyOf(event), { uname: event.username, count: 1, lastAt: event.timestamp }],
      ]),
    }
  }

  hide(index: number): void {
    const card = this.slots[index]
    if (!card) return
    this.hidden.add(card.text)
    this.slots[index] = null
  }
}

interface CardGridState {
  slots: readonly (DanmakuCard | null)[]
  victim: number | undefined
  ingest: (events: DashboardEvent[], options: CardGridOptions) => void
  resize: (size: number) => void
  hide: (index: number) => void
  protect: (index: number | undefined) => void
}

export function createCardGridStore(initialSize: number) {
  const grid = new CardGrid(initialSize)
  return createStore<CardGridState>((set) => {
    function publish() {
      set({ slots: [...grid.slots], victim: grid.nextVictim() })
    }
    return {
      slots: [...grid.slots],
      victim: undefined,
      ingest: (events, options) => {
        if (!events.length) return
        for (const event of events) grid.ingest(event, options)
        publish()
      },
      resize: (size) => {
        const previous = grid.slots
        grid.resize(size)
        if (previous !== grid.slots) publish()
      },
      hide: (index) => {
        if (!grid.slots[index]) return
        grid.hide(index)
        publish()
      },
      protect: (index) => {
        grid.protectedIndex = index
        set({ victim: grid.nextVictim() })
      },
    }
  })
}
