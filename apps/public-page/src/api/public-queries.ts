import { queryOptions } from '@tanstack/react-query'
import { getDefaultAuthSession, readSelectedBiliToken, unwrapOk } from '@vtsuru/api'
import { ForumCommentSortTypes, ForumTopicSortTypes } from '@vtsuru/api/generated'
import { getApiBiliSpaceDynamics, getApiBiliSpaceVideos } from '@vtsuru/api/generated/bili'
import { getApiBiliAuthInfo } from '@vtsuru/api/generated/bili-auth-v2'
import { getApiVoteObsData } from '@vtsuru/api/generated/bullet-vote'
import { getApiCheckinKeyword, getApiCheckinRanking } from '@vtsuru/api/generated/check-in'
import { getApiFollowingStates } from '@vtsuru/api/generated/following'
import {
  getApiForumGetComments,
  getApiForumGetForum,
  getApiForumGetTopic,
  getApiForumGetTopics,
} from '@vtsuru/api/generated/forum'
import { getApiLiveRequestGetActiveAndSettings } from '@vtsuru/api/generated/live-request'
import {
  getApiPointCategories,
  getApiPointGetGoods,
  getApiPointUserGetAllPoint,
  getApiPointUserGetOrders,
  getApiPointUserGetPoint,
} from '@vtsuru/api/generated/point'
import { getApiQaGetPublic, getApiQaGetTags } from '@vtsuru/api/generated/qa'
import { getApiQueueGetActiveAndSettings } from '@vtsuru/api/generated/queue'
import { getApiScheduleGet } from '@vtsuru/api/generated/schedule'
import { getApiSongListGet } from '@vtsuru/api/generated/song-list'
import { getApiUserInfo } from '@vtsuru/api/generated/user'
import { getApiUserIndexGet } from '@vtsuru/api/generated/user-index'
import { getApiUserPagesGetUser } from '@vtsuru/api/generated/user-pages'
import {
  getApiVideoCollectGetActive,
  getApiVideoCollectMySubmissions,
} from '@vtsuru/api/generated/video-collect'
import { getApiVtsuruBiliUserInfoUId } from '@vtsuru/api/generated/vtsuru'
import {
  consumeDraftPreview,
  isValidSiteTemplateId,
  migrateUserPagesSettings,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'

import { readBiliProfile } from './bili-profile'
import {
  resolveFileUrl,
  toPublicForumComment,
  toPublicForumTopic,
  toPublicPointGood,
  toPublicPointOrder,
  toPublicQuestion,
  toPublicQueueState,
  toPublicUserInfo,
  toPublicVideoSubmission,
} from './public-adapters'
import type {
  BiliProfile,
  PublicBiliDynamic,
  PublicBiliVideo,
  PublicBootstrapBundle,
  PublicCheckInRankItem,
  PublicForumComment,
  PublicForumInfo,
  PublicForumPage,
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

export { resolveFileUrl } from './public-adapters'

let demoDataPromise: Promise<typeof import('./demo-data')> | null = null
function loadDemoData() {
  demoDataPromise ??= import('./demo-data')
  return demoDataPromise
}

export function getViewerAuthHeaders(): Record<string, string> {
  if (getDefaultAuthSession().token) return {}
  const biliToken = readSelectedBiliToken()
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
  const resp = await getApiUserInfo({ id: routeId }, { params: { as: asParam }, signal })
  if (resp.code === 404) return null
  const data = unwrapOk(resp, '无法获取用户信息')
  return data ? toPublicUserInfo(data) : null
}

async function fetchUserPagesSettings(
  userId: number,
  asParam?: string,
  signal?: AbortSignal,
): Promise<UserPagesSettings | null> {
  const resp = await getApiUserPagesGetUser({ id: userId }, { params: { as: asParam }, signal })
  if (resp.code === 404) return null
  const json = unwrapOk(resp, '无法获取页面配置')
  return json ? parsePagesSettingsJson(json) : null
}

async function fetchBiliProfile(biliId: number, signal?: AbortSignal): Promise<BiliProfile | null> {
  const data = await getApiVtsuruBiliUserInfoUId(biliId, { signal })
  return readBiliProfile(data)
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
  async function demoBootstrap(): Promise<PublicBootstrapBundle> {
    const demo = await loadDemoData()
    return {
      userInfo: demo.DEMO_USER_INFO,
      biliInfo: demo.DEMO_BILI_PROFILE,
      pagesSettings: demo.buildDemoPagesSettings(params.templateOverride, params.modeOverride),
      isDemoFallback: true,
    }
  }

  if (params.preview === 'demo') return demoBootstrap()

  let userInfo: PublicUserInfo | null
  try {
    userInfo = await fetchPublicUserInfo(params.routeId, params.asParam, params.signal)
  } catch (error) {
    if (shouldAllowDemoFallback(params.routeId, params.preview)) return demoBootstrap()
    throw error
  }
  if (!userInfo)
    return shouldAllowDemoFallback(params.routeId, params.preview) ? demoBootstrap() : null

  const { signal } = params
  const draftSettings = readDraftPreview(params.draftPreview, userInfo.id)
  const [remoteSettings, biliInfo, followState] = await Promise.all([
    draftSettings ?? fetchUserPagesSettings(userInfo.id, params.asParam, signal).catch(() => null),
    userInfo.biliId ? fetchBiliProfile(userInfo.biliId, signal).catch(() => null) : null,
    getApiFollowingStates({ ids: [userInfo.id] }, { signal })
      .then((response) => (response.code === 200 ? response.data?.[0] : undefined))
      .catch(() => undefined),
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
    userInfo: {
      ...userInfo,
      isFollowing: followState?.isFollowing,
      followers: followState?.followers,
    },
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
  const empty: PublicUserIndexData = { links: {}, linkOrder: [], videos: [], notification: '' }
  try {
    const resp = await getApiUserIndexGet({ id: userName }, { signal })
    if (resp.code === 404) return empty
    const data = unwrapOk(resp, '无法获取主页数据')
    if (!data) return empty
    return {
      links: data.links,
      linkOrder: data.linkOrder,
      notification: data.notification,
      videos: (data.videos ?? []).map((video) => ({
        bvid: video.id ?? undefined,
        title: video.title,
        cover: video.cover,
        description: video.description,
      })),
    }
  } catch {
    return empty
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
  const resp = await getApiSongListGet({ id: String(userId) }, { signal })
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
  const resp = await getApiLiveRequestGetActiveAndSettings({ id: userId }, { signal })
  if (resp.code === 404) return { songs: [], setting: null }
  const data = unwrapOk(resp, '无法获取点歌状态')
  return {
    songs: (data?.songs ?? []).map((song) => ({
      ...song,
      user: song.user ? { name: song.user.name, uid: song.user.uid ?? undefined } : null,
      pointCost: song.pointCost ?? undefined,
    })),
    setting: data?.setting ?? null,
  }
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
  const resp = await getApiQaGetPublic(
    { id: String(userId) },
    { headers: getViewerAuthHeaders(), signal },
  )
  if (resp.code === 404) return []
  return (unwrapOk(resp, '无法获取公开提问') ?? []).map(toPublicQuestion)
}

export async function fetchPublicQuestionTags(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<string[]> {
  if (isDemo) return ['歌单建议', '日常提问', '树洞']
  const resp = await getApiQaGetTags({ id: String(userId) }, { signal })
  if (resp.code === 404) return []
  return (unwrapOk(resp, '无法获取提问标签') ?? [])
    .map((tag) => (typeof tag === 'string' ? tag : tag.name))
    .filter(Boolean)
}

export async function fetchPublicSchedule(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicScheduleWeek[]> {
  if (isDemo) return (await loadDemoData()).DEMO_SCHEDULE_WEEKS
  const resp = await getApiScheduleGet({ id: String(userId) }, { signal })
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
  const resp = await getApiPointGetGoods(
    { id: String(userId) },
    { headers: getViewerAuthHeaders(), signal },
  )
  if (resp.code === 404) return []
  return (unwrapOk(resp, '无法获取积分商品') ?? []).map(toPublicPointGood)
}

export async function fetchPublicPointCategories(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicPointCategory[]> {
  if (isDemo) return (await loadDemoData()).DEMO_POINT_CATEGORIES
  const resp = await getApiPointCategories({ id: String(userId) }, { signal })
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
    const resp = await getApiPointUserGetPoint(
      { id: vId },
      { headers: getViewerAuthHeaders(), signal },
    )
    return resp.code === 200 ? (resp.data ?? null) : null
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
    const resp = await getApiBiliAuthInfo({ headers: getViewerAuthHeaders(), signal })
    return resp.code === 200 ? (resp.data?.address ?? []) : []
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
    const resp = await getApiPointUserGetOrders({ headers: getViewerAuthHeaders(), signal })
    return resp.code === 200 ? (resp.data ?? []).map(toPublicPointOrder) : []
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
  const now = new Date()
  const startTime = options?.monthly
    ? new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
    : undefined
  const resp = await getApiCheckinRanking(
    { vId: userId, count: options?.count ?? 100, startTime },
    { signal },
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
    const resp = await getApiCheckinKeyword({ vId: userId }, { signal })
    return resp.code === 200 ? resp.data?.keyword || '签到' : '签到'
  } catch {
    return '签到'
  }
}

const checkInDay = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
})

export async function fetchViewerCheckInStatus(
  vId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<ViewerCheckInStatus | null> {
  if (isDemo) {
    return { hasCheckedInToday: false, consecutiveDays: 6, totalDays: 24, points: 2850 }
  }
  try {
    const resp = await getApiPointUserGetAllPoint({ headers: getViewerAuthHeaders(), signal })
    if (resp.code !== 200) return null
    const summary = resp.data?.find((entry) => entry.owner.id === vId)
    const lastCheckInTime = summary?.lastCheckInAt ?? undefined
    return {
      hasCheckedInToday:
        lastCheckInTime != null && checkInDay.format(lastCheckInTime) === checkInDay.format(),
      consecutiveDays: summary?.consecutiveCheckInDays ?? 0,
      totalDays: summary?.totalCheckInDays ?? 0,
      points: summary?.points ?? 0,
      lastCheckInTime,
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
  const resp = await getApiQueueGetActiveAndSettings({ id: userId }, { signal })
  if (resp.code === 404) return { isOpen: false, items: [] }
  const data = unwrapOk(resp, '无法获取排队信息')
  return data ? toPublicQueueState(data) : { isOpen: false, items: [] }
}

export async function fetchPublicVideoCollects(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicVideoCollectItem[]> {
  if (isDemo) return (await loadDemoData()).DEMO_VIDEO_COLLECTS
  const resp = await getApiVideoCollectGetActive({ id: String(userId) }, { signal })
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
    const resp = await getApiVideoCollectMySubmissions(
      { id: tableId },
      { headers: getViewerAuthHeaders(), signal },
    )
    return resp.code === 200 ? (resp.data ?? []).map(toPublicVideoSubmission) : []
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
  const resp = await getApiForumGetForum({ owner: String(ownerId) }, { signal })
  if (resp.code === 404) return null
  const data = unwrapOk(resp, '无法获取讨论区信息')
  if (!data) return null
  return {
    ownerId: data.owner.id,
    name: data.name,
    description: data.description ?? undefined,
    topicCount: data.topicCount,
    level: data.level,
    isApplied: data.isApplied,
    isMember: data.isMember,
    isAdmin: data.isAdmin,
    requireApply: data.settings.requireApply,
    allowedViewerLevel: data.settings.allowedViewerLevel,
  }
}

export const FORUM_TOPIC_PAGE_SIZE = 30

export async function fetchPublicForumTopics(
  ownerId: number,
  isDemo: boolean,
  page = 1,
  sort: ForumTopicSortTypes = ForumTopicSortTypes.Time,
  signal?: AbortSignal,
): Promise<PublicForumPage<PublicForumTopic>> {
  if (isDemo) {
    const { DEMO_FORUM_TOPICS } = await loadDemoData()
    return { items: DEMO_FORUM_TOPICS, total: DEMO_FORUM_TOPICS.length, hasMore: false }
  }
  const resp = await getApiForumGetTopics(
    { owner: String(ownerId), page, pageSize: FORUM_TOPIC_PAGE_SIZE, sort },
    { signal },
  )
  if (resp.code === 404) return { items: [], total: 0, hasMore: false }
  const items = (unwrapOk(resp, '无法获取话题列表') ?? []).map((topic) => toPublicForumTopic(topic))
  return { items, total: resp.total, hasMore: resp.more }
}

export async function fetchPublicForumTopic(
  topicId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicForumTopic | null> {
  if (isDemo) {
    const { DEMO_FORUM_TOPICS } = await loadDemoData()
    return DEMO_FORUM_TOPICS.find((topic) => topic.id === topicId) ?? DEMO_FORUM_TOPICS[0] ?? null
  }
  const resp = await getApiForumGetTopic({ topic: topicId }, { signal })
  if (resp.code === 404) return null
  const topic = unwrapOk(resp, '无法获取话题详情')
  return topic ? toPublicForumTopic(topic, topic.content) : null
}

export const FORUM_COMMENT_PAGE_SIZE = 20

export async function fetchForumComments(
  topicId: number,
  isDemo: boolean,
  page = 1,
  signal?: AbortSignal,
): Promise<PublicForumPage<PublicForumComment>> {
  if (isDemo) {
    const topic = await fetchPublicForumTopic(topicId, true)
    const items = topic?.comments ?? []
    return { items, total: items.length, hasMore: false }
  }
  const resp = await getApiForumGetComments(
    {
      topic: topicId,
      page,
      pageSize: FORUM_COMMENT_PAGE_SIZE,
      sort: ForumCommentSortTypes.Time,
    },
    { signal },
  )
  if (resp.code === 404) return { items: [], total: 0, hasMore: false }
  const items = (unwrapOk(resp, '无法获取评论') ?? []).map(toPublicForumComment)
  return { items, total: resp.total, hasMore: resp.more }
}

export async function fetchPublicVoteData(
  userId: number,
  isDemo: boolean,
  signal?: AbortSignal,
): Promise<PublicVoteData | null> {
  if (isDemo) return (await loadDemoData()).DEMO_VOTE_DATA
  try {
    const resp = await getApiVoteObsData({ id: userId }, { signal })
    if (resp.code !== 200 || !resp.data) return null
    const data = resp.data
    return {
      active: data.isActive,
      title: data.title,
      totalVotes: data.totalVotes,
      endAt: data.endTime ?? undefined,
      options: data.options.map((option) => ({
        id: option.index,
        label: option.text,
        count: option.count,
      })),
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
    const resp = await getApiBiliSpaceVideos({ uid: biliId }, { signal })
    if (resp.code !== 200) return []
    return (resp.data ?? []).map((video) => ({
      ...video,
      length: video.duration,
      created: video.pubdate,
    }))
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
    const resp = await getApiBiliSpaceDynamics({ uid: biliId }, { signal })
    if (resp.code !== 200) return []
    return (resp.data ?? []).map((item) => ({
      id: item.id,
      text: item.text,
      images: item.images,
      publishTime: item.pubTs,
      url: item.jumpUrl,
    }))
  } catch {
    return []
  }
}

export async function fetchViewerBiliIdentity(
  signal?: AbortSignal,
): Promise<ViewerBiliIdentity | null> {
  if (!getDefaultAuthSession().token && !readSelectedBiliToken()) return null
  try {
    const resp = await getApiBiliAuthInfo({ headers: getViewerAuthHeaders(), signal })
    if (resp.code !== 200 || !resp.data) return null
    const data = resp.data
    return {
      id: data.id,
      userId: data.userId,
      openId: data.openId,
      name: data.name ?? `UID ${data.userId}`,
      face: data.avatar ? resolveFileUrl(data.avatar) : undefined,
      guardInfo: data.guardInfo,
    }
  } catch {
    return null
  }
}
