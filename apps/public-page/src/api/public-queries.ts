import { queryOptions } from '@tanstack/react-query'
import {
  type APIRoot,
  getDefaultApiClient,
  getDefaultApiEndpoints,
  getDefaultAuthSession,
  unwrapOk,
} from '@vtsuru/api'
import {
  consumeDraftPreview,
  isValidSiteTemplateId,
  migrateUserPagesSettings,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'

let demoDataPromise: Promise<typeof import('./demo-data')> | null = null
function loadDemoData() {
  demoDataPromise ??= import('./demo-data')
  return demoDataPromise
}
import type {
  BiliProfile,
  PublicBiliDynamic,
  PublicBiliVideo,
  PublicBootstrapBundle,
  PublicCheckInRankItem,
  PublicForumComment,
  PublicForumInfo,
  PublicForumReply,
  PublicForumTopic,
  PublicPointCategory,
  PublicPointGood,
  PublicPointOrderResult,
  PublicQuestionItem,
  PublicQueueState,
  PublicScheduleWeek,
  PublicSongItem,
  PublicSongRequestState,
  PublicUserIndexData,
  PublicUserInfo,
  PublicVideoCollectItem,
  PublicVideoSubmission,
  PublicVoteData,
  ViewerBiliIdentity,
  ViewerCheckInStatus,
  ViewerShippingAddress,
} from './types'

const BILI_AUTH_STORAGE_KEY = 'Bili.Auth.Selected'

export function resolveFileUrl(input?: string | null): string {
  if (!input) return ''
  return getDefaultApiEndpoints().resolveFileUrl(input)
}

export function readStoredBiliToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(BILI_AUTH_STORAGE_KEY)
    if (!raw) return null
    if (raw.startsWith('"')) {
      const parsed = JSON.parse(raw) as unknown
      return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : null
    }
    return raw.trim() || null
  } catch {
    return null
  }
}

export function getViewerAuthHeaders(): Record<string, string> {
  if (getDefaultAuthSession().token) return {}
  const biliToken = readStoredBiliToken()
  return biliToken ? { 'Bili-Auth': biliToken } : {}
}

function parsePagesSettingsJson(raw: string): UserPagesSettings {
  const parsed: unknown = JSON.parse(raw, (_key, value: unknown) =>
    typeof value === 'string' ? resolveFileUrl(value) : value,
  )
  return migrateUserPagesSettings(parsed)
}

function readDraftPreview(token: string | undefined, userId: number): UserPagesSettings | null {
  if (!token) return null
  return consumeDraftPreview(token, userId)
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
    const demo = await loadDemoData()
    return {
      userInfo: demo.DEMO_USER_INFO,
      biliInfo: demo.DEMO_BILI_PROFILE,
      pagesSettings: demo.buildDemoPagesSettings(params.templateOverride, params.modeOverride),
      isDemoFallback: true,
    }
  }

  let userInfo: PublicUserInfo | null = null
  try {
    userInfo = await fetchPublicUserInfo(params.routeId, params.asParam, params.signal)
  } catch (error) {
    if (allowDemo) {
      const demo = await loadDemoData()
      return {
        userInfo: demo.DEMO_USER_INFO,
        biliInfo: demo.DEMO_BILI_PROFILE,
        pagesSettings: demo.buildDemoPagesSettings(params.templateOverride, params.modeOverride),
        isDemoFallback: true,
      }
    }
    throw error
  }

  if (!userInfo) {
    if (allowDemo) {
      const demo = await loadDemoData()
      return {
        userInfo: demo.DEMO_USER_INFO,
        biliInfo: demo.DEMO_BILI_PROFILE,
        pagesSettings: demo.buildDemoPagesSettings(params.templateOverride, params.modeOverride),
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
  if (isDemo) return (await loadDemoData()).DEMO_INDEX_DATA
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
  if (isDemo) return (await loadDemoData()).DEMO_SONGS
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
  if (isDemo) return (await loadDemoData()).DEMO_SONG_REQUEST_STATE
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
  if (isDemo) return (await loadDemoData()).DEMO_QUESTIONS
  const resp = await getDefaultApiClient().request<APIRoot<unknown[]>>('/api/qa/get-public', {
    params: { id: String(userId) },
    headers: getViewerAuthHeaders(),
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

export async function fetchPublicSchedule(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicScheduleWeek[]> {
  if (isDemo) return (await loadDemoData()).DEMO_SCHEDULE_WEEKS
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
  if (isDemo) return (await loadDemoData()).DEMO_POINT_GOODS
  const resp = await getDefaultApiClient().request<APIRoot<unknown[]>>('/api/point/get-goods', {
    params: { id: String(userId) },
    headers: getViewerAuthHeaders(),
    signal,
  })
  if (resp.code === 404) return []
  const items = unwrapOk(resp, '无法获取积分商品') ?? []
  return items.map((raw) => {
    const item = raw as Record<string, unknown>
    const cover = item.cover as { path?: string } | null | undefined
    const coverPath = cover?.path ?? (typeof item.coverUrl === 'string' ? item.coverUrl : null)
    const rawSubs = Array.isArray(item.subItems) ? (item.subItems as Record<string, unknown>[]) : []
    const serviceCfg = item.serviceConfig as { fields?: Record<string, unknown>[] } | undefined
    return {
      id: Number(item.id ?? 0),
      name: String(item.name ?? ''),
      description: String(item.description ?? ''),
      content: typeof item.content === 'string' ? item.content : null,
      price: Number(item.price ?? 0),
      originalPrice: typeof item.originalPrice === 'number' ? item.originalPrice : undefined,
      isOnDiscount: Boolean(item.isOnDiscount),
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
      allowGuardLevel: typeof item.allowGuardLevel === 'number' ? item.allowGuardLevel : 0,
      canFreeBuy: Boolean(item.canFreeBuy),
      hasGuardFreePrivilege: Boolean(item.hasGuardFreePrivilege),
      isAllowRebuy: item.isAllowRebuy !== false,
      maxBuyCount: typeof item.maxBuyCount === 'number' ? item.maxBuyCount : 99,
      purchasedCount: typeof item.purchasedCount === 'number' ? item.purchasedCount : 0,
      soldCount: typeof item.soldCount === 'number' ? item.soldCount : 0,
      hasPurchased: Boolean(item.hasPurchased),
      maxSubItemSelections:
        typeof item.maxSubItemSelections === 'number' ? item.maxSubItemSelections : null,
      subItems:
        rawSubs.length > 0
          ? rawSubs.map((sub) => {
              const subCover = sub.cover as { path?: string } | null | undefined
              return {
                id: Number(sub.id ?? 0),
                name: String(sub.name ?? ''),
                description: typeof sub.description === 'string' ? sub.description : null,
                count: typeof sub.count === 'number' ? sub.count : null,
                price: Number(sub.price ?? 0),
                originalPrice:
                  typeof sub.originalPrice === 'number' ? sub.originalPrice : undefined,
                type: Number(sub.type ?? 0),
                maxBuyCount: typeof sub.maxBuyCount === 'number' ? sub.maxBuyCount : undefined,
                canFreeBuy: Boolean(sub.canFreeBuy),
                coverUrl: subCover?.path ? resolveFileUrl(subCover.path) : null,
              }
            })
          : undefined,
      serviceFields: Array.isArray(serviceCfg?.fields)
        ? serviceCfg.fields.map((f) => ({
            id: String(f.id ?? ''),
            label: String(f.label ?? ''),
            type: Number(f.type ?? 0),
            required: Boolean(f.required),
            placeholder: typeof f.placeholder === 'string' ? f.placeholder : null,
            options: Array.isArray(f.options) ? f.options.map(String) : null,
          }))
        : undefined,
    }
  })
}

export async function fetchPublicPointCategories(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicPointCategory[]> {
  if (isDemo) return (await loadDemoData()).DEMO_POINT_CATEGORIES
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

export async function fetchViewerPoints(
  vId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<number | null> {
  if (isDemo) return 2850
  try {
    const resp = await getDefaultApiClient().request<APIRoot<number>>('/api/point/user/get-point', {
      params: { id: vId },
      headers: getViewerAuthHeaders(),
      signal,
    })
    if (resp.code !== 200) return null
    return typeof resp.data === 'number' ? resp.data : null
  } catch {
    return null
  }
}

export async function fetchViewerAddresses(
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<ViewerShippingAddress[]> {
  if (isDemo) return (await loadDemoData()).DEMO_VIEWER_ADDRESSES
  try {
    const resp = await getDefaultApiClient().request<APIRoot<ViewerShippingAddress[]>>(
      '/api/point/user/get-addresses',
      {
        headers: getViewerAuthHeaders(),
        signal,
      },
    )
    if (resp.code !== 200) return []
    return resp.data ?? []
  } catch {
    return []
  }
}

export async function fetchViewerOrders(
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicPointOrderResult[]> {
  if (isDemo) return []
  try {
    const resp = await getDefaultApiClient().request<APIRoot<Array<Record<string, unknown>>>>(
      '/api/point/user/get-orders',
      {
        headers: getViewerAuthHeaders(),
        signal,
      },
    )
    if (resp.code !== 200) return []
    return (resp.data ?? []).map((item) => {
      const goods = (item.goods as Record<string, unknown> | undefined) ?? {}
      return {
        id: Number(item.id ?? 0),
        point: Number(item.point ?? 0),
        type: Number(item.type ?? 0),
        status: Number(item.status ?? 0),
        remark: typeof item.remark === 'string' ? item.remark : null,
        createAt: Number(item.createAt ?? Date.now()),
        goodsName: String(goods.name ?? '积分商品'),
        goodsContent: typeof goods.content === 'string' ? goods.content : null,
        virtualKeys: Array.isArray(goods.virtualKeys) ? goods.virtualKeys.map(String) : null,
      }
    })
  } catch {
    return []
  }
}

export async function fetchPublicCheckInRanking(
  userId: number,
  isDemo: boolean,
  options?: { count?: number; monthly?: boolean },
  signal?: AbortSignal,
): Promise<PublicCheckInRankItem[]> {
  if (isDemo) return (await loadDemoData()).DEMO_CHECKIN_RANKING.slice(0, options?.count ?? 20)
  const startTime = options?.monthly
    ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
    : undefined
  const resp = await getDefaultApiClient().request<APIRoot<PublicCheckInRankItem[]>>(
    '/api/checkin/ranking',
    {
      params: {
        vId: userId,
        count: options?.count ?? 100,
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

export async function fetchViewerCheckInStatus(
  vId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<ViewerCheckInStatus | null> {
  if (isDemo) {
    return {
      hasCheckedInToday: false,
      consecutiveDays: 6,
      totalDays: 24,
      points: 2850,
    }
  }
  try {
    const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
      '/api/checkin/status',
      {
        params: { vId },
        headers: getViewerAuthHeaders(),
        signal,
      },
    )
    if (resp.code !== 200 || !resp.data) return null
    const d = resp.data
    return {
      hasCheckedInToday: Boolean(d.hasCheckedInToday),
      consecutiveDays: Number(d.consecutiveDays ?? 0),
      totalDays: Number(d.totalDays ?? d.totalCheckInCount ?? 0),
      points: Number(d.points ?? 0),
      todayRank: typeof d.todayRank === 'number' ? d.todayRank : undefined,
      lastCheckInTime: typeof d.lastCheckInTime === 'number' ? d.lastCheckInTime : undefined,
    }
  } catch {
    return null
  }
}

export async function fetchPublicQueueState(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicQueueState> {
  if (isDemo) return (await loadDemoData()).DEMO_QUEUE_STATE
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
    isOpen: Boolean(data.isOpen ?? setting.allowFromWeb ?? setting.enable ?? rawList.length > 0),
    title:
      typeof setting.title === 'string'
        ? setting.title
        : typeof data.title === 'string'
          ? data.title
          : undefined,
    description: typeof setting.description === 'string' ? setting.description : undefined,
    maxSize: typeof setting.queueMaxSize === 'number' ? setting.queueMaxSize : undefined,
    teamSize: typeof setting.teamSize === 'number' ? setting.teamSize : 1,
    keyword: typeof setting.keyword === 'string' ? setting.keyword : undefined,
    leaveKeyword: typeof setting.leaveKeyword === 'string' ? setting.leaveKeyword : undefined,
    allowFromWeb: Boolean(setting.allowFromWeb),
    enableOnStreaming: Boolean(setting.enableOnStreaming),
    needJianzhang: Boolean(setting.needJianzhang),
    needTidu: Boolean(setting.needTidu),
    needZongdu: Boolean(setting.needZongdu),
    fanMedalMinLevel:
      typeof setting.fanMedalMinLevel === 'number' ? setting.fanMedalMinLevel : null,
    enablePointJoin: Boolean(setting.enablePointJoin),
    pointJoinCost: typeof setting.pointJoinCost === 'number' ? setting.pointJoinCost : 0,
    allowPointPriority: Boolean(setting.allowPointPriority),
    pointPriorityCost:
      typeof setting.pointPriorityCost === 'number' ? setting.pointPriorityCost : 0,
    items: rawList.map((raw, idx) => {
      const entry = raw as Record<string, unknown>
      const userObj = entry.user as Record<string, unknown> | undefined
      return {
        id: (entry.id as string | number | undefined) ?? idx,
        name: String(
          userObj?.name ?? entry.name ?? entry.uName ?? entry.userName ?? `观众 #${idx + 1}`,
        ),
        avatar: typeof entry.avatar === 'string' ? resolveFileUrl(entry.avatar) : undefined,
        status: typeof entry.status === 'number' ? entry.status : 0,
        from: typeof entry.from === 'number' ? entry.from : 0,
        joinAt: Number(entry.joinAt ?? entry.createAt ?? Date.now()),
        note:
          typeof entry.content === 'string'
            ? entry.content
            : typeof entry.note === 'string'
              ? entry.note
              : undefined,
        uid: typeof userObj?.uid === 'number' ? userObj.uid : undefined,
        oid: typeof userObj?.oid === 'string' ? userObj.oid : undefined,
        priorityLevel: typeof entry.priorityLevel === 'number' ? entry.priorityLevel : 0,
        pointCost: typeof entry.pointCost === 'number' ? entry.pointCost : 0,
        batchNo: typeof entry.batchNo === 'number' ? entry.batchNo : null,
      }
    }),
  }
}

export async function fetchPublicVideoCollects(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicVideoCollectItem[]> {
  if (isDemo) return (await loadDemoData()).DEMO_VIDEO_COLLECTS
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

export async function fetchMyVideoSubmissions(
  tableId: string,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicVideoSubmission[]> {
  if (isDemo) return (await loadDemoData()).DEMO_VIDEO_SUBMISSIONS
  try {
    const resp = await getDefaultApiClient().request<APIRoot<Array<Record<string, unknown>>>>(
      '/api/video-collect/my-submissions',
      {
        params: { id: tableId },
        headers: getViewerAuthHeaders(),
        signal,
      },
    )
    if (resp.code !== 200 || !Array.isArray(resp.data)) return []
    return resp.data.map((item) => {
      const video = (item.video as Record<string, unknown> | undefined) ?? item
      return {
        bvid: String(video.bvid ?? item.bvid ?? ''),
        title: String(video.title ?? item.title ?? video.bvid ?? ''),
        cover: typeof video.cover === 'string' ? video.cover : undefined,
        status: Number(item.status ?? 0),
        createAt: Number(item.createAt ?? Date.now()),
        description: typeof item.description === 'string' ? item.description : null,
        rejectReason: typeof item.rejectReason === 'string' ? item.rejectReason : null,
      }
    })
  } catch {
    return []
  }
}

export async function fetchPublicForumInfo(
  ownerId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicForumInfo | null> {
  if (isDemo) return (await loadDemoData()).DEMO_FORUM_INFO
  const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
    '/api/forum/get-forum',
    {
      params: { owner: String(ownerId) },
      signal,
    },
  )
  if (resp.code === 404 || !resp.data) return null
  const data = unwrapOk(resp, '无法获取讨论区信息')
  const owner = data.owner as { id?: number } | undefined
  const settings = data.settings as
    | { requireApply?: boolean; allowedViewerLevel?: number; allowAnonymous?: boolean }
    | undefined
  return {
    id: Number(data.id ?? 0),
    ownerId: typeof owner?.id === 'number' ? owner.id : ownerId,
    name: String(data.name ?? '公开讨论区'),
    description: typeof data.description === 'string' ? data.description : undefined,
    topicCount: typeof data.topicCount === 'number' ? data.topicCount : undefined,
    allowAnonymous: settings?.allowAnonymous,
    level: typeof data.level === 'number' ? data.level : 1,
    isApplied: Boolean(data.isApplied),
    isAdmin: Boolean(data.isAdmin),
    requireApply: Boolean(settings?.requireApply),
    allowedViewerLevel:
      typeof settings?.allowedViewerLevel === 'number' ? settings.allowedViewerLevel : 0,
  }
}

export async function fetchPublicForumTopics(
  ownerId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicForumTopic[]> {
  if (isDemo) return (await loadDemoData()).DEMO_FORUM_TOPICS
  const resp = await getDefaultApiClient().request<APIRoot<Array<Record<string, unknown>>>>(
    '/api/forum/get-topics',
    {
      params: { owner: String(ownerId), ps: 30, pn: 1 },
      signal,
    },
  )
  if (resp.code === 404) return []
  const rows = unwrapOk(resp, '无法获取话题列表') ?? []
  return rows.map((raw) => {
    const userObj = raw.user as { name?: string; faceUrl?: string } | undefined
    return {
      id: Number(raw.id ?? 0),
      title: String(raw.title ?? ''),
      summary: typeof raw.summary === 'string' ? raw.summary : undefined,
      contentHtml: typeof raw.content === 'string' ? raw.content : undefined,
      authorName: String(raw.authorName ?? userObj?.name ?? '匿名用户'),
      authorAvatar: userObj?.faceUrl ? resolveFileUrl(userObj.faceUrl) : undefined,
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : undefined,
      pinned: Boolean(raw.pinned ?? raw.isTop),
      isLocked: Boolean(raw.isLocked),
      liked: Boolean(raw.liked),
      viewCount: Number(raw.viewCount ?? raw.views ?? 0),
      replyCount: Number(raw.replyCount ?? raw.commentCount ?? 0),
      likeCount: Number(raw.likeCount ?? raw.likes ?? 0),
      createAt: Number(raw.createAt ?? Date.now()),
    }
  })
}

export async function fetchPublicForumTopic(
  topicId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicForumTopic | null> {
  if (isDemo) {
    const { DEMO_FORUM_TOPICS } = await loadDemoData()
    return DEMO_FORUM_TOPICS.find((t) => t.id === topicId) ?? DEMO_FORUM_TOPICS[0] ?? null
  }
  const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
    '/api/forum/get-topic',
    {
      params: { id: topicId },
      signal,
    },
  )
  if (resp.code === 404 || !resp.data) return null
  const raw = unwrapOk(resp, '无法获取话题详情')
  const userObj = raw.user as { name?: string; faceUrl?: string } | undefined
  return {
    id: Number(raw.id ?? 0),
    title: String(raw.title ?? ''),
    summary: typeof raw.summary === 'string' ? raw.summary : undefined,
    contentHtml:
      typeof raw.content === 'string'
        ? raw.content
        : typeof raw.contentHtml === 'string'
          ? raw.contentHtml
          : undefined,
    authorName: String(raw.authorName ?? userObj?.name ?? '匿名用户'),
    authorAvatar: userObj?.faceUrl ? resolveFileUrl(userObj.faceUrl) : undefined,
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : undefined,
    pinned: Boolean(raw.pinned ?? raw.isTop),
    isLocked: Boolean(raw.isLocked),
    liked: Boolean(raw.liked),
    viewCount: Number(raw.viewCount ?? raw.views ?? 0),
    replyCount: Number(raw.replyCount ?? raw.commentCount ?? 0),
    likeCount: Number(raw.likeCount ?? raw.likes ?? 0),
    createAt: Number(raw.createAt ?? Date.now()),
  }
}

export async function fetchForumComments(
  topicId: number,
  isDemo: boolean,
  page = 1,
  signal?: AbortSignal,
): Promise<PublicForumComment[]> {
  if (isDemo) {
    const { DEMO_FORUM_TOPICS } = await loadDemoData()
    const topic = DEMO_FORUM_TOPICS.find((t) => t.id === topicId) ?? DEMO_FORUM_TOPICS[0]
    return topic?.comments ?? []
  }
  const resp = await getDefaultApiClient().request<APIRoot<Array<Record<string, unknown>>>>(
    '/api/forum/get-comments',
    {
      params: { id: topicId, pn: page, ps: 20 },
      signal,
    },
  )
  if (resp.code === 404 || !Array.isArray(resp.data)) return []
  return resp.data.map((raw) => {
    const userObj = raw.user as { name?: string; faceUrl?: string } | undefined
    const rawReplies = Array.isArray(raw.replies)
      ? (raw.replies as Array<Record<string, unknown>>)
      : []
    const replies: PublicForumReply[] = rawReplies.map((r) => {
      const rUser = r.user as { name?: string; faceUrl?: string } | undefined
      const replyToUser = r.replyToUser as { name?: string } | undefined
      return {
        id: Number(r.id ?? 0),
        authorName: String(rUser?.name ?? r.authorName ?? '用户'),
        authorAvatar: rUser?.faceUrl ? resolveFileUrl(rUser.faceUrl) : undefined,
        contentHtml: String(r.content ?? r.contentHtml ?? ''),
        createAt: Number(r.createAt ?? Date.now()),
        likeCount: typeof r.likeCount === 'number' ? r.likeCount : undefined,
        replyToName: replyToUser?.name,
      }
    })
    return {
      id: Number(raw.id ?? 0),
      authorName: String(userObj?.name ?? raw.authorName ?? '用户'),
      authorAvatar: userObj?.faceUrl ? resolveFileUrl(userObj.faceUrl) : undefined,
      contentHtml: String(raw.content ?? raw.contentHtml ?? ''),
      createAt: Number(raw.createAt ?? Date.now()),
      likeCount: Number(raw.likeCount ?? raw.likes ?? 0),
      liked: Boolean(raw.liked),
      replies,
    }
  })
}

export async function fetchPublicVoteData(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicVoteData | null> {
  if (isDemo) return (await loadDemoData()).DEMO_VOTE_DATA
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
  if (isDemo) return (await loadDemoData()).DEMO_BILI_VIDEOS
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
  if (isDemo) return (await loadDemoData()).DEMO_BILI_DYNAMICS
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

export async function fetchViewerBiliIdentity(
  signal?: AbortSignal,
): Promise<ViewerBiliIdentity | null> {
  const hasSiteToken = Boolean(getDefaultAuthSession().token)
  const biliToken = readStoredBiliToken()
  if (!hasSiteToken && !biliToken) return null
  try {
    const resp = await getDefaultApiClient().request<APIRoot<Record<string, unknown>>>(
      '/api/bili-auth/info',
      {
        headers: getViewerAuthHeaders(),
        signal,
      },
    )
    if (resp.code !== 200 || !resp.data) return null
    const d = resp.data
    return {
      id: Number(d.id ?? 0),
      userId: Number(d.userId ?? 0),
      openId: typeof d.openId === 'string' ? d.openId : undefined,
      name: String(d.name ?? `UID ${d.userId ?? ''}`),
      face: typeof d.avatar === 'string' ? resolveFileUrl(d.avatar) : undefined,
      guardInfo:
        d.guardInfo && typeof d.guardInfo === 'object'
          ? (d.guardInfo as Record<number, number>)
          : undefined,
    }
  } catch {
    return null
  }
}
