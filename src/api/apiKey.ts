import { getApiBaseUrl } from '@/shared/config'

import { QueryGetAPI, QueryPostAPI, unwrapOk } from './query'

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export interface ApiKeyScopeDefinition {
  scope: string
  label: string
  description: string
  category: 'read' | 'write' | 'delete' | 'stream' | (string & {})
  group: string
}

export interface ApiKeyItem {
  id: number
  name: string
  keyPrefix: string
  scopes: string[]
  isEnabled: boolean
  allowedIps: string[]
  rateLimitPerMinute: number
  maxPointAdjust?: number | null
  allowPointDeduct: boolean
  createdAt: number
  updatedAt?: number | null
  lastUsedAt?: number | null
  lastUsedIp?: string | null
  totalRequests: number
  expiresAt?: number | null
  isRevoked: boolean
  revokedAt?: number | null
}

export interface ApiKeyListResponse {
  keys: ApiKeyItem[]
  availableScopes: ApiKeyScopeDefinition[]
}

export interface CreateApiKeyRequest {
  name: string
  scopes: string[]
  expiresInDays?: number | null
  allowedIps?: string[] | null
  rateLimitPerMinute?: number | null
  maxPointAdjust?: number | null
  allowPointDeduct?: boolean | null
}

export interface UpdateApiKeyRequest {
  id: number
  name: string
  scopes: string[]
  allowedIps?: string[] | null
  rateLimitPerMinute?: number | null
  maxPointAdjust?: number | null
  allowPointDeduct: boolean
  expiresInDays?: number | null
  clearExpiration?: boolean
}

export interface CreateApiKeyResponse {
  key: ApiKeyItem
  plainTextKey: string
}

export interface ApiKeyAuditLogItem {
  id: number
  apiKeyId: number
  apiKeyName: string
  method: string
  path: string
  statusCode: number
  clientIp: string
  durationMs: number
  rejectReason?: string | null
  createdAt: number
}

export interface ApiKeyAuditLogListResponse {
  items: ApiKeyAuditLogItem[]
  total: number
  failedCount: number
}

export async function listApiKeys(): Promise<ApiKeyListResponse> {
  const resp = await QueryGetAPI<ApiKeyListResponse>(api('api-key/list'))
  return unwrapOk(resp, '获取 API Key 列表失败')
}

export async function createApiKey(payload: CreateApiKeyRequest): Promise<CreateApiKeyResponse> {
  const resp = await QueryPostAPI<CreateApiKeyResponse>(api('api-key/create'), payload)
  return unwrapOk(resp, '创建 API Key 失败')
}

export async function updateApiKey(payload: UpdateApiKeyRequest): Promise<ApiKeyItem> {
  const resp = await QueryPostAPI<ApiKeyItem>(api('api-key/update'), payload)
  return unwrapOk(resp, '更新 API Key 失败')
}

export async function toggleApiKey(id: number, isEnabled: boolean): Promise<ApiKeyItem> {
  const resp = await QueryPostAPI<ApiKeyItem>(api('api-key/toggle'), { id, isEnabled })
  return unwrapOk(resp, isEnabled ? '启用 API Key 失败' : '暂停 API Key 失败')
}

export async function rotateApiKey(id: number): Promise<CreateApiKeyResponse> {
  const resp = await QueryPostAPI<CreateApiKeyResponse>(api('api-key/rotate'), { id })
  return unwrapOk(resp, '轮换 API Key 失败')
}

export async function revokeApiKey(id: number): Promise<boolean> {
  const resp = await QueryPostAPI<boolean>(api('api-key/revoke'), { id })
  return unwrapOk(resp, '吊销 API Key 失败')
}

export async function listApiKeyLogs(params?: {
  keyId?: number | null
  onlyFailed?: boolean
  limit?: number
}): Promise<ApiKeyAuditLogListResponse> {
  const query: Record<string, string | number | boolean> = {}
  if (params?.keyId) query.keyId = params.keyId
  if (params?.onlyFailed) query.onlyFailed = true
  if (params?.limit) query.limit = params.limit
  const resp = await QueryGetAPI<ApiKeyAuditLogListResponse>(api('api-key/logs'), query)
  return unwrapOk(resp, '获取 API 调用日志失败')
}
