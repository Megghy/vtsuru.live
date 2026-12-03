import { normalizePickerSong } from '@vtsuru/shared'

import { unwrapOk } from './client'
import { getApiSongListGet } from './generated/song-list/song-list'

export async function fetchObsSongList(userId: string, signal: AbortSignal) {
  return (unwrapOk(await getApiSongListGet({ id: userId }, { signal })) ?? []).map(
    normalizePickerSong,
  )
}
