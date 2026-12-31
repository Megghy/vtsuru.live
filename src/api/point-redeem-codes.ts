import type { APIRoot } from '@/api/client-types'
import type { GuardLevel, ResponseUserBasicInfo } from '@/api/generated/model'
import { vtsuruMutator } from '@/api/orval-mutator'
import { unwrapOk } from '@/api/query'

export const PointRedeemCodeMode = {
  SingleUse: 0,
  Shared: 1,
} as const
export type PointRedeemCodeMode = (typeof PointRedeemCodeMode)[keyof typeof PointRedeemCodeMode]

export const PointRedeemBatchStatus = {
  Active: 0,
  Disabled: 1,
} as const
export type PointRedeemBatchStatus = (typeof PointRedeemBatchStatus)[keyof typeof PointRedeemBatchStatus]

export const PointRedeemCodeStatus = {
  Active: 0,
  Exhausted: 1,
  Revoked: 2,
} as const
export type PointRedeemCodeStatus = (typeof PointRedeemCodeStatus)[keyof typeof PointRedeemCodeStatus]

export interface RedeemBatchSummaryModel {
  id: number
  name: string
  mode: PointRedeemCodeMode
  points: number
  totalCodes: number
  maxUsesPerCode: number
  maxUsesPerUser?: number | null
  requiredGuardLevel: GuardLevel
  expireAt?: number | null
  status: PointRedeemBatchStatus
  remark?: string | null
  createdAt: number
  updatedAt: number
  totalCapacity: number
  redeemedCount: number
  revokedCodeCount: number
  availableCodeCount: number
  isExpired: boolean
  sharedCode?: string | null
}

export interface RedeemBatchListResponse {
  items: RedeemBatchSummaryModel[]
  total: number
  activeBatchCount: number
  totalCodesCount: number
  totalRedeemedCount: number
  totalPointsIssued: number
}

export interface CreateRedeemBatchPayload {
  name: string
  mode: PointRedeemCodeMode
  points: number
  count?: number
  prefix?: string | null
  customCode?: string | null
  maxUses?: number
  maxUsesPerUser?: number | null
  requiredGuardLevel?: GuardLevel
  expireAt?: number | null
  remark?: string | null
}

export interface CreateRedeemBatchResponse {
  batch: RedeemBatchSummaryModel
  codes: string[]
}

export interface RedeemCodeItemModel {
  id: number
  batchId: number
  code: string
  maxUses: number
  usedCount: number
  status: PointRedeemCodeStatus
  createdAt: number
  lastRedeemedAt?: number | null
  lastRedeemerName?: string | null
  lastRedeemerUid?: number | null
}

export interface RedeemCodeListResponse {
  batch: RedeemBatchSummaryModel
  items: RedeemCodeItemModel[]
  total: number
}

export interface RedeemCodeExportItem {
  code: string
  status: PointRedeemCodeStatus
  usedCount: number
  maxUses: number
  lastRedeemerName?: string | null
  lastRedeemedAt?: number | null
}

export interface RedeemCodeExportResponse {
  batchName: string
  points: number
  mode: PointRedeemCodeMode
  items: RedeemCodeExportItem[]
}

export interface RedeemRecordItemModel {
  id: number
  batchId: number
  batchName: string
  codeId: number
  code: string
  ouId: string
  biliAuthId: number
  biliUid?: number | null
  viewerName: string
  points: number
  redeemedAt: number
}

export interface RedeemRecordListResponse {
  items: RedeemRecordItemModel[]
  total: number
}

export interface RedeemCodeClaimResult {
  owner: ResponseUserBasicInfo
  batchName: string
  code: string
  pointsGained: number
  balanceAfter: number
  redeemedAt: number
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

export async function fetchRedeemBatches(params?: {
  page?: number
  pageSize?: number
  mode?: PointRedeemCodeMode
  status?: PointRedeemBatchStatus
  keyword?: string
}): Promise<RedeemBatchListResponse> {
  const suffix = buildQuery({
    page: params?.page,
    pageSize: params?.pageSize,
    mode: params?.mode,
    status: params?.status,
    keyword: params?.keyword?.trim(),
  })
  return unwrapOk(
    await vtsuruMutator<APIRoot<RedeemBatchListResponse>>(`/api/point/redeem-codes/batches${suffix}`),
    '获取兑换码批次失败',
  )
}

export async function createRedeemBatch(payload: CreateRedeemBatchPayload): Promise<CreateRedeemBatchResponse> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<CreateRedeemBatchResponse>>('/api/point/redeem-codes/batches/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    '创建兑换码失败',
  )
}

export async function toggleRedeemBatchStatus(
  batchId: number,
  status: PointRedeemBatchStatus,
): Promise<RedeemBatchSummaryModel> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<RedeemBatchSummaryModel>>('/api/point/redeem-codes/batches/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchId, status }),
    }),
    '更新批次状态失败',
  )
}

export async function deleteRedeemBatch(batchId: number): Promise<boolean> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<boolean>>('/api/point/redeem-codes/batches/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchId }),
    }),
    '删除批次失败',
  )
}

export async function fetchRedeemBatchCodes(
  batchId: number,
  params?: {
    page?: number
    pageSize?: number
    status?: PointRedeemCodeStatus
    keyword?: string
  },
): Promise<RedeemCodeListResponse> {
  const suffix = buildQuery({
    page: params?.page,
    pageSize: params?.pageSize,
    status: params?.status,
    keyword: params?.keyword?.trim(),
  })
  return unwrapOk(
    await vtsuruMutator<APIRoot<RedeemCodeListResponse>>(`/api/point/redeem-codes/batches/${batchId}/codes${suffix}`),
    '获取兑换码明细失败',
  )
}

export async function exportRedeemBatchCodes(
  batchId: number,
  onlyAvailable = true,
): Promise<RedeemCodeExportResponse> {
  const suffix = buildQuery({ onlyAvailable })
  return unwrapOk(
    await vtsuruMutator<APIRoot<RedeemCodeExportResponse>>(
      `/api/point/redeem-codes/batches/${batchId}/export${suffix}`,
    ),
    '导出兑换码失败',
  )
}

export async function revokeRedeemCodes(codeIds: number[]): Promise<{ revokedCount: number }> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<{ revokedCount: number }>>('/api/point/redeem-codes/codes/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codeIds }),
    }),
    '作废兑换码失败',
  )
}

export async function fetchRedeemRecords(params?: {
  batchId?: number
  page?: number
  pageSize?: number
  keyword?: string
}): Promise<RedeemRecordListResponse> {
  const suffix = buildQuery({
    batchId: params?.batchId,
    page: params?.page,
    pageSize: params?.pageSize,
    keyword: params?.keyword?.trim(),
  })
  return unwrapOk(
    await vtsuruMutator<APIRoot<RedeemRecordListResponse>>(`/api/point/redeem-codes/records${suffix}`),
    '获取兑换记录失败',
  )
}

export async function redeemPointCode(
  payload: { code: string; expectedVTsuruId?: number | null },
  headers: Record<string, string>,
): Promise<RedeemCodeClaimResult> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<RedeemCodeClaimResult>>('/api/point/user/redeem-code', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(payload),
    }),
    '兑换失败',
  )
}
