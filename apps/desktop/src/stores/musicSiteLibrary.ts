import { getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import {
  SongPlatform,
  type ResponseSongModel,
  type SettingMusicRequest,
} from '@vtsuru/api/generated'
import { getApiMusicResolve } from '@vtsuru/api/generated/music'
import { getApiMusicRequestGet } from '@vtsuru/api/generated/music-request'

import { resolveAuthorizedFileUrl } from '../rpc/internalActionRegistry'

export function siteMusicLibraryOptions(accountId?: number) {
  return {
    queryKey: ['desktop', 'music-library', accountId],
    queryFn: async ({ signal }: { signal: AbortSignal }) =>
      unwrapOk(await getApiMusicRequestGet({ signal }), '获取站内曲库失败'),
    staleTime: 30_000,
  }
}

export function isPlayableLibrarySong(song: ResponseSongModel): boolean {
  if (song.isDisabled) return false
  if (song.from === SongPlatform.Local) return Boolean(song.sourceId?.trim())
  if (song.from === SongPlatform.Custom) return Boolean(song.url && /^https?:\/\//i.test(song.url))
  return Boolean(song.sourceId?.trim() || song.id > 0 || song.url?.trim())
}

export function pickIdleSong(
  songs: ResponseSongModel[],
  previous: ResponseSongModel | undefined,
  settings: SettingMusicRequest | undefined,
  advance: boolean,
): ResponseSongModel | undefined {
  const playable = songs.filter(isPlayableLibrarySong)
  const index = previous ? playable.findIndex((song) => song.key === previous.key) : -1
  if (!advance && settings?.repeat === 'repeat-one' && index >= 0) return playable[index]
  if (settings?.shuffle && playable.length > 1) {
    const pool = playable.filter((_, i) => i !== index)
    return pool[Math.floor(Math.random() * pool.length)]
  }
  const next = playable[index + 1]
  return next ?? (advance || settings?.repeat !== 'no-repeat' ? playable[0] : undefined)
}

function toPlaybackUrl(value: string): string {
  const url = new URL(value, getDefaultApiEndpoints().origin)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('播放地址无效')
  return url.href
}

export async function resolveLibraryTrack(song: ResponseSongModel): Promise<string> {
  if (!isPlayableLibrarySong(song)) throw new Error('曲目没有可播放音源')
  if (song.from === SongPlatform.Local) {
    const url = await resolveAuthorizedFileUrl({
      scope: 'music',
      relativePath: song.sourceId ?? undefined,
    })
    if (!url) throw new Error('请授权此曲目所在的本地目录')
    return url
  }
  if (song.from === SongPlatform.Custom && song.url) return toPlaybackUrl(song.url)
  const result = unwrapOk(
    await getApiMusicResolve({
      platform: song.from,
      sourceId: song.sourceId ?? undefined,
      id: song.id > 0 ? song.id : undefined,
      name: song.name,
      artist: song.author?.join(' / '),
      durationMs: song.durationMs ?? undefined,
      allowFallback: false,
    }),
  )
  const stream = result?.proxyStreamUrl || result?.playableUrl || result?.rawUrl || song.url
  if (!stream) throw new Error('未能取得曲目的播放地址')
  return toPlaybackUrl(stream)
}
