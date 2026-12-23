import { getApiBaseUrl } from '@/shared/config'

import { QueryGetAPI, QueryPostAPI, unwrapOk } from './query'

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export interface BiliEmoticonPackage {
  pkgId: number
  pkgType: number
  pkgName: string
  emoticons: Record<string, string>
}

export interface BiliRoomEmoticonsResult {
  roomId: number
  room: Record<string, string>
  packages: BiliEmoticonPackage[]
}

export interface BiliGiftConfigItem {
  id: number
  name: string
  price: number
  coinType: string
  imgBasic: string
  gif: string
  webp: string
  desc: string
  isBlindBox: boolean
}

export interface BiliSpaceVideoItem {
  bvid: string
  aid: number
  title: string
  pic: string
  duration: string
  durationSeconds: number
  play: number
  pubdate: number
  description: string
}

export interface BiliSpaceDynamicItem {
  id: string
  type: string
  pubTs: number
  text: string
  images: string[]
  jumpUrl: string
  videoBvid?: string
  videoTitle?: string
  videoCover?: string
}

export interface BiliCollectionVideoItem {
  bvid: string
  aid: number
  title: string
  cover: string
  ownerName: string
  ownerMid: number
  duration: number
  play: number
  like: number
  coin: number
  favorite: number
  pubdate: number
  pages: Array<{ page: number; cid: number; part: string; duration: number }>
  tags: string[]
}

export interface LiveReplayMatchCandidate {
  bvid: string
  aid: number
  title: string
  cover: string
  durationSeconds: number
  pubdate: number
  score: number
}

export interface LiveReplayInfo {
  liveId: string
  replayBvid?: string | null
  replayAid?: number | null
  replayTitle?: string | null
  replayOffsetSeconds: number
}

export interface LiveTimelineChapter {
  offsetSeconds: number
  timeText: string
  label: string
  source: 'marker' | 'song' | 'danmaku_peak' | 'transcript'
}

export interface BiliResolvedVideoInfo {
  bvid: string
  title: string
  cover: string
  ownerName: string
  ownerUid: number
  duration: number
  page: number
  pageCount: number
  startTime?: number | null
}

const MAX_VIDEO_RESOLVE_CACHE = 200
const resolvedVideoCache = new Map<string, BiliResolvedVideoInfo>()
const inflightVideoResolves = new Map<string, Promise<BiliResolvedVideoInfo>>()
let videoResolveCacheGeneration = 0

function normalizeVideoResolveKey(input: string): string {
  const trimmed = input.trim()
  if (/^bv[0-9A-Za-z]{10}$/i.test(trimmed)) {
    return `BV${trimmed.slice(2)}`
  }
  return trimmed
}

function setBoundedCache<K, V>(cache: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (cache.has(key)) {
    cache.delete(key)
  }
  while (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value
    if (oldestKey === undefined) break
    cache.delete(oldestKey)
  }
  cache.set(key, value)
}

export function getCachedBiliVideoInfo(input: string): BiliResolvedVideoInfo | undefined {
  return resolvedVideoCache.get(normalizeVideoResolveKey(input))
}

export function clearBiliVideoResolveCache(): void {
  videoResolveCacheGeneration += 1
  resolvedVideoCache.clear()
  inflightVideoResolves.clear()
}

export async function resolveBiliVideo(input: string): Promise<BiliResolvedVideoInfo> {
  const key = normalizeVideoResolveKey(input)
  const cached = resolvedVideoCache.get(key)
  if (cached) return cached

  const existing = inflightVideoResolves.get(key)
  if (existing) return existing

  const generation = videoResolveCacheGeneration
  const promise = (async () => {
    const resp = await QueryGetAPI<BiliResolvedVideoInfo>(api('bili/resolve-video'), { input: key })
    const data = unwrapOk(resp, '解析 B 站视频信息失败')
    if (generation === videoResolveCacheGeneration) {
      setBoundedCache(resolvedVideoCache, key, data, MAX_VIDEO_RESOLVE_CACHE)
      // 仅缓存规范 BV 的纯视频元信息（复位 page/startTime），避免含分 P/空降参数的链接污染同视频裸 BV
      if (data.bvid && data.bvid !== key && !resolvedVideoCache.has(data.bvid)) {
        setBoundedCache(
          resolvedVideoCache,
          data.bvid,
          { ...data, page: 1, startTime: null },
          MAX_VIDEO_RESOLVE_CACHE,
        )
      }
    }
    return data
  })()

  inflightVideoResolves.set(key, promise)
  try {
    return await promise
  } finally {
    if (generation === videoResolveCacheGeneration && inflightVideoResolves.get(key) === promise) {
      inflightVideoResolves.delete(key)
    }
  }
}

export async function fetchRoomEmoticons(roomId: number): Promise<BiliRoomEmoticonsResult> {
  const resp = await QueryGetAPI<BiliRoomEmoticonsResult>(api('bili/room-emoticons'), { roomId })
  return unwrapOk(resp, '获取房间专属表情失败')
}

export async function fetchGiftConfig(roomId = 0): Promise<BiliGiftConfigItem[]> {
  const resp = await QueryGetAPI<BiliGiftConfigItem[]>(api('bili/gift-config'), roomId > 0 ? { roomId } : undefined)
  return unwrapOk(resp, '获取礼物配置失败')
}

export async function fetchBiliSpaceVideos(
  uid: number,
  options?: { page?: number; pageSize?: number; keyword?: string; seasonId?: number },
  signal?: AbortSignal,
): Promise<BiliSpaceVideoItem[]> {
  const resp = await QueryGetAPI<BiliSpaceVideoItem[]>(
    api('bili/space-videos'),
    {
      uid,
      page: options?.page ?? 1,
      pageSize: options?.pageSize ?? 12,
      keyword: options?.keyword || undefined,
      seasonId: options?.seasonId && options.seasonId > 0 ? options.seasonId : undefined,
    },
    undefined,
    signal ? { signal } : undefined,
  )
  return unwrapOk(resp, '获取 B 站投稿列表失败')
}

export async function fetchBiliSpaceDynamics(
  uid: number,
  limit = 10,
  signal?: AbortSignal,
): Promise<BiliSpaceDynamicItem[]> {
  const resp = await QueryGetAPI<BiliSpaceDynamicItem[]>(
    api('bili/space-dynamics'),
    { uid, limit },
    undefined,
    signal ? { signal } : undefined,
  )
  return unwrapOk(resp, '获取 B 站动态列表失败')
}

export async function parseBiliCollection(input: string): Promise<{
  sourceType: 'fav' | 'season' | 'video'
  title: string
  items: BiliCollectionVideoItem[]
}> {
  const resp = await QueryPostAPI<{
    sourceType: 'fav' | 'season' | 'video'
    title: string
    items: BiliCollectionVideoItem[]
  }>(api('bili/parse-collection'), { input })
  return unwrapOk(resp, '解析 B 站合集/收藏夹失败')
}

export async function fetchLiveReplayInfo(liveId: string): Promise<LiveReplayInfo> {
  const resp = await QueryGetAPI<LiveReplayInfo>(api('live/replay'), { liveId })
  return unwrapOk(resp, '获取场次录播信息失败')
}

export async function saveLiveReplayInfo(payload: {
  liveId: string
  replayBvid: string
  replayAid?: number
  replayTitle?: string
  replayOffsetSeconds?: number
}): Promise<LiveReplayInfo> {
  const resp = await QueryPostAPI<LiveReplayInfo>(api('live/replay'), payload)
  return unwrapOk(resp, '保存场次录播关联失败')
}

export async function matchLiveReplayCandidates(liveId: string): Promise<LiveReplayMatchCandidate[]> {
  const resp = await QueryGetAPI<LiveReplayMatchCandidate[]>(api('live/replay/match'), { liveId })
  return unwrapOk(resp, '自动匹配录播失败')
}

export async function generateLiveTimelineChapters(liveId: string): Promise<{
  chapters: LiveTimelineChapter[]
  commentText: string
}> {
  const resp = await QueryGetAPI<{ chapters: LiveTimelineChapter[]; commentText: string }>(api('live/replay/chapters'), {
    liveId,
  })
  return unwrapOk(resp, '生成空降目录失败')
}

export async function batchImportVideoCollect(
  tableId: string,
  bvids: string[],
): Promise<{ imported: number; skipped: number; failed: string[] }> {
  const resp = await QueryPostAPI<{ imported: number; skipped: number; failed: string[] }>(
    api('video-collect/batch-import'),
    { tableId, bvids },
  )
  return unwrapOk(resp, '批量导入视频征集失败')
}

export async function syncFanMedalsToProfiles(
  members: Array<{
    uid: number
    uname: string
    medalLevel: number
    intimacy: number
    guardLevel: number
    isLighted: boolean
  }>,
): Promise<{ updated: number; created: number }> {
  const resp = await QueryPostAPI<{ updated: number; created: number }>(api('fan-profile/sync-medals'), { members })
  return unwrapOk(resp, '同步粉丝团至粉丝档案失败')
}

export async function recordTianxuanWinners(payload: {
  lotteryId: number
  awardName: string
  danmu: string
  winners: Array<{ uid: number; uname: string; face?: string }>
}): Promise<{ id: number; recorded: number }> {
  const resp = await QueryPostAPI<{ id: number; recorded: number }>(api('bili/tianxuan/record'), payload)
  return unwrapOk(resp, '同步天选时刻中奖记录失败')
}
