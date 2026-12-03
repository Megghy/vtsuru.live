import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { createSpeechBroadcast } from './speechBroadcast'
import { migrateSpeechSettings } from './speechSettings'

vi.mock('worker-timers', () => ({
  setInterval: (onTick: () => void, delay: number) => globalThis.setInterval(onTick, delay),
  clearInterval: (timer: ReturnType<typeof globalThis.setInterval>) =>
    globalThis.clearInterval(timer),
}))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const config = { enabled: true, intervalMinutes: 1, texts: [' 第一条 ', '', '第二条'] }

it('rotates nonblank lines and neither advances nor accumulates during skipped ticks', () => {
  const speak = vi.fn<(text: string) => void>()
  const available = vi.fn(() => true)
  const broadcast = createSpeechBroadcast(available, speak)
  broadcast.configure(config)
  vi.advanceTimersByTime(59_999)
  expect(speak).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(speak).toHaveBeenLastCalledWith('第一条')
  available.mockReturnValue(false)
  vi.advanceTimersByTime(180_000)
  expect(speak).toHaveBeenCalledTimes(1)
  available.mockReturnValue(true)
  vi.advanceTimersByTime(120_000)
  expect(speak.mock.calls.flat()).toEqual(['第一条', '第二条', '第一条'])
})

it('reschedules settings without leaking timers and removes timers on disposal', () => {
  const speak = vi.fn<(text: string) => void>()
  const broadcast = createSpeechBroadcast(() => true, speak)
  broadcast.configure(config)
  vi.advanceTimersByTime(30_000)
  broadcast.configure({ ...config, intervalMinutes: 2, texts: ['新文案'] })
  vi.advanceTimersByTime(119_999)
  expect(speak).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(speak.mock.calls.flat()).toEqual(['新文案'])
  broadcast.stop()
  broadcast.configure({ ...config, enabled: false })
  broadcast.configure({ ...config, texts: [' '] })
  expect(vi.getTimerCount()).toBe(0)
})

it('preserves the Vue broadcast configuration and clamps the stored interval', () => {
  expect(migrateSpeechSettings({ timedBroadcast: config }, true).timedBroadcast).toEqual(config)
  expect(migrateSpeechSettings({ timedBroadcast: { intervalMinutes: 0 } }).timedBroadcast).toEqual({
    enabled: false,
    intervalMinutes: 1,
    texts: [],
  })
})
