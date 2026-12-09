import { getApiBaseUrl } from '@/shared/config'

import { cookie } from './auth'
import { QueryGetAPI, unwrapOk } from './query'

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export type ThankYouItemKind = 'gift' | 'guard' | 'sc'
export type ThankYouBlindBoxMode = 'opened' | 'box'
export type ThankYouSortBy = 'value' | 'count'

export interface ThankYouGiftEntry {
  name: string
  kind: ThankYouItemKind
  count: number
  totalPrice: number
  isFree: boolean
  iconUrl: string | null
}

export interface ThankYouUserEntry {
  ouId: string
  uid: number | null
  uName: string
  uFace: string | null
  totalCount: number
  totalPrice: number
  items: ThankYouGiftEntry[]
}

export interface ThankYouSummaryResponse {
  mode: 'live' | 'range'
  liveId: string | null
  liveTitle: string | null
  startAt: number
  endAt: number
  sessionCount: number
  totalUserCount: number
  totalItemCount: number
  allItemCount: number
  users: ThankYouUserEntry[]
}

export interface FetchThankYouSummaryParams {
  liveId?: string
  start?: number
  end?: number
  includeFreeGifts?: boolean
  includeGuard?: boolean
  includeSc?: boolean
  blindBoxMode?: ThankYouBlindBoxMode
  sortBy?: ThankYouSortBy
  limit?: number
}

export async function fetchThankYouSummary(params: FetchThankYouSummaryParams): Promise<ThankYouSummaryResponse> {
  const query: Record<string, string | number | boolean> = {}
  if (params.liveId) query.liveId = params.liveId
  if (params.start !== undefined) query.start = params.start
  if (params.end !== undefined) query.end = params.end
  if (params.includeFreeGifts !== undefined) query.includeFreeGifts = params.includeFreeGifts
  if (params.includeGuard !== undefined) query.includeGuard = params.includeGuard
  if (params.includeSc !== undefined) query.includeSc = params.includeSc
  if (params.blindBoxMode) query.blindBoxMode = params.blindBoxMode
  if (params.sortBy) query.sortBy = params.sortBy
  if (params.limit !== undefined) query.limit = params.limit

  const resp = await QueryGetAPI<ThankYouSummaryResponse>(api('live/thank-you-summary'), query)
  return unwrapOk(resp, '获取感谢单数据失败')
}

const ALLOWED_PROXY_HOSTS = new Set([
  'i0.hdslb.com',
  'i1.hdslb.com',
  'i2.hdslb.com',
  's1.hdslb.com',
  'workers.vrp.moe',
])

/**
 * 将允许白名单内的 B 站外链转为同源代理 URL，确保 snapdom 导出 PNG 不触发跨域画布污染。
 */
export function getProxiedBiliImageUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) return ''
  const trimmed = rawUrl.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return trimmed
  }
  const normalized = trimmed.replace(/^http:\/\//i, 'https://')
  try {
    const parsed = new URL(normalized)
    if (!ALLOWED_PROXY_HOSTS.has(parsed.hostname.toLowerCase())) {
      return normalized
    }
    return `${api('bili/image-proxy')}?url=${encodeURIComponent(normalized)}`
  } catch {
    return ''
  }
}

const MAX_BLOB_CACHE_ENTRIES = 256
const proxiedBlobCache = new Map<string, string>()
const proxiedInflight = new Map<string, Promise<string>>()

function cacheProxiedBlob(key: string, objectUrl: string) {
  if (proxiedBlobCache.size >= MAX_BLOB_CACHE_ENTRIES) {
    const oldestKey = proxiedBlobCache.keys().next().value
    if (oldestKey !== undefined) {
      const oldestUrl = proxiedBlobCache.get(oldestKey)
      proxiedBlobCache.delete(oldestKey)
      if (oldestUrl) URL.revokeObjectURL(oldestUrl)
    }
  }
  proxiedBlobCache.set(key, objectUrl)
}

/**
 * 通过带鉴权的 /api/bili/image-proxy 拉取 B 站外链并转为同源 blob URL，
 * 既满足接口鉴权约束，又避免 snapdom 导出 PNG 触发跨域画布污染。
 */
export async function loadProxiedBiliImage(rawUrl: string | null | undefined): Promise<string> {
  const target = getProxiedBiliImageUrl(rawUrl)
  if (!target) return ''
  if (!target.includes('/bili/image-proxy?url=')) {
    return target
  }

  const cached = proxiedBlobCache.get(target)
  if (cached) return cached

  const pending = proxiedInflight.get(target)
  if (pending) return pending

  const req = (async () => {
    const headers: Record<string, string> = {}
    if (cookie.value?.cookie) {
      headers.Authorization = `Bearer ${cookie.value.cookie}`
    }
    const resp = await fetch(target, { headers, credentials: 'include' })
    if (!resp.ok) {
      throw new Error(`Image proxy HTTP ${resp.status}`)
    }
    const blob = await resp.blob()
    const objectUrl = URL.createObjectURL(blob)
    cacheProxiedBlob(target, objectUrl)
    return objectUrl
  })()

  proxiedInflight.set(target, req)
  try {
    return await req
  } finally {
    proxiedInflight.delete(target)
  }
}

export async function waitForProxiedImagesIdle(timeoutMs = 4_000): Promise<void> {
  if (proxiedInflight.size === 0) return
  await Promise.race([
    Promise.allSettled(Array.from(proxiedInflight.values())),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ])
}
