import {
  getDefaultApiClient,
  getDefaultAuthSession,
  unwrapOk,
  type ApiRequestOptions,
  type APIRoot,
} from '@vtsuru/api'
import {
  EventDataTypes,
  FunctionTypes,
  GiftPointType,
  KeywordMatchType,
  QueueGiftFilterType,
  QueueSortType,
  type EventFetcherStateModel,
  type ResponseAccountInfo,
  type ResponseBiliAuthModel,
  type SettingFanProfile,
  type SettingPoint,
  type SettingQueue,
  type StreamerModel,
} from '@vtsuru/api/generated'

const FUNCTION_NUM_TO_KEY: Record<number, string> = {
  [FunctionTypes.SongList]: 'SongList',
  [FunctionTypes.QuestionBox]: 'QuestionBox',
  [FunctionTypes.Schedule]: 'Schedule',
  [FunctionTypes.SongRequest]: 'SongRequest',
  [FunctionTypes.Queue]: 'Queue',
  [FunctionTypes.Point]: 'Point',
  [FunctionTypes.VideoCollect]: 'VideoCollect',
  [FunctionTypes.CheckInRanking]: 'CheckInRanking',
}

const FUNCTION_KEY_TO_NUM: Record<string, FunctionTypes> = {
  SongList: FunctionTypes.SongList,
  QuestionBox: FunctionTypes.QuestionBox,
  Schedule: FunctionTypes.Schedule,
  SongRequest: FunctionTypes.SongRequest,
  Queue: FunctionTypes.Queue,
  Point: FunctionTypes.Point,
  VideoCollect: FunctionTypes.VideoCollect,
  CheckInRanking: FunctionTypes.CheckInRanking,
}

function normalizeEnableFunctions(
  raw: Array<string | number> | undefined | null,
  fallback: string[],
): string[] {
  if (!Array.isArray(raw)) return fallback
  const keys: string[] = []
  for (const item of raw) {
    if (typeof item === 'number') {
      const mapped = FUNCTION_NUM_TO_KEY[item]
      if (mapped && !keys.includes(mapped)) keys.push(mapped)
    } else if (typeof item === 'string') {
      const trimmed = item.trim()
      if (trimmed && !keys.includes(trimmed)) keys.push(trimmed)
    }
  }
  return keys
}

export function createDefaultSettingQueue(): SettingQueue {
  return {
    keyword: '排队',
    matchType: KeywordMatchType.Full,
    sortType: QueueSortType.TimeFirst,
    queueMaxSize: 50,
    enableOnStreaming: false,
    allowAllDanmaku: true,
    allowFromWeb: false,
    needJianzhang: false,
    needTidu: false,
    needZongdu: false,
    fanMedalMinLevel: null,
    sendGiftDirectJoin: false,
    sendGiftIgnoreLimit: false,
    allowGift: false,
    giftNames: [],
    minGiftPrice: null,
    giftFilterType: QueueGiftFilterType.Or,
    allowIncreasePaymentBySendGift: false,
    allowIncreaseByAnyPayment: false,
    enableCooldown: false,
    cooldownSecond: 60,
    zongduCooldownSecond: 0,
    tiduCooldownSecond: 15,
    jianzhangCooldownSecond: 30,
    showRequireInfo: true,
    showPayment: true,
    showFanMadelInfo: true,
    isReverse: false,
    enablePointJoin: false,
    pointJoinCost: 100,
    pointIgnoreLimit: false,
    allowPointPriority: false,
    pointPriorityKeyword: '插队',
    pointPriorityCost: 200,
    teamSize: 1,
    leaveKeyword: '取消排队',
    allowSC: false,
    minSCPrice: 30,
    scIgnoreLimit: false,
    preventSameLiveRepeat: false,
    maxJoinPerLive: 0,
    autoClearOnLiveStart: false,
    hideWhenEmpty: false,
    showContent: true,
  }
}

export function createDefaultSettingPoint(): SettingPoint {
  return {
    allowType: [EventDataTypes.Guard, EventDataTypes.Gift, EventDataTypes.SC],
    jianzhangPoint: 1380,
    tiduPoint: 19980,
    zongduPoint: 199980,
    giftPercentMap: {},
    scPointPercent: 100,
    giftPointPercent: 100,
    giftAllowType: GiftPointType.All,
    shouldDiscontinueWhenSoldOut: false,
    enableCheckIn: false,
    checkInKeyword: '签到',
    givePointsForCheckIn: true,
    baseCheckInPoints: 10,
    enableConsecutiveBonus: true,
    bonusPointsPerDay: 2,
    maxBonusPoints: 20,
    allowSelfCheckIn: true,
    requireAuth: true,
    enableDailyFirstDanmaku: false,
    dailyFirstDanmakuPoints: 5,
    enableDailyFirstGift: false,
    dailyFirstGiftPoints: 10,
    useDailyFirstGiftPercent: false,
    dailyFirstGiftPercent: 100,
    dailyFirstOnlyOnStreaming: false,
    checkInOnlyOnStreaming: false,
    seasonName: null,
    nextResetAt: null,
    defaultCarryOverRate: null,
  }
}

export interface AccountSettings {
  enableFunctions: string[]
  sendEmail: {
    receiveQuestion: boolean
    receiveOrder: boolean
  }
  questionBox: {
    enabled: boolean
    requireLogin: boolean
    allowAnonymous: boolean
    allowImage: boolean
    maxLength: number
    welcomeText: string
    autoApprove: boolean
  }
  questionDisplay: {
    style: string
    fontSize: number
    showTime: boolean
    maxWidth: number
  }
  songRequest: {
    enabled: boolean
    commandPrefix: string
    maxQueueLength: number
    maxPerUser: number
    allowFromSongListOnly: boolean
    guardOnly: boolean
    scPriority: boolean
    minMedalLevel: number
    cooldownSeconds: number
  }
  musicRequest: {
    enabled: boolean
    maxQueue: number
    maxDurationSeconds: number
    defaultVolume: number
    allowNetease: boolean
    allowKugou: boolean
  }
  queue: SettingQueue
  point: SettingPoint
  fanProfile: SettingFanProfile
  index: {
    title: string
    description: string
  }
  songListTemplate: string
  scheduleTemplate: string
}

export interface AccountInfo {
  id: number
  name: string
  email: string
  bindEmail?: string | null
  hasPassword?: boolean
  createAt?: number
  point?: number
  isEmailVerified: boolean
  isBiliVerified: boolean
  isBiliAuthed?: boolean
  isServerFetcherOnline?: boolean
  biliId: number
  roomId: number
  biliRoomId?: number | null
  avatarUrl: string
  faceUrl?: string | null
  token: string
  biliAuthCode?: string | null
  biliAuthCodeStatus?: number
  biliUserAuthInfo?: ResponseBiliAuthModel | null
  biliBlackList?: Record<string, string>
  eventFetcherState?: EventFetcherStateModel
  streamerInfo?: StreamerModel
  isDemo?: boolean
  settings: AccountSettings
}

export interface BiliUserAuthInfo {
  id: number
  uid: number
  name: string
  avatarUrl: string
  isAuthed: boolean
}

export type SettingSectionKey =
  | 'SendEmail'
  | 'QuestionBox'
  | 'QuestionDisplay'
  | 'SongRequest'
  | 'Queue'
  | 'MusicRequest'
  | 'Point'
  | 'Index'
  | 'FanProfile'

const SETTING_ENDPOINTS: Record<SettingSectionKey, string> = {
  SendEmail: '/api/account/settings/send-email',
  QuestionBox: '/api/account/settings/question-box',
  QuestionDisplay: '/api/account/settings/question-display',
  SongRequest: '/api/account/settings/song-request',
  Queue: '/api/account/settings/queue',
  MusicRequest: '/api/account/settings/music-request',
  Point: '/api/account/settings/point',
  Index: '/api/account/settings/index',
  FanProfile: '/api/account/settings/fan-profile',
}

function createDefaultAccountSettings(): AccountSettings {
  return {
    enableFunctions: [
      'SongList',
      'SongRequest',
      'Schedule',
      'QuestionBox',
      'Point',
      'Queue',
      'CheckInRanking',
      'VideoCollect',
    ],
    sendEmail: {
      receiveQuestion: true,
      receiveOrder: true,
    },
    questionBox: {
      enabled: true,
      requireLogin: false,
      allowAnonymous: true,
      allowImage: true,
      maxLength: 500,
      welcomeText: '欢迎投递提问，直播期间会挑选回答。',
      autoApprove: false,
    },
    questionDisplay: {
      style: 'glass',
      fontSize: 18,
      showTime: true,
      maxWidth: 680,
    },
    songRequest: {
      enabled: true,
      commandPrefix: '点歌',
      maxQueueLength: 30,
      maxPerUser: 2,
      allowFromSongListOnly: false,
      guardOnly: false,
      scPriority: true,
      minMedalLevel: 0,
      cooldownSeconds: 60,
    },
    musicRequest: {
      enabled: true,
      maxQueue: 50,
      maxDurationSeconds: 420,
      defaultVolume: 65,
      allowNetease: true,
      allowKugou: false,
    },
    queue: createDefaultSettingQueue(),
    point: createDefaultSettingPoint(),
    fanProfile: {
      enableSelfCard: false,
      selfCardPrompt: '',
    },
    index: {
      title: 'VTsuru 主播空间',
      description: '歌单、日程、棉花糖与直播互动入口',
    },
    songListTemplate: 'default',
    scheduleTemplate: 'default',
  }
}

export function createDemoAccount(): AccountInfo {
  return {
    id: 10001,
    name: 'demo',
    email: 'demo@vtsuru.live',
    bindEmail: 'demo@vtsuru.live',
    hasPassword: true,
    isEmailVerified: true,
    isBiliVerified: true,
    isBiliAuthed: true,
    isServerFetcherOnline: false,
    biliId: 2233001,
    roomId: 223344,
    biliRoomId: 223344,
    avatarUrl: '',
    token: 'demo-studio-token-vtsuru',
    biliAuthCode: 'DEMO-AUTH-CODE',
    biliAuthCodeStatus: 1,
    biliBlackList: {},
    biliUserAuthInfo: {
      id: 50001,
      userId: 8899001,
      openId: 'demo-open-id',
      name: '演示观众',
      avatar: '',
      address: [],
      guardInfo: {},
      createAt: 1700000000000,
    },
    isDemo: true,
    settings: createDefaultAccountSettings(),
  }
}

export function createDemoBiliAuth(): BiliUserAuthInfo {
  return {
    id: 50001,
    uid: 8899001,
    name: '演示观众',
    avatarUrl: '',
    isAuthed: true,
  }
}

export function getImpersonationTarget(): string | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('as')?.trim()
  return value ? value : null
}

function withAsParam<R>(options?: ApiRequestOptions<R>): ApiRequestOptions<R> {
  const asTarget = getImpersonationTarget()
  if (!asTarget) return options ?? {}
  return {
    ...options,
    params: {
      as: asTarget,
      ...options?.params,
    },
  }
}

type RawServerAccount = Partial<AccountInfo> & Partial<ResponseAccountInfo>

function normalizeAccountInfo(raw: RawServerAccount | null | undefined): AccountInfo | null {
  if (!raw || typeof raw.id !== 'number' || raw.id <= 0) {
    return null
  }
  const defaults = createDefaultAccountSettings()
  const rawSettings = (raw.settings ?? {}) as Partial<AccountSettings> & {
    enableFunctions?: Array<string | number>
  }
  const resolvedEmail = raw.email ?? raw.bindEmail ?? ''
  const resolvedRoomId = raw.roomId ?? raw.biliRoomId ?? 0
  const resolvedAvatar = raw.avatarUrl ?? raw.faceUrl ?? ''
  return {
    id: raw.id,
    name: raw.name ?? '',
    email: resolvedEmail,
    bindEmail: raw.bindEmail ?? resolvedEmail,
    hasPassword: raw.hasPassword ?? true,
    createAt: raw.createAt,
    point: raw.point,
    isEmailVerified: raw.isEmailVerified ?? true,
    isBiliVerified: raw.isBiliVerified ?? false,
    isBiliAuthed: raw.isBiliAuthed ?? Boolean(raw.biliUserAuthInfo?.id),
    isServerFetcherOnline: Boolean(raw.isServerFetcherOnline ?? raw.eventFetcherState?.online),
    biliId: raw.biliId ?? 0,
    roomId: resolvedRoomId,
    biliRoomId: raw.biliRoomId ?? resolvedRoomId,
    avatarUrl: resolvedAvatar,
    faceUrl: raw.faceUrl ?? resolvedAvatar,
    token: raw.token ?? '',
    biliAuthCode: raw.biliAuthCode ?? null,
    biliAuthCodeStatus: raw.biliAuthCodeStatus,
    biliUserAuthInfo: raw.biliUserAuthInfo ?? null,
    biliBlackList: raw.biliBlackList ?? {},
    eventFetcherState: raw.eventFetcherState,
    streamerInfo: raw.streamerInfo,
    isDemo: raw.isDemo ?? false,
    settings: {
      ...defaults,
      ...rawSettings,
      sendEmail: { ...defaults.sendEmail, ...rawSettings.sendEmail },
      questionBox: { ...defaults.questionBox, ...rawSettings.questionBox },
      questionDisplay: { ...defaults.questionDisplay, ...rawSettings.questionDisplay },
      songRequest: { ...defaults.songRequest, ...rawSettings.songRequest },
      musicRequest: { ...defaults.musicRequest, ...rawSettings.musicRequest },
      queue: { ...defaults.queue, ...rawSettings.queue },
      point: { ...defaults.point, ...rawSettings.point },
      fanProfile: { ...defaults.fanProfile, ...rawSettings.fanProfile },
      index: { ...defaults.index, ...rawSettings.index },
      enableFunctions: normalizeEnableFunctions(
        rawSettings.enableFunctions,
        defaults.enableFunctions,
      ),
    },
  }
}

function extractPayload<T>(raw: APIRoot<T> | T): T {
  if (raw && typeof raw === 'object' && 'code' in raw && 'data' in raw) {
    return unwrapOk(raw as APIRoot<T>)
  }
  return raw as T
}

export async function studioGet<T>(
  path: string,
  options?: ApiRequestOptions<APIRoot<T> | T>,
): Promise<T> {
  const client = getDefaultApiClient()
  const res = await client.request<APIRoot<T> | T>(path, {
    ...withAsParam(options),
    method: 'GET',
  })
  return extractPayload(res)
}

export async function studioPost<T>(
  path: string,
  body?: unknown,
  options?: ApiRequestOptions<APIRoot<T> | T>,
): Promise<T> {
  const client = getDefaultApiClient()
  const res = await client.request<APIRoot<T> | T>(path, {
    ...withAsParam(options),
    method: 'POST',
    body,
  })
  return extractPayload(res)
}

export async function fetchSelfAccount(
  impersonatingAs: string | null,
  signal: AbortSignal,
): Promise<AccountInfo | null> {
  const auth = getDefaultAuthSession()
  if (!auth.token) {
    return null
  }
  try {
    const response = await getDefaultApiClient().request<
      APIRoot<RawServerAccount> | RawServerAccount
    >('/api/account/self', {
      method: 'POST',
      params: { as: impersonatingAs },
      signal,
    })
    const data = extractPayload(response)
    return normalizeAccountInfo(data)
  } catch {
    return null
  }
}

export async function saveAccountSetting<T extends object>(
  section: SettingSectionKey,
  payload: T,
  isDemo?: boolean,
): Promise<boolean> {
  if (isDemo) {
    return true
  }
  await studioPost(SETTING_ENDPOINTS[section], payload)
  return true
}

export async function updateEnableFunctions(
  enableFunctions: string[],
  isDemo?: boolean,
): Promise<boolean> {
  if (isDemo) {
    return true
  }
  const numeric = Array.from(
    new Set(
      enableFunctions
        .map((key) => FUNCTION_KEY_TO_NUM[key])
        .filter((val): val is FunctionTypes => val !== undefined),
    ),
  )
  await studioPost('/api/account/update-enable-functions', numeric)
  return true
}

export async function getUserConfig<T>(name: string, fallback: T): Promise<T> {
  try {
    const data = await studioGet<T>('/api/user-config/get', { params: { name } })
    return data ?? fallback
  } catch {
    return fallback
  }
}

export async function setUserConfig<T>(name: string, data: T, isDemo?: boolean): Promise<boolean> {
  if (isDemo) return true
  await studioPost('/api/user-config/set', { name, data })
  return true
}

export async function loginWithPassword(name: string, password: string): Promise<string> {
  const result = await studioPost<{ token?: string; cookie?: string }>('/api/account/login', {
    name,
    password,
  })
  const token = result.token ?? result.cookie ?? ''
  if (!token) {
    throw new Error('未返回有效登录凭证')
  }
  getDefaultAuthSession().setToken(token)
  return token
}

export async function registerAccount(payload: {
  name: string
  email: string
  password: string
}): Promise<string> {
  const result = await studioPost<{ token?: string; cookie?: string }>(
    '/api/account/register',
    payload,
  )
  const token = result.token ?? result.cookie ?? ''
  if (token) {
    getDefaultAuthSession().setToken(token)
  }
  return token
}
