import type { ResponseSongModel } from '@vtsuru/api/generated'
import { getSharedLocalFetcherConnection } from '@vtsuru/platform/rpc'

import { studioGet } from '../../../auth/account'
import type { SongModel } from './types'

export const completionFields = [
  { key: 'cover', label: '封面' },
  { key: 'author', label: '原唱' },
  { key: 'translateName', label: '译名' },
  { key: 'links', label: '试听与外链' },
] as const

export const maxCompletionSongs = 60
export type CompletionField = (typeof completionFields)[number]['key']

type MusicMatch = Pick<
  ResponseSongModel,
  'id' | 'name' | 'author' | 'cover' | 'translateName' | 'url'
>

export interface CompletionDraft {
  song: SongModel
  matchName: string
  matchAuthors: string[]
  labels: string[]
}

function missingAuthor(song: SongModel) {
  return !song.author.some((author) => author.trim() && author !== '未知')
}

export function needsCompletion(song: SongModel, wanted: ReadonlySet<CompletionField>) {
  return (
    (wanted.has('cover') && !song.cover?.trim()) ||
    (wanted.has('author') && missingAuthor(song)) ||
    (wanted.has('translateName') && !song.translateName?.trim()) ||
    (wanted.has('links') && (!song.url?.trim() || !song.externalUrl?.trim()))
  )
}

export function completeSong(
  song: SongModel,
  match: MusicMatch,
  wanted: ReadonlySet<CompletionField>,
): CompletionDraft | null {
  const next = { ...song }
  const labels: string[] = []
  if (wanted.has('cover') && !next.cover?.trim() && match.cover?.trim()) {
    next.cover = match.cover
    labels.push('封面')
  }
  if (wanted.has('author') && missingAuthor(next) && match.author.length) {
    next.author = match.author
    labels.push('原唱')
  }
  if (wanted.has('translateName') && !next.translateName?.trim() && match.translateName?.trim()) {
    next.translateName = match.translateName
    labels.push('译名')
  }
  if (wanted.has('links') && !next.url?.trim() && match.url?.trim()) {
    next.url = match.url
    labels.push('试听')
  }
  if (wanted.has('links') && !next.externalUrl?.trim() && match.id > 0) {
    next.externalUrl = `https://music.163.com/#/song?id=${match.id}`
    labels.push('外链')
  }
  return labels.length
    ? { song: next, matchName: match.name, matchAuthors: match.author, labels }
    : null
}

function musicMatchKey(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

function findMusicMatch(song: SongModel, candidates: MusicMatch[]) {
  const name = musicMatchKey(song.name)
  if (!name) return null
  const artists = new Set(song.author.map(musicMatchKey).filter((key) => key && key !== '未知'))
  return (
    candidates.find(
      (candidate) =>
        musicMatchKey(candidate.name) === name &&
        (!artists.size || candidate.author.some((author) => artists.has(musicMatchKey(author)))),
    ) ?? null
  )
}

export async function createMusicLookup(signal: AbortSignal, isDemoMode: boolean) {
  if (isDemoMode) {
    return (song: SongModel): MusicMatch => ({
      id: 0,
      name: song.name,
      author: ['演示歌手'],
      translateName: `${song.name}（演示译名）`,
    })
  }

  const connection = await getSharedLocalFetcherConnection()
  const status = await connection?.rpc
    .invokeInternal<{ loggedIn: boolean; isValid: boolean }>('music.netease.status')
    .catch(() => null)
  const limit = 10
  return async (song: SongModel) => {
    signal.throwIfAborted()
    const firstKnownArtist = song.author.find((author) => author.trim() && author !== '未知')
    const keyword = [song.name, firstKnownArtist].filter(Boolean).join(' ')
    if (connection && status?.loggedIn && status.isValid) {
      const matches = await connection.rpc
        .invokeInternal<MusicMatch[]>('music.netease.search', { keyword, limit })
        .catch(() => [])
      signal.throwIfAborted()
      const match = findMusicMatch(song, matches)
      if (match) return match
    }
    const candidates = await studioGet<MusicMatch[]>('/api/song-list/search-netease-list', {
      params: { keyword, limit },
      signal,
    })
    return findMusicMatch(song, candidates)
  }
}
