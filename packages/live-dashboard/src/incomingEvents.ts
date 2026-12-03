import { createStore } from 'zustand/vanilla'

import type { DashboardEvent } from './types'

const MAX_INCOMING_EVENTS = 2000

export function createDashboardEventStream() {
  return createStore<{ events: DashboardEvent[]; append: (event: DashboardEvent) => void }>()(
    (set) => ({
      events: [],
      append: (event) =>
        set((state) => {
          if (state.events.some((item) => item.id === event.id)) return state
          return { events: [...state.events.slice(-(MAX_INCOMING_EVENTS - 1)), event] }
        }),
    }),
  )
}

export type DashboardEventStream = ReturnType<typeof createDashboardEventStream>

export const emptyDashboardEventStream = createDashboardEventStream()
