import { describe, expect, it } from 'vitest'

import {
  buildBiliPlayerUrl,
  buildBiliVideoUrl,
  getEffectiveVideoStartTime,
  normalizeVideoStartTime,
} from '@/shared/utils/videoCollect'

describe('videoCollect startTime helpers', () => {
  it('normalizes valid startTime seconds and drops zero or invalid values', () => {
    expect(normalizeVideoStartTime(95)).toBe(95)
    expect(normalizeVideoStartTime(95.9)).toBe(95)
    expect(normalizeVideoStartTime(0)).toBeUndefined()
    expect(normalizeVideoStartTime(-10)).toBeUndefined()
    expect(normalizeVideoStartTime(null)).toBeUndefined()
    expect(normalizeVideoStartTime(undefined)).toBeUndefined()
    expect(normalizeVideoStartTime(90000)).toBeUndefined()
  })

  it('builds bilibili web and player urls with page and t parameters', () => {
    expect(buildBiliVideoUrl('BV1xx411c7mD', 1, 95)).toBe('https://www.bilibili.com/video/BV1xx411c7mD?t=95')
    expect(buildBiliVideoUrl('BV1xx411c7mD', 2, 95)).toBe('https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=95')
    expect(buildBiliVideoUrl('BV1xx411c7mD', 1, 0)).toBe('https://www.bilibili.com/video/BV1xx411c7mD')

    expect(buildBiliPlayerUrl('BV1xx411c7mD', 2, 95)).toBe(
      'https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&page=2&t=95&as_wide=1&high_quality=1&danmaku=0&autoplay=1',
    )
    expect(buildBiliPlayerUrl('BV1xx411c7mD', 1, null)).toBe(
      'https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&page=1&as_wide=1&high_quality=1&danmaku=0&autoplay=1',
    )
  })

  it('uses video-level startTime as single source of truth and respects null/0', () => {
    expect(getEffectiveVideoStartTime({ startTime: 60 })).toBe(60)
    expect(getEffectiveVideoStartTime({ startTime: null })).toBeUndefined()
    expect(getEffectiveVideoStartTime({ startTime: 0 })).toBeUndefined()
  })
})
