import { SongPlatform } from '@vtsuru/api/generated'
import { isSafeHttpUrl } from '@vtsuru/shared'

import type { PublicSongItem } from '../../api/types'

const audioFile = /\.(?:mp3|flac|ogg|wav|m4a|aac|opus)$/i

export function previewAudioUrl(song: PublicSongItem): string | undefined {
  const source = song.url?.trim()
  if (source && /^https?:\/\//i.test(source) && isSafeHttpUrl(source)) {
    const url = new URL(source)
    if (audioFile.test(url.pathname)) return url.href
    if (url.hostname === 'music.163.com' && url.pathname === '/song/media/outer/url')
      return url.href
  }
  if (song.from === SongPlatform.Netease && song.id > 0) {
    return `https://music.163.com/song/media/outer/url?id=${song.id}.mp3`
  }
  return undefined
}

export function songExternalUrl(song: PublicSongItem): string | undefined {
  const external = song.externalUrl?.trim()
  if (external && isSafeHttpUrl(external)) return external
  if (song.from === SongPlatform.Netease && song.id > 0) {
    return `https://music.163.com/#/song?id=${song.id}`
  }
  if (song.from === SongPlatform.FiveSing && song.id > 0) {
    return `https://5sing.kugou.com/bz/${song.id}.html`
  }
  const source = song.url?.trim()
  if (source && isSafeHttpUrl(source) && !previewAudioUrl(song)) return source
  return undefined
}
