import type { OverlaySurfaceStyle } from '@vtsuru/ui'

export const SONG_PLATFORM = {
  Custom: 0,
  Netease: 1,
  FiveSing: 2,
  Kugou: 3,
  Bilibili: 4,
  Kuwo: 5,
  Migu: 6,
  Local: 7,
} as const

export type MusicSearchPlatform = 'netease' | 'kugou' | 'bilibili' | 'fivesing'

export const SEARCH_PLATFORM_OPTIONS: ReadonlyArray<{ value: MusicSearchPlatform; label: string }> =
  [
    { value: 'netease', label: '网易云' },
    { value: 'kugou', label: '酷狗' },
    { value: 'bilibili', label: 'B站' },
    { value: 'fivesing', label: '5sing' },
  ]

export const OBS_STYLE_OPTIONS: ReadonlyArray<{ value: OverlaySurfaceStyle; label: string }> = [
  { value: 'classic', label: '经典深色 (classic)' },
  { value: 'fresh', label: '清新浅色 (fresh)' },
  { value: 'minimal', label: '极简线条 (minimal)' },
  { value: 'glass', label: '毛玻璃 (glass)' },
  { value: 'transparent', label: '纯透明描边 (transparent)' },
]

export interface SongModel {
  key: string
  id: number
  sourceId?: string | null
  name: string
  translateName?: string | null
  author: string[]
  from: number
  url?: string | null
  cover?: string | null
  durationMs?: number | null
  isDisabled?: boolean | null
  aliases: string[]
  tags: string[]
  lyricOffsetMs: number
  createTime: number
  updateTime: number
}

export interface DanmakuRequester {
  name: string
  uid?: number | null
  oid?: string | null
  guard_level: number
  fans_medal_level: number
  fans_medal_name: string
  fans_medal_wearing_status: boolean
  face: string
}

export interface WaitingMusicItem {
  requestId: string
  from: DanmakuRequester
  music: SongModel
  isPinned: boolean
  addedAt: number
}

export interface MusicHistoryItem {
  id: string
  from: DanmakuRequester
  music: SongModel
  status: 'played' | 'cancelled'
  time: number
}

export interface CooldownEntry {
  userKey: string
  name: string
  expiresAt: number
}

export type RepeatMode = 'repeat-all' | 'repeat-one' | 'no-repeat'

export interface FullMusicRequestSettings {
  enabled: boolean
  orderPrefix: string
  platform: MusicSearchPlatform
  autoFallbackPlatform: boolean
  orderCooldown: number
  orderMusicFirst: boolean
  playMusicWhenFree: boolean
  repeat: RepeatMode
  shuffle: boolean
  volume: number
  blacklist: string[]
  obsTitle: string
  hideWhenEmpty: boolean
  obsMaxDisplayCount: number
  showIdlePlaybackInObs: boolean
  maxWaitingSize: number
  maxSongsPerUser: number
  preventDuplicateInQueue: boolean
  onlyAllowLibrary: boolean
  requireFansMedal: boolean
  minFansMedalLevel: number
  guardIgnoreCooldown: boolean
  guardAutoPin: boolean
  allowSkipCommand: boolean
  skipPrefix: string
  allowCancelCommand: boolean
  cancelPrefix: string
}

function createDefaultFullMusicRequestSettings(): FullMusicRequestSettings {
  return {
    enabled: true,
    orderPrefix: '点歌',
    platform: 'netease',
    autoFallbackPlatform: true,
    orderCooldown: 600,
    orderMusicFirst: true,
    playMusicWhenFree: true,
    repeat: 'repeat-all',
    shuffle: true,
    volume: 0.5,
    blacklist: [],
    obsTitle: '点歌机',
    hideWhenEmpty: false,
    obsMaxDisplayCount: 0,
    showIdlePlaybackInObs: false,
    maxWaitingSize: 50,
    maxSongsPerUser: 0,
    preventDuplicateInQueue: true,
    onlyAllowLibrary: false,
    requireFansMedal: false,
    minFansMedalLevel: 0,
    guardIgnoreCooldown: false,
    guardAutoPin: false,
    allowSkipCommand: false,
    skipPrefix: '切歌',
    allowCancelCommand: true,
    cancelPrefix: '取消点歌',
  }
}

function normalizeMusicSearchPlatform(
  raw: string | null | undefined,
  fallback: MusicSearchPlatform = 'netease',
): MusicSearchPlatform {
  const val = raw?.trim().toLowerCase()
  if (val === 'netease' || val === 'kugou' || val === 'bilibili' || val === 'fivesing') {
    return val
  }
  return fallback
}

export function normalizeFullMusicRequestSettings(
  raw: Partial<FullMusicRequestSettings> | Record<string, unknown> | null | undefined,
): FullMusicRequestSettings {
  const base = createDefaultFullMusicRequestSettings()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>

  const repeatRaw = rec.repeat
  const repeat: RepeatMode =
    repeatRaw === 'repeat-one' || repeatRaw === 'no-repeat' || repeatRaw === 'repeat-all'
      ? repeatRaw
      : base.repeat

  const legacyVol = typeof rec.defaultVolume === 'number' ? rec.defaultVolume / 100 : undefined
  const rawVol = typeof rec.volume === 'number' ? rec.volume : (legacyVol ?? base.volume)

  const rawMaxWaiting =
    typeof rec.maxWaitingSize === 'number'
      ? rec.maxWaitingSize
      : typeof rec.maxQueue === 'number'
        ? rec.maxQueue
        : base.maxWaitingSize

  return {
    enabled: typeof rec.enabled === 'boolean' ? rec.enabled : base.enabled,
    orderPrefix:
      typeof rec.orderPrefix === 'string' && rec.orderPrefix.trim()
        ? rec.orderPrefix.trim()
        : base.orderPrefix,
    platform: normalizeMusicSearchPlatform(
      typeof rec.platform === 'string' ? rec.platform : undefined,
      base.platform,
    ),
    autoFallbackPlatform:
      typeof rec.autoFallbackPlatform === 'boolean'
        ? rec.autoFallbackPlatform
        : base.autoFallbackPlatform,
    orderCooldown:
      typeof rec.orderCooldown === 'number'
        ? Math.max(0, Math.min(3600, rec.orderCooldown))
        : base.orderCooldown,
    orderMusicFirst:
      typeof rec.orderMusicFirst === 'boolean' ? rec.orderMusicFirst : base.orderMusicFirst,
    playMusicWhenFree:
      typeof rec.playMusicWhenFree === 'boolean' ? rec.playMusicWhenFree : base.playMusicWhenFree,
    repeat,
    shuffle: typeof rec.shuffle === 'boolean' ? rec.shuffle : base.shuffle,
    volume: Math.min(1, Math.max(0, Number.isFinite(rawVol) ? rawVol : base.volume)),
    blacklist: Array.isArray(rec.blacklist)
      ? rec.blacklist.filter(
          (item): item is string => typeof item === 'string' && item.trim() !== '',
        )
      : [],
    obsTitle:
      typeof rec.obsTitle === 'string' && rec.obsTitle.trim() ? rec.obsTitle.trim() : base.obsTitle,
    hideWhenEmpty: typeof rec.hideWhenEmpty === 'boolean' ? rec.hideWhenEmpty : base.hideWhenEmpty,
    obsMaxDisplayCount:
      typeof rec.obsMaxDisplayCount === 'number'
        ? Math.max(0, Math.min(50, rec.obsMaxDisplayCount))
        : base.obsMaxDisplayCount,
    showIdlePlaybackInObs:
      typeof rec.showIdlePlaybackInObs === 'boolean'
        ? rec.showIdlePlaybackInObs
        : base.showIdlePlaybackInObs,
    maxWaitingSize: Math.max(0, Math.min(200, rawMaxWaiting)),
    maxSongsPerUser:
      typeof rec.maxSongsPerUser === 'number'
        ? Math.max(0, Math.min(20, rec.maxSongsPerUser))
        : base.maxSongsPerUser,
    preventDuplicateInQueue:
      typeof rec.preventDuplicateInQueue === 'boolean'
        ? rec.preventDuplicateInQueue
        : base.preventDuplicateInQueue,
    onlyAllowLibrary:
      typeof rec.onlyAllowLibrary === 'boolean' ? rec.onlyAllowLibrary : base.onlyAllowLibrary,
    requireFansMedal:
      typeof rec.requireFansMedal === 'boolean' ? rec.requireFansMedal : base.requireFansMedal,
    minFansMedalLevel:
      typeof rec.minFansMedalLevel === 'number'
        ? Math.max(0, Math.min(40, rec.minFansMedalLevel))
        : base.minFansMedalLevel,
    guardIgnoreCooldown:
      typeof rec.guardIgnoreCooldown === 'boolean'
        ? rec.guardIgnoreCooldown
        : base.guardIgnoreCooldown,
    guardAutoPin: typeof rec.guardAutoPin === 'boolean' ? rec.guardAutoPin : base.guardAutoPin,
    allowSkipCommand:
      typeof rec.allowSkipCommand === 'boolean' ? rec.allowSkipCommand : base.allowSkipCommand,
    skipPrefix:
      typeof rec.skipPrefix === 'string' && rec.skipPrefix.trim()
        ? rec.skipPrefix.trim()
        : base.skipPrefix,
    allowCancelCommand:
      typeof rec.allowCancelCommand === 'boolean'
        ? rec.allowCancelCommand
        : base.allowCancelCommand,
    cancelPrefix:
      typeof rec.cancelPrefix === 'string' && rec.cancelPrefix.trim()
        ? rec.cancelPrefix.trim()
        : base.cancelPrefix,
  }
}

export function normalizeSongModel(raw: Partial<SongModel> & { name: string }): SongModel {
  const from = typeof raw.from === 'number' ? raw.from : SONG_PLATFORM.Netease
  const id = typeof raw.id === 'number' ? raw.id : 0
  const key =
    raw.key ||
    `song-${from}-${raw.sourceId || id || Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  return {
    key,
    id,
    sourceId: raw.sourceId ?? (id > 0 ? String(id) : null),
    name: raw.name,
    translateName: raw.translateName ?? null,
    author: Array.isArray(raw.author) ? raw.author : [],
    from,
    url: raw.url ?? null,
    cover: raw.cover ?? null,
    durationMs: raw.durationMs ?? null,
    isDisabled: Boolean(raw.isDisabled),
    aliases: Array.isArray(raw.aliases) ? raw.aliases : [],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    lyricOffsetMs: typeof raw.lyricOffsetMs === 'number' ? raw.lyricOffsetMs : 0,
    createTime: typeof raw.createTime === 'number' ? raw.createTime : Date.now(),
    updateTime: typeof raw.updateTime === 'number' ? raw.updateTime : Date.now(),
  }
}

export function getPlatformLabel(from: number): string {
  switch (from) {
    case SONG_PLATFORM.Netease:
      return '网易云'
    case SONG_PLATFORM.Kugou:
      return '酷狗'
    case SONG_PLATFORM.Bilibili:
      return 'B站'
    case SONG_PLATFORM.FiveSing:
      return '5sing'
    case SONG_PLATFORM.Kuwo:
      return '酷我'
    case SONG_PLATFORM.Migu:
      return '咪咕'
    case SONG_PLATFORM.Local:
      return '本地'
    default:
      return '自定义'
  }
}

export function resolveSongFallbackUrl(song: SongModel): string {
  if (song.url?.trim()) return song.url.trim()
  if (song.from === SONG_PLATFORM.Netease && song.id > 0) {
    return `https://music.163.com/song/media/outer/url?id=${song.id}.mp3`
  }
  return ''
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function isSameSong(
  a: SongModel | null | undefined,
  b: SongModel | null | undefined,
): boolean {
  if (!a || !b) return false
  if (a.from === b.from) {
    if (a.sourceId && b.sourceId) return a.sourceId === b.sourceId
    if (a.id > 0 && b.id > 0) return a.id === b.id
  }
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase()
}

export function createDemoRequester(name: string, guardLevel = 0): DanmakuRequester {
  return {
    name,
    uid: 100000 + Math.floor(Math.random() * 90000),
    oid: '',
    guard_level: guardLevel,
    fans_medal_level: guardLevel > 0 ? 18 : 9,
    fans_medal_name: '星光',
    fans_medal_wearing_status: true,
    face: '',
  }
}

export const DEMO_LIBRARY_SONGS: SongModel[] = [
  normalizeSongModel({
    key: 'demo-lib-1',
    id: 2049512697,
    sourceId: '2049512697',
    name: 'アイドル (Idol)',
    author: ['YOASOBI'],
    from: SONG_PLATFORM.Netease,
    durationMs: 213000,
    tags: ['日语', '流行'],
  }),
  normalizeSongModel({
    key: 'demo-lib-2',
    id: 496869422,
    sourceId: '496869422',
    name: '打上花火',
    author: ['DAOKO', '米津玄师'],
    from: SONG_PLATFORM.Netease,
    durationMs: 290000,
    tags: ['日语', '抒情'],
  }),
  normalizeSongModel({
    key: 'demo-lib-3',
    id: 186016,
    sourceId: '186016',
    name: '晴天',
    author: ['周杰伦'],
    from: SONG_PLATFORM.Netease,
    durationMs: 269000,
    tags: ['中文', '经典'],
  }),
  normalizeSongModel({
    key: 'demo-lib-4',
    id: 1456890009,
    sourceId: '1456890009',
    name: '群青',
    author: ['YOASOBI'],
    from: SONG_PLATFORM.Netease,
    durationMs: 248000,
    tags: ['日语'],
  }),
]

export function createDemoWaitingQueue(): WaitingMusicItem[] {
  return [
    {
      requestId: 'demo-wait-1',
      from: createDemoRequester('深夜听众', 3),
      music: DEMO_LIBRARY_SONGS[0]!,
      isPinned: true,
      addedAt: Date.now() - 180_000,
    },
    {
      requestId: 'demo-wait-2',
      from: createDemoRequester('白雾旅人'),
      music: DEMO_LIBRARY_SONGS[1]!,
      isPinned: false,
      addedAt: Date.now() - 90_000,
    },
    {
      requestId: 'demo-wait-3',
      from: createDemoRequester('茶茶'),
      music: DEMO_LIBRARY_SONGS[2]!,
      isPinned: false,
      addedAt: Date.now() - 30_000,
    },
  ]
}
