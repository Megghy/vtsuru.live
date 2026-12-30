import type {
  EventTypeOptionDto,
  RealtimeEventFilterDto,
  WebhookDeliveryLogItem,
  WebhookDeliveryLogListResponse,
  WebhookEndpointInfo as ApiWebhookEndpointInfo,
  WebhookEndpointListResponse as ApiWebhookEndpointListResponse,
  WebhookPingResponse,
  WsSessionInfo as ApiWsSessionInfo,
  WsSessionListResponse as ApiWsSessionListResponse,
} from '@/api/generated/model'
import { getApiBaseUrl } from '@/shared/config'

import { QueryGetAPI, QueryPostAPI, unwrapOk } from './query'

export type {
  EventTypeOptionDto,
  RealtimeEventFilterDto,
  WebhookDeliveryLogItem,
  WebhookDeliveryLogListResponse,
  WebhookPingResponse,
}

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export type WebhookDeliveryMode = 'batch' | 'single'
export type WebhookCircuitState = 'closed' | 'open' | 'half_open' | 'disabled'
export type WebhookGracePeriodHours = 0 | 1 | 24
export type WsStreamFormat = 'json' | 'msgpack'

export type WebhookEndpointInfo = Omit<ApiWebhookEndpointInfo, 'deliveryMode' | 'circuitState'> & {
  deliveryMode: WebhookDeliveryMode
  circuitState: WebhookCircuitState
}

export type WebhookEndpointListResponse = Omit<ApiWebhookEndpointListResponse, 'endpoints'> & {
  endpoints: WebhookEndpointInfo[]
}

export interface CreateWebhookEndpointRequest {
  name: string
  url: string
  deliveryMode: WebhookDeliveryMode
  batchWindowMs: number
  maxBatchSize: number
  filter: RealtimeEventFilterDto
}

export interface UpdateWebhookEndpointRequest extends CreateWebhookEndpointRequest {
  id: number
}

export interface WebhookSecretIssuedResponse {
  endpoint: WebhookEndpointInfo
  plainTextSecret: string
}

export type WsSessionInfo = Omit<ApiWsSessionInfo, 'format'> & {
  format: WsStreamFormat
}

export type WsSessionListResponse = Omit<ApiWsSessionListResponse, 'sessions'> & {
  sessions: WsSessionInfo[]
}

export const FALLBACK_EVENT_TYPE_OPTIONS: EventTypeOptionDto[] = [
  { type: 'danmaku.message', label: '普通弹幕', priority: false },
  { type: 'danmaku.emoticon', label: '表情弹幕', priority: false },
  { type: 'gift.sent', label: '礼物赠送', priority: false },
  { type: 'superchat.created', label: '醒目留言 (SC)', priority: true },
  { type: 'superchat.deleted', label: '醒目留言撤回', priority: true },
  { type: 'guard.purchased', label: '开通大航海', priority: true },
  { type: 'room.enter', label: '进入直播间', priority: false },
  { type: 'room.like', label: '直播间点赞', priority: false },
  { type: 'room.follow', label: '关注主播', priority: false },
  { type: 'live.started', label: '开播事件', priority: true },
  { type: 'live.stopped', label: '下播事件', priority: true },
  { type: 'point.changed', label: '观众积分变动', priority: false },
  { type: 'checkin.created', label: '观众签到', priority: false },
]

export function createDefaultRealtimeFilter(): RealtimeEventFilterDto {
  return {
    eventTypes: ['*'],
    paidOnly: false,
    minPriceCny: null,
    maxGuardLevel: null,
    minMedalLevel: null,
    requireWearingMedal: false,
    textPrefixes: [],
  }
}

export async function listWebhookEndpoints(): Promise<WebhookEndpointListResponse> {
  const resp = await QueryGetAPI<WebhookEndpointListResponse>(api('webhook-endpoint/list'))
  return unwrapOk(resp, '加载 Webhook 端点列表失败')
}

export async function createWebhookEndpoint(
  payload: CreateWebhookEndpointRequest,
): Promise<WebhookSecretIssuedResponse> {
  const resp = await QueryPostAPI<WebhookSecretIssuedResponse>(api('webhook-endpoint/create'), payload)
  return unwrapOk(resp, '创建 Webhook 端点失败')
}

export async function updateWebhookEndpoint(
  payload: UpdateWebhookEndpointRequest,
): Promise<WebhookEndpointInfo> {
  const resp = await QueryPostAPI<WebhookEndpointInfo>(api('webhook-endpoint/update'), payload)
  return unwrapOk(resp, '更新 Webhook 端点失败')
}

export async function toggleWebhookEndpoint(id: number, isEnabled: boolean): Promise<WebhookEndpointInfo> {
  const resp = await QueryPostAPI<WebhookEndpointInfo>(api('webhook-endpoint/toggle'), { id, isEnabled })
  return unwrapOk(resp, isEnabled ? '启用 Webhook 端点失败' : '暂停 Webhook 端点失败')
}

export async function rotateWebhookSecret(
  id: number,
  gracePeriodHours: WebhookGracePeriodHours,
): Promise<WebhookSecretIssuedResponse> {
  const resp = await QueryPostAPI<WebhookSecretIssuedResponse>(api('webhook-endpoint/rotate-secret'), {
    id,
    gracePeriodHours,
  })
  return unwrapOk(resp, '轮换 Webhook 密钥失败')
}

export async function deleteWebhookEndpoint(id: number): Promise<boolean> {
  const resp = await QueryPostAPI<boolean>(api('webhook-endpoint/delete'), { id })
  return unwrapOk(resp, '删除 Webhook 端点失败')
}

export async function pingWebhookEndpoint(id: number): Promise<WebhookPingResponse> {
  const resp = await QueryPostAPI<WebhookPingResponse>(api('webhook-endpoint/ping'), { id })
  return unwrapOk(resp, '发送 Ping 测试失败')
}

export async function listWebhookDeliveries(params: {
  endpointId: number
  onlyFailed?: boolean
  limit?: number
}): Promise<WebhookDeliveryLogListResponse> {
  const query: Record<string, string | number | boolean> = {
    endpointId: params.endpointId,
  }
  if (params.onlyFailed) query.onlyFailed = true
  if (params.limit != null) query.limit = params.limit
  const resp = await QueryGetAPI<WebhookDeliveryLogListResponse>(api('webhook-endpoint/deliveries'), query)
  return unwrapOk(resp, '获取投递记录失败')
}

export async function listWsSessions(): Promise<WsSessionListResponse> {
  const resp = await QueryGetAPI<WsSessionListResponse>(api('webhook-endpoint/ws-sessions'))
  return unwrapOk(resp, '获取在线 WebSocket 连接失败')
}

export async function kickWsSession(sessionId: string): Promise<boolean> {
  const resp = await QueryPostAPI<boolean>(api('webhook-endpoint/ws-sessions/kick'), { sessionId })
  return unwrapOk(resp, '断开 WebSocket 连接失败')
}
