import {
  SongPlatform,
  type AddSongModel,
  type ResponseSongModel,
  type SongRequestOption,
  type UpdateSongModel,
} from '@vtsuru/api/generated'

export interface SongModel {
  key: string
  id: number
  sourceId?: string | null
  name: string
  translateName?: string | null
  author: string[]
  language: string[]
  tags: string[]
  description?: string | null
  from: SongPlatform
  url?: string | null
  externalUrl?: string | null
  cover?: string | null
  isPinned: boolean
  isDisabled: boolean
  sortOrder?: number | null
  proficiency?: string | null
  keyShift?: string | null
  durationMs?: number | null
  keyShiftSemitones?: number | null
  instrumentalUrl?: string | null
  instrumentalPlatform?: SongPlatform
  instrumentalSourceId?: string | null
  lyricSource?: string | null
  lyricSourceId?: string | null
  lyricOffsetMs?: number
  aliases: string[]
  options?: SongRequestOption
  requestCount?: number | null
  finishCount?: number | null
  createTime?: number
  updateTime?: number
}

export interface SongFormValues {
  name: string
  translateName: string
  authorText: string
  language: string
  tagsText: string
  description: string
  proficiency: string
  scMinPrice: number
  needJianzhang: boolean
  needTidu: boolean
  needZongdu: boolean
  fanMedalMinLevel: number
  isPinned: boolean
  isDisabled: boolean
  url: string
}

export const SONG_LANGUAGES = [
  '中文',
  '日语',
  '英语',
  '粤语',
  '韩语',
  '法语',
  '纯音乐',
  '其他',
] as const

export const PROFICIENCY_OPTIONS = ['未标注', '熟练', '拿手', '试唱', '清唱'] as const

export const EMPTY_SONG_FORM: SongFormValues = {
  name: '',
  translateName: '',
  authorText: '',
  language: '中文',
  tagsText: '',
  description: '',
  proficiency: '未标注',
  scMinPrice: 0,
  needJianzhang: false,
  needTidu: false,
  needZongdu: false,
  fanMedalMinLevel: 0,
  isPinned: false,
  isDisabled: false,
  url: '',
}

export function normalizeSongModel(
  raw: Pick<ResponseSongModel, 'name'> & Partial<ResponseSongModel>,
): SongModel {
  const key = raw.key || `song-${raw.id ?? Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  return {
    key,
    id: raw.id ?? -1,
    sourceId: raw.sourceId,
    name: raw.name,
    translateName: raw.translateName ?? null,
    author: Array.isArray(raw.author) ? raw.author : [],
    language: Array.isArray(raw.language) && raw.language.length > 0 ? raw.language : ['中文'],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    description: raw.description ?? null,
    from: raw.from ?? 0,
    url: raw.url ?? null,
    externalUrl: raw.externalUrl ?? null,
    cover: raw.cover ?? null,
    isPinned: Boolean(raw.isPinned),
    isDisabled: Boolean(raw.isDisabled),
    sortOrder: raw.sortOrder ?? null,
    proficiency: raw.proficiency ?? null,
    keyShift: raw.keyShift ?? null,
    durationMs: raw.durationMs,
    keyShiftSemitones: raw.keyShiftSemitones,
    instrumentalUrl: raw.instrumentalUrl,
    instrumentalPlatform: raw.instrumentalPlatform,
    instrumentalSourceId: raw.instrumentalSourceId,
    lyricSource: raw.lyricSource,
    lyricSourceId: raw.lyricSourceId,
    lyricOffsetMs: raw.lyricOffsetMs,
    aliases: Array.isArray(raw.aliases) ? raw.aliases : [],
    options: raw.options
      ? {
          needJianzhang: Boolean(raw.options.needJianzhang),
          needTidu: Boolean(raw.options.needTidu),
          needZongdu: Boolean(raw.options.needZongdu),
          scMinPrice: raw.options.scMinPrice ?? null,
          fanMedalMinLevel: raw.options.fanMedalMinLevel ?? null,
        }
      : undefined,
    requestCount: raw.requestCount ?? 0,
    finishCount: raw.finishCount ?? 0,
    createTime: raw.createTime ?? Date.now(),
    updateTime: raw.updateTime ?? Date.now(),
  }
}

export function songToUpdatePayload(song: SongModel): UpdateSongModel {
  return { key: song.key, song: songToAddPayload(song) }
}

export function songToAddPayload(song: SongModel): AddSongModel {
  return {
    id: song.from === SongPlatform.Custom ? -1 : song.id,
    from: song.from,
    sourceId: song.sourceId,
    name: song.name,
    translateName: song.translateName ?? undefined,
    author: song.author,
    language: song.language,
    tags: song.tags,
    description: song.description ?? undefined,
    url: song.url ?? undefined,
    externalUrl: song.externalUrl ?? undefined,
    cover: song.cover ?? undefined,
    isPinned: song.isPinned,
    isDisabled: song.isDisabled,
    sortOrder: song.sortOrder ?? undefined,
    proficiency: song.proficiency ?? undefined,
    keyShift: song.keyShift ?? undefined,
    durationMs: song.durationMs,
    keyShiftSemitones: song.keyShiftSemitones,
    instrumentalUrl: song.instrumentalUrl,
    instrumentalPlatform: song.instrumentalPlatform,
    instrumentalSourceId: song.instrumentalSourceId,
    lyricSource: song.lyricSource,
    lyricSourceId: song.lyricSourceId,
    lyricOffsetMs: song.lyricOffsetMs,
    aliases: song.aliases,
    options: song.options,
  }
}

export const DEMO_SONGS: SongModel[] = [
  normalizeSongModel({
    key: 'demo-1',
    id: 1472480890,
    from: 1,
    name: '群青',
    author: ['YOASOBI'],
    language: ['日语'],
    tags: ['流行', '高燃'],
    description: '原调演唱，副歌带和声',
    proficiency: '拿手',
    isPinned: true,
    sortOrder: 0,
    url: 'https://music.163.com/#/song?id=1472480890',
    options: { needJianzhang: false, needTidu: false, needZongdu: false, scMinPrice: 30 },
    requestCount: 42,
    finishCount: 39,
  }),
  normalizeSongModel({
    key: 'demo-2',
    id: 1859245776,
    from: 1,
    name: 'Lemon',
    author: ['米津玄师'],
    language: ['日语'],
    tags: ['日剧', '抒情'],
    description: '降半调',
    proficiency: '熟练',
    isPinned: true,
    sortOrder: 1,
    url: 'https://music.163.com/#/song?id=1859245776',
    options: { needJianzhang: true, needTidu: false, needZongdu: false, scMinPrice: 30 },
    requestCount: 36,
    finishCount: 34,
  }),
  normalizeSongModel({
    key: 'demo-3',
    id: -1,
    from: 0,
    name: '富士山下',
    author: ['陈奕迅'],
    language: ['粤语'],
    tags: ['抒情', '经典'],
    description: '',
    proficiency: '熟练',
    isPinned: false,
    sortOrder: 2,
    requestCount: 25,
    finishCount: 24,
  }),
  normalizeSongModel({
    key: 'demo-4',
    id: -1,
    from: 0,
    name: '稻香',
    author: ['周杰伦'],
    language: ['中文'],
    tags: ['轻快', '合唱'],
    proficiency: '拿手',
    isPinned: false,
    sortOrder: 3,
    requestCount: 19,
    finishCount: 18,
  }),
  normalizeSongModel({
    key: 'demo-5',
    id: -1,
    from: 0,
    name: 'Fly Me to the Moon',
    author: ['Frank Sinatra'],
    language: ['英语'],
    tags: ['爵士', '深夜'],
    description: '钢琴伴奏版',
    proficiency: '熟练',
    isPinned: false,
    sortOrder: 4,
    options: {
      needJianzhang: false,
      needTidu: false,
      needZongdu: false,
      scMinPrice: 50,
      fanMedalMinLevel: 10,
    },
    requestCount: 14,
    finishCount: 12,
  }),
  normalizeSongModel({
    key: 'demo-6',
    id: -1,
    from: 0,
    name: '群青 (Live)',
    author: ['YOASOBI'],
    language: ['日语'],
    tags: ['现场版'],
    description: '演示用可合并重复条目',
    proficiency: '试唱',
    isPinned: false,
    sortOrder: 5,
    requestCount: 3,
    finishCount: 2,
  }),
]

export const DEMO_NETEASE_PREVIEW: SongModel[] = [
  normalizeSongModel({
    key: 'ne-1407551413',
    id: 1407551413,
    from: 1,
    name: '夜に駆ける',
    translateName: '奔向夜晚',
    author: ['YOASOBI'],
    language: ['日语'],
    tags: ['J-Pop'],
    url: 'https://music.163.com/#/song?id=1407551413',
  }),
  normalizeSongModel({
    key: 'ne-186016',
    id: 186016,
    from: 1,
    name: '晴天',
    author: ['周杰伦'],
    language: ['中文'],
    tags: ['流行', '经典'],
    url: 'https://music.163.com/#/song?id=186016',
  }),
  normalizeSongModel({
    key: 'ne-496869422',
    id: 496869422,
    from: 1,
    name: '打上花火',
    author: ['DAOKO', '米津玄师'],
    language: ['日语'],
    tags: ['动漫'],
    url: 'https://music.163.com/#/song?id=496869422',
  }),
  normalizeSongModel({
    key: 'ne-2049512697',
    id: 2049512697,
    from: 1,
    name: 'アイドル',
    translateName: 'Idol',
    author: ['YOASOBI'],
    language: ['日语'],
    tags: ['动漫', '高燃'],
    url: 'https://music.163.com/#/song?id=2049512697',
  }),
  normalizeSongModel({
    key: 'ne-1472480890',
    id: 1472480890,
    from: 1,
    name: '群青',
    author: ['YOASOBI'],
    language: ['日语'],
    tags: ['流行'],
    url: 'https://music.163.com/#/song?id=1472480890',
  }),
]
