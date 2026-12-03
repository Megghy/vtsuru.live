import { SongPlatform } from '@vtsuru/api/generated'

import { normalizeSongModel, type SongModel } from './types'

const audioExtension = /\.(?:mp3|wav|ogg|flac|m4a|aac|wma|ape)$/i
const artistSeparator = /[/、&]/

export interface LocalSongCandidate {
  song: SongModel
  path: string
  folderTags: string[]
}

function splitFileName(stem: string): [name: string, artist: string] {
  const bracketed = /^(?:\[|【)([^\]】]+)(?:\]|】)(.+)$/.exec(stem)
  if (bracketed) return [bracketed[2]!, bracketed[1]!]
  const quoted = /^([^《<]+)[《<]([^》>]+)[》>]$/.exec(stem)
  if (quoted) return [quoted[2]!, quoted[1]!]
  const spaced = stem.indexOf(' - ')
  const separator = spaced > 0 ? ' - ' : '-'
  const index = stem.indexOf(separator)
  if (index <= 0) return [stem, '']
  const left = stem.slice(0, index)
  const right = stem.slice(index + separator.length)
  return spaced > 0 && artistSeparator.test(right.split(separator)[0]!)
    ? [left, right]
    : [right, left]
}

export function localSongIdentity(song: SongModel): string {
  if (song.from === SongPlatform.Local && song.sourceId)
    return `local:${song.sourceId.replaceAll('\\', '/').toLowerCase()}`
  return songNameIdentity(song)
}

export function songNameIdentity(song: SongModel): string {
  return `name:${song.name.trim().toLowerCase()}`
}

export function scanLocalSongPaths(paths: Iterable<string>, linked: boolean): LocalSongCandidate[] {
  const candidates = new Map<string, LocalSongCandidate>()
  for (const rawPath of paths) {
    const path = rawPath.replaceAll('\\', '/')
    const parts = path.split('/')
    if (
      !path ||
      /^[a-z]:/i.test(path) ||
      parts.some((part) => !part || part === '.' || part === '..')
    )
      continue
    const file = parts.pop()!
    if (!audioExtension.test(file)) continue
    const [title, artists] = splitFileName(file.replace(audioExtension, ''))
    const name = title.trim()
    if (!name) continue
    const author = artists
      .split(artistSeparator)
      .map((value) => value.trim())
      .filter(Boolean)
    const song = {
      ...normalizeSongModel({
        key: path,
        name,
        author: author.length ? author : ['未知'],
        from: linked ? SongPlatform.Local : SongPlatform.Custom,
        sourceId: linked ? rawPath : undefined,
      }),
      language: [],
    }
    const identity = localSongIdentity(song)
    if (!candidates.has(identity)) candidates.set(identity, { song, path, folderTags: parts })
  }
  return [...candidates.values()]
}
