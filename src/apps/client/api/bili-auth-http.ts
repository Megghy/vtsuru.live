import { tauriHttpFetch as tauriFetch } from '../utils/tauriRuntime'

import { useBiliAccountManager } from '../store/useBiliAccountManager'
import { useBiliCookie } from '../store/useBiliCookie'
import { useBiliFunction } from '../store/useBiliFunction'
import { normalizeBiliCookie } from '../utils/cookieCloud'

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

export interface BiliAuthCredential {
  cookie: string
  csrf: string
  uid: number
}

export interface BiliApiEnvelope<T = unknown> {
  code: number
  message?: string
  msg?: string
  data?: T
}

export function extractCookieField(cookie: string, key: string): string {
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${key}=([^;]+)`))
  return match ? match[1] : ''
}

/**
 * 获取主播主账号凭证（用于直播间场控、预约、动态、天选、大航海管理等需主播权限的接口）
 */
export async function getMainBiliAuth(): Promise<BiliAuthCredential> {
  const accountMgr = useBiliAccountManager()
  let cookie = accountMgr.mainAccount?.cookie || ''
  if (!cookie) {
    cookie = (await useBiliCookie().getBiliCookie()) || ''
  }
  cookie = normalizeBiliCookie(cookie)
  if (!cookie) {
    throw new Error('未登录 B站主播账号，请先在「账号与凭据」扫码登录')
  }
  const csrf = extractCookieField(cookie, 'bili_jct')
  if (!csrf) {
    throw new Error('主播账号登录凭据不完整，请重新扫码登录')
  }
  const uid = Number(accountMgr.mainAccount?.mid || extractCookieField(cookie, 'DedeUserID') || 0)
  return { cookie, csrf, uid }
}

async function buildUrl(
  baseUrl: string,
  query?: Record<string, string | number | undefined | null>,
  useWbi?: boolean,
): Promise<string> {
  const cleanParams: Record<string, string | number> = {}
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) cleanParams[k] = v
    }
  }
  if (useWbi) {
    const biliFunc = useBiliFunction()
    const signed = await biliFunc.encWbi(cleanParams)
    return baseUrl.includes('?') ? `${baseUrl}&${signed}` : `${baseUrl}?${signed}`
  }
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(cleanParams)) {
    sp.set(k, String(v))
  }
  const qs = sp.toString()
  if (!qs) return baseUrl
  return baseUrl.includes('?') ? `${baseUrl}&${qs}` : `${baseUrl}?${qs}`
}

async function unwrapResponse<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    if (resp.status === 401) throw new Error('B站登录状态已失效，请重新扫码登录')
    if (resp.status === 403) throw new Error('当前 B站账号无此操作权限')
    if (resp.status === 412 || resp.status === 429) throw new Error('操作过于频繁或触发 B站安全限制，请稍后重试')
    if (resp.status >= 500) throw new Error('B站服务暂时不可用，请稍后重试')
    throw new Error('B站接口请求失败，请检查网络后重试')
  }
  const json = (await resp.json()) as BiliApiEnvelope<T>
  if (json.code !== 0) {
    if (json.code === -101) throw new Error('B站登录状态已失效，请重新扫码登录')
    if (json.code === -111) throw new Error('B站登录凭据已过期，请重新扫码登录')
    if (json.code === -412 || json.code === -352) throw new Error('触发 B站安全限制，请稍后重试或重新登录')
    if (json.code === -403) throw new Error('当前 B站账号无此操作权限')
    const rawMsg = (json.message || json.msg || '').trim()
    throw new Error(rawMsg || 'B站接口返回错误，请稍后重试')
  }
  return json.data as T
}

export async function biliGetJson<T>(
  url: string,
  options?: {
    query?: Record<string, string | number | undefined | null>
    useWbi?: boolean
    referer?: string
    origin?: string
    auth?: BiliAuthCredential
  },
): Promise<T> {
  const auth = options?.auth ?? (await getMainBiliAuth())
  const fullUrl = await buildUrl(url, options?.query, options?.useWbi)
  const resp = await tauriFetch(fullUrl, {
    method: 'GET',
    headers: {
      Cookie: auth.cookie,
      'User-Agent': DEFAULT_UA,
      Referer: options?.referer ?? 'https://live.bilibili.com/',
      Origin: options?.origin ?? 'https://live.bilibili.com',
    },
  })
  return unwrapResponse<T>(resp)
}

export async function biliPostFormJson<T>(
  url: string,
  form: Record<string, string | number | undefined | null>,
  options?: {
    query?: Record<string, string | number | undefined | null>
    useWbi?: boolean
    referer?: string
    origin?: string
    auth?: BiliAuthCredential
    includeCsrf?: boolean
  },
): Promise<T> {
  const auth = options?.auth ?? (await getMainBiliAuth())
  const fullUrl = await buildUrl(url, options?.query, options?.useWbi)
  const body = new URLSearchParams()
  for (const [k, v] of Object.entries(form)) {
    if (v !== undefined && v !== null) body.set(k, String(v))
  }
  if (options?.includeCsrf !== false) {
    if (!body.has('csrf')) body.set('csrf', auth.csrf)
    if (!body.has('csrf_token')) body.set('csrf_token', auth.csrf)
  }
  const resp = await tauriFetch(fullUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: auth.cookie,
      'User-Agent': DEFAULT_UA,
      Referer: options?.referer ?? 'https://live.bilibili.com/',
      Origin: options?.origin ?? 'https://live.bilibili.com',
    },
    body,
  })
  return unwrapResponse<T>(resp)
}

export async function biliPostJson<T>(
  url: string,
  payload: unknown,
  options?: {
    query?: Record<string, string | number | undefined | null>
    useWbi?: boolean
    referer?: string
    origin?: string
    auth?: BiliAuthCredential
    appendCsrfToQuery?: boolean
  },
): Promise<T> {
  const auth = options?.auth ?? (await getMainBiliAuth())
  const query = { ...options?.query }
  if (options?.appendCsrfToQuery !== false && query.csrf === undefined) {
    query.csrf = auth.csrf
  }
  const fullUrl = await buildUrl(url, query, options?.useWbi)
  const resp = await tauriFetch(fullUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: auth.cookie,
      'User-Agent': DEFAULT_UA,
      Referer: options?.referer ?? 'https://t.bilibili.com/',
      Origin: options?.origin ?? 'https://t.bilibili.com',
    },
    body: JSON.stringify(payload),
  })
  return unwrapResponse<T>(resp)
}

export async function biliPostMultipartJson<T>(
  url: string,
  formData: FormData,
  options?: {
    query?: Record<string, string | number | undefined | null>
    referer?: string
    origin?: string
    auth?: BiliAuthCredential
  },
): Promise<T> {
  const auth = options?.auth ?? (await getMainBiliAuth())
  if (!formData.has('csrf')) formData.append('csrf', auth.csrf)
  const fullUrl = await buildUrl(url, options?.query)
  const resp = await tauriFetch(fullUrl, {
    method: 'POST',
    headers: {
      Cookie: auth.cookie,
      'User-Agent': DEFAULT_UA,
      Referer: options?.referer ?? 'https://t.bilibili.com/',
      Origin: options?.origin ?? 'https://t.bilibili.com',
    },
    body: formData,
  })
  return unwrapResponse<T>(resp)
}
