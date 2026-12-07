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
  category: 'read' | 'write'
}

export interface ApiKeyItem {
  id: number
  name: string
  keyPrefix: string
  scopes: string[]
  createdAt: number
  lastUsedAt?: number | null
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
}

export interface CreateApiKeyResponse {
  key: ApiKeyItem
  plainTextKey: string
}

export async function listApiKeys(): Promise<ApiKeyListResponse> {
  const resp = await QueryGetAPI<ApiKeyListResponse>(api('api-key/list'))
  return unwrapOk(resp, '获取 API Key 列表失败')
}

export async function createApiKey(payload: CreateApiKeyRequest): Promise<CreateApiKeyResponse> {
  const resp = await QueryPostAPI<CreateApiKeyResponse>(api('api-key/create'), payload)
  return unwrapOk(resp, '创建 API Key 失败')
}

export async function revokeApiKey(id: number): Promise<boolean> {
  const resp = await QueryPostAPI<boolean>(api('api-key/revoke'), { id })
  return unwrapOk(resp, '吊销 API Key 失败')
}
