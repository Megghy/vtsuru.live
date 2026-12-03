import type { PublicSongItem } from '../../api/types'
import { conditionLabels } from './SongListCard'

export const songSortOptions = [
  ['default', '默认排序'],
  ['name', '按歌名'],
  ['author', '按歌手'],
  ['popular', '按热度'],
  ['newest', '按最新添加'],
  ['language', '按语言'],
  ['tags', '按标签'],
  ['options', '按点歌条件'],
  ['description', '按备注'],
] as const

type SongSortKey = (typeof songSortOptions)[number][0]

export interface SongSort {
  key: SongSortKey
  direction: 'asc' | 'desc'
}

const collator = new Intl.Collator('zh-CN', { numeric: true })

export function chooseSongSort(key: SongSortKey): SongSort {
  return { key, direction: key === 'popular' || key === 'newest' ? 'desc' : 'asc' }
}

function rawSortValue(
  song: PublicSongItem,
  key: Exclude<SongSortKey, 'default' | 'popular' | 'newest'>,
): string {
  if (key === 'options') return conditionLabels(song).join(' ')
  const value = song[key]
  return Array.isArray(value) ? value.join(' ') : (value ?? '')
}

function createdAtMs(song: PublicSongItem): number {
  const timestamp = song.createTime ?? 0
  return timestamp < 1e12 ? timestamp * 1000 : timestamp
}

function compareSongs(
  left: PublicSongItem,
  right: PublicSongItem,
  key: Exclude<SongSortKey, 'default'>,
): number {
  if (key === 'popular') return (left.requestCount ?? 0) - (right.requestCount ?? 0)
  if (key === 'newest') return createdAtMs(left) - createdAtMs(right)
  return collator.compare(rawSortValue(left, key), rawSortValue(right, key))
}

export function sortSongs(songs: PublicSongItem[], sort: SongSort): PublicSongItem[] {
  const { key, direction } = sort
  if (key === 'default') {
    return songs.toSorted(
      (left, right) => Number(Boolean(right.isPinned)) - Number(Boolean(left.isPinned)),
    )
  }
  const sign = direction === 'asc' ? 1 : -1
  return songs.toSorted(
    (left, right) =>
      sign * compareSongs(left, right, key) || collator.compare(left.name, right.name),
  )
}
