import type { PublicSongItem } from '../../api/types'
import { conditionLabels } from './SongListCard'
import { chooseSongSort, songSortOptions } from './songSort'

export const songOptionFilters = [
  ['all', '全部条件'],
  ['unset', '无限制'],
  ['guard', '大航海专属'],
  ['captain', '舰长'],
  ['admiral', '提督'],
  ['governor', '总督'],
  ['medal', '粉丝牌'],
  ['sc', 'SC 曲目'],
] as const

type RequestFilter = (typeof songOptionFilters)[number][0]

export const defaultSongFilters = {
  keyword: '',
  selectedLang: 'all',
  selectedArtist: null as string | null,
  selectedTag: 'all',
  selectedProficiency: 'all',
  selectedInitial: 'all',
  onlyFavorites: false,
  onlyPlayable: false,
  hideDisabled: false,
  onlyRequestable: false,
  specialFilter: 'all' as RequestFilter,
  sort: chooseSongSort('default'),
}

export type SongFilters = typeof defaultSongFilters

function queryText(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)))
    return String(value)
  return undefined
}

function queryFlag(value: unknown): boolean {
  return value === 1 || value === '1' || value === true
}

export function readSongFilters(search: Record<string, unknown>): SongFilters {
  const key = songSortOptions.find(([id]) => id === search.sort)?.[0] ?? 'default'
  const sort = chooseSongSort(key)
  if (search.dir === 'asc' || search.dir === 'desc') sort.direction = search.dir
  return {
    keyword: queryText(search.q) ?? '',
    selectedLang: queryText(search.lang) || 'all',
    selectedArtist: queryText(search.artist) || null,
    selectedTag: queryText(search.tag) || 'all',
    selectedProficiency: queryText(search.proficiency) || 'all',
    selectedInitial: queryText(search.initial) || 'all',
    onlyFavorites: queryFlag(search.fav),
    onlyPlayable: queryFlag(search.audio),
    hideDisabled: queryFlag(search.avail),
    onlyRequestable: queryFlag(search.req),
    specialFilter: songOptionFilters.find(([id]) => id === search.opt)?.[0] ?? 'all',
    sort,
  }
}

export function writeSongFilters(filters: SongFilters) {
  return {
    q: filters.keyword || undefined,
    artist: filters.selectedArtist ?? undefined,
    lang: filters.selectedLang === 'all' ? undefined : filters.selectedLang,
    tag: filters.selectedTag === 'all' ? undefined : filters.selectedTag,
    proficiency: filters.selectedProficiency === 'all' ? undefined : filters.selectedProficiency,
    initial: filters.selectedInitial === 'all' ? undefined : filters.selectedInitial,
    opt: filters.specialFilter === 'all' ? undefined : filters.specialFilter,
    sort: filters.sort.key === 'default' ? undefined : filters.sort.key,
    dir: filters.sort.key === 'default' ? undefined : filters.sort.direction,
    avail: filters.hideDisabled ? 1 : undefined,
    req: filters.onlyRequestable ? 1 : undefined,
    fav: filters.onlyFavorites ? 1 : undefined,
    audio: filters.onlyPlayable ? 1 : undefined,
  }
}

export function songShareUrl(href: string, filters: SongFilters): string {
  const url = new URL(href)
  const publicOptions = new URLSearchParams()
  for (const key of ['template', 'songTemplate', 'mode']) {
    const value = url.searchParams.get(key)
    if (value !== null) publicOptions.set(key, value)
  }
  for (const [key, value] of Object.entries(
    writeSongFilters({ ...filters, keyword: filters.keyword.trim() }),
  )) {
    if (value !== undefined) publicOptions.set(key, String(value))
  }
  url.search = publicOptions.toString()
  return url.href
}

export function hasSongGuardRequirement(song: PublicSongItem): boolean {
  const options = song.options
  return Boolean(options?.needJianzhang || options?.needTidu || options?.needZongdu)
}

const optionPredicates: Record<RequestFilter, (song: PublicSongItem) => boolean> = {
  all: () => true,
  unset: (song) => conditionLabels(song).length === 0,
  guard: hasSongGuardRequirement,
  captain: (song) => song.options?.needJianzhang === true,
  admiral: (song) => song.options?.needTidu === true,
  governor: (song) => song.options?.needZongdu === true,
  medal: (song) => (song.options?.fanMedalMinLevel ?? 0) > 0,
  sc: (song) => (song.options?.scMinPrice ?? 0) > 0,
}

export function matchesSongOption(song: PublicSongItem, filter: RequestFilter): boolean {
  return optionPredicates[filter](song)
}

export function matchesSongFacet(values: string[] | null | undefined, selected: string): boolean {
  if (selected === 'all') return true
  return selected === '__unset' ? !values?.length : values?.includes(selected) === true
}
