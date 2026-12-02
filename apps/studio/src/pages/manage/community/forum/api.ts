import { getDefaultApiClient } from '@vtsuru/api'
import type {
  ForumSetting,
  GetApiForumGetForumParams,
  PostApiForumManageAddAdminParams,
  PostApiForumManageBanParams,
  PostApiForumManageConfirmApplyParams,
  PostApiForumManageDeleteAdminParams,
  PostApiForumManageDeleteMemberParams,
  PostApiForumManageUnbanParams,
  RequestCreateForum,
  ResponseResult,
  ResponseResultOfListOfResponseForumModel,
  ResponseResultOfResponseForumBaseModel,
  ResponseResultOfResponseForumModel,
  ResponseResultOfResponseUserBasicInfo,
} from '@vtsuru/api/generated'

type QueryParams = Record<string, string | number | boolean | null | undefined>

export function getApiForumGetManagedForums() {
  return getDefaultApiClient().request<ResponseResultOfListOfResponseForumModel>(
    '/api/forum/get-managed-forums',
    { method: 'GET' },
  )
}

export function getApiForumGetForum(params?: GetApiForumGetForumParams) {
  return getDefaultApiClient().request<ResponseResultOfResponseForumBaseModel>(
    '/api/forum/get-forum',
    { method: 'GET', params: params as unknown as QueryParams },
  )
}

export function getApiUserBasicValue(value: string) {
  return getDefaultApiClient().request<ResponseResultOfResponseUserBasicInfo>(
    `/api/user/basic/${encodeURIComponent(value)}`,
    { method: 'GET' },
  )
}

export function postApiForumCreate(body: RequestCreateForum) {
  return getDefaultApiClient().request<ResponseResultOfResponseForumModel>('/api/forum/create', {
    method: 'POST',
    body,
  })
}

export function postApiForumManageUpdateSetting(body: ForumSetting) {
  return getDefaultApiClient().request<ResponseResult>('/api/forum/manage/update-setting', {
    method: 'POST',
    body,
  })
}

export function postApiForumManageConfirmApply(params: PostApiForumManageConfirmApplyParams) {
  return getDefaultApiClient().request<ResponseResult>('/api/forum/manage/confirm-apply', {
    method: 'POST',
    params: params as unknown as QueryParams,
  })
}

export function postApiForumManageAddAdmin(params: PostApiForumManageAddAdminParams) {
  return getDefaultApiClient().request<ResponseResult>('/api/forum/manage/add-admin', {
    method: 'POST',
    params: params as unknown as QueryParams,
  })
}

export function postApiForumManageDeleteAdmin(params: PostApiForumManageDeleteAdminParams) {
  return getDefaultApiClient().request<ResponseResult>('/api/forum/manage/delete-admin', {
    method: 'POST',
    params: params as unknown as QueryParams,
  })
}

export function postApiForumManageBan(params: PostApiForumManageBanParams) {
  return getDefaultApiClient().request<ResponseResult>('/api/forum/manage/ban', {
    method: 'POST',
    params: params as unknown as QueryParams,
  })
}

export function postApiForumManageUnban(params: PostApiForumManageUnbanParams) {
  return getDefaultApiClient().request<ResponseResult>('/api/forum/manage/unban', {
    method: 'POST',
    params: params as unknown as QueryParams,
  })
}

export function postApiForumManageDeleteMember(params: PostApiForumManageDeleteMemberParams) {
  return getDefaultApiClient().request<ResponseResult>('/api/forum/manage/delete-member', {
    method: 'POST',
    params: params as unknown as QueryParams,
  })
}
