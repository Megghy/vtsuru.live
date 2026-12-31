import type { APIRoot } from '@/api/client-types'
import type {
  PaginationResponseOfListOfResponsePointUserModel,
  ResponsePointUserModel,
} from '@/api/generated/model'
import { vtsuruMutator } from '@/api/orval-mutator'
import { unwrapOk } from '@/api/query'

export type GuardFilterValue = 'all' | 'active' | 'captain' | 'admiral' | 'governor' | 'none'

export type AuthFilterValue = 'all' | 'authed' | 'unauthed'

export type OrderFilterValue = 'all' | 'has_orders' | 'no_orders'

export type PointUserItem = ResponsePointUserModel

export interface PointUserFilterCriteria {
  keyword?: string | null
  onlyAuthed?: boolean | null
  minPoint?: number | null
  maxPoint?: number | null
  guardFilter?: GuardFilterValue | string | null
  activeWithinDays?: number | null
  checkInWithinDays?: number | null
  hasOrders?: boolean | null
  fanTag?: string | null
  fanStage?: string | null
  onlyStarred?: boolean | null
}

export interface FetchPointUsersParams extends PointUserFilterCriteria {
  page?: number
  pageSize?: number
  sortBy?: string
  sortDesc?: boolean
}

export interface PointUsersPaginationResponse
  extends Omit<PaginationResponseOfListOfResponsePointUserModel, 'data'> {
  data?: PointUserItem[] | null
}

export interface BatchAdjustByFilterPayload {
  filter: PointUserFilterCriteria
  delta: number
  reason?: string | null
  excludeKeys?: string[] | null
  dryRun?: boolean
}

export interface BatchAdjustByFilterResult {
  dryRun: boolean
  matchedCount: number
  eligibleCount: number
  insufficientCount: number
  totalDelta: number
  succeededCount: number
  failedCount: number
  errors: string[]
}

export interface LiveAudienceItem {
  ouId: string
  authId?: number | null
  uId?: number | null
  name: string
  isAuthed: boolean
  currentPoint: number
  guardLevel: number
  isActiveGuard: boolean
  danmakuCount: number
  giftCount: number
  scCount: number
  guardCount: number
  totalPrice: number
  lastEventAt: number
}

export interface LiveAudienceResult {
  liveId: string
  liveTitle: string
  startDate: number
  totalCount: number
  items: LiveAudienceItem[]
}

export interface PointBatchRecipient {
  key: string
  /** 该用户所有已知身份别名键（auth:/uid:/oid:），用于跨来源去重合并 */
  aliases: string[]
  authId?: number | null
  uId?: number | null
  oId?: string | null
  name: string
  currentPoint?: number | null
  guardLevel?: number
  isActiveGuard?: boolean
  sourceLabel: string
}

export const EMPTY_OPEN_ID = '00000000-0000-0000-0000-000000000000'
export const MAX_MANUAL_BATCH_ADJUST = 2000
export const MAX_FILTER_BATCH_ADJUST = 5000

export const GUARD_FILTER_OPTIONS: ReadonlyArray<{ value: GuardFilterValue; label: string }> = [
  { value: 'all', label: '全部大航海' },
  { value: 'active', label: '全部在舰' },
  { value: 'governor', label: '总督' },
  { value: 'admiral', label: '提督' },
  { value: 'captain', label: '舰长' },
  { value: 'none', label: '非在舰' },
]

export function getGuardLevelLabel(level?: number | null): string {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}

export function normalizeOpenId(oid?: string | null): string | null {
  const trimmed = oid?.trim().toLowerCase()
  if (!trimmed || trimmed === EMPTY_OPEN_ID) return null
  return trimmed
}

/** 收集目标所有规范身份键，优先级：auth > uid > oid */
export function collectIdentityAliases(target: {
  authId?: number | null
  uId?: number | null
  oId?: string | null
  extraOIds?: Array<string | null | undefined>
}): string[] {
  const aliases: string[] = []
  if (target.authId && target.authId > 0) aliases.push(`auth:${target.authId}`)
  if (target.uId && target.uId > 0) aliases.push(`uid:${target.uId}`)
  const mainOid = normalizeOpenId(target.oId)
  if (mainOid) aliases.push(`oid:${mainOid}`)
  if (target.extraOIds) {
    for (const extra of target.extraOIds) {
      const normalized = normalizeOpenId(extra)
      if (normalized) {
        const k = `oid:${normalized}`
        if (!aliases.includes(k)) aliases.push(k)
      }
    }
  }
  return aliases
}

export function getPointUserStableKey(user: PointUserItem): string | null {
  if (user.info?.id && user.info.id > 0) return `auth:${user.info.id}`
  if (user.info?.userId && user.info.userId > 0) return `uid:${user.info.userId}`
  const oid = normalizeOpenId(user.info?.openId)
  if (oid) return `oid:${oid}`
  return null
}

export function getPointUserKey(user: PointUserItem, fallbackIndex?: number): string {
  return getPointUserStableKey(user) ?? `anon:${user.updateAt}:${user.point}:${fallbackIndex ?? 0}`
}

/** 查找已有名单中所有与目标存在任意身份别名重叠的条目 key */
export function findMatchingRecipientKeys(
  map: Record<string, PointBatchRecipient>,
  aliases: string[],
): string[] {
  if (!aliases.length) return []
  const aliasSet = new Set(aliases)
  const matched: string[] = []
  for (const [key, item] of Object.entries(map)) {
    if (aliasSet.has(key) || item.aliases.some((a) => aliasSet.has(a))) {
      matched.push(key)
    }
  }
  return matched
}

export function findMatchingRecipientKey(
  map: Record<string, PointBatchRecipient>,
  aliases: string[],
): string | null {
  return findMatchingRecipientKeys(map, aliases)[0] ?? null
}

/** 按跨来源别名合并或新增一个收件人，自动桥接并消除所有存在重叠的已有条目 */
export function upsertRecipient(
  map: Record<string, PointBatchRecipient>,
  incoming: PointBatchRecipient,
): Record<string, PointBatchRecipient> {
  const next = { ...map }
  const matchedKeys = findMatchingRecipientKeys(next, incoming.aliases)
  if (!matchedKeys.length) {
    next[incoming.key] = incoming
    return next
  }

  const allItems = [...matchedKeys.map((k) => next[k]), incoming]
  for (const k of matchedKeys) {
    delete next[k]
  }

  const mergedAliases = Array.from(new Set(allItems.flatMap((x) => x.aliases)))
  const authId = allItems.find((x) => x.authId && x.authId > 0)?.authId ?? null
  const uId = allItems.find((x) => x.uId && x.uId > 0)?.uId ?? null
  const oId = allItems.map((x) => normalizeOpenId(x.oId)).find((x) => x !== null) ?? null
  const canonicalKey = collectIdentityAliases({ authId, uId, oId })[0] ?? matchedKeys[0]
  const name = allItems.find((x) => x.name)?.name ?? ''
  const currentPoint = allItems.find((x) => typeof x.currentPoint === 'number')?.currentPoint ?? null
  const guardLevel = allItems.find((x) => x.guardLevel && x.guardLevel > 0)?.guardLevel ?? 0
  const isActiveGuard = allItems.some((x) => x.isActiveGuard)

  next[canonicalKey] = {
    key: canonicalKey,
    aliases: mergedAliases,
    authId,
    uId,
    oId,
    name,
    currentPoint,
    guardLevel,
    isActiveGuard,
    sourceLabel: allItems[0].sourceLabel,
  }
  return next
}

export function removeRecipientByAliases(
  map: Record<string, PointBatchRecipient>,
  aliases: string[],
): Record<string, PointBatchRecipient> {
  const matchedKeys = findMatchingRecipientKeys(map, aliases)
  if (!matchedKeys.length) return map
  const next = { ...map }
  for (const k of matchedKeys) {
    delete next[k]
  }
  return next
}

function appendQueryParam(search: URLSearchParams, key: string, value: unknown) {
  if (value === undefined || value === null || value === '') return
  search.append(key, String(value))
}

export async function fetchPointUsers(params: FetchPointUsersParams): Promise<PointUsersPaginationResponse> {
  const search = new URLSearchParams()
  appendQueryParam(search, 'page', params.page)
  appendQueryParam(search, 'pageSize', params.pageSize)
  appendQueryParam(search, 'keyword', params.keyword?.trim())
  appendQueryParam(search, 'onlyAuthed', params.onlyAuthed)
  appendQueryParam(search, 'sortBy', params.sortBy)
  appendQueryParam(search, 'sortDesc', params.sortDesc)
  appendQueryParam(search, 'minPoint', params.minPoint)
  appendQueryParam(search, 'maxPoint', params.maxPoint)
  if (params.guardFilter && params.guardFilter !== 'all') {
    appendQueryParam(search, 'guardFilter', params.guardFilter)
  }
  appendQueryParam(search, 'activeWithinDays', params.activeWithinDays)
  appendQueryParam(search, 'checkInWithinDays', params.checkInWithinDays)
  appendQueryParam(search, 'hasOrders', params.hasOrders)
  appendQueryParam(search, 'fanTag', params.fanTag?.trim())
  appendQueryParam(search, 'fanStage', params.fanStage?.trim())
  if (params.onlyStarred) {
    appendQueryParam(search, 'onlyStarred', true)
  }
  const query = search.toString()
  return vtsuruMutator<PointUsersPaginationResponse>(query ? `/api/point/get-users?${query}` : '/api/point/get-users', {
    method: 'GET',
  })
}

export async function batchAdjustPointsByFilter(
  payload: BatchAdjustByFilterPayload,
): Promise<BatchAdjustByFilterResult> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<BatchAdjustByFilterResult>>('/api/point/batch-adjust-by-filter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    '批量调整积分失败',
  )
}

export async function fetchLiveAudience(params: {
  liveId: string
  types?: number[]
  keyword?: string
  guardFilter?: GuardFilterValue
}): Promise<LiveAudienceResult> {
  const search = new URLSearchParams()
  search.append('liveId', params.liveId)
  if (params.types && params.types.length > 0) {
    for (const t of params.types) {
      search.append('types', String(t))
    }
  }
  appendQueryParam(search, 'keyword', params.keyword?.trim())
  if (params.guardFilter && params.guardFilter !== 'all') {
    appendQueryParam(search, 'guardFilter', params.guardFilter)
  }
  return unwrapOk(
    await vtsuruMutator<APIRoot<LiveAudienceResult>>(`/api/point/live-audience?${search.toString()}`, {
      method: 'GET',
    }),
    '获取直播场次观众失败',
  )
}
