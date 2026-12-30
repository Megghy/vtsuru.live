import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { getApiBaseUrl } from '@/shared/config'

import { QueryGetAPI, QueryPostAPI, unwrapOk } from './query'

function api(path: string): string {
  const base = getApiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export type OAuthClientType = 'confidential' | 'public'

export interface OAuthScopeDefinition {
  scope: string
  label: string
  description: string
  category: 'identity' | 'read' | 'write' | (string & {})
  group: string
}

export interface OAuthAppInfo {
  id: number
  clientId: string
  clientSecretPrefix?: string | null
  name: string
  description?: string | null
  homepageUrl?: string | null
  logoUrl?: string | null
  clientType: OAuthClientType
  redirectUris: string[]
  allowedScopes: string[]
  isEnabled: boolean
  isSuspended: boolean
  suspendedReason?: string | null
  rateLimitPerMinute: number
  activeGrantCount: number
  createdAt: number
  updatedAt?: number | null
}

export interface OAuthAppListResponse {
  apps: OAuthAppInfo[]
  maxApps: number
  isBiliVerified: boolean
  availableScopes: OAuthScopeDefinition[]
  issuer: string
  authorizePageUrl: string
  discoveryUrl: string
}

export interface CreateOAuthAppRequest {
  name: string
  description?: string | null
  homepageUrl?: string | null
  logoUrl?: string | null
  clientType: OAuthClientType
  redirectUris: string[]
  allowedScopes: string[]
  rateLimitPerMinute?: number | null
}

export interface UpdateOAuthAppRequest {
  id: number
  name: string
  description?: string | null
  homepageUrl?: string | null
  logoUrl?: string | null
  redirectUris: string[]
  allowedScopes: string[]
  rateLimitPerMinute?: number | null
}

export interface OAuthAppSecretIssuedResponse {
  app: OAuthAppInfo
  plainTextSecret?: string | null
}

export interface OAuthAuthorizeParamsRequest {
  clientId: string
  redirectUri: string
  responseType: string
  scope: string
  state?: string | null
  nonce?: string | null
  codeChallenge?: string | null
  codeChallengeMethod?: string | null
  prompt?: string | null
}

export interface OAuthAuthorizeDecisionRequest extends OAuthAuthorizeParamsRequest {
  approved: boolean
}

export interface OAuthAuthorizePreviewResponse {
  app: {
    clientId: string
    name: string
    description?: string | null
    homepageUrl?: string | null
    logoUrl?: string | null
    clientType: OAuthClientType
    redirectOrigin: string
  }
  streamer: {
    id: number
    name: string
    avatar?: string | null
    roomId: number
  }
  viewer: {
    authId: number
    name?: string | null
    avatar?: string | null
    uid: number
  }
  requestedScopes: OAuthScopeDefinition[]
  alreadyGranted: boolean
  canAutoApprove: boolean
}

export interface OAuthAuthorizeDecisionResponse {
  redirectUrl: string
}

export interface ViewerOAuthGrantItem {
  grantId: number
  appId: number
  clientId: string
  appName: string
  appDescription?: string | null
  appHomepageUrl?: string | null
  appLogoUrl?: string | null
  streamerId: number
  streamerName: string
  streamerAvatar?: string | null
  scopes: OAuthScopeDefinition[]
  createdAt: number
  updatedAt?: number | null
  lastUsedAt?: number | null
}

// 主播管理端
export async function listOAuthApps(): Promise<OAuthAppListResponse> {
  const resp = await QueryGetAPI<OAuthAppListResponse>(api('oauth-app/list'))
  return unwrapOk(resp, '获取 OAuth 应用列表失败')
}

export async function createOAuthApp(payload: CreateOAuthAppRequest): Promise<OAuthAppSecretIssuedResponse> {
  const resp = await QueryPostAPI<OAuthAppSecretIssuedResponse>(api('oauth-app/create'), payload)
  return unwrapOk(resp, '创建 OAuth 应用失败')
}

export async function updateOAuthApp(payload: UpdateOAuthAppRequest): Promise<OAuthAppInfo> {
  const resp = await QueryPostAPI<OAuthAppInfo>(api('oauth-app/update'), payload)
  return unwrapOk(resp, '更新 OAuth 应用失败')
}

export async function toggleOAuthApp(id: number, isEnabled: boolean): Promise<OAuthAppInfo> {
  const resp = await QueryPostAPI<OAuthAppInfo>(api('oauth-app/toggle'), { id, isEnabled })
  return unwrapOk(resp, isEnabled ? '启用 OAuth 应用失败' : '暂停 OAuth 应用失败')
}

export async function rotateOAuthAppSecret(id: number): Promise<OAuthAppSecretIssuedResponse> {
  const resp = await QueryPostAPI<OAuthAppSecretIssuedResponse>(api('oauth-app/rotate-secret'), { id })
  return unwrapOk(resp, '轮换 Client Secret 失败')
}

export async function deleteOAuthApp(id: number): Promise<boolean> {
  const resp = await QueryPostAPI<boolean>(api('oauth-app/delete'), { id })
  return unwrapOk(resp, '删除 OAuth 应用失败')
}

// 观众授权与已授权应用管理
export async function previewOAuthAuthorize(
  payload: OAuthAuthorizeParamsRequest,
): Promise<OAuthAuthorizePreviewResponse> {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  const resp = await QueryPostAPI<OAuthAuthorizePreviewResponse>(
    api('oauth/viewer/authorize-preview'),
    payload,
    headers,
  )
  return unwrapOk(resp, '校验授权请求失败')
}

export async function submitOAuthAuthorizeDecision(
  payload: OAuthAuthorizeDecisionRequest,
): Promise<OAuthAuthorizeDecisionResponse> {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  const resp = await QueryPostAPI<OAuthAuthorizeDecisionResponse>(
    api('oauth/viewer/authorize-decision'),
    payload,
    headers,
  )
  return unwrapOk(resp, '提交授权决定失败')
}

export async function listViewerOAuthGrants(): Promise<ViewerOAuthGrantItem[]> {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  const resp = await QueryGetAPI<ViewerOAuthGrantItem[]>(api('oauth/viewer/grants'), undefined, headers)
  return unwrapOk(resp, '获取已授权应用列表失败')
}

export async function revokeViewerOAuthGrant(grantId: number): Promise<boolean> {
  const headers = await useBiliAuth().getBiliAuthHeaders()
  const resp = await QueryPostAPI<boolean>(api('oauth/viewer/grants/revoke'), { grantId }, headers)
  return unwrapOk(resp, '撤销应用授权失败')
}
