import type { DanmakuEventModel } from '@vtsuru/danmaku'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { speechStore } from './speechStore'

const { emit, play, save, chime } = vi.hoisted(() => ({
  emit: { event: undefined as ((event: DanmakuEventModel) => void) | undefined },
  play: vi.fn(async (_text: string) => {}),
  save: vi.fn(async () => {}),
  chime: vi.fn(),
}))

vi.mock('../tauri/notifications', () => ({ playNotificationSound: chime }))
vi.mock('../tauri/storage', () => ({
  desktopKvGet: async () => null,
  readPreviousDesktopKv: async () => null,
  desktopKvSet: save,
}))
vi.mock('./speechPlayback', () => ({
  loadLocalVoices: async () => [{ name: 'voice', lang: 'zh' }],
  playSpeech: play,
}))
vi.mock('./danmakuClientStore', () => ({
  danmakuClientStore: {
    getState: () => ({
      onEvent(listener: (event: DanmakuEventModel) => void) {
        emit.event = listener
        return () => {
          emit.event = undefined
        }
      },
    }),
  },
}))
vi.mock('worker-timers', () => ({
  setTimeout: (callback: () => void, delay: number) => globalThis.setTimeout(callback, delay),
  clearTimeout: (id: ReturnType<typeof globalThis.setTimeout>) => globalThis.clearTimeout(id),
}))

const gift: DanmakuEventModel = {
  id: 'gift',
  kind: 'gift',
  roomId: 7,
  timestamp: 0,
  uid: 42,
  uname: '小满',
  guardLevel: 0,
  giftName: '小花花',
  giftId: 17,
  price: 0.6,
  num: 1,
}

beforeEach(async () => {
  vi.useFakeTimers({ now: 0 })
  play.mockClear()
  chime.mockClear()
  await speechStore.getState().init()
  await speechStore.getState().updateSettings({ enabled: true, combineGiftDelay: 2 })
})

afterEach(() => {
  speechStore.getState().dispose()
  vi.useRealTimers()
})

it('plays ready messages first and evaluates conditional templates and the price floor on the total', async () => {
  const { templates } = speechStore.getState().settings
  await speechStore.getState().updateSettings({
    templates: {
      ...templates,
      gift: {
        rules: [
          {
            template: '{count} 份，合计 {price} 元',
            conditions: [
              { field: 'price', op: '>=', value: 1 },
              { field: 'count', op: '>=', value: 2 },
            ],
          },
        ],
      },
    },
  })
  emit.event!(gift)
  await vi.advanceTimersByTimeAsync(1000)
  emit.event!({ ...gift, id: 'message', kind: 'danmaku', msg: '先读这条' })
  emit.event!({ ...gift, id: 'gift-2' })
  expect(speechStore.getState().queue.map(({ text }) => text)).toEqual(['小满 · 小花花 × 2'])
  await vi.advanceTimersByTimeAsync(1999)
  expect(play.mock.calls.map(([text]) => text)).toEqual(['小满 说 先读这条'])
  await vi.advanceTimersByTimeAsync(1)
  expect(play.mock.calls.map(([text]) => text)).toEqual(['小满 说 先读这条', '2 份，合计 1.2 元'])
})

it('isolates gifts by room, sender, gift identity and expired windows and clears pending timers', async () => {
  const store = speechStore.getState()
  store.togglePause()
  emit.event!(gift)
  emit.event!({ ...gift, id: 'sender', uid: 43 })
  emit.event!({ ...gift, id: 'room', roomId: 9 })
  emit.event!({ ...gift, id: 'gift-id', giftId: 22 })
  await vi.advanceTimersByTimeAsync(2000)
  emit.event!({ ...gift, id: 'expired' })
  expect(speechStore.getState().queue).toHaveLength(5)
  store.stopAndClear()
  store.togglePause()
  emit.event!({ ...gift, price: 2 })
  expect(vi.getTimerCount()).toBe(1)
  store.remove(speechStore.getState().queue[0]!.id)
  expect(vi.getTimerCount()).toBe(0)
  expect(play).not.toHaveBeenCalled()
})

it('chimes once for a selected event when playback starts, not at enqueue or for manual speech', async () => {
  const store = speechStore.getState()
  await store.updateSettings({
    notificationSound: { enabled: true, events: ['gift'], volume: 0.3 },
  })
  store.togglePause()
  emit.event!(gift)
  emit.event!({ ...gift, id: 'gift-2' })
  store.speakText('试听')
  await vi.advanceTimersByTimeAsync(2000)
  expect(chime).not.toHaveBeenCalled()
  store.togglePause()
  await vi.advanceTimersByTimeAsync(0)
  expect(chime.mock.calls).toEqual([['chime', 0.3]])
  expect(play).toHaveBeenCalledTimes(2)
  await store.updateSettings({
    notificationSound: { enabled: true, events: ['message'], volume: 0 },
  })
  emit.event!({ ...gift, id: 'message', kind: 'danmaku', msg: '静音' })
  await vi.advanceTimersByTimeAsync(0)
  expect(chime).toHaveBeenCalledTimes(1)
  expect(play).toHaveBeenCalledTimes(3)
})
