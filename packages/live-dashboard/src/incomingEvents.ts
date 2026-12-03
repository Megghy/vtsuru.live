import { createStore } from 'zustand/vanilla'

import type { DashboardEvent } from './types'

const MAX_INCOMING_EVENTS = 2000
const BATCH_WINDOW_MS = 16

interface IncomingEventsState {
  events: readonly DashboardEvent[]
  append: (event: DashboardEvent) => void
}

export function createDashboardEventStream() {
  // Evict as events arrive so an ID can be accepted again within the same batch.
  let buffer: DashboardEvent[] = []
  let ids = new Set<string>()
  let nextIndex = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const { getState, getInitialState, setState, subscribe } = createStore<IncomingEventsState>()(
    () => ({ events: [], append }),
  )

  function publish() {
    timer = undefined
    const oldestIndex = buffer.length === MAX_INCOMING_EVENTS ? nextIndex : 0
    const events = oldestIndex
      ? buffer.slice(oldestIndex).concat(buffer.slice(0, oldestIndex))
      : buffer.slice()
    setState({ events })
  }

  function append(event: DashboardEvent) {
    if (ids.has(event.id)) return
    const evicted = buffer[nextIndex]
    if (evicted) ids.delete(evicted.id)
    buffer[nextIndex] = event
    ids.add(event.id)
    nextIndex = (nextIndex + 1) % MAX_INCOMING_EVENTS
    timer ??= setTimeout(publish, BATCH_WINDOW_MS)
  }

  function cancelPending() {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    buffer = getState().events.slice()
    ids = new Set(buffer.map((event) => event.id))
    nextIndex = buffer.length % MAX_INCOMING_EVENTS
  }

  return { getState, getInitialState, subscribe, cancelPending }
}

export type DashboardEventStream = ReturnType<typeof createDashboardEventStream>

export const emptyDashboardEventStream = createDashboardEventStream()
