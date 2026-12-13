import { describe, expect, it } from 'vitest'

import { detectMediaKindFromFile, formatClockTime, parseBiliPreviewInput } from '../mediaClipEngine'

describe('mediaClipEngine helpers', () => {
  it('parseBiliPreviewInput parses bare bvid and full url with page and startTime', () => {
    expect(parseBiliPreviewInput('BV1xx411c7mD')).toEqual({
      bvid: 'BV1xx411c7mD',
      page: 1,
      startTime: null,
    })

    expect(parseBiliPreviewInput('https://www.bilibili.com/video/BV1ab411c7mZ/?p=2&t=75.9')).toEqual({
      bvid: 'BV1ab411c7mZ',
      page: 2,
      startTime: 75,
    })

    expect(parseBiliPreviewInput('https://example.com/no-bvid')).toBeNull()
  })

  it('detectMediaKindFromFile distinguishes audio, video, and unsupported files', () => {
    expect(detectMediaKindFromFile(new File([], 'asmr.flac', { type: 'audio/flac' }))).toBe('audio')
    expect(detectMediaKindFromFile(new File([], 'clip.mp4', { type: 'video/mp4' }))).toBe('video')
    expect(detectMediaKindFromFile(new File([], 'voice.m4a', { type: '' }))).toBe('audio')
    expect(detectMediaKindFromFile(new File([], 'cover.png', { type: 'image/png' }))).toBeNull()
  })

  it('formatClockTime formats integer and decimal durations', () => {
    expect(formatClockTime(0)).toBe('0:00')
    expect(formatClockTime(65.9)).toBe('1:05')
    expect(formatClockTime(65.45, true)).toBe('1:05.5')
  })
})
