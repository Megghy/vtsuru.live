import { queryOptions } from '@tanstack/react-query'
import { type APIRoot, getDefaultApiClient, getDefaultApiEndpoints, unwrapOk } from '@vtsuru/api'
import {
  isValidSiteTemplateId,
  migrateUserPagesSettings,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'

import {
  buildDemoPagesSettings,
  DEMO_BILI_DYNAMICS,
  DEMO_BILI_PROFILE,
  DEMO_BILI_VIDEOS,
  DEMO_CHECKIN_RANKING,
  DEMO_FORUM_INFO,
  DEMO_FORUM_TOPICS,
  DEMO_INDEX_DATA,
  DEMO_POINT_CATEGORIES,
  DEMO_POINT_GOODS,
  DEMO_QUESTIONS,
  DEMO_QUEUE_STATE,
  DEMO_SCHEDULE_WEEKS,
  DEMO_SONG_REQUEST_STATE,
  DEMO_SONGS,
  DEMO_USER_INFO,
  DEMO_VIDEO_COLLECTS,
  DEMO_VOTE_DATA,
} from './demo-data'
import type {
  BiliProfile,
  PublicBiliDynamic,
  PublicBiliVideo,
  PublicBootstrapBundle,
  PublicCheckInRankItem,
  PublicForumInfo,
  PublicForumTopic,
  PublicPointCategory,
  PublicPointGood,
  PublicQuestionItem,
  PublicQueueState,
  PublicScheduleWeek,
  PublicSongItem,
  PublicSongRequestState,
  PublicUserIndexData,
  PublicUserInfo,
  PublicVideoCollectItem,
  PublicVoteData,
} from './types'

const DRAFT_PREVIEW_PREFIX = 'vtsuru:user-page-draft-preview:'

export function resolveFileUrl(input?: string | null): string {
  if (!input) return ''
  return getDefaultApiEndpoints().resolveFileUrl(input)
}

function parsePagesSettingsJson(raw: string): UserPagesSettings {
  const parsed: unknown = JSON.parse(raw, (_key, value: unknown) =>
    typeof value === 'string' ? resolveFileUrl(value) : value,
  )
  return migrateUserPagesSettings(parsed)
}

function readDraftPreview(token: string | undefined, userId: number): UserPagesSettings | null {
  if (!token || !/^[0-9a-f-]{36}$/i.test(token) || typeof localStorage === 'undefined') {
    return null
  }
  const key = `${DRAFT_PREVIEW_PREFIX}${token}`
  const raw = localStorage.getItem(key)
  if (!raw) return null
  try {
    const payload = JSON.parse(raw) as {
      expiresAt?: number
      userId?: number
      settings?: unknown
    }
    if (
      typeof payload.expiresAt === 'number' &&
      payload.expiresAt >= Date.now() &&
      payload.userId === userId &&
      payload.settings
    ) {
      return migrateUserPagesSettings(payload.settings)
    }
  } catch {
    return null
  }
  return null
}

function shouldAllowDemoFallback(routeId: string, previewParam?: string): boolean {
  return routeId.toLowerCase() === 'demo' || previewParam === 'demo'
}

async function fetchPublicUserInfo(
  routeId: string,
  asParam?: string,
  signal?: AbortSignal,
): Promise<PublicUserInfo | null> {
  const client = getDefaultApiClient()
  const resp = await client.request<APIRoot<PublicUserInfo>>('/api/user/info', {
    params: { id: routeId, as: asParam },
    signal,
  })
  if (resp.code === 404) return null
  return unwrapOk(resp, '无法获取用户信息')
}

async function fetchUserPagesSettings(
  userId: number,
  asParam?: string,
  signal?: AbortSignal,
): Promise<UserPagesSettings | null> {
  const client = getDefaultApiClient()
  const resp = await client.request<APIRoot<string>>('/api/user-pages/get-user', {
    params: { id: userId, as: asParam },
    signal,
  })
  if (resp.code === 404) return null
  const json = unwrapOk(resp, '无法获取页面配置')
  if (!json) return null
  return parsePagesSettingsJson(json)
}

async function fetchBiliProfile(biliId: number, signal?: AbortSignal): Promise<BiliProfile | null> {
  const origin = getDefaultApiEndpoints().origin
  const url = new URL(`api/bili-user-info/${biliId}`, origin)
  const response = await fetch(url, { signal })
  if (!response.ok) return null
  const payload = (await response.json()) as {
    code?: number
    data?: { card?: BiliProfile }
  }
  return payload.code === 0 ? (payload.data?.card ?? null) : null
}

async function fetchPublicBootstrap(params: {
  routeId: string
  asParam?: string
  draftPreview?: string
  preview?: string
  templateOverride?: string
  modeOverride?: string
  signal?: AbortSignal
}): Promise<PublicBootstrapBundle | null> {
  const allowDemo = shouldAllowDemoFallback(params.routeId, params.preview)

  if (params.preview === 'demo') {
    return {
      userInfo: DEMO_USER_INFO,
      biliInfo: DEMO_BILI_PROFILE,
      pagesSettings: buildDemoPagesSettings(params.templateOverride, params.modeOverride),
      isDemoFallback: true,
    }
  }

  let userInfo: PublicUserInfo | null = null
  try {
    userInfo = await fetchPublicUserInfo(params.routeId, params.asParam, params.signal)
  } catch (error) {
    if (allowDemo) {
      return {
        userInfo: DEMO_USER_INFO,
        biliInfo: DEMO_BILI_PROFILE,
        pagesSettings: buildDemoPagesSettings(params.templateOverride, params.modeOverride),
        isDemoFallback: true,
      }
    }
    throw error
  }

  if (!userInfo) {
    if (allowDemo) {
      return {
        userInfo: DEMO_USER_INFO,
        biliInfo: DEMO_BILI_PROFILE,
        pagesSettings: buildDemoPagesSettings(params.templateOverride, params.modeOverride),
        isDemoFallback: true,
      }
    }
    return null
  }

  const draftSettings = readDraftPreview(params.draftPreview, userInfo.id)
  const [remoteSettings, biliInfo] = await Promise.all([
    draftSettings
      ? Promise.resolve(draftSettings)
      : fetchUserPagesSettings(userInfo.id, params.asParam, params.signal).catch(() => null),
    userInfo.biliId
      ? fetchBiliProfile(userInfo.biliId, params.signal).catch(() => null)
      : Promise.resolve(null),
  ])

  const pagesSettings: UserPagesSettings = remoteSettings ?? {
    version: 2,
    home: { mode: 'legacy' },
    pages: {},
  }
  if (isValidSiteTemplateId(params.templateOverride)) {
    pagesSettings.siteTemplate = params.templateOverride
  }

  return {
    userInfo,
    biliInfo,
    pagesSettings,
    isDemoFallback: false,
  }
}

export function publicBootstrapQueryOptions(params: {
  routeId: string
  asParam?: string
  draftPreview?: string
  preview?: string
  templateOverride?: string
  modeOverride?: string
}) {
  return queryOptions({
    queryKey: [
      'public-page',
      'bootstrap',
      params.routeId,
      params.asParam ?? '',
      params.draftPreview ?? '',
      params.preview ?? '',
      params.templateOverride ?? '',
      params.modeOverride ?? '',
    ],
    queryFn: ({ signal }) => fetchPublicBootstrap({ ...params, signal }),
    staleTime: 30_000,
  })
}

async function fetchUserIndexData(
  userName: string,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicUserIndexData> {
  if (isDemo) return DEMO_INDEX_DATA
  try {
    const resp = await getDefaultApiClient().request<APIRoot<PublicUserIndexData>>(
      '/api/user-index/get',
      {
        params: { id: userName },
        signal,
      },
    )
    if (resp.code === 404) return { links: {}, linkOrder: [], videos: [], notification: '' }
    return (
      unwrapOk(resp, '无法获取主页数据') ?? {
        links: {},
        linkOrder: [],
        videos: [],
        notification: '',
      }
    )
  } catch {
    return { links: {}, linkOrder: [], videos: [], notification: '' }
  }
}

export function userIndexQueryOptions(userName: string, isDemo: boolean) {
  return queryOptions({
    queryKey: ['public-page', 'user-index', userName, isDemo],
    queryFn: ({ signal }) => fetchUserIndexData(userName, isDemo, signal),
    enabled: Boolean(userName),
    staleTime: 60_000,
  })
}

export async function fetchPublicSongList(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicSongItem[]> {
  if (isDemo) return DEMO_SONGS
  const resp = await getDefaultApiClient().request<APIRoot<PublicSongItem[]>>(
    '/api/song-list/get',
    {
      params: { id: String(userId) },
      signal,
    },
  )
  if (resp.code === 404) return []
  return unwrapOk(resp, '无法获取歌单') ?? []
}

export function songListQueryOptions(userId: number, isDemo: boolean) {
  return queryOptions({
    queryKey: ['public-page', 'song-list', userId, isDemo],
    queryFn: ({ signal }) => fetchPublicSongList(userId, isDemo, signal),
    enabled: userId > 0,
    staleTime: 30_000,
  })
}

export async function fetchSongRequestState(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicSongRequestState> {
  if (isDemo) return DEMO_SONG_REQUEST_STATE
  const resp = await getDefaultApiClient().request<APIRoot<PublicSongRequestState>>(
    '/api/live-request/get-active-and-settings',
    {
      params: { id: userId },
      signal,
    },
  )
  if (resp.code === 404) return { songs: [], setting: null }
  return unwrapOk(resp, '无法获取点歌状态') ?? { songs: [], setting: null }
}

export function songRequestStateQueryOptions(userId: number, isDemo: boolean) {
  return queryOptions({
    queryKey: ['public-page', 'song-request', userId, isDemo],
    queryFn: ({ signal }) => fetchSongRequestState(userId, isDemo, signal),
    enabled: userId > 0,
    staleTime: 10_000,
  })
}

export async function fetchPublicQuestions(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicQuestionItem[]> {
  if (isDemo) return DEMO_QUESTIONS
  const resp = await getDefaultApiClient().request<APIRoot<unknown[]>>('/api/qa/get-public', {
    params: { id: String(userId) },
    signal,
  })
  if (resp.code === 404) return []
  const items = unwrapOk(resp, '无法获取公开提问') ?? []
  return items.map((raw) => {
    const item = raw as Record<string, unknown>
    const sender = (item.sender as { name?: string } | undefined)?.name
    const isAnonymous = Boolean(item.isAnonymous)
    const questionObj =
      (item.question as { message?: string; createdAt?: number } | undefined) ?? {}
    const answerObj = item.answer as { message?: string; createdAt?: number } | null | undefined
    const qImgs = Array.isArray(item.questionImages)
      ? (item.questionImages as Array<{ path?: string }>)
      : []
    const aImgs = Array.isArray(item.answerImages)
      ? (item.answerImages as Array<{ path?: string }>)
      : []
    return {
      id: Number(item.id ?? 0),
      tag: typeof item.tag === 'string' ? item.tag : null,
      question: {
        message: String(questionObj.message ?? ''),
        createdAt: typeof questionObj.createdAt === 'number' ? questionObj.createdAt : undefined,
      },
      answer: answerObj?.message
        ? {
            message: String(answerObj.message),
            createdAt: typeof answerObj.createdAt === 'number' ? answerObj.createdAt : undefined,
          }
        : null,
      sendAt: Number(item.sendAt ?? Date.now()),
      isAnonymous,
      senderName: isAnonymous ? String(item.anonymousName ?? '匿名') : String(sender ?? '匿名'),
      likes: typeof item.likes === 'number' ? item.likes : Number(item.likeCount ?? 0),
      liked: Boolean(item.liked),
      questionImages: qImgs.filter((f) => f.path).map((f) => ({ path: resolveFileUrl(f.path) })),
      answerImages: aImgs.filter((f) => f.path).map((f) => ({ path: resolveFileUrl(f.path) })),
    }
  })
}

export async function fetchPublicQuestionTags(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<string[]> {
  if (isDemo) return ['歌单建议', '日常提问', '树洞']
  const resp = await getDefaultApiClient().request<APIRoot<Array<string | { name?: string }>>>(
    '/api/qa/get-tags',
    {
      params: { id: String(userId) },
      signal,
    },
  )
  if (resp.code === 404) return []
  const raw = unwrapOk(resp, '无法获取提问标签') ?? []
  return raw
    .map((item) => (typeof item === 'string' ? item : (item.name ?? '')))
    .filter((tag) => tag.length > 0)
}

export async function sendPublicQuestion(payload: {
  userId: number
  message: string
  tag?: string
  anonymousName?: string
  isAnonymous: boolean
  isDemo: boolean
}): Promise<void> {
  if (payload.isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/qa/send', {
    method: 'POST',
    body: {
      targetId: payload.userId,
      message: payload.message,
      tag: payload.tag || undefined,
      anonymousName: payload.anonymousName || undefined,
      isAnonymous: payload.isAnonymous,
    },
  })
  unwrapOk(resp, '提交提问失败')
}

export async function likePublicQuestion(questionId: number, isDemo: boolean): Promise<void> {
  if (isDemo) return
  const resp = await getDefaultApiClient().request<APIRoot<unknown>>('/api/qa/like', {
    method: 'POST',
    params: { id: questionId },
  })
  unwrapOk(resp, '点赞失败')
}

export async function fetchPublicSchedule(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicScheduleWeek[]> {
  if (isDemo) return DEMO_SCHEDULE_WEEKS
  const resp = await getDefaultApiClient().request<APIRoot<PublicScheduleWeek[]>>(
    '/api/schedule/get',
    {
      params: { id: String(userId) },
      signal,
    },
  )
  if (resp.code === 404) return []
  return unwrapOk(resp, '无法获取日程表') ?? []
}

export function scheduleQueryOptions(userId: number, isDemo: boolean) {
  return queryOptions({
    queryKey: ['public-page', 'schedule', userId, isDemo],
    queryFn: ({ signal }) => fetchPublicSchedule(userId, isDemo, signal),
    enabled: userId > 0,
    staleTime: 60_000,
  })
}

export async function fetchPublicPointGoods(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicPointGood[]> {
  if (isDemo) return DEMO_POINT_GOODS
  const resp = await getDefaultApiClient().request<APIRoot<unknown[]>>('/api/point/get-goods', {
    params: { id: String(userId) },
    signal,
  })
  if (resp.code === 404) return []
  const items = unwrapOk(resp, '无法获取积分商品') ?? []
  return items.map((raw) => {
    const item = raw as Record<string, unknown>
    const cover = item.cover as { path?: string } | null | undefined
    const coverPath = cover?.path ?? (typeof item.coverUrl === 'string' ? item.coverUrl : null)
    return {
      id: Number(item.id ?? 0),
      name: String(item.name ?? ''),
      description: String(item.description ?? ''),
      price: Number(item.price ?? 0),
      count: typeof item.count === 'number' ? item.count : null,
      tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
      categoryId: typeof item.categoryId === 'number' ? item.categoryId : null,
      categoryName: typeof item.categoryName === 'string' ? item.categoryName : null,
      status: Number(item.status ?? 1),
      type: Number(item.type ?? 0),
      coverUrl: coverPath ? resolveFileUrl(coverPath) : null,
      canPurchase: item.canPurchase !== false,
      cannotPurchaseReason:
        typeof item.cannotPurchaseReason === 'string' ? item.cannotPurchaseReason : null,
    }
  })
}

export async function fetchPublicPointCategories(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicPointCategory[]> {
  if (isDemo) return DEMO_POINT_CATEGORIES
  const resp = await getDefaultApiClient().request<APIRoot<PublicPointCategory[]>>(
    '/api/point/categories',
    {
      params: { id: String(userId) },
      signal,
    },
  )
  if (resp.code === 404) return []
  return unwrapOk(resp, '无法获取商品分类') ?? []
}

export async function fetchPublicCheckInRanking(
  userId: number,
  isDemo: boolean,
  options?: { count?: number; monthly?: boolean },
  signal?: AbortSignal,
): Promise<PublicCheckInRankItem[]> {
  if (isDemo) return DEMO_CHECKIN_RANKING.slice(0, options?.count ?? 20)
  const startTime = options?.monthly
    ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
    : undefined
  const resp = await getDefaultApiClient().request<APIRoot<PublicCheckInRankItem[]>>(
    '/api/checkin/ranking',
    {
      params: {
        vId: userId,
        count: options?.count ?? 30,
        startTime,
      },
      signal,
    },
  )
  if (resp.code === 404) return []
  return unwrapOk(resp, '无法获取签到排行') ?? []
}

export async function fetchPublicCheckInKeyword(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<string> {
  if (isDemo) return '签到'
  try {
    const resp = await getDefaultApiClient().request<APIRoot<{ keyword?: string }>>(
      '/api/checkin/keyword',
      {
        params: { vId: userId },
        signal,
      },
    )
    if (resp.code !== 200) return '签到'
    return resp.data?.keyword || '签到'
  } catch {
    return '签到'
  }
}

export async function fetchPublicQueueState(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicQueueState> {
  if (isDemo) return DEMO_QUEUE_STATE
  const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
    '/api/queue/get-active-and-settings',
    {
      params: { id: userId },
      signal,
    },
  )
  if (resp.code === 404) {
    return { isOpen: false, items: [] }
  }
  const data = unwrapOk(resp, '无法获取排队信息') ?? {}
  const setting = (data.setting as Record<string, unknown> | undefined) ?? {}
  const rawList = Array.isArray(data.queue)
    ? data.queue
    : Array.isArray(data.items)
      ? data.items
      : []
  return {
    isOpen: Boolean(data.isOpen ?? setting.enable ?? rawList.length > 0),
    title:
      typeof setting.title === 'string'
        ? setting.title
        : typeof data.title === 'string'
          ? data.title
          : undefined,
    description: typeof setting.description === 'string' ? setting.description : undefined,
    maxSize: typeof setting.maxSize === 'number' ? setting.maxSize : undefined,
    keyword: typeof setting.keyword === 'string' ? setting.keyword : undefined,
    items: rawList.map((raw, idx) => {
      const entry = raw as Record<string, unknown>
      return {
        id: (entry.id as string | number | undefined) ?? idx,
        name: String(entry.name ?? entry.uName ?? entry.userName ?? `观众 #${idx + 1}`),
        avatar: typeof entry.avatar === 'string' ? resolveFileUrl(entry.avatar) : undefined,
        status: typeof entry.status === 'number' ? entry.status : 0,
        joinAt: Number(entry.joinAt ?? entry.createAt ?? Date.now()),
        note: typeof entry.note === 'string' ? entry.note : undefined,
      }
    }),
  }
}

export async function fetchPublicVideoCollects(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicVideoCollectItem[]> {
  if (isDemo) return DEMO_VIDEO_COLLECTS
  const resp = await getDefaultApiClient().request<APIRoot<PublicVideoCollectItem[]>>(
    '/api/video-collect/get-active',
    {
      params: { id: String(userId) },
      signal,
    },
  )
  if (resp.code === 404) return []
  return unwrapOk(resp, '无法获取视频征集活动') ?? []
}

export async function fetchPublicForumInfo(
  ownerId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicForumInfo | null> {
  if (isDemo) return DEMO_FORUM_INFO
  const resp = await getDefaultApiClient().request<APIRoot<PublicForumInfo>>(
    '/api/forum/get-forum',
    {
      params: { owner: String(ownerId) },
      signal,
    },
  )
  if (resp.code === 404) return null
  return unwrapOk(resp, '无法获取讨论区信息')
}

export async function fetchPublicForumTopics(
  ownerId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicForumTopic[]> {
  if (isDemo) return DEMO_FORUM_TOPICS
  const resp = await getDefaultApiClient().request<APIRoot<PublicForumTopic[]>>(
    '/api/forum/get-topics',
    {
      params: { owner: String(ownerId) },
      signal,
    },
  )
  if (resp.code === 404) return []
  return unwrapOk(resp, '无法获取话题列表') ?? []
}

export async function fetchPublicForumTopic(
  topicId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicForumTopic | null> {
  if (isDemo) {
    return DEMO_FORUM_TOPICS.find((t) => t.id === topicId) ?? DEMO_FORUM_TOPICS[0] ?? null
  }
  const resp = await getDefaultApiClient().request<APIRoot<PublicForumTopic>>(
    '/api/forum/get-topic',
    {
      params: { id: topicId },
      signal,
    },
  )
  if (resp.code === 404) return null
  return unwrapOk(resp, '无法获取话题详情')
}

export async function fetchPublicVoteData(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicVoteData | null> {
  if (isDemo) return DEMO_VOTE_DATA
  try {
    const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
      '/api/vote/obs-data',
      {
        params: { id: userId },
        signal,
      },
    )
    if (resp.code !== 200 || !resp.data) return null
    const d = resp.data
    const rawOpts = Array.isArray(d.options) ? d.options : []
    const options = rawOpts.map((raw, idx) => {
      const o = raw as Record<string, unknown>
      return {
        id: (o.id as string | number | undefined) ?? idx,
        label: String(o.label ?? o.title ?? o.name ?? `选项 ${idx + 1}`),
        count: Number(o.count ?? o.votes ?? 0),
        color: typeof o.color === 'string' ? o.color : undefined,
      }
    })
    return {
      active: Boolean(d.active ?? d.isActive ?? options.length > 0),
      title: String(d.title ?? '弹幕投票'),
      totalVotes: Number(d.totalVotes ?? options.reduce((sum, item) => sum + item.count, 0)),
      endAt: typeof d.endAt === 'number' ? d.endAt : undefined,
      options,
    }
  } catch {
    return null
  }
}

export async function fetchBiliSpaceVideos(
  biliId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicBiliVideo[]> {
  if (isDemo) return DEMO_BILI_VIDEOS
  if (!biliId) return []
  try {
    const resp = await getDefaultApiClient().request<APIRoot<PublicBiliVideo[]>>(
      '/api/bili/space-videos',
      {
        params: { mid: biliId },
        signal,
      },
    )
    if (resp.code !== 200) return []
    return resp.data ?? []
  } catch {
    return []
  }
}

export async function fetchBiliSpaceDynamics(
  biliId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicBiliDynamic[]> {
  if (isDemo) return DEMO_BILI_DYNAMICS
  if (!biliId) return []
  try {
    const resp = await getDefaultApiClient().request<APIRoot<PublicBiliDynamic[]>>(
      '/api/bili/space-dynamics',
      {
        params: { mid: biliId },
        signal,
      },
    )
    if (resp.code !== 200) return []
    return resp.data ?? []
  } catch {
    return []
  }
}
