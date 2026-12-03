import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { clearTimeout, setTimeout } from 'worker-timers'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { playNotificationSound } from '../tauri/notifications'
import { desktopKvSet } from '../tauri/storage'
import { danmakuClientStore } from './danmakuClientStore'
import { createSpeechBroadcast } from './speechBroadcast'
import {
  describeGiftBatch,
  giftBatchKey,
  mergeGiftBatch,
  type SpeechGiftBatch,
} from './speechGiftBatch'
import { loadLocalVoices, playSpeech } from './speechPlayback'
import { createSpeechFilter, type SpeechEvent } from './speechRules'
import {
  DEFAULT_SPEECH_SETTINGS,
  readSpeechSettings,
  SPEECH_KEY,
  type SpeechSettings,
} from './speechSettings'

type QueueItem = { id: string; text: string; type?: SpeechEvent }
type WaitingItem = QueueItem & { batch?: SpeechGiftBatch }
type HistoryItem = QueueItem & { reason?: string }

interface SpeechState {
  canSpeech: boolean
  isPaused: boolean
  isSpeaking: boolean
  speakingText: string
  voices: Array<{ name: string; lang: string }>
  queue: WaitingItem[]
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
  let wake: ReturnType<typeof setTimeout> | undefined
  let listener: (() => void) | undefined
  let initialization: Promise<void> | undefined
  let revision = 0
  let id = 0
  const broadcast = createSpeechBroadcast(
    () => {
      const { isPaused, queue, canSpeech, settings } = get()
      let hasVoice = true
      if (settings.provider === 'browser') hasVoice = canSpeech
      if (settings.provider === 'custom-api') hasVoice = settings.customApiUrl.trim() !== ''
      if (settings.provider === 'openai') hasVoice = settings.openai.apiKey.trim() !== ''
      return hasVoice && !isPaused && !active && !queue.length
    },
    (text) => get().speakText(text),
  )

  function record(item: HistoryItem) {
    set(({ history }) => ({ history: [item, ...history].slice(0, 100) }))
  }

  function clearWake() {
    if (wake === undefined) return
    clearTimeout(wake)
    wake = undefined
  }

  function claimNext(now: number): QueueItem | undefined {
    const { queue, settings } = get()
    let earliest = Infinity
    for (const entry of queue) {
      if (entry.batch && entry.batch.readyAt > now) {
        earliest = Math.min(earliest, entry.batch.readyAt)
        continue
      }
      set(({ queue }) => ({ queue: queue.filter(({ id }) => id !== entry.id) }))
      if (!entry.batch) return entry
      const result = filter.check(entry.batch.event, settings, now)
      if (!result) continue
      const item = { ...result, id: entry.id }
      if (!('reason' in result)) return item
      record(item)
    }
    if (Number.isFinite(earliest)) {
      const scheduled = setTimeout(
        () => {
          if (wake !== scheduled) return
          wake = undefined
          void pump()
        },
        Math.max(1, earliest - Date.now()),
      )
      wake = scheduled
    }
  }

  async function pump() {
    clearWake()
    const { isPaused, settings, canSpeech } = get()
    if (isPaused || active) return
    const next = claimNext(Date.now())
    if (!next) return
    const playback = new AbortController()
    active = playback
    set({ isSpeaking: true, speakingText: next.text })
    try {
      const { notificationSound } = settings
      if (
        next.type &&
        notificationSound.enabled &&
        notificationSound.volume > 0 &&
        notificationSound.events.includes(next.type)
      )
        playNotificationSound('chime', notificationSound.volume)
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

  function enqueue(item: WaitingItem) {
    const { settings, queue } = get()
    if (queue.length >= settings.maxQueueSize && settings.queueFullStrategy === 'reject-new') {
      record({ id: item.id, type: item.type, text: item.text, reason: '队列已满' })
      return
    }
    const waiting = queue.slice()
    while (waiting.length >= settings.maxQueueSize) {
      const index = waiting.reduce(
        (oldest, candidate, i) => (Number(candidate.id) < Number(waiting[oldest]!.id) ? i : oldest),
        0,
      )
      const { id, type, text } = waiting.splice(index, 1)[0]!
      record({ id, type, text, reason: '队列已满，已移出最早等待项' })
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

  function enqueueGift(event: DanmakuEventModel, now: number, delay: number) {
    const { queue } = get()
    const key = giftBatchKey(event)
    const existing = queue.find(({ batch }) => batch?.key === key && batch.readyAt > now)
    if (!existing?.batch) {
      enqueue({
        id: String(++id),
        text: describeGiftBatch(event),
        type: 'gift',
        batch: { event, key, updatedAt: now, readyAt: now + delay * 1000 },
      })
      return
    }
    const batch = mergeGiftBatch(existing.batch, event, now, delay)
    set({
      queue: queue.map((item) =>
        item === existing ? { ...item, batch, text: describeGiftBatch(batch.event) } : item,
      ),
    })
    void pump()
  }

  function onDanmaku(event: DanmakuEventModel) {
    const cfg = get().settings
    if (!cfg.enabled) return
    const now = Date.now()
    const result = filter.check(event, cfg, now, cfg.combineGiftDelay > 0)
    if (!result) return
    if ('batchEvent' in result && result.batchEvent) {
      enqueueGift(result.batchEvent, now, cfg.combineGiftDelay)
      return
    }
    const item = { ...result, id: String(++id) }
    if ('reason' in result) record(item)
    else enqueue(item)
  }

  function cancel() {
    clearWake()
    active?.abort()
    active = undefined
    set({ isSpeaking: false, speakingText: '' })
  }

  async function initialize(current: number) {
    const settings = await readSpeechSettings()
    if (current !== revision) return
    set({ settings })
    broadcast.configure(settings.timedBroadcast)
    listener = danmakuClientStore.getState().onEvent(onDanmaku)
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
      if (patch.combineGiftDelay !== undefined) {
        const delay = settings.combineGiftDelay * 1000
        set(({ queue }) => ({
          queue: queue.map((item) =>
            item.batch
              ? {
                  ...item,
                  batch: { ...item.batch, readyAt: item.batch.updatedAt + delay },
                }
              : item,
          ),
        }))
        void pump()
      }
      await desktopKvSet(SPEECH_KEY, settings)
    },
    speakText(text) {
      if (text.trim()) enqueue({ id: String(++id), text: text.trim() })
    },
    remove(id) {
      set(({ queue }) => ({ queue: queue.filter((item) => item.id !== id) }))
      void pump()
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
