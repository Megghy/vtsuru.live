import type { DanmakuModel } from '@/api/client-types'
import type {
  DanmakuEventPageDto,
  ResponseLiveDetailModel,
  UnifiedDanmakuDto,
} from '@/api/generated/model'
import { getApiBaseUrl } from '@/shared/config'

import { QueryGetAPI, QueryPostAPI, type QueryRequestOptions, unwrapOk } from './query'

export type { DanmakuEventPageDto, UnifiedDanmakuDto }

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export interface QueryDanmakuEventsParams {
  liveId?: string
  startMs?: number
  endMs?: number
  types?: number[]
  ouid?: string
  uid?: number
  uname?: string
  keyword?: string
  paidOnly?: boolean
  minPrice?: number
  cursor?: string | null
  limit?: number
  order?: 'desc' | 'asc'
}

export interface CreateManualGuardRequest {
  uid?: number
  ouid?: string
  uname: string
  msg: '舰长' | '提督' | '总督'
  time?: number
  num?: number
  price?: number
}

export type LiveDetailPageResponse = Omit<ResponseLiveDetailModel, 'danmakus'> & {
  danmakus: DanmakuModel[]
}

export async function queryDanmakuEvents(
  params: QueryDanmakuEventsParams,
  options?: QueryRequestOptions,
): Promise<DanmakuEventPageDto> {
  const search = new URLSearchParams()
  if (params.liveId) search.set('liveId', params.liveId)
  if (params.startMs != null) search.set('startMs', String(Math.trunc(params.startMs)))
  if (params.endMs != null) search.set('endMs', String(Math.trunc(params.endMs)))
  if (params.types && params.types.length > 0) {
    for (const t of params.types) {
      search.append('types', String(t))
    }
  }
  if (params.ouid) search.set('ouid', params.ouid)
  if (params.uid != null && params.uid > 0) search.set('uid', String(params.uid))
  if (params.uname) search.set('uname', params.uname)
  if (params.keyword) search.set('keyword', params.keyword)
  if (params.paidOnly) search.set('paidOnly', 'true')
  if (params.minPrice != null && params.minPrice > 0) search.set('minPrice', String(params.minPrice))
  if (params.cursor) search.set('cursor', params.cursor)
  if (params.limit != null) search.set('limit', String(params.limit))
  if (params.order) search.set('order', params.order)

  const resp = await QueryGetAPI<DanmakuEventPageDto>(api('danmaku/events'), search, undefined, options)
  return unwrapOk(resp, '获取直播事件失败')
}

export async function deleteGuardEvent(eventId: string): Promise<unknown> {
  const resp = await QueryPostAPI<unknown>(api('event/guard/delete'), { eventId })
  return unwrapOk(resp, '删除上舰记录失败')
}

export async function createManualGuardEvent(payload: CreateManualGuardRequest): Promise<UnifiedDanmakuDto> {
  const resp = await QueryPostAPI<UnifiedDanmakuDto>(api('event/guard/manual'), payload)
  return unwrapOk(resp, '补录上舰记录失败')
}

export async function fetchLiveDetailSegment(params: {
  id: string
  useEmoji?: boolean
  includeDanmakus?: boolean
  limit?: number
  cursor?: string | null
  types?: number[]
}): Promise<LiveDetailPageResponse> {
  const search = new URLSearchParams()
  search.set('id', params.id)
  if (params.useEmoji != null) search.set('useEmoji', String(params.useEmoji))
  if (params.includeDanmakus != null) search.set('includeDanmakus', String(params.includeDanmakus))
  if (params.limit != null) search.set('limit', String(params.limit))
  if (params.cursor) search.set('cursor', params.cursor)
  if (params.types && params.types.length > 0) {
    for (const t of params.types) {
      search.append('types', String(t))
    }
  }
  const resp = await QueryGetAPI<LiveDetailPageResponse>(api('live/get'), search)
  return unwrapOk(resp, '无法获取直播详情')
}
