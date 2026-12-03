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
  type RegisterModel,
  type ResponseAccountInfo,
  type ResponseBiliAuthModel,
  type ResponseResult,
  type SettingPoint,
  type SettingQueue,
  type StreamerModel,
  type UserSetting,
} from '@vtsuru/api/generated'
import {
  postApiAccountLogin,
  postApiAccountRegister,
  postApiAccountSelf,
  postApiAccountSettingsFanProfile,
  postApiAccountSettingsIndex,
  postApiAccountSettingsMusicRequest,
  postApiAccountSettingsPoint,
  postApiAccountSettingsQuestionBox,
  postApiAccountSettingsQuestionDisplay,
  postApiAccountSettingsQueue,
  postApiAccountSettingsSendEmail,
  postApiAccountSettingsSongRequest,
  postApiAccountUpdateEnableFunctions,
} from '@vtsuru/api/generated/account'
import { getApiUserConfigGet, postApiUserConfigSet } from '@vtsuru/api/generated/config'

import { createDefaultFullSongRequestSettings } from '../pages/manage/live-request/types'
import { normalizeFullMusicRequestSettings } from '../pages/manage/music-request/types'
import {
  createDefaultQuestionDisplaySetting,
  normalizeQuestionBoxSettings,
} from '../pages/manage/question-box/types'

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

export type AccountSettings = Omit<UserSetting, 'enableFunctions'> & {
  enableFunctions: string[]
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

const settingOperations: {
  [Section in SettingSectionKey]: (
    body: UserSetting[Uncapitalize<Section>],
    options: ReturnType<typeof withAsParam>,
  ) => Promise<ResponseResult>
} = {
  SendEmail: postApiAccountSettingsSendEmail,
  QuestionBox: postApiAccountSettingsQuestionBox,
  QuestionDisplay: postApiAccountSettingsQuestionDisplay,
  SongRequest: postApiAccountSettingsSongRequest,
  Queue: postApiAccountSettingsQueue,
  MusicRequest: postApiAccountSettingsMusicRequest,
  Point: postApiAccountSettingsPoint,
  Index: postApiAccountSettingsIndex,
  FanProfile: postApiAccountSettingsFanProfile,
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
    sendEmail: { recieveQA: true, recieveQAReply: true, receiveOrder: true },
    questionBox: normalizeQuestionBoxSettings(undefined),
    questionDisplay: createDefaultQuestionDisplaySetting(),
    songRequest: createDefaultFullSongRequestSettings(),
    musicRequest: normalizeFullMusicRequestSettings(undefined),
    queue: createDefaultSettingQueue(),
    point: createDefaultSettingPoint(),
    fanProfile: {
      enableSelfCard: false,
      selfCardPrompt: '',
    },
    index: { videos: [], links: {}, linkOrder: [] },
    songListTemplate: 'default',
    scheduleTemplate: 'default',
    syncBiliLiveReserveToSchedule: false,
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

function getImpersonationTarget(): string | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('as')?.trim()
  return value ? value : null
}

export function withAsParam<T extends object>(options?: T & Pick<ApiRequestOptions, 'params'>) {
  return { ...options, params: { as: getImpersonationTarget(), ...options?.params } }
}

function normalizeAccountInfo(raw: ResponseAccountInfo): AccountInfo | null {
  if (!raw?.id) return null
  const defaults = createDefaultAccountSettings()
  const rawSettings = raw.settings
  const resolvedEmail = raw.bindEmail ?? ''
  const resolvedRoomId = raw.biliRoomId ?? 0
  const resolvedAvatar = raw.faceUrl ?? ''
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
    settings: {
      ...defaults,
      ...rawSettings,
      sendEmail: { ...defaults.sendEmail, ...rawSettings?.sendEmail },
      questionBox: { ...defaults.questionBox, ...rawSettings?.questionBox },
      questionDisplay: { ...defaults.questionDisplay, ...rawSettings?.questionDisplay },
      songRequest: { ...defaults.songRequest, ...rawSettings?.songRequest },
      musicRequest: { ...defaults.musicRequest, ...rawSettings?.musicRequest },
      queue: { ...defaults.queue, ...rawSettings?.queue },
      point: { ...defaults.point, ...rawSettings?.point },
      fanProfile: { ...defaults.fanProfile, ...rawSettings?.fanProfile },
      index: { ...defaults.index, ...rawSettings?.index },
      enableFunctions: normalizeEnableFunctions(
        rawSettings?.enableFunctions,
        defaults.enableFunctions,
      ),
    },
  }
}

function extractPayload<T>(raw: APIRoot<T> | T): T {
  if (raw && typeof raw === 'object' && 'code' in raw && 'message' in raw) {
    return unwrapOk(raw as APIRoot<T>)
  }
  return raw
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
    const response = await postApiAccountSelf({ params: { as: impersonatingAs }, signal })
    return normalizeAccountInfo(unwrapOk(response))
  } catch {
    return null
  }
}

export async function saveAccountSetting<Section extends SettingSectionKey>(
  section: Section,
  payload: UserSetting[Uncapitalize<Section>],
  isDemo?: boolean,
): Promise<boolean> {
  if (isDemo) return true
  unwrapOk(await settingOperations[section](payload, withAsParam()))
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
  unwrapOk(await postApiAccountUpdateEnableFunctions(numeric, withAsParam()))
  return true
}

export async function getUserConfig(name: string, fallback: unknown): Promise<unknown> {
  try {
    const data = unwrapOk(await getApiUserConfigGet({ name }, withAsParam()))
    return data === null ? fallback : JSON.parse(data)
  } catch {
    return fallback
  }
}

export async function setUserConfig(
  name: string,
  data: unknown,
  isDemo?: boolean,
): Promise<boolean> {
  if (isDemo) return true
  unwrapOk(
    await postApiUserConfigSet({ name, json: JSON.stringify(data), public: false }, withAsParam()),
  )
  return true
}

export async function loginWithPassword(name: string, password: string): Promise<string> {
  const response = await postApiAccountLogin({
    nameOrEmail: name,
    password,
  })
  const { token } = unwrapOk(response, '登录失败')
  if (!token) {
    throw new Error('未返回有效登录凭证')
  }
  getDefaultAuthSession().setToken(token)
  return token
}

export async function registerAccount(
  payload: RegisterModel,
  captchaToken: string,
): Promise<string> {
  const response = await postApiAccountRegister(payload, { headers: { Turnstile: captchaToken } })
  const token = unwrapOk(response, '注册失败')
  if (!token) throw new Error('未返回有效登录凭证')
  getDefaultAuthSession().setToken(token)
  return token
}
