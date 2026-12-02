import { getDefaultApiClient, unwrapOk, type PaginationResponse } from '@vtsuru/api'
import type {
  CreateOrgInviteModel,
  CreateOrgModel,
  CreateOrgStreamerInviteModel,
  GetApiOrgInvitePreviewParams,
  GetApiOrgOrgIdAnalyzeParams,
  GetApiOrgOrgIdAuditParams,
  GetApiOrgOrgIdLivesParams,
  GetApiOrgOrgIdPointsGoodsParams,
  GetApiOrgOrgIdPointsOrdersParams,
  GetApiOrgOrgIdPointsSettingsDetailParams,
  GetApiOrgOrgIdPointsStatsParams,
  GetApiOrgOrgIdStreamersParams,
  GetApiOrgOrgIdStreamersStreamerUserIdDetailParams,
  OrgAnalyzeResponse,
  OrgInfoModel,
  OrgInviteMemberListItem,
  OrgInvitePreviewModel,
  OrgInviteResponseModel,
  OrgInviteStreamerListItem,
  OrgJoinResponseModel,
  OrgPointGoodsItem,
  OrgPointStatsModel,
  PostApiOrgInviteMemberAcceptParams,
  PostApiOrgInviteMemberRejectParams,
  PostApiOrgInviteStreamerAcceptParams,
  PostApiOrgInviteStreamerRejectParams,
  PostApiOrgOrgIdInvitesRevokeParams,
  PostApiOrgOrgIdPointsSettingsUpdateParams,
  RemoveOrgMemberModel,
  RemoveOrgStreamerModel,
  ResponseMyAuthorizedOrgModel,
  ResponseOrgAuditListModel,
  ResponseOrgLiveInfoModel,
  ResponseOrgMemberModel,
  ResponseOrgStreamerDetailModel,
  ResponseOrgStreamerModel,
  ResponsePointOrder2OwnerModel,
  ResponseUserAutocompleteInfo,
  SettingPoint,
  TransferOrgOwnerModel,
  UpdateOrgMemberPermissionModel,
  UpdateOrgMemberRoleModel,
  UpdateOrgModel,
  UpdateOrgOrderExpressModel,
  UpdateOrgOrdersStatusModel,
  UpdateOrgServiceOrderModel,
  UpdateOrgStreamerModel,
  UpdateStreamerSelfPermissionModel,
} from '@vtsuru/api/generated'

import { studioGet, studioPost } from '../../auth/account'

type QueryParams = Record<string, string | number | boolean | null | undefined>

export function orgGetMy(): Promise<OrgInfoModel[]> {
  return studioGet<OrgInfoModel[]>('/api/org/my')
}

export function orgGetMyAuthorized(): Promise<ResponseMyAuthorizedOrgModel[]> {
  return studioGet<ResponseMyAuthorizedOrgModel[]>('/api/org/my-authorized')
}

export function orgCreate(payload: CreateOrgModel): Promise<OrgInfoModel> {
  return studioPost<OrgInfoModel>('/api/org/create', payload)
}

export function orgGetInfo(orgId: number): Promise<OrgInfoModel> {
  return studioGet<OrgInfoModel>(`/api/org/${orgId}`)
}

export function orgUpdate(orgId: number, payload: UpdateOrgModel): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/update`, payload)
}

export function orgLeave(orgId: number): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/leave`)
}

export function orgDissolve(orgId: number): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/dissolve`)
}

export function orgStreamerSelfPermission(
  orgId: number,
  payload: UpdateStreamerSelfPermissionModel,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/streamer/self-permission`, payload)
}

export function orgStreamerRevokeSelf(orgId: number): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/streamer/revoke-self`)
}

export function orgGetAnalyze(
  orgId: number,
  params?: GetApiOrgOrgIdAnalyzeParams,
): Promise<OrgAnalyzeResponse> {
  return studioGet<OrgAnalyzeResponse>(`/api/org/${orgId}/analyze`, {
    params: params as QueryParams,
  })
}

export function orgGetLives(
  orgId: number,
  params?: GetApiOrgOrgIdLivesParams,
): Promise<ResponseOrgLiveInfoModel[]> {
  return studioGet<ResponseOrgLiveInfoModel[]>(`/api/org/${orgId}/lives`, {
    params: params as QueryParams,
  })
}

export function orgGetStreamers(
  orgId: number,
  params?: GetApiOrgOrgIdStreamersParams,
): Promise<ResponseOrgStreamerModel[]> {
  return studioGet<ResponseOrgStreamerModel[]>(`/api/org/${orgId}/streamers`, {
    params: params as QueryParams,
  })
}

export function orgGetStreamerDetail(
  orgId: number,
  streamerUserId: number,
  params?: GetApiOrgOrgIdStreamersStreamerUserIdDetailParams,
): Promise<ResponseOrgStreamerDetailModel> {
  return studioGet<ResponseOrgStreamerDetailModel>(
    `/api/org/${orgId}/streamers/${streamerUserId}/detail`,
    { params: params as QueryParams },
  )
}

export function orgUpdateStreamer(
  orgId: number,
  payload: UpdateOrgStreamerModel,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/streamer/update`, payload)
}

export function orgRemoveStreamer(
  orgId: number,
  payload: RemoveOrgStreamerModel,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/streamer/remove`, payload)
}

export function orgGetMembers(orgId: number): Promise<ResponseOrgMemberModel[]> {
  return studioGet<ResponseOrgMemberModel[]>(`/api/org/${orgId}/members`)
}

export function orgUpdateMemberRole(
  orgId: number,
  payload: UpdateOrgMemberRoleModel,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/member/role`, payload)
}

export function orgUpdateMemberPermission(
  orgId: number,
  payload: UpdateOrgMemberPermissionModel,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/member/permission`, payload)
}

export function orgRemoveMember(orgId: number, payload: RemoveOrgMemberModel): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/member/remove`, payload)
}

export function orgTransferOwner(orgId: number, payload: TransferOrgOwnerModel): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/transfer-owner`, payload)
}

export function orgGetMemberInvites(orgId: number): Promise<OrgInviteMemberListItem[]> {
  return studioGet<OrgInviteMemberListItem[]>(`/api/org/${orgId}/invites/member`)
}

export function orgCreateMemberInvite(
  orgId: number,
  payload: CreateOrgInviteModel,
): Promise<OrgInviteResponseModel> {
  return studioPost<OrgInviteResponseModel>(`/api/org/${orgId}/invites/member`, payload)
}

export function orgGetStreamerInvites(orgId: number): Promise<OrgInviteStreamerListItem[]> {
  return studioGet<OrgInviteStreamerListItem[]>(`/api/org/${orgId}/invites/streamer`)
}

export function orgCreateStreamerInvite(
  orgId: number,
  payload: CreateOrgStreamerInviteModel,
): Promise<OrgInviteResponseModel> {
  return studioPost<OrgInviteResponseModel>(`/api/org/${orgId}/invites/streamer`, payload)
}

export function orgRevokeInvite(
  orgId: number,
  params: PostApiOrgOrgIdInvitesRevokeParams,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/invites/revoke`, undefined, {
    params: params as QueryParams,
  })
}

export function orgGetInvitePreview(
  params: GetApiOrgInvitePreviewParams,
): Promise<OrgInvitePreviewModel> {
  return studioGet<OrgInvitePreviewModel>('/api/org/invite/preview', {
    params: params as QueryParams,
  })
}

export function orgAcceptMemberInvite(
  params: PostApiOrgInviteMemberAcceptParams,
): Promise<OrgJoinResponseModel> {
  return studioPost<OrgJoinResponseModel>('/api/org/invite/member/accept', undefined, {
    params: params as QueryParams,
  })
}

export function orgRejectMemberInvite(
  params: PostApiOrgInviteMemberRejectParams,
): Promise<OrgJoinResponseModel> {
  return studioPost<OrgJoinResponseModel>('/api/org/invite/member/reject', undefined, {
    params: params as QueryParams,
  })
}

export function orgAcceptStreamerInvite(
  params: PostApiOrgInviteStreamerAcceptParams,
): Promise<OrgJoinResponseModel> {
  return studioPost<OrgJoinResponseModel>('/api/org/invite/streamer/accept', undefined, {
    params: params as QueryParams,
  })
}

export function orgRejectStreamerInvite(
  params: PostApiOrgInviteStreamerRejectParams,
): Promise<OrgJoinResponseModel> {
  return studioPost<OrgJoinResponseModel>('/api/org/invite/streamer/reject', undefined, {
    params: params as QueryParams,
  })
}

export function orgGetPointsStats(
  orgId: number,
  params?: GetApiOrgOrgIdPointsStatsParams,
): Promise<OrgPointStatsModel> {
  return studioGet<OrgPointStatsModel>(`/api/org/${orgId}/points/stats`, {
    params: params as QueryParams,
  })
}

export async function orgGetPointsGoods(
  orgId: number,
  params?: GetApiOrgOrgIdPointsGoodsParams,
): Promise<OrgPointGoodsItem[]> {
  const client = getDefaultApiClient()
  const res = await client.request<PaginationResponse<OrgPointGoodsItem[]>>(
    `/api/org/${orgId}/points/goods`,
    { method: 'GET', params: params as QueryParams },
  )
  return unwrapOk(res, '加载积分商品失败') ?? []
}

export function orgGetPointsSettingsDetail(
  orgId: number,
  params: GetApiOrgOrgIdPointsSettingsDetailParams,
): Promise<SettingPoint> {
  return studioGet<SettingPoint>(`/api/org/${orgId}/points/settings/detail`, {
    params: params as QueryParams,
  })
}

export function orgUpdatePointsSettings(
  orgId: number,
  payload: SettingPoint,
  params: PostApiOrgOrgIdPointsSettingsUpdateParams,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/points/settings/update`, payload, {
    params: params as QueryParams,
  })
}

export async function orgGetPointsOrders(
  orgId: number,
  params?: GetApiOrgOrgIdPointsOrdersParams,
): Promise<{ items: ResponsePointOrder2OwnerModel[]; total: number }> {
  const client = getDefaultApiClient()
  const res = await client.request<PaginationResponse<ResponsePointOrder2OwnerModel[]>>(
    `/api/org/${orgId}/points/orders`,
    { method: 'GET', params: params as QueryParams },
  )
  const items = unwrapOk(res, '获取组织订单失败') ?? []
  return { items, total: res.total ?? items.length }
}

export function orgUpdateOrderExpress(
  orgId: number,
  payload: UpdateOrgOrderExpressModel,
): Promise<unknown> {
  return studioPost<unknown>(`/api/org/${orgId}/points/orders/express`, payload)
}

export function orgUpdateOrdersStatus(
  orgId: number,
  payload: UpdateOrgOrdersStatusModel,
): Promise<number[]> {
  return studioPost<number[]>(`/api/org/${orgId}/points/orders/status`, payload)
}

export function orgUpdateServiceOrder(
  orgId: number,
  payload: UpdateOrgServiceOrderModel,
): Promise<ResponsePointOrder2OwnerModel> {
  return studioPost<ResponsePointOrder2OwnerModel>(
    `/api/org/${orgId}/points/orders/service-update`,
    payload,
  )
}

export function orgGetAudit(
  orgId: number,
  params?: GetApiOrgOrgIdAuditParams,
): Promise<ResponseOrgAuditListModel> {
  return studioGet<ResponseOrgAuditListModel>(`/api/org/${orgId}/audit`, {
    params: params as QueryParams,
  })
}

export function searchUserAutocomplete(q: string): Promise<ResponseUserAutocompleteInfo[]> {
  return studioGet<ResponseUserAutocompleteInfo[]>('/api/user/autocomplete', {
    params: { q },
  })
}
