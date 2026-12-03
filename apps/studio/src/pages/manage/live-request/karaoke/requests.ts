import { getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import { SongPlatform, type MusicLyricResult, type ResponseSongModel } from '@vtsuru/api/generated'
import {
  getApiMusicLyric,
  getApiMusicResolve,
  getApiMusicSearchInstrumental,
} from '@vtsuru/api/generated/music'
import { desktopFsResolveFileUrl } from '@vtsuru/platform/rpc'

import type { LiveRequestItem } from '../types'

export interface Accompaniment {
  key: string
  name: string
  artist?: string
  platform: SongPlatform
  sourceId?: string
  id?: number
  url?: string
  durationMs?: number
}

export const platformLabels: Record<SongPlatform, string> = {
  [SongPlatform.Custom]: '直链',
  [SongPlatform.Netease]: '网易云',
  [SongPlatform.FiveSing]: '5sing',
  [SongPlatform.Kugou]: '酷狗',
  [SongPlatform.Bilibili]: 'B站',
  [SongPlatform.Kuwo]: '酷我',
  [SongPlatform.Migu]: '咪咕',
  [SongPlatform.Local]: '本地',
}

export function boundAccompaniment(song?: ResponseSongModel): Accompaniment | null {
  if (!song?.instrumentalUrl && !song?.instrumentalSourceId) return null
  const bvid = song.instrumentalUrl?.match(/(BV[0-9A-Za-z]{10})/i)?.[1]
  return {
    key: 'bound',
    name: `${song.name}（已绑定）`,
    artist: song.author.join(' / '),
    platform: song.instrumentalPlatform ?? (bvid ? SongPlatform.Bilibili : SongPlatform.Custom),
    sourceId: song.instrumentalSourceId ?? bvid,
    url: song.instrumentalUrl ?? undefined,
    durationMs: song.durationMs ?? undefined,
  }
}

export async function searchAccompaniments(
  keyword: string,
  artist: string | undefined,
  signal: AbortSignal,
): Promise<Accompaniment[]> {
  const rows = unwrapOk(
    await getApiMusicSearchInstrumental({ keyword, artist, limit: 24 }, { signal }),
  )
  return (rows ?? []).map((song) => ({
    key: `${song.from}:${song.sourceId ?? song.id}`,
    name: song.name,
    artist: song.author.join(' / '),
    platform: song.from,
    sourceId: song.sourceId ?? undefined,
    id: song.id || undefined,
    url: song.url ?? undefined,
    durationMs: song.durationMs ?? undefined,
  }))
}

export async function getKaraokeLyric(
  request: LiveRequestItem,
  signal: AbortSignal,
): Promise<MusicLyricResult | null> {
  const { song } = request
  const platform =
    Object.entries(SongPlatform).find(
      ([name, id]) =>
        name.toLowerCase() === song?.lyricSource?.toLowerCase() || String(id) === song?.lyricSource,
    )?.[1] ?? song?.from
  return unwrapOk(
    await getApiMusicLyric(
      {
        platform,
        sourceId: song?.lyricSourceId ?? song?.sourceId ?? undefined,
        id: song?.id || undefined,
        name: request.songName,
        artist: song?.author.join(' / '),
        durationMs: song?.durationMs ?? undefined,
      },
      { signal },
    ),
  )
}

export async function resolveAccompaniment(
  source: Accompaniment,
  signal: AbortSignal,
): Promise<{ url: string; processable: boolean }> {
  if (source.platform === SongPlatform.Local) {
    const url = await desktopFsResolveFileUrl({ scope: 'music', relativePath: source.sourceId })
    if (!url) throw new Error('请在桌面客户端授权此伴奏所在目录')
    return { url, processable: true }
  }
  if (source.platform === SongPlatform.Custom && source.url && /^https?:\/\//i.test(source.url))
    return { url: source.url, processable: new URL(source.url).origin === location.origin }
  const { platform, sourceId, id, name, artist, durationMs } = source
  const result = unwrapOk(
    await getApiMusicResolve(
      { platform, sourceId, id, name, artist, durationMs, allowFallback: false },
      { signal },
    ),
  )
  const proxy = result?.proxyStreamUrl
  const url = proxy || result?.playableUrl || result?.rawUrl
  if (!url) throw new Error('未能获取该伴奏的可播放音频')
  const absolute = new URL(url, getDefaultApiEndpoints().origin)
  if (absolute.protocol !== 'http:' && absolute.protocol !== 'https:')
    throw new Error('播放地址无效')
  return { url: absolute.href, processable: Boolean(proxy) || absolute.origin === location.origin }
}
