import { unwrapOk } from '@vtsuru/api'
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
import {
  getApiOrgInvitePreview,
  getApiOrgMy,
  getApiOrgMyAuthorized,
  getApiOrgOrgId,
  getApiOrgOrgIdAnalyze,
  getApiOrgOrgIdAudit,
  getApiOrgOrgIdInvitesMember,
  getApiOrgOrgIdInvitesStreamer,
  getApiOrgOrgIdLives,
  getApiOrgOrgIdMembers,
  getApiOrgOrgIdPointsGoods,
  getApiOrgOrgIdPointsOrders,
  getApiOrgOrgIdPointsSettingsDetail,
  getApiOrgOrgIdPointsStats,
  getApiOrgOrgIdStreamers,
  getApiOrgOrgIdStreamersStreamerUserIdDetail,
  postApiOrgCreate,
  postApiOrgInviteMemberAccept,
  postApiOrgInviteMemberReject,
  postApiOrgInviteStreamerAccept,
  postApiOrgInviteStreamerReject,
  postApiOrgOrgIdDissolve,
  postApiOrgOrgIdInvitesMember,
  postApiOrgOrgIdInvitesRevoke,
  postApiOrgOrgIdInvitesStreamer,
  postApiOrgOrgIdLeave,
  postApiOrgOrgIdMemberPermission,
  postApiOrgOrgIdMemberRemove,
  postApiOrgOrgIdMemberRole,
  postApiOrgOrgIdPointsOrdersExpress,
  postApiOrgOrgIdPointsOrdersServiceUpdate,
  postApiOrgOrgIdPointsOrdersStatus,
  postApiOrgOrgIdPointsSettingsUpdate,
  postApiOrgOrgIdStreamerRemove,
  postApiOrgOrgIdStreamerRevokeSelf,
  postApiOrgOrgIdStreamerSelfPermission,
  postApiOrgOrgIdStreamerUpdate,
  postApiOrgOrgIdTransferOwner,
  postApiOrgOrgIdUpdate,
} from '@vtsuru/api/generated/org'
import { getApiUserAutocomplete } from '@vtsuru/api/generated/user'

import { withAsParam } from '../../auth/account'

export async function orgGetMy(): Promise<OrgInfoModel[]> {
  return unwrapOk(await getApiOrgMy(withAsParam())) ?? []
}

export async function orgGetMyAuthorized(): Promise<ResponseMyAuthorizedOrgModel[]> {
  return unwrapOk(await getApiOrgMyAuthorized(withAsParam())) ?? []
}

export async function orgCreate(payload: CreateOrgModel): Promise<OrgInfoModel> {
  return unwrapOk(await postApiOrgCreate(payload, withAsParam()))
}

export async function orgGetInfo(orgId: number): Promise<OrgInfoModel> {
  return unwrapOk(await getApiOrgOrgId(orgId, withAsParam()))
}

export async function orgUpdate(orgId: number, payload: UpdateOrgModel): Promise<void> {
  unwrapOk(await postApiOrgOrgIdUpdate(orgId, payload, withAsParam()))
}

export async function orgLeave(orgId: number): Promise<void> {
  unwrapOk(await postApiOrgOrgIdLeave(orgId, withAsParam()))
}

export async function orgDissolve(orgId: number): Promise<void> {
  unwrapOk(await postApiOrgOrgIdDissolve(orgId, withAsParam()))
}

export async function orgStreamerSelfPermission(
  orgId: number,
  payload: UpdateStreamerSelfPermissionModel,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdStreamerSelfPermission(orgId, payload, withAsParam()))
}

export async function orgStreamerRevokeSelf(orgId: number): Promise<void> {
  unwrapOk(await postApiOrgOrgIdStreamerRevokeSelf(orgId, withAsParam()))
}

export async function orgGetAnalyze(
  orgId: number,
  params?: GetApiOrgOrgIdAnalyzeParams,
): Promise<OrgAnalyzeResponse> {
  return unwrapOk(await getApiOrgOrgIdAnalyze(orgId, params, withAsParam()))
}

export async function orgGetLives(
  orgId: number,
  params?: GetApiOrgOrgIdLivesParams,
): Promise<ResponseOrgLiveInfoModel[]> {
  return unwrapOk(await getApiOrgOrgIdLives(orgId, params, withAsParam())) ?? []
}

export async function orgGetStreamers(
  orgId: number,
  params?: GetApiOrgOrgIdStreamersParams,
): Promise<ResponseOrgStreamerModel[]> {
  return unwrapOk(await getApiOrgOrgIdStreamers(orgId, params, withAsParam())) ?? []
}

export async function orgGetStreamerDetail(
  orgId: number,
  streamerUserId: number,
  params?: GetApiOrgOrgIdStreamersStreamerUserIdDetailParams,
): Promise<ResponseOrgStreamerDetailModel> {
  return unwrapOk(
    await getApiOrgOrgIdStreamersStreamerUserIdDetail(orgId, streamerUserId, params, withAsParam()),
  )
}

export async function orgUpdateStreamer(
  orgId: number,
  payload: UpdateOrgStreamerModel,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdStreamerUpdate(orgId, payload, withAsParam()))
}

export async function orgRemoveStreamer(
  orgId: number,
  payload: RemoveOrgStreamerModel,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdStreamerRemove(orgId, payload, withAsParam()))
}

export async function orgGetMembers(orgId: number): Promise<ResponseOrgMemberModel[]> {
  return unwrapOk(await getApiOrgOrgIdMembers(orgId, withAsParam())) ?? []
}

export async function orgUpdateMemberRole(
  orgId: number,
  payload: UpdateOrgMemberRoleModel,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdMemberRole(orgId, payload, withAsParam()))
}

export async function orgUpdateMemberPermission(
  orgId: number,
  payload: UpdateOrgMemberPermissionModel,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdMemberPermission(orgId, payload, withAsParam()))
}

export async function orgRemoveMember(orgId: number, payload: RemoveOrgMemberModel): Promise<void> {
  unwrapOk(await postApiOrgOrgIdMemberRemove(orgId, payload, withAsParam()))
}

export async function orgTransferOwner(
  orgId: number,
  payload: TransferOrgOwnerModel,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdTransferOwner(orgId, payload, withAsParam()))
}

export async function orgGetMemberInvites(orgId: number): Promise<OrgInviteMemberListItem[]> {
  return unwrapOk(await getApiOrgOrgIdInvitesMember(orgId, withAsParam())) ?? []
}

export async function orgCreateMemberInvite(
  orgId: number,
  payload: CreateOrgInviteModel,
): Promise<OrgInviteResponseModel> {
  return unwrapOk(await postApiOrgOrgIdInvitesMember(orgId, payload, withAsParam()))
}

export async function orgGetStreamerInvites(orgId: number): Promise<OrgInviteStreamerListItem[]> {
  return unwrapOk(await getApiOrgOrgIdInvitesStreamer(orgId, withAsParam())) ?? []
}

export async function orgCreateStreamerInvite(
  orgId: number,
  payload: CreateOrgStreamerInviteModel,
): Promise<OrgInviteResponseModel> {
  return unwrapOk(await postApiOrgOrgIdInvitesStreamer(orgId, payload, withAsParam()))
}

export async function orgRevokeInvite(
  orgId: number,
  params: PostApiOrgOrgIdInvitesRevokeParams,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdInvitesRevoke(orgId, params, withAsParam()))
}

export async function orgGetInvitePreview(
  params: GetApiOrgInvitePreviewParams,
): Promise<OrgInvitePreviewModel> {
  return unwrapOk(await getApiOrgInvitePreview(params, withAsParam()))
}

export async function orgAcceptMemberInvite(
  params: PostApiOrgInviteMemberAcceptParams,
): Promise<OrgJoinResponseModel> {
  return unwrapOk(await postApiOrgInviteMemberAccept(params, withAsParam()))
}

export async function orgRejectMemberInvite(
  params: PostApiOrgInviteMemberRejectParams,
): Promise<OrgJoinResponseModel> {
  return unwrapOk(await postApiOrgInviteMemberReject(params, withAsParam()))
}

export async function orgAcceptStreamerInvite(
  params: PostApiOrgInviteStreamerAcceptParams,
): Promise<OrgJoinResponseModel> {
  return unwrapOk(await postApiOrgInviteStreamerAccept(params, withAsParam()))
}

export async function orgRejectStreamerInvite(
  params: PostApiOrgInviteStreamerRejectParams,
): Promise<OrgJoinResponseModel> {
  return unwrapOk(await postApiOrgInviteStreamerReject(params, withAsParam()))
}

export async function orgGetPointsStats(
  orgId: number,
  params?: GetApiOrgOrgIdPointsStatsParams,
): Promise<OrgPointStatsModel> {
  return unwrapOk(await getApiOrgOrgIdPointsStats(orgId, params, withAsParam()))
}

export async function orgGetPointsGoods(
  orgId: number,
  params?: GetApiOrgOrgIdPointsGoodsParams,
): Promise<OrgPointGoodsItem[]> {
  const res = await getApiOrgOrgIdPointsGoods(orgId, params)
  return unwrapOk(res, '加载积分商品失败') ?? []
}

export async function orgGetPointsSettingsDetail(
  orgId: number,
  params: GetApiOrgOrgIdPointsSettingsDetailParams,
): Promise<SettingPoint> {
  return unwrapOk(await getApiOrgOrgIdPointsSettingsDetail(orgId, params, withAsParam()))
}

export async function orgUpdatePointsSettings(
  orgId: number,
  payload: SettingPoint,
  params: PostApiOrgOrgIdPointsSettingsUpdateParams,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdPointsSettingsUpdate(orgId, payload, params, withAsParam()))
}

export async function orgGetPointsOrders(
  orgId: number,
  params?: GetApiOrgOrgIdPointsOrdersParams,
): Promise<{ items: ResponsePointOrder2OwnerModel[]; total: number }> {
  const res = await getApiOrgOrgIdPointsOrders(orgId, params)
  const items = unwrapOk(res, '获取组织订单失败') ?? []
  return { items, total: res.total ?? items.length }
}

export async function orgUpdateOrderExpress(
  orgId: number,
  payload: UpdateOrgOrderExpressModel,
): Promise<void> {
  unwrapOk(await postApiOrgOrgIdPointsOrdersExpress(orgId, payload, withAsParam()))
}

export async function orgUpdateOrdersStatus(
  orgId: number,
  payload: UpdateOrgOrdersStatusModel,
): Promise<number[]> {
  return unwrapOk(await postApiOrgOrgIdPointsOrdersStatus(orgId, payload, withAsParam())) ?? []
}

export async function orgUpdateServiceOrder(
  orgId: number,
  payload: UpdateOrgServiceOrderModel,
): Promise<ResponsePointOrder2OwnerModel> {
  return unwrapOk(await postApiOrgOrgIdPointsOrdersServiceUpdate(orgId, payload, withAsParam()))
}

export async function orgGetAudit(
  orgId: number,
  params?: GetApiOrgOrgIdAuditParams,
): Promise<ResponseOrgAuditListModel> {
  return unwrapOk(await getApiOrgOrgIdAudit(orgId, params, withAsParam()))
}

export async function searchUserAutocomplete(q: string): Promise<ResponseUserAutocompleteInfo[]> {
  return unwrapOk(await getApiUserAutocomplete({ q }, withAsParam())) ?? []
}
