import {
  getDefaultApiClient,
  getDefaultAuthSession,
  unwrapOk,
  type ApiRequestOptions,
  type APIRoot,
} from '@vtsuru/api'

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
  queue: {
    enabled: boolean
    commandPrefix: string
    maxLength: number
    teamSize: number
    guardOnly: boolean
    minMedalLevel: number
    allowSelfCancel: boolean
  }
  point: {
    enabled: boolean
    pointName: string
    signInEnabled: boolean
    signInBasePoint: number
    signInStreakBonus: number
    giftPointRatio: number
    scPointRatio: number
    guardCaptainPoint: number
    guardAdmiralPoint: number
    guardGovernorPoint: number
    enableCheckInRanking: boolean
  }
  fanProfile: {
    enabled: boolean
    allowViewerCard: boolean
    autoExtractFacts: boolean
  }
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
  isEmailVerified: boolean
  isBiliVerified: boolean
  biliId: number
  roomId: number
  avatarUrl: string
  token: string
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

export function createDefaultAccountSettings(): AccountSettings {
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
    queue: {
      enabled: true,
      commandPrefix: '排队',
      maxLength: 40,
      teamSize: 4,
      guardOnly: false,
      minMedalLevel: 0,
      allowSelfCancel: true,
    },
    point: {
      enabled: true,
      pointName: '积分',
      signInEnabled: true,
      signInBasePoint: 10,
      signInStreakBonus: 2,
      giftPointRatio: 10,
      scPointRatio: 10,
      guardCaptainPoint: 1380,
      guardAdmiralPoint: 19980,
      guardGovernorPoint: 199980,
      enableCheckInRanking: true,
    },
    fanProfile: {
      enabled: true,
      allowViewerCard: true,
      autoExtractFacts: false,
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
    isEmailVerified: true,
    isBiliVerified: true,
    biliId: 2233001,
    roomId: 223344,
    avatarUrl: '',
    token: 'demo-studio-token-vtsuru',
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

function normalizeAccountInfo(raw: Partial<AccountInfo> | null | undefined): AccountInfo | null {
  if (!raw || typeof raw.id !== 'number' || raw.id <= 0) {
    return null
  }
  const defaults = createDefaultAccountSettings()
  const rawSettings = (raw.settings ?? {}) as Partial<AccountSettings>
  return {
    id: raw.id,
    name: raw.name ?? '',
    email: raw.email ?? '',
    isEmailVerified: raw.isEmailVerified ?? true,
    isBiliVerified: raw.isBiliVerified ?? false,
    biliId: raw.biliId ?? 0,
    roomId: raw.roomId ?? 0,
    avatarUrl: raw.avatarUrl ?? '',
    token: raw.token ?? '',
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
      enableFunctions: Array.isArray(rawSettings.enableFunctions)
        ? rawSettings.enableFunctions
        : defaults.enableFunctions,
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

export async function fetchSelfAccount(): Promise<AccountInfo | null> {
  const auth = getDefaultAuthSession()
  if (!auth.token) {
    return null
  }
  try {
    const data = await studioPost<Partial<AccountInfo>>('/api/account/self')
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
  await studioPost('/api/account/update-enable-functions', { enableFunctions })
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
