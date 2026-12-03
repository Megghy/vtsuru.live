import type { PublicSongItem } from '../../api/types'

const PINYIN_BOUNDARIES: ReadonlyArray<readonly [string, string]> = [
  ['A', '阿'],
  ['B', '芭'],
  ['C', '擦'],
  ['D', '搭'],
  ['E', '蛾'],
  ['F', '发'],
  ['G', '噶'],
  ['H', '哈'],
  ['J', '击'],
  ['K', '喀'],
  ['L', '垃'],
  ['M', '妈'],
  ['N', '拿'],
  ['O', '哦'],
  ['P', '啪'],
  ['Q', '期'],
  ['R', '然'],
  ['S', '撒'],
  ['T', '塌'],
  ['W', '挖'],
  ['X', '昔'],
  ['Y', '压'],
  ['Z', '匝'],
]

const ZH_COLLATOR = new Intl.Collator('zh-CN')

const hanInitials = new Map<string, string>()

function getHanInitial(character: string): string {
  const known = hanInitials.get(character)
  if (known !== undefined) return known
  let initial = ''
  if (/[\u4e00-\u9fff]/.test(character)) {
    for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i -= 1) {
      const boundary = PINYIN_BOUNDARIES[i]
      if (boundary && ZH_COLLATOR.compare(character, boundary[1]) >= 0) {
        initial = boundary[0].toLowerCase()
        break
      }
    }
  }
  hanInitials.set(character, initial)
  return initial
}

export function getSongInitial(name: string): string {
  const first = name.trim().charAt(0)
  if (/[a-z]/i.test(first)) return first.toUpperCase()
  return getHanInitial(first).toUpperCase() || '#'
}

const searchIndex = new WeakMap<PublicSongItem, { text: string; initials: string[] }>()

function getSearchIndex(song: PublicSongItem) {
  const existing = searchIndex.get(song)
  if (existing) return existing
  const names = [song.name, song.translateName ?? '', ...song.author, ...(song.aliases ?? [])]
  const text = [...names, ...song.tags, ...(song.language ?? []), song.description ?? '']
    .join(' ')
    .toLowerCase()
  const initials = names.map((name) =>
    (name.toLowerCase().match(/[a-z0-9\u4e00-\u9fff]/g) ?? [])
      .map((character) => (/[a-z0-9]/.test(character) ? character : getHanInitial(character)))
      .join(''),
  )
  const next = { text, initials }
  searchIndex.set(song, next)
  return next
}

export function filterSongText(songs: PublicSongItem[], keyword: string): PublicSongItem[] {
  if (!keyword) return songs
  const compact = keyword.replace(/\s+/g, '')
  const matchInitials = /^[a-z0-9]+$/.test(compact)
  return songs.filter((song) => {
    const { text, initials } = getSearchIndex(song)
    return (
      text.includes(keyword) || (matchInitials && initials.some((value) => value.includes(compact)))
    )
  })
}
