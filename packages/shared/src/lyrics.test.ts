import { expect, it } from 'vitest'

import { findActiveLyricIndex, parseLrc } from './lyrics'

it('parses synchronized lyric and translation tracks', () => {
  const lines = parseLrc('[00:05.00]第一句\n[00:12.50]第二句', '[00:05.00]Line 1')
  expect(lines).toHaveLength(2)
  expect(lines[0]?.translation).toBe('Line 1')
  expect(findActiveLyricIndex(lines, 6000)).toBe(0)
  expect(findActiveLyricIndex(lines, 13000)).toBe(1)
})
