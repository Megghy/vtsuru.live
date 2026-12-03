import { describe, expect, it } from 'vitest'

import {
  DEMO_PICKER_SONGS,
  filterPickerSongs,
  normalizePickerSong,
  pickRandomSong,
} from './song-picker'

describe('song picker library', () => {
  it('normalizes metadata and filters disabled songs by language and tag', () => {
    const normalized = normalizePickerSong({
      id: 42,
      key: '',
      name: 'Track',
      author: [' Artist ', ''],
      tags: [' Pop '],
      language: [' Mandarin '],
      isDisabled: false,
    })
    expect(normalized).toMatchObject({
      key: '42',
      author: ['Artist'],
      language: ['Mandarin'],
      tags: ['Pop'],
    })
    const result = filterPickerSongs(DEMO_PICKER_SONGS, {
      selectedLanguage: '日语',
      selectedTag: '动漫',
      skipDisabled: true,
    })
    expect(result.map(({ key }) => key)).toEqual(['demo_3', 'demo_7', 'demo_10'])
  })

  it('avoids recent results, shuffles reveal candidates, and falls back when all songs are recent', () => {
    const pool = DEMO_PICKER_SONGS.slice(0, 3)
    const pick = pickRandomSong(pool, ['demo_1'], 1, () => 0.99)
    expect(pick?.song.key).toBe('demo_3')
    expect(pick?.candidates).toHaveLength(3)
    expect(pick?.candidates.map(({ key }) => key)).toContain(pick?.song.key)
    expect(pickRandomSong(pool, ['demo_1', 'demo_2', 'demo_3'], 3, () => 0.99)?.song.key).toBe(
      'demo_3',
    )
    expect(pickRandomSong([], [], 0)).toBeNull()
  })
})
