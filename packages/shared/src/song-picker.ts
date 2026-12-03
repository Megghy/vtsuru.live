export interface PickerSongItem {
  key: string
  name: string
  author: string[]
  language: string[]
  tags: string[]
  cover?: string | null
  isPinned?: boolean
  isDisabled?: boolean
}

export interface SongDrawRecord {
  drawId: string
  song: PickerSongItem
  candidates: PickerSongItem[]
  drawnAt: number
}

export interface SongPickerState {
  mode: 'marquee' | 'gacha'
  title: string
  theme: 'card' | 'minimal' | 'neon' | 'glass'
  accentColor: string
  fontFamily: string
  selectedLanguage: string
  selectedTag: string
  skipDisabled: boolean
  useDemoSongs: boolean
  scrollSpeed: number
  avoidRecentCount: number
  recentDrawKeys: string[]
  recentHistory: Array<{ key: string; name: string; author: string; drawnAt: number }>
  lastDraw: SongDrawRecord | null
}

export const DEMO_PICKER_SONGS: PickerSongItem[] = [
  {
    key: 'demo_1',
    name: '夜に駆ける',
    author: ['YOASOBI'],
    language: ['日语'],
    tags: ['流行', '节奏'],
    isPinned: true,
  },
  {
    key: 'demo_2',
    name: '晴天',
    author: ['周杰伦'],
    language: ['国语'],
    tags: ['经典', '抒情'],
    isPinned: true,
  },
  {
    key: 'demo_3',
    name: '打上花火',
    author: ['DAOKO', '米津玄師'],
    language: ['日语'],
    tags: ['动漫', '古风'],
  },
  {
    key: 'demo_4',
    name: '起风了',
    author: ['买辣椒也用券'],
    language: ['国语'],
    tags: ['热门', '治愈'],
  },
  {
    key: 'demo_5',
    name: 'Lemon',
    author: ['米津玄師'],
    language: ['日语'],
    tags: ['抒情', '日剧'],
  },
  {
    key: 'demo_6',
    name: '小幸运',
    author: ['田馥甄'],
    language: ['国语'],
    tags: ['校园', '抒情'],
  },
  {
    key: 'demo_7',
    name: 'アイドル (Idol)',
    author: ['YOASOBI'],
    language: ['日语'],
    tags: ['动漫', '高难'],
  },
  {
    key: 'demo_8',
    name: 'Fly Me to the Moon',
    author: ['Frank Sinatra'],
    language: ['英语'],
    tags: ['爵士', '放松'],
  },
  {
    key: 'demo_9',
    name: '光年之外',
    author: ['G.E.M. 邓紫棋'],
    language: ['国语'],
    tags: ['流行', '高音'],
  },
  {
    key: 'demo_10',
    name: '紅蓮華',
    author: ['LiSA'],
    language: ['日语'],
    tags: ['动漫', '燃曲'],
  },
]

export const DEFAULT_SONG_PICKER_STATE: SongPickerState = {
  mode: 'marquee',
  title: '歌单曲库',
  theme: 'card',
  accentColor: '#38bdf8',
  fontFamily: '',
  selectedLanguage: '',
  selectedTag: '',
  skipDisabled: true,
  useDemoSongs: false,
  scrollSpeed: 1,
  avoidRecentCount: 5,
  recentDrawKeys: [],
  recentHistory: [],
  lastDraw: null,
}

export function normalizePickerSong(
  song: Omit<PickerSongItem, 'key' | 'language' | 'isPinned' | 'isDisabled'> & {
    key: string
    id: number
    language?: string[] | null
    isPinned?: boolean | null
    isDisabled?: boolean | null
  },
): PickerSongItem {
  return {
    key: song.key || String(song.id),
    name: song.name,
    author: Array.isArray(song.author)
      ? song.author.map((value) => value.trim()).filter(Boolean)
      : [],
    language: Array.isArray(song.language)
      ? song.language.map((value) => value.trim()).filter(Boolean)
      : [],
    tags: Array.isArray(song.tags) ? song.tags.map((value) => value.trim()).filter(Boolean) : [],
    cover: song.cover ?? null,
    isPinned: Boolean(song.isPinned),
    isDisabled: Boolean(song.isDisabled),
  }
}

export function filterPickerSongs(
  songs: readonly PickerSongItem[],
  options: Pick<SongPickerState, 'selectedLanguage' | 'selectedTag' | 'skipDisabled'>,
): PickerSongItem[] {
  return songs.filter((song) => {
    if (options.skipDisabled && song.isDisabled) return false
    if (options.selectedLanguage && !song.language.includes(options.selectedLanguage)) return false
    if (options.selectedTag && !song.tags.includes(options.selectedTag)) return false
    return true
  })
}

export function extractSongFacets(songs: readonly PickerSongItem[]) {
  const languages = new Set<string>()
  const tags = new Set<string>()
  for (const song of songs) {
    for (const lang of song.language) {
      if (lang.trim()) languages.add(lang.trim())
    }
    for (const tag of song.tags) {
      if (tag.trim()) tags.add(tag.trim())
    }
  }
  return {
    languages: Array.from(languages),
    tags: Array.from(tags),
  }
}

export function pickRandomSong(
  pool: readonly PickerSongItem[],
  recentKeys: readonly string[],
  avoidRecentCount: number,
  random = Math.random,
): Pick<SongDrawRecord, 'song' | 'candidates'> | null {
  if (!pool.length) return null
  const blocked = new Set(recentKeys.slice(0, Math.max(0, avoidRecentCount)))
  const fresh = pool.filter(({ key }) => !blocked.has(key))
  const eligible = fresh.length ? fresh : pool
  const song = eligible[Math.floor(random() * eligible.length)]!
  const candidates = pool.filter(({ key }) => key !== song.key)
  for (let index = 0; index < Math.min(candidates.length, 11); index++) {
    const swapIndex = index + Math.floor(random() * (candidates.length - index))
    ;[candidates[index], candidates[swapIndex]] = [candidates[swapIndex]!, candidates[index]!]
  }
  return { song, candidates: [...candidates.slice(0, 11), song] }
}

export function readSongDraw(value: unknown): SongDrawRecord | null {
  if (!value || typeof value !== 'object') return null
  const { drawId, song, candidates, drawnAt } = value as Partial<SongDrawRecord>
  if (typeof drawId !== 'string' || typeof song?.name !== 'string' || typeof drawnAt !== 'number')
    return null
  return { drawId, song, candidates: Array.isArray(candidates) ? candidates : [song], drawnAt }
}
