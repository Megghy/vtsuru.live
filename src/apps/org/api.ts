import type { PointOrderStatus, ResponsePointOrder2OwnerModel } from '@/api/generated/model'
import { vtsuruMutator } from '@/api/orval-mutator'

import type {
  AnalyzeData,
  MyAuthorizedOrgItem,
  OrgAuditItem,
  OrgAuditListResult,
  OrgGroupItem,
  OrgGuardsOverviewModel,
  OrgInfoModel,
  OrgLiveDetailModel,
  OrgLiveItem,
  OrgMonthlyReportModel,
  OrgPointGoodsItem,
  OrgPointUserItem,
  OrgPublicPageModel,
  OrgScheduleDayItem,
  OrgSettingsModel,
  OrgWebhookResult,
  OrgWeekScheduleModel,
} from './types'

interface ApiResp<T> {
  code: number
  message: string
  data: T
}

function buildUrl(path: string, params?: Record<string, string | number | boolean | undefined | null>) {
  if (!params) return path
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v))
  }
  const q = sp.toString()
  return q ? `${path}?${q}` : path
}

function postJson<T>(url: string, data?: unknown) {
  return vtsuruMutator<ApiResp<T>>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  })
}

export function postOrgCreate(payload: { name: string; description?: string }) {
  return postJson<OrgInfoModel>('/api/org/create', payload)
}

export function postOrgUpdate(orgId: number, payload: { name: string; description?: string }) {
  return postJson<unknown>(`/api/org/${orgId}/update`, payload)
}

export function postOrgRenameLegacy(orgId: number, payload: { name: string }) {
  return postJson<unknown>(`/api/org/${orgId}/rename`, payload)
}

export function postOrgMemberPermission(
  orgId: number,
  payload: {
    targetUserId: number
    canViewRevenue: boolean
    permissions?: number
    presetKey?: string
    allowedGroupIds?: number[]
  },
) {
  return postJson<unknown>(`/api/org/${orgId}/member/permission`, payload)
}

export function getMyAuthorizedOrgs() {
  return vtsuruMutator<ApiResp<MyAuthorizedOrgItem[]>>('/api/org/my-authorized', {
    method: 'GET',
  })
}

export function postRevokeSelfStreamerAuth(orgId: number) {
  return postJson<unknown>(`/api/org/${orgId}/streamer/revoke-self`)
}

export function postUpdateSelfStreamerPermission(
  orgId: number,
  allowPointManage: boolean,
  allowScheduleManage?: boolean,
) {
  return postJson<unknown>(`/api/org/${orgId}/streamer/self-permission`, {
    allowPointManage,
    ...(allowScheduleManage !== undefined ? { allowScheduleManage } : {}),
  })
}

export function getOrgAnalyze(
  orgId: number,
  params?: { days?: number; from?: number; to?: number; groupId?: number; streamerId?: number },
) {
  return vtsuruMutator<ApiResp<AnalyzeData>>(buildUrl(`/api/org/${orgId}/analyze`, params), {
    method: 'GET',
  })
}

export function getOrgLives(
  orgId: number,
  params?: { from?: number; to?: number; streamerId?: number; livingOnly?: boolean; groupId?: number },
) {
  return vtsuruMutator<ApiResp<OrgLiveItem[]>>(buildUrl(`/api/org/${orgId}/lives`, params), {
    method: 'GET',
  })
}

export function getOrgLiveDetail(orgId: number, liveId: string, maxEvents = 300) {
  return vtsuruMutator<ApiResp<OrgLiveDetailModel>>(
    buildUrl(`/api/org/${orgId}/lives/${liveId}/detail`, { maxEvents }),
    { method: 'GET' },
  )
}

export function getOrgAuditsPaged(
  orgId: number,
  params: { take?: number; skip?: number; actionPrefix?: string },
) {
  return vtsuruMutator<ApiResp<OrgAuditListResult | OrgAuditItem[]>>(
    buildUrl(`/api/org/${orgId}/audit`, params),
    { method: 'GET' },
  )
}

export function getOrgPointGoodsPaged(
  orgId: number,
  params?: { streamerId?: number; page?: number; pageSize?: number },
) {
  return vtsuruMutator<ApiResp<OrgPointGoodsItem[]> & { total?: number }>(
    buildUrl(`/api/org/${orgId}/points/goods`, params),
    { method: 'GET' },
  )
}

export function getOrgPointOrdersPaged(
  orgId: number,
  params?: {
    streamerId?: number
    customerId?: number
    status?: PointOrderStatus
    from?: number
    to?: number
    page?: number
    pageSize?: number
  },
) {
  return vtsuruMutator<ApiResp<ResponsePointOrder2OwnerModel[]> & { total?: number }>(
    buildUrl(`/api/org/${orgId}/points/orders`, params),
    { method: 'GET' },
  )
}

export function postOrgBatchUpdateExpress(
  orgId: number,
  payload: {
    items: { orderId: number; expressCompany: string; trackingNumber: string }[]
    markShipped: boolean
  },
) {
  return postJson<{ updatedCount: number; updatedOrderIds: number[]; errors: string[] }>(
    `/api/org/${orgId}/points/orders/batch-express`,
    payload,
  )
}

export function postOrgServiceOrderUpdate(
  orgId: number,
  payload: {
    orderId: number
    status?: PointOrderStatus
    reason?: string
    appointmentAt?: number
    deliveryUrl?: string
    message?: string
  },
) {
  return postJson<ResponsePointOrder2OwnerModel>(`/api/org/${orgId}/points/orders/service-update`, payload)
}

export function getOrgGroups(orgId: number) {
  return vtsuruMutator<ApiResp<OrgGroupItem[]>>(`/api/org/${orgId}/groups`, { method: 'GET' })
}

export function createOrgGroup(
  orgId: number,
  payload: { name: string; color?: string; description?: string; sortOrder?: number },
) {
  return postJson<OrgGroupItem>(`/api/org/${orgId}/groups`, payload)
}

export function updateOrgGroup(
  orgId: number,
  groupId: number,
  payload: { name: string; color?: string; description?: string; sortOrder?: number },
) {
  return postJson<unknown>(`/api/org/${orgId}/groups/${groupId}/update`, payload)
}

export function deleteOrgGroup(orgId: number, groupId: number) {
  return postJson<unknown>(`/api/org/${orgId}/groups/${groupId}/delete`)
}

export function postOrgStreamerUpdate(
  orgId: number,
  payload: {
    targetStreamerUserId: number
    status?: number
    note?: string
    groupId?: number
    clearGroup?: boolean
    tags?: string
    monthlyTargetDays?: number
    monthlyTargetMinutes?: number
  },
) {
  return postJson<unknown>(`/api/org/${orgId}/streamer/update`, payload)
}

export function getOrgMonthlyReport(
  orgId: number,
  params?: {
    year?: number
    month?: number
    from?: number
    to?: number
    minEffectiveMinutes?: number
    groupId?: number
  },
) {
  return vtsuruMutator<ApiResp<OrgMonthlyReportModel>>(buildUrl(`/api/org/${orgId}/report/monthly`, params), {
    method: 'GET',
  })
}

export function getOrgGuards(orgId: number, params?: { groupId?: number; streamerId?: number }) {
  return vtsuruMutator<ApiResp<OrgGuardsOverviewModel>>(buildUrl(`/api/org/${orgId}/guards`, params), {
    method: 'GET',
  })
}

export function getOrgPointGoodsAll(
  orgId: number,
  params?: { streamerId?: number; includeInactive?: boolean; page?: number; pageSize?: number },
) {
  return vtsuruMutator<ApiResp<OrgPointGoodsItem[]> & { total?: number }>(
    buildUrl(`/api/org/${orgId}/points/goods`, params),
    { method: 'GET' },
  )
}

export function postOrgPointGoodsUpsert(
  orgId: number,
  payload: {
    id?: number
    streamerId: number
    name: string
    description?: string
    content?: string
    price: number
    count?: number | null
    type: number
    status: number
  },
) {
  return postJson<OrgPointGoodsItem>(`/api/org/${orgId}/points/goods/upsert`, payload)
}

export function postOrgPointGoodsStatus(orgId: number, payload: { ids: number[]; status: number }) {
  return postJson<number>(`/api/org/${orgId}/points/goods/status`, payload)
}

export function getOrgPointUsers(
  orgId: number,
  params?: { streamerId?: number; keyword?: string; page?: number; pageSize?: number },
) {
  return vtsuruMutator<ApiResp<OrgPointUserItem[]> & { total?: number }>(
    buildUrl(`/api/org/${orgId}/points/users`, params),
    { method: 'GET' },
  )
}

export function postOrgPointUserAdjust(
  orgId: number,
  payload: {
    streamerId: number
    authId?: number | null
    oId?: string | null
    uId?: number | null
    delta: number
    reason: string
  },
) {
  return postJson<number>(`/api/org/${orgId}/points/users/adjust`, payload)
}

export function getOrgSchedules(orgId: number, params?: { year?: number; week?: number; groupId?: number }) {
  return vtsuruMutator<ApiResp<OrgWeekScheduleModel>>(buildUrl(`/api/org/${orgId}/schedules`, params), {
    method: 'GET',
  })
}

export function postOrgScheduleUpdate(
  orgId: number,
  payload: {
    streamerId: number
    year: number
    week: number
    day?: number
    days: OrgScheduleDayItem[][]
    expectedVersion: string
  },
) {
  return postJson<{ year: number; week: number; version: string; days: OrgScheduleDayItem[][] }>(
    `/api/org/${orgId}/schedules/update`,
    payload,
  )
}

export function getOrgSettings(orgId: number) {
  return vtsuruMutator<ApiResp<OrgSettingsModel>>(`/api/org/${orgId}/settings`, { method: 'GET' })
}

export function postOrgPublicSettings(
  orgId: number,
  payload: {
    slug?: string
    isPublic: boolean
    avatarUrl?: string
    bannerUrl?: string
    publicTagline?: string
    publicNotice?: string
    showPublicSchedule: boolean
    showPublicLiveStatus: boolean
  },
) {
  return postJson<unknown>(`/api/org/${orgId}/settings/public`, payload)
}

export function postOrgWebhook(
  orgId: number,
  payload: {
    webhookUrl?: string
    webhookSecret?: string
    clearSecret?: boolean
    webhookNotifyLiveStart: boolean
    webhookNotifyLiveStop: boolean
    webhookNotifyDailySummary: boolean
  },
) {
  return postJson<unknown>(`/api/org/${orgId}/webhook`, payload)
}

export function postOrgWebhookTest(orgId: number, payload?: { webhookUrl?: string; webhookSecret?: string }) {
  return postJson<OrgWebhookResult>(`/api/org/${orgId}/webhook/test`, payload ?? {})
}

export function postOrgWebhookSendSummary(orgId: number, date?: string) {
  return postJson<OrgWebhookResult>(buildUrl(`/api/org/${orgId}/webhook/send-summary`, { date }))
}

export function getPublicOrgPage(slugOrId: string) {
  return vtsuruMutator<ApiResp<OrgPublicPageModel>>(`/api/org/public/${encodeURIComponent(slugOrId)}`, {
    method: 'GET',
  })
}
