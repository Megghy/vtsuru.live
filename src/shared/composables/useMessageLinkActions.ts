import { reactive } from 'vue'

import {
  type BiliResolvedVideoInfo,
  getCachedBiliVideoInfo,
  resolveBiliVideo,
} from '@/api/bili-extra'
import { openExternalUrl } from '@/shared/platform'
import { getUserErrorMessage, toast } from '@/shared/utils'
import {
  type ExtractedLink,
  isPreviewableBiliLink,
  normalizeBvid,
} from '@/shared/utils/messageLinks'
import { buildBiliVideoUrl, formatVideoDuration } from '@/shared/utils/videoCollect'

export interface MessageVideoPreviewState {
  open: boolean
  bvid: string
  title: string
  page: number
  startTime: number | null
  subtitle: string
  /** 记录最近一次发起预览的请求序号，防止慢异步返回覆盖新视频或触发意外外跳 */
  requestId: number
}

const MAX_REACTIVE_CACHE = 200

const previewState = reactive<MessageVideoPreviewState>({
  open: false,
  bvid: '',
  title: '',
  page: 1,
  startTime: null,
  subtitle: '',
  requestId: 0,
})

/** 按 link.key 保存精确解析结果（含短链重定向带出的 page/startTime） */
const resolvedByLinkKey = reactive<Record<string, BiliResolvedVideoInfo>>({})
/** 按规范 BV 号保存纯视频元信息（不含其他链接的 page/startTime，防参数污染） */
const resolvedMetaByBvid = reactive<Record<string, BiliResolvedVideoInfo>>({})
const resolvingKeyMap = reactive<Record<string, boolean>>({})

const linkKeyOrder: string[] = []
const bvidMetaOrder: string[] = []

function setBoundedRecord(
  record: Record<string, BiliResolvedVideoInfo>,
  order: string[],
  key: string,
  value: BiliResolvedVideoInfo,
): void {
  const idx = order.indexOf(key)
  if (idx >= 0) order.splice(idx, 1)
  while (order.length >= MAX_REACTIVE_CACHE) {
    const oldest = order.shift()
    if (oldest !== undefined) delete record[oldest]
  }
  order.push(key)
  record[key] = value
}

function stripPlaybackParams(info: BiliResolvedVideoInfo): BiliResolvedVideoInfo {
  return {
    ...info,
    page: 1,
    startTime: null,
  }
}

function lookupResolved(link: ExtractedLink): BiliResolvedVideoInfo | undefined {
  const byKey = resolvedByLinkKey[link.key]
  if (byKey) return byKey

  if (link.bvid) {
    const norm = normalizeBvid(link.bvid)
    const byBvid = resolvedMetaByBvid[norm]
    if (byBvid) return byBvid
    const apiCached = getCachedBiliVideoInfo(norm)
    if (apiCached) return stripPlaybackParams(apiCached)
  }

  return link.resolveInput ? getCachedBiliVideoInfo(link.resolveInput) : undefined
}

function storeResolved(link: ExtractedLink, info: BiliResolvedVideoInfo): void {
  setBoundedRecord(resolvedByLinkKey, linkKeyOrder, link.key, info)
  if (info.bvid) {
    const norm = normalizeBvid(info.bvid)
    setBoundedRecord(resolvedMetaByBvid, bvidMetaOrder, norm, stripPlaybackParams(info))
  }
}

function resolvePlaybackParams(
  link: ExtractedLink,
  info?: BiliResolvedVideoInfo,
): { page: number; startTime: number | null } {
  // 已知 BV 的显式链接只采用自身参数；仅短链/无显式参数的 av 链接才继承后端展开的 page/startTime
  if (link.needsResolve) {
    return {
      page: link.page ?? info?.page ?? 1,
      startTime: link.startTime ?? info?.startTime ?? null,
    }
  }
  const pageCount = info?.pageCount && info.pageCount > 0 ? info.pageCount : undefined
  const rawPage = link.page ?? 1
  return {
    page: pageCount ? Math.min(rawPage, pageCount) : rawPage,
    startTime: link.startTime ?? null,
  }
}

function buildSubtitle(info: BiliResolvedVideoInfo): string {
  const parts: string[] = []
  if (info.ownerName) parts.push(`UP：${info.ownerName}`)
  if (info.duration > 0) parts.push(formatVideoDuration(info.duration))
  if (info.pageCount > 1) parts.push(`共 ${info.pageCount}P`)
  return parts.join(' · ')
}

export async function openLinkExternal(href: string): Promise<void> {
  if (!href) return
  await openExternalUrl(href)
}

export async function resolveLinkVideoInfo(
  link: ExtractedLink,
  options: { silent?: boolean } = {},
): Promise<BiliResolvedVideoInfo | null> {
  if (!isPreviewableBiliLink(link)) return null
  const existing = lookupResolved(link)
  if (existing) return existing

  const input = link.resolveInput ?? link.href
  resolvingKeyMap[link.key] = true
  try {
    const info = await resolveBiliVideo(input)
    storeResolved(link, info)
    return info
  } catch (err) {
    if (!options.silent) {
      toast.error(getUserErrorMessage(err, '获取视频信息失败'))
    }
    return null
  } finally {
    delete resolvingKeyMap[link.key]
  }
}

export async function openLinkInPreview(link: ExtractedLink): Promise<void> {
  if (!isPreviewableBiliLink(link)) {
    await openLinkExternal(link.href)
    return
  }

  const reqId = ++previewState.requestId
  const cached = lookupResolved(link)
  const knownBvid = cached?.bvid ?? link.bvid

  if (knownBvid) {
    const playback = resolvePlaybackParams(link, cached)
    previewState.bvid = normalizeBvid(knownBvid)
    previewState.title = cached?.title || previewState.bvid
    previewState.page = playback.page
    previewState.startTime = playback.startTime
    previewState.subtitle = cached ? buildSubtitle(cached) : ''
    previewState.open = true

    if (!cached) {
      const info = await resolveLinkVideoInfo(link, { silent: true })
      if (info && previewState.open && previewState.requestId === reqId) {
        const refreshedPlayback = resolvePlaybackParams(link, info)
        previewState.bvid = normalizeBvid(info.bvid)
        previewState.title = info.title || previewState.bvid
        previewState.page = refreshedPlayback.page
        previewState.startTime = refreshedPlayback.startTime
        previewState.subtitle = buildSubtitle(info)
      }
    }
    return
  }

  // 短链 (b23.tv) 或裸 av 号需先经后端解析获取规范 BV 号
  const info = await resolveLinkVideoInfo(link, { silent: true })
  // 期间若用户已点开其他链接，放弃本次过期回调的所有副作用
  if (previewState.requestId !== reqId) return

  if (info?.bvid) {
    const playback = resolvePlaybackParams(link, info)
    previewState.bvid = normalizeBvid(info.bvid)
    previewState.title = info.title || previewState.bvid
    previewState.page = playback.page
    previewState.startTime = playback.startTime
    previewState.subtitle = buildSubtitle(info)
    previewState.open = true
    return
  }

  if (link.kind === 'bili-short') {
    toast.info('该短链不是B站视频，已为你打开原链接')
    await openLinkExternal(link.href)
    return
  }

  toast.error('未能解析该视频编号，正在尝试在B站打开')
  await openLinkExternal(link.href)
}

export function getResolvedLinkHref(link: ExtractedLink): string {
  const info = lookupResolved(link)
  if (info?.bvid) {
    const playback = resolvePlaybackParams(link, info)
    return buildBiliVideoUrl(normalizeBvid(info.bvid), playback.page, playback.startTime)
  }
  return link.href
}

export function resetMessageLinkPreviewState(): void {
  previewState.open = false
  previewState.bvid = ''
  previewState.title = ''
  previewState.page = 1
  previewState.startTime = null
  previewState.subtitle = ''
  previewState.requestId = 0
  for (const key of Object.keys(resolvedByLinkKey)) {
    delete resolvedByLinkKey[key]
  }
  for (const key of Object.keys(resolvedMetaByBvid)) {
    delete resolvedMetaByBvid[key]
  }
  for (const key of Object.keys(resolvingKeyMap)) {
    delete resolvingKeyMap[key]
  }
  linkKeyOrder.length = 0
  bvidMetaOrder.length = 0
}

export function useMessageLinkActions() {
  return {
    previewState,
    resolvedByLinkKey,
    resolvedMetaByBvid,
    resolvingKeyMap,
    lookupResolved,
    resolveLinkVideoInfo,
    openLinkInPreview,
    openLinkExternal,
    getResolvedLinkHref,
  }
}
