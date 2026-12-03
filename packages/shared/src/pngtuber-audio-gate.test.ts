import { expect, it } from 'vitest'

import { createAudioGate } from './pngtuber-audio-gate'

it('requires continuous attack and release, retaining the last state between thresholds', () => {
  const gate = createAudioGate()
  const config = { threshold: 20, closeThreshold: 10, attackDelay: 40, releaseDelay: 220 }
  const sample = (volume: number, time: number) => gate.sample(volume, time, config)
  expect(sample(25, 0)).toBe(false)
  expect(sample(15, 30)).toBe(false)
  expect(sample(25, 40)).toBe(false)
  expect(sample(25, 80)).toBe(true)
  expect(sample(15, 500)).toBe(true)
  expect(sample(5, 600)).toBe(true)
  expect(sample(5, 819)).toBe(true)
  expect(sample(5, 820)).toBe(false)
  expect(sample(25, 900)).toBe(false)
  gate.reset()
  expect(sample(25, 950)).toBe(false)
})
