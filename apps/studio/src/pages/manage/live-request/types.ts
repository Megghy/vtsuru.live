import type {
  DanmakuUserInfo,
  QueueSortType,
  ResponseLiveRequestStatsModel,
  ResponseSongModel,
  ResponseSongRequestModel,
  SettingSongRequest,
} from '@vtsuru/api/generated'

export const SONG_REQUEST_STATUS = {
  Waiting: 0,
  Singing: 1,
  Finish: 2,
  Cancel: 3,
} as const

export type SongRequestStatusValue = (typeof SONG_REQUEST_STATUS)[keyof typeof SONG_REQUEST_STATUS]

export const SONG_REQUEST_FROM = {
  Manual: 0,
  Danmaku: 1,
  SC: 2,
  Web: 3,
  Gift: 4,
} as const

type SongRequestFromValue = (typeof SONG_REQUEST_FROM)[keyof typeof SONG_REQUEST_FROM]

type DanmakuUserLite = Partial<
  Pick<
    DanmakuUserInfo,
    | 'name'
    | 'uid'
    | 'guard_level'
    | 'fans_medal_level'
    | 'fans_medal_name'
    | 'fans_medal_wearing_status'
    | 'face'
  >
>

export interface LiveRequestItem {
  id: number
  songName: string
  song?: ResponseSongModel
  status: SongRequestStatusValue
  from: SongRequestFromValue
  price?: number | null
  pointCost?: number | null
  pointRefunded: boolean
  priorityLevel: number
  sortOrder?: number | null
  isPinned: boolean
  user?: DanmakuUserLite
  createAt: number
  startSingAt?: number | null
  finishAt?: number | null
  requestBy?: string | null
}

export type LiveRequestStats = ResponseLiveRequestStatsModel

export interface FullSongRequestSettings extends SettingSongRequest {
  orderPrefix: string
  sortType: QueueSortType
  enableOnStreaming: boolean
  onlyAllowSongList: boolean
  queueMaxSize: number
  maxSongsPerUserInQueue: number
  allowAllDanmaku: boolean
  allowFromWeb: boolean
  allowAnonymousFromWeb: boolean
  needWearFanMedal: boolean
  needJianzhang: boolean
  needTidu: boolean
  needZongdu: boolean
  fanMedalMinLevel: number
  allowSC: boolean
  scIgnoreLimit: boolean
  scMinPrice: number
  allowGift: boolean
  minGiftPrice: number
  allowReorderSong: boolean
  preventSameSongToday: boolean
  autoClearOnLiveStart: boolean
  songCooldownMinute: number
  enableCooldown: boolean
  cooldownSecond: number
  jianzhangCooldownSecond: number
  tiduCooldownSecond: number
  zongduCooldownSecond: number
  enableWebCooldown: boolean
  webCooldownSecond: number
  enablePointRequest: boolean
  pointRequestCost: number
  allowPointPriority: boolean
  pointPriorityKeyword: string
  pointPriorityCost: number
  obsTitle: string
  obsTitleToday: string
  showRequireInfo: boolean
  showUserName: boolean
  showFanMadelInfo: boolean
  showPrice: boolean
  hideWhenEmpty: boolean
  songNameBlacklist: string[]
}

function normalizeTimestampMs(ts?: number | null): number {
  if (!ts) return 0
  return ts < 1e12 ? ts * 1000 : ts
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatShortTime(ts?: number | null): string {
  const ms = normalizeTimestampMs(ts)
  if (!ms) return '-'
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '-'
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function formatFullDateTime(ts?: number | null): string {
  const ms = normalizeTimestampMs(ts)
  if (!ms) return '-'
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '-'
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function isSameDayMs(ts?: number | null): boolean {
  const ms = normalizeTimestampMs(ts)
  if (!ms) return false
  const target = new Date(ms)
  const now = new Date()
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate()
  )
}

export function getGuardLabel(guardLevel?: number): string | null {
  switch (guardLevel) {
    case 1:
      return '总督'
    case 2:
      return '提督'
    case 3:
      return '舰长'
    default:
      return null
  }
}

export function getFromLabel(item: LiveRequestItem): string {
  switch (item.from) {
    case SONG_REQUEST_FROM.SC:
      return item.price ? `SC ¥${item.price}` : 'SC'
    case SONG_REQUEST_FROM.Gift:
      return item.price ? `礼物 ¥${item.price}` : '礼物'
    case SONG_REQUEST_FROM.Danmaku:
      return '弹幕'
    case SONG_REQUEST_FROM.Web:
      return '网页点歌'
    case SONG_REQUEST_FROM.Manual:
      return '手动添加'
    default:
      return '未知'
  }
}

export function getStatusLabel(status: SongRequestStatusValue): string {
  switch (status) {
    case SONG_REQUEST_STATUS.Singing:
      return '正在演唱'
    case SONG_REQUEST_STATUS.Waiting:
      return '等待中'
    case SONG_REQUEST_STATUS.Finish:
      return '已完成'
    case SONG_REQUEST_STATUS.Cancel:
      return '已取消'
    default:
      return '未知'
  }
}

export function normalizeLiveRequestItem(raw: ResponseSongRequestModel): LiveRequestItem {
  return {
    id: raw.id,
    songName: raw.songName,
    song: raw.song,
    status: raw.status,
    from: raw.from,
    price: raw.price ?? null,
    pointCost: raw.pointCost ?? null,
    pointRefunded: Boolean(raw.pointRefunded),
    priorityLevel: raw.priorityLevel ?? 0,
    sortOrder: raw.sortOrder ?? null,
    isPinned: Boolean(raw.isPinned),
    user: raw.user,
    createAt: normalizeTimestampMs(raw.createAt) || Date.now(),
    startSingAt: raw.startSingAt ? normalizeTimestampMs(raw.startSingAt) : null,
    finishAt: raw.finishAt ? normalizeTimestampMs(raw.finishAt) : null,
    requestBy: raw.requestBy ?? null,
  }
}

export function createDefaultFullSongRequestSettings(): FullSongRequestSettings {
  return {
    giftFilterType: 0,
    allowIncreasePaymentBySendGift: true,
    allowIncreaseByAnyPayment: true,
    isReverse: false,
    pointIgnoreLimit: false,
    showAuthor: false,
    showDescription: false,
    orderPrefix: '点歌',
    sortType: 2,
    enableOnStreaming: false,
    onlyAllowSongList: false,
    queueMaxSize: 30,
    maxSongsPerUserInQueue: 2,
    allowAllDanmaku: true,
    allowFromWeb: true,
    allowAnonymousFromWeb: false,
    needWearFanMedal: false,
    needJianzhang: false,
    needTidu: false,
    needZongdu: false,
    fanMedalMinLevel: 0,
    allowSC: true,
    scIgnoreLimit: true,
    scMinPrice: 30,
    allowGift: false,
    minGiftPrice: 0,
    allowReorderSong: false,
    preventSameSongToday: false,
    autoClearOnLiveStart: false,
    songCooldownMinute: 0,
    enableCooldown: true,
    cooldownSecond: 60,
    jianzhangCooldownSecond: 30,
    tiduCooldownSecond: 15,
    zongduCooldownSecond: 0,
    enableWebCooldown: true,
    webCooldownSecond: 300,
    enablePointRequest: false,
    pointRequestCost: 50,
    allowPointPriority: false,
    pointPriorityKeyword: '插队',
    pointPriorityCost: 100,
    obsTitle: '点播队列',
    obsTitleToday: '今日已唱',
    showRequireInfo: true,
    showUserName: true,
    showFanMadelInfo: true,
    showPrice: true,
    hideWhenEmpty: false,
    songNameBlacklist: [],
  }
}

export function normalizeFullSongRequest(
  raw: Partial<SettingSongRequest> | null | undefined,
): FullSongRequestSettings {
  const base = createDefaultFullSongRequestSettings()
  if (!raw) return base

  return {
    ...base,
    ...raw,
    orderPrefix: (raw.orderPrefix ?? base.orderPrefix).trim() || base.orderPrefix,
    queueMaxSize: Math.max(1, raw.queueMaxSize ?? base.queueMaxSize),
    maxSongsPerUserInQueue: Math.max(0, raw.maxSongsPerUserInQueue ?? base.maxSongsPerUserInQueue),
    fanMedalMinLevel: Math.max(0, raw.fanMedalMinLevel ?? base.fanMedalMinLevel),
    scIgnoreLimit: raw.scIgnoreLimit ?? base.scIgnoreLimit,
    scMinPrice: Math.max(0, raw.scMinPrice ?? base.scMinPrice),
    minGiftPrice: Math.max(0, raw.minGiftPrice ?? base.minGiftPrice),
    cooldownSecond: Math.max(0, raw.cooldownSecond ?? base.cooldownSecond),
    obsTitle: raw.obsTitle ?? base.obsTitle,
    obsTitleToday: raw.obsTitleToday ?? base.obsTitleToday,
    songNameBlacklist: [...(raw.songNameBlacklist ?? base.songNameBlacklist)],
  }
}

export function createDemoLiveRequests(): LiveRequestItem[] {
  const now = Date.now()
  return [
    {
      id: 201,
      songName: '群青',
      status: SONG_REQUEST_STATUS.Singing,
      from: SONG_REQUEST_FROM.SC,
      price: 50,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 1,
      sortOrder: 0,
      isPinned: true,
      user: {
        name: '星尘旅人',
        uid: 410229,
        guard_level: 3,
        fans_medal_level: 16,
        fans_medal_name: '星光',
      },
      createAt: now - 15 * 60_000,
      startSingAt: now - 3 * 60_000,
      finishAt: null,
    },
    {
      id: 202,
      songName: 'Lemon',
      status: SONG_REQUEST_STATUS.Waiting,
      from: SONG_REQUEST_FROM.SC,
      price: 30,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 1,
      sortOrder: 1,
      isPinned: true,
      user: {
        name: '白茶加冰',
        uid: 882910,
        guard_level: 2,
        fans_medal_level: 21,
        fans_medal_name: '星光',
      },
      createAt: now - 12 * 60_000,
      startSingAt: null,
      finishAt: null,
    },
    {
      id: 203,
      songName: '稻香',
      status: SONG_REQUEST_STATUS.Waiting,
      from: SONG_REQUEST_FROM.Danmaku,
      price: 0,
      pointCost: 50,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: 2,
      isPinned: false,
      user: {
        name: '夜风微凉',
        uid: 192044,
        guard_level: 3,
        fans_medal_level: 12,
        fans_medal_name: '星光',
      },
      createAt: now - 9 * 60_000,
      startSingAt: null,
      finishAt: null,
    },
    {
      id: 204,
      songName: '打上花火',
      status: SONG_REQUEST_STATUS.Waiting,
      from: SONG_REQUEST_FROM.Web,
      price: 0,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: 3,
      isPinned: false,
      user: {
        name: '千寻夏末',
        uid: 551029,
        guard_level: 0,
        fans_medal_level: 8,
        fans_medal_name: '星光',
      },
      createAt: now - 5 * 60_000,
      startSingAt: null,
      finishAt: null,
    },
    {
      id: 205,
      songName: '富士山下',
      status: SONG_REQUEST_STATUS.Finish,
      from: SONG_REQUEST_FROM.Danmaku,
      price: 0,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      user: {
        name: '林间雪',
        uid: 309120,
        guard_level: 3,
        fans_medal_level: 14,
        fans_medal_name: '星光',
      },
      createAt: now - 38 * 60_000,
      startSingAt: now - 32 * 60_000,
      finishAt: now - 28 * 60_000,
    },
    {
      id: 206,
      songName: 'Fly Me to the Moon',
      status: SONG_REQUEST_STATUS.Finish,
      from: SONG_REQUEST_FROM.SC,
      price: 30,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      user: {
        name: '星尘旅人',
        uid: 410229,
        guard_level: 3,
        fans_medal_level: 16,
        fans_medal_name: '星光',
      },
      createAt: now - 55 * 60_000,
      startSingAt: now - 48 * 60_000,
      finishAt: now - 43 * 60_000,
    },
    {
      id: 207,
      songName: '晴天',
      status: SONG_REQUEST_STATUS.Cancel,
      from: SONG_REQUEST_FROM.Danmaku,
      price: 0,
      pointCost: 50,
      pointRefunded: true,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      user: {
        name: '云起时',
        uid: 660912,
        guard_level: 0,
        fans_medal_level: 5,
        fans_medal_name: '星光',
      },
      createAt: now - 70 * 60_000,
      startSingAt: null,
      finishAt: now - 65 * 60_000,
    },
  ]
}
