import { unwrapOk } from '@vtsuru/api'
import { SongPlatform, type AddSongModel } from '@vtsuru/api/generated'
import { getApiSongListGetNeteaseList } from '@vtsuru/api/generated/song-list'

import { dispatchInternalAction } from '../rpc/internalActionRegistry'
import { isTauriRuntime } from '../tauri/runtime'

export function parsePlaylistId(input: string): number | undefined {
  const text = input.trim()
  const id = Number((/[?&]id=(\d+)\b/.exec(text) ?? /^(\d+)$/.exec(text))?.[1])
  return Number.isSafeInteger(id) && id > 0 ? id : undefined
}

type PlaylistTrack = Pick<
  AddSongModel,
  'id' | 'name' | 'author' | 'cover' | 'sourceId' | 'durationMs'
>

async function fetchPlaylist(playlistId: number): Promise<PlaylistTrack[]> {
  if (isTauriRuntime()) {
    try {
      const tracks = (await dispatchInternalAction(
        'music.netease.playlist',
        { playlistId },
        false,
      )) as PlaylistTrack[]
      if (tracks?.length) return tracks
    } catch (error) {
      console.warn('本机网易云歌单读取失败，改用站内解析', error)
    }
  }
  return (
    unwrapOk(await getApiSongListGetNeteaseList({ id: playlistId }), '获取网易云歌单失败') ?? []
  )
}

export async function resolveNeteasePlaylist(playlistId: number): Promise<AddSongModel[]> {
  const tracks = await fetchPlaylist(playlistId)
  return [...new Map(tracks.map((track) => [track.id, track])).values()].map((track) => ({
    id: track.id,
    name: track.name,
    author: track.author,
    from: SongPlatform.Netease,
    sourceId: track.sourceId || String(track.id),
    cover: track.cover,
    durationMs: track.durationMs,
  }))
}
