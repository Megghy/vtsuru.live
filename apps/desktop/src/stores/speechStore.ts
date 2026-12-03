import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { desktopKvSet } from '../tauri/storage'
import { danmakuClientStore } from './danmakuClientStore'
import { createSpeechBroadcast } from './speechBroadcast'
import { loadLocalVoices, playSpeech } from './speechPlayback'
import { createSpeechFilter, type SpeechEvent } from './speechRules'
import {
  DEFAULT_SPEECH_SETTINGS,
  readSpeechSettings,
  SPEECH_KEY,
  type SpeechSettings,
} from './speechSettings'

type QueueItem = { id: string; text: string; type?: SpeechEvent }
type HistoryItem = QueueItem & { reason?: string }

interface SpeechState {
  canSpeech: boolean
  isPaused: boolean
  isSpeaking: boolean
  speakingText: string
  voices: Array<{ name: string; lang: string }>
  queue: QueueItem[]
  history: HistoryItem[]
  settings: SpeechSettings
  init: () => Promise<void>
  dispose: () => void
  updateSettings: (patch: Partial<SpeechSettings>) => Promise<void>
  speakText: (text: string) => void
  remove: (id: string) => void
  prioritize: (id: string) => void
  skipCurrent: () => void
  togglePause: () => void
  stopAndClear: () => void
}

export const speechStore = createStore<SpeechState>((set, get) => {
  const filter = createSpeechFilter()
  let active: AbortController | undefined
  let listener: (() => void) | undefined
  let initialization: Promise<void> | undefined
  let revision = 0
  let id = 0
  const broadcast = createSpeechBroadcast(
    () => {
      const { isPaused, queue, canSpeech, settings } = get()
      const hasVoice =
        settings.provider === 'browser' ? canSpeech : settings.customApiUrl.trim() !== ''
      return hasVoice && !isPaused && !active && !queue.length
    },
    (text) => get().speakText(text),
  )

  function record(item: HistoryItem) {
    set(({ history }) => ({ history: [item, ...history].slice(0, 100) }))
  }

  async function pump() {
    const { isPaused, queue, settings, canSpeech } = get()
    const next = queue[0]
    if (isPaused || active || !next) return
    const playback = new AbortController()
    active = playback
    set({ queue: queue.slice(1), isSpeaking: true, speakingText: next.text })
    try {
      await playSpeech(next.text, settings, canSpeech, playback.signal)
      if (!playback.signal.aborted) record(next)
    } catch (error) {
      if (!playback.signal.aborted)
        record({ ...next, reason: error instanceof Error ? error.message : String(error) })
    } finally {
      if (active === playback) {
        active = undefined
        set({ isSpeaking: false, speakingText: '' })
        void pump()
      }
    }
  }

  function enqueue(item: QueueItem) {
    const { settings, queue } = get()
    if (queue.length >= settings.maxQueueSize && settings.queueFullStrategy === 'reject-new') {
      record({ ...item, reason: '队列已满' })
      return
    }
    const waiting = queue.slice()
    while (waiting.length >= settings.maxQueueSize) {
      const index = waiting.reduce(
        (oldest, candidate, i) => (Number(candidate.id) < Number(waiting[oldest]!.id) ? i : oldest),
        0,
      )
      const [removed] = waiting.splice(index, 1)
      record({ ...removed!, reason: '队列已满，已移出最早等待项' })
    }
    const isPriority = (event?: SpeechEvent) =>
      event !== undefined && settings.priorityEvents.includes(event)
    const nextRegular = isPriority(item.type)
      ? waiting.findIndex(({ type }) => !isPriority(type))
      : -1
    waiting.splice(nextRegular < 0 ? waiting.length : nextRegular, 0, item)
    set({ queue: waiting })
    void pump()
  }

  function cancel() {
    active?.abort()
    active = undefined
    set({ isSpeaking: false, speakingText: '' })
  }

  async function initialize(current: number) {
    const settings = await readSpeechSettings()
    if (current !== revision) return
    set({ settings })
    broadcast.configure(settings.timedBroadcast)
    listener = danmakuClientStore.getState().onEvent((event) => {
      const cfg = get().settings
      if (!cfg.enabled) return
      const result = filter.check(event, cfg)
      if (!result) return
      const item = { ...result, id: String(++id) }
      if ('reason' in result) record(item)
      else enqueue(item)
    })
    try {
      const voices = await loadLocalVoices()
      if (current === revision) set({ canSpeech: voices.length > 0, voices })
    } catch {
      if (current === revision) set({ canSpeech: false, voices: [] })
    }
  }

  return {
    canSpeech: false,
    isPaused: false,
    isSpeaking: false,
    speakingText: '',
    voices: [],
    queue: [],
    history: [],
    settings: DEFAULT_SPEECH_SETTINGS,
    init() {
      const current = revision
      return (initialization ??= initialize(current).catch((error) => {
        if (current === revision) initialization = undefined
        throw error
      }))
    },
    dispose() {
      ++revision
      listener?.()
      listener = undefined
      initialization = undefined
      broadcast.stop()
      cancel()
      filter.clear()
      set({ queue: [], history: [], isPaused: false, settings: DEFAULT_SPEECH_SETTINGS })
    },
    async updateSettings(patch) {
      const settings = { ...get().settings, ...patch }
      set({ settings })
      if (patch.timedBroadcast && listener) broadcast.configure(settings.timedBroadcast)
      await desktopKvSet(SPEECH_KEY, settings)
    },
    speakText(text) {
      if (text.trim()) enqueue({ id: String(++id), text: text.trim() })
    },
    remove(id) {
      set(({ queue }) => ({ queue: queue.filter((item) => item.id !== id) }))
    },
    prioritize(id) {
      const { queue } = get()
      const item = queue.find((entry) => entry.id === id)
      if (item) set({ queue: [item, ...queue.filter((entry) => entry.id !== id)] })
    },
    skipCurrent() {
      cancel()
      void pump()
    },
    togglePause() {
      set(({ isPaused }) => ({ isPaused: !isPaused }))
      void pump()
    },
    stopAndClear() {
      set({ queue: [] })
      cancel()
    },
  }
})

export function useSpeechStore<T>(selector: (state: SpeechState) => T): T {
  return useStore(speechStore, selector)
}
