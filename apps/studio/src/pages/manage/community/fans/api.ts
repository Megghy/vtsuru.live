import { getDefaultApiClient } from '@vtsuru/api'
import type {
  BatchResolveFactsRequest,
  BatchUpdateFansRequest,
  ConvertMemoryToTodoRequest,
  CreateManualFanRequest,
  DeleteFanExclusiveSongRequest,
  DeleteFanMemoryRequest,
  DeleteFanTodoRequest,
  ExtractLiveFactsRequest,
  FanAiSummarizeRequest,
  GetApiFanProfileDanmakusParams,
  GetApiFanProfileDetailParams,
  GetApiFanProfileListParams,
  MergeFanProfileRequest,
  QuickNoteRequest,
  ResolveCandidateFactRequest,
  ResponseResultOfBoolean,
  ResponseResultOfExtractLiveFactsResponse,
  ResponseResultOfFanDetailResponse,
  ResponseResultOfFanExclusiveSongItem,
  ResponseResultOfFanExportResponse,
  ResponseResultOfFanListResponse,
  ResponseResultOfFanMemoryItem,
  ResponseResultOfFanTodoItem,
  ResponseResultOfInt32,
  ResponseResultOfListOfFanDanmakuItem,
  ResponseResultOfListOfPendingFactInboxItem,
  ResponseResultOfListOfResponseLiveInfoModel,
  SaveFanProfileRequest,
  ToggleFanStarRequest,
  ToggleFanTodoRequest,
  UpdateFanCardSettingsRequest,
  UpdateFanMemoryRequest,
  UpsertFanExclusiveSongRequest,
  UpsertFanTodoRequest,
} from '@vtsuru/api/generated'

type QueryParams = Record<string, string | number | boolean | null | undefined>

function reqGet<T>(url: string, params?: QueryParams): Promise<T> {
  return getDefaultApiClient().request<T>(url, { method: 'GET', params })
}

function reqPost<T>(url: string, body?: unknown, params?: QueryParams): Promise<T> {
  return getDefaultApiClient().request<T>(url, { method: 'POST', body, params })
}

export function getApiFanProfileList(params?: GetApiFanProfileListParams) {
  return reqGet<ResponseResultOfFanListResponse>(
    '/api/fan-profile/list',
    params as unknown as QueryParams,
  )
}

export function getApiFanProfileDetail(params?: GetApiFanProfileDetailParams) {
  return reqGet<ResponseResultOfFanDetailResponse>(
    '/api/fan-profile/detail',
    params as unknown as QueryParams,
  )
}

export function getApiFanProfileDanmakus(params?: GetApiFanProfileDanmakusParams) {
  return reqGet<ResponseResultOfListOfFanDanmakuItem>(
    '/api/fan-profile/danmakus',
    params as unknown as QueryParams,
  )
}

export function getApiFanProfilePendingFacts() {
  return reqGet<ResponseResultOfListOfPendingFactInboxItem>('/api/fan-profile/pending-facts')
}

export function getApiFanProfileExport() {
  return reqGet<ResponseResultOfFanExportResponse>('/api/fan-profile/export')
}

export function getApiLiveGetAll() {
  return reqGet<ResponseResultOfListOfResponseLiveInfoModel>('/api/live/get-all')
}

export function postApiFanProfileCreate(body: CreateManualFanRequest) {
  return reqPost<ResponseResultOfFanDetailResponse>('/api/fan-profile/create', body)
}

export function postApiFanProfileSave(body: SaveFanProfileRequest) {
  return reqPost<ResponseResultOfFanDetailResponse>('/api/fan-profile/save', body)
}

export function postApiFanProfileQuickNote(body: QuickNoteRequest) {
  return reqPost<ResponseResultOfFanDetailResponse>('/api/fan-profile/quick-note', body)
}

export function postApiFanProfileStar(body: ToggleFanStarRequest) {
  return reqPost<ResponseResultOfBoolean>('/api/fan-profile/star', body)
}

export function postApiFanProfileBatchUpdate(body: BatchUpdateFansRequest) {
  return reqPost<ResponseResultOfInt32>('/api/fan-profile/batch-update', body)
}

export function postApiFanProfileCardSettings(body: UpdateFanCardSettingsRequest) {
  return reqPost<ResponseResultOfBoolean>('/api/fan-profile/card-settings', body)
}

export function postApiFanProfileMerge(body: MergeFanProfileRequest) {
  return reqPost<ResponseResultOfFanDetailResponse>('/api/fan-profile/merge', body)
}

export function postApiFanProfileMemoryDelete(body: DeleteFanMemoryRequest) {
  return reqPost<ResponseResultOfBoolean>('/api/fan-profile/memory/delete', body)
}

export function postApiFanProfileMemoryUpdate(body: UpdateFanMemoryRequest) {
  return reqPost<ResponseResultOfFanMemoryItem>('/api/fan-profile/memory/update', body)
}

export function postApiFanProfileMemoryToTodo(body: ConvertMemoryToTodoRequest) {
  return reqPost<ResponseResultOfFanTodoItem>('/api/fan-profile/memory/to-todo', body)
}

export function postApiFanProfileTodoUpsert(body: UpsertFanTodoRequest) {
  return reqPost<ResponseResultOfFanTodoItem>('/api/fan-profile/todo/upsert', body)
}

export function postApiFanProfileTodoToggle(body: ToggleFanTodoRequest) {
  return reqPost<ResponseResultOfFanTodoItem>('/api/fan-profile/todo/toggle', body)
}

export function postApiFanProfileTodoDelete(body: DeleteFanTodoRequest) {
  return reqPost<ResponseResultOfBoolean>('/api/fan-profile/todo/delete', body)
}

export function postApiFanProfileSongUpsert(body: UpsertFanExclusiveSongRequest) {
  return reqPost<ResponseResultOfFanExclusiveSongItem>('/api/fan-profile/song/upsert', body)
}

export function postApiFanProfileSongDelete(body: DeleteFanExclusiveSongRequest) {
  return reqPost<ResponseResultOfBoolean>('/api/fan-profile/song/delete', body)
}

export function postApiFanProfileFactResolve(body: ResolveCandidateFactRequest) {
  return reqPost<ResponseResultOfBoolean>('/api/fan-profile/fact/resolve', body)
}

export function postApiFanProfileFactBatchResolve(body: BatchResolveFactsRequest) {
  return reqPost<ResponseResultOfInt32>('/api/fan-profile/fact/batch-resolve', body)
}

export function postApiFanProfileAiSummarize(body: FanAiSummarizeRequest) {
  return reqPost<ResponseResultOfFanDetailResponse>('/api/fan-profile/ai/summarize', body)
}

export function postApiFanProfileAiExtractLive(body: ExtractLiveFactsRequest) {
  return reqPost<ResponseResultOfExtractLiveFactsResponse>('/api/fan-profile/ai/extract-live', body)
}
