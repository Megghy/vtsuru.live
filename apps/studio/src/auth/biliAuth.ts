import { getDefaultApiClient, unwrapOk, type ApiRequestOptions, type APIRoot } from '@vtsuru/api'
import type { ResponseBiliAuthModel } from '@vtsuru/api/generated'

const KEY_BILI_SELECTED = 'Bili.Auth.Selected'
const KEY_BILI_TOKENS = 'Bili.Auth.Tokens'

export interface StoredBiliTokenEntry {
  id: number
  uId: number
  name?: string
  token: string
}

export function readSelectedBiliToken(): string | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(KEY_BILI_SELECTED)?.trim()
  return raw || null
}

export function writeSelectedBiliToken(token: string | null): void {
  if (typeof localStorage === 'undefined') return
  if (token && token.trim()) {
    localStorage.setItem(KEY_BILI_SELECTED, token.trim())
  } else {
    localStorage.removeItem(KEY_BILI_SELECTED)
  }
}

export function readStoredBiliTokens(): StoredBiliTokenEntry[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(KEY_BILI_TOKENS)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is StoredBiliTokenEntry =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as StoredBiliTokenEntry).token === 'string',
        )
      : []
  } catch {
    return []
  }
}

function writeStoredBiliTokens(entries: StoredBiliTokenEntry[]): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(KEY_BILI_TOKENS, JSON.stringify(entries))
}

function upsertStoredBiliToken(entry: StoredBiliTokenEntry): StoredBiliTokenEntry[] {
  const existing = readStoredBiliTokens()
  const idx = existing.findIndex(
    (item) => (entry.id > 0 && item.id === entry.id) || item.token === entry.token,
  )
  const next =
    idx >= 0 ? existing.map((item, i) => (i === idx ? entry : item)) : [...existing, entry]
  writeStoredBiliTokens(next)
  return next
}

export function removeStoredBiliToken(tokenOrId: string | number): StoredBiliTokenEntry[] {
  const next = readStoredBiliTokens().filter((item) =>
    typeof tokenOrId === 'number' ? item.id !== tokenOrId : item.token !== tokenOrId,
  )
  writeStoredBiliTokens(next)
  if (typeof tokenOrId === 'string' && readSelectedBiliToken() === tokenOrId) {
    writeSelectedBiliToken(next[0]?.token ?? null)
  }
  return next
}

/**
 * 捕获 URL `#auth=<token>` 一次性快捷认证凭据并写入持久化选中项。
 */
export function captureBiliAuthHash(): string | null {
  if (typeof window === 'undefined') return null
  const hash = window.location.hash
  if (!hash.startsWith('#auth=')) return null
  const token = decodeURIComponent(hash.slice('#auth='.length)).trim()
  if (token) {
    writeSelectedBiliToken(token)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    return token
  }
  return null
}

export function buildBiliAuthHeaders(hasStationToken: boolean): Record<string, string> {
  if (hasStationToken) return {}
  const token = readSelectedBiliToken()
  return token ? { 'Bili-Auth': token } : {}
}

function extractBiliPayload<T>(raw: APIRoot<T> | T): T {
  if (raw && typeof raw === 'object' && 'code' in raw && 'data' in raw) {
    return unwrapOk(raw as APIRoot<T>)
  }
  return raw as T
}

export async function biliGet<T>(
  path: string,
  options?: ApiRequestOptions<APIRoot<T> | T>,
  hasStationToken = false,
): Promise<T> {
  const client = getDefaultApiClient()
  const extraHeaders = buildBiliAuthHeaders(hasStationToken)
  const mergedHeaders = {
    ...extraHeaders,
    ...(options?.headers && !(options.headers instanceof Headers) ? options.headers : {}),
  }
  const res = await client.request<APIRoot<T> | T>(path, {
    ...options,
    method: 'GET',
    headers: mergedHeaders,
  })
  return extractBiliPayload(res)
}

export async function biliPost<T>(
  path: string,
  body?: unknown,
  options?: ApiRequestOptions<APIRoot<T> | T>,
  hasStationToken = false,
): Promise<T> {
  const client = getDefaultApiClient()
  const extraHeaders = buildBiliAuthHeaders(hasStationToken)
  const mergedHeaders = {
    ...extraHeaders,
    ...(options?.headers && !(options.headers instanceof Headers) ? options.headers : {}),
  }
  const res = await client.request<APIRoot<T> | T>(path, {
    ...options,
    method: 'POST',
    body,
    headers: mergedHeaders,
  })
  return extractBiliPayload(res)
}

export interface FetchBiliInfoResult {
  info: ResponseBiliAuthModel | null
  requiresMigrationToken: string | null
  isInvalid: boolean
}

export async function fetchStandaloneBiliInfo(token: string): Promise<FetchBiliInfoResult> {
  if (!token) {
    return { info: null, requiresMigrationToken: null, isInvalid: false }
  }
  try {
    const client = getDefaultApiClient()
    const res = await client.request<APIRoot<ResponseBiliAuthModel>>('/api/bili-auth/info', {
      method: 'GET',
      headers: { 'Bili-Auth': token },
    })
    if (res.code === 200 && res.data) {
      upsertStoredBiliToken({
        id: res.data.id,
        uId: res.data.userId,
        name: res.data.name ?? undefined,
        token,
      })
      return { info: res.data, requiresMigrationToken: null, isInvalid: false }
    }
    const needsMigrate = res.message === '旧版认证链接需要迁移' ? token : null
    return { info: null, requiresMigrationToken: needsMigrate, isInvalid: true }
  } catch {
    return { info: null, requiresMigrationToken: null, isInvalid: true }
  }
}

export async function rotateStandaloneBiliSession(token: string): Promise<string> {
  const client = getDefaultApiClient()
  const res = await client.request<APIRoot<{ token: string }>>('/api/bili-auth/session/rotate', {
    method: 'POST',
    headers: { 'Bili-Auth': token },
  })
  const data = unwrapOk(res)
  if (!data?.token) {
    throw new Error('轮换快捷认证会话失败')
  }
  writeSelectedBiliToken(data.token)
  return data.token
}

export async function migrateStandaloneBiliToken(legacyToken: string): Promise<string> {
  const client = getDefaultApiClient()
  const res = await client.request<APIRoot<{ token: string }>>('/api/bili-auth/migrate', {
    method: 'POST',
    body: { token: legacyToken },
  })
  const data = unwrapOk(res)
  if (!data?.token) {
    throw new Error('迁移旧版认证凭证失败')
  }
  writeSelectedBiliToken(data.token)
  return data.token
}
