import {
  getDefaultApiClient,
  readSelectedBiliToken,
  writeSelectedBiliToken,
  unwrapOk,
  type ApiRequestOptions,
  type APIRoot,
} from '@vtsuru/api'
import type { ResponseBiliAuthModel } from '@vtsuru/api/generated'
import { create } from 'zustand'

const KEY_BILI_TOKENS = 'Bili.Auth.Tokens'

export interface StoredBiliTokenEntry {
  id: number
  uId: number
  name?: string
  token: string
}

function readStoredBiliTokens(): StoredBiliTokenEntry[] {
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

export const useStoredBiliTokens = create<{ entries: StoredBiliTokenEntry[] }>(() => ({
  entries: readStoredBiliTokens(),
}))

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY_BILI_TOKENS || event.key === null) {
      useStoredBiliTokens.setState({ entries: readStoredBiliTokens() })
    }
  })
}

function writeStoredBiliTokens(entries: StoredBiliTokenEntry[]): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(KEY_BILI_TOKENS, JSON.stringify(entries))
  useStoredBiliTokens.setState({ entries })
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
  const stored = readStoredBiliTokens()
  const matches = (item: StoredBiliTokenEntry) =>
    typeof tokenOrId === 'number' ? item.id === tokenOrId : item.token === tokenOrId
  const next = stored.filter((item) => !matches(item))
  writeStoredBiliTokens(next)
  const selected = readSelectedBiliToken()
  if (selected === tokenOrId || stored.some((item) => matches(item) && item.token === selected)) {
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
  requiresMigration: boolean
}

export async function fetchStandaloneBiliInfo(
  token: string,
  signal: AbortSignal,
): Promise<FetchBiliInfoResult> {
  try {
    const res = await getDefaultApiClient().request<APIRoot<ResponseBiliAuthModel>>(
      '/api/bili-auth/info',
      {
        method: 'GET',
        headers: { 'Bili-Auth': token },
        signal,
      },
    )
    if (res.code === 200 && res.data) {
      if (!signal.aborted && readSelectedBiliToken() === token) {
        upsertStoredBiliToken({
          id: res.data.id,
          uId: res.data.userId,
          name: res.data.name ?? undefined,
          token,
        })
      }
      return { info: res.data, requiresMigration: false }
    }
    return { info: null, requiresMigration: res.message === '旧版认证链接需要迁移' }
  } catch {
    return { info: null, requiresMigration: false }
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
  return data.token
}
