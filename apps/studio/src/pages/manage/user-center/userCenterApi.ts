import {
  getDefaultApiClient,
  type ApiRequestOptions,
  type APIRoot,
  type PaginationResponse,
} from '@vtsuru/api'
import { dayjs, isSafeHttpUrl, transformImageUrl } from '@vtsuru/shared'

import { buildBiliAuthHeaders } from '../../../auth/biliAuth'

export interface MyForumActivityRecord {
  kind: 'topic' | 'comment' | 'reply' | string
  id: number
  forumId: number
  forumName: string
  forumOwner: {
    id: number
    name: string
    faceUrl?: string | null
  }
  topicId: number
  topicTitle: string
  contentPreview: string
  createAt: number
  likeCount: number
  commentCount: number
  isPinned: boolean
  isLocked: boolean
}

export type AreaData = Record<string, Record<string, Record<string, string[]>>>

const AREA_STORAGE_KEY = 'Data.Areas'
const AREA_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000

const FALLBACK_AREA_DATA: AreaData = {
  北京市: {
    北京市: {
      朝阳区: ['三里屯街道', '望京街道'],
      海淀区: ['中关村街道', '学院路街道'],
      东城区: ['东华门街道'],
    },
  },
  上海市: {
    上海市: {
      黄浦区: ['南京东路街道', '外滩街道'],
      徐汇区: ['徐家汇街道', '漕河泾街道'],
      浦东新区: ['陆家嘴街道', '张江镇'],
    },
  },
  广东省: {
    广州市: {
      天河区: ['天河南街道', '冼村街道'],
      越秀区: ['北京街道'],
    },
    深圳市: {
      南山区: ['粤海街道', '西丽街道'],
      福田区: ['福田街道'],
    },
  },
  浙江省: {
    杭州市: {
      西湖区: ['文新街道', '西溪街道'],
      滨江区: ['长河街道'],
    },
  },
  江苏省: {
    南京市: {
      鼓楼区: ['湖南路街道'],
      玄武区: ['新街口街道'],
    },
  },
}

let inMemoryAreas: AreaData | null = null

export async function loadAreaData(): Promise<{ data: AreaData; usedFallback: boolean }> {
  if (inMemoryAreas && Object.keys(inMemoryAreas).length > 0) {
    return { data: inMemoryAreas, usedFallback: false }
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(AREA_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { createAt?: number; data?: AreaData }
        if (
          parsed?.data &&
          Object.keys(parsed.data).length > 0 &&
          typeof parsed.createAt === 'number' &&
          Date.now() - parsed.createAt < AREA_CACHE_TTL_MS
        ) {
          inMemoryAreas = parsed.data
          return { data: parsed.data, usedFallback: false }
        }
      }
    } catch {
      // ignore corrupted area cache
    }
  }

  try {
    const response = await fetch('https://oss.suki.club/vtsuru/area_data.json')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = (await response.json()) as AreaData
    inMemoryAreas = data
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(AREA_STORAGE_KEY, JSON.stringify({ createAt: Date.now(), data }))
      } catch {
        // ignore quota errors
      }
    }
    return { data, usedFallback: false }
  } catch {
    return { data: FALLBACK_AREA_DATA, usedFallback: true }
  }
}

export async function biliGetPaginated<T>(
  path: string,
  params: Record<string, string | number | boolean | null | undefined>,
  hasStationSession: boolean,
): Promise<{ data: T[]; total: number }> {
  const client = getDefaultApiClient()
  const headers = buildBiliAuthHeaders(hasStationSession)
  const res = await client.request<PaginationResponse<T[]>>(path, {
    method: 'GET',
    params,
    headers,
  })
  if (res.code !== 200) {
    throw new Error(res.message || '请求失败')
  }
  return {
    data: Array.isArray(res.data) ? res.data : [],
    total: typeof res.total === 'number' ? res.total : 0,
  }
}

export async function biliPostForm<T>(
  path: string,
  formData: FormData,
  extraHeaders: Record<string, string>,
  hasStationSession: boolean,
): Promise<T> {
  const client = getDefaultApiClient()
  const authHeaders = buildBiliAuthHeaders(hasStationSession)
  const options: ApiRequestOptions<APIRoot<T>> = {
    method: 'POST',
    body: formData,
    headers: {
      ...authHeaders,
      ...extraHeaders,
    },
  }
  const res = await client.request<APIRoot<T>>(path, options)
  if (res.code !== 200) {
    throw new Error(res.message || '提交失败')
  }
  return res.data
}

export function normalizeTimestamp(ts?: number | string | null): number {
  if (ts === null || ts === undefined || ts === '') return 0
  const n = typeof ts === 'number' ? ts : Date.parse(ts)
  if (!Number.isFinite(n) || n <= 0) return 0
  return n < 1e12 ? n * 1000 : n
}

export function formatDateTime(ts?: number | string | null): string {
  const ms = normalizeTimestamp(ts)
  if (!ms) return '-'
  return dayjs(ms).format('YYYY-MM-DD HH:mm')
}

export function formatFullDateTime(ts?: number | string | null): string {
  const ms = normalizeTimestamp(ts)
  if (!ms) return '-'
  return dayjs(ms).format('YYYY-MM-DD HH:mm:ss')
}

export function formatMonthDay(ts?: number | null): string {
  const ms = normalizeTimestamp(ts)
  if (!ms) return ''
  return dayjs(ms).format('MM-DD')
}

export function formatFullDate(ts?: number | null): string {
  const ms = normalizeTimestamp(ts)
  if (!ms) return ''
  return dayjs(ms).format('YYYY-MM-DD')
}

export function formatRelativeTime(ts?: number | string | null): string {
  const ms = normalizeTimestamp(ts)
  if (!ms) return '-'
  const diffSec = Math.floor((Date.now() - ms) / 1000)
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)} 天前`
  return dayjs(ms).format('YYYY-MM-DD')
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function normalizeBiliCoverUrl(url?: string | null): string {
  if (!url) return ''
  const secured = url.startsWith('//') ? `https:${url}` : url.replace(/^http:\/\//i, 'https://')
  return transformImageUrl(secured, '320w_180h_1c.webp')
}

export function formatVideoDuration(raw?: string | number | null): string {
  if (raw === null || raw === undefined) return '00:00'
  if (typeof raw === 'string' && raw.includes(':')) return raw
  const seconds = Number(raw)
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function buildBiliVideoUrl(bvid: string, page = 1): string {
  if (!bvid) return 'https://www.bilibili.com'
  return page > 1
    ? `https://www.bilibili.com/video/${encodeURIComponent(bvid)}?p=${page}`
    : `https://www.bilibili.com/video/${encodeURIComponent(bvid)}`
}

export function buildBiliPlayerUrl(bvid: string, page = 1): string {
  if (!bvid) return ''
  return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&page=${Math.max(1, page)}&autoplay=0`
}

export function resolveSafeCollectUrl(
  raw?: string | null,
): { href: string; canEmbed: boolean } | null {
  const trimmed = raw?.trim()
  if (!trimmed || !isSafeHttpUrl(trimmed)) return null
  try {
    const parsed = new URL(trimmed)
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : ''
    const canEmbed =
      parsed.protocol === 'https:' && Boolean(currentOrigin) && parsed.origin !== currentOrigin
    return { href: parsed.href, canEmbed }
  } catch {
    return null
  }
}

export function extractErrorMessage(error: unknown, fallback = '操作失败'): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return fallback
}
