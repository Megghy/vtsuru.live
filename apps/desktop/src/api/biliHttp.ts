import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import CryptoJS from 'crypto-js'

import { isTauriRuntime } from '../tauri/runtime'

const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28,
  14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54,
  21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]

const BILI_APP_KEY = 'aae92bc66f3edfab'
const BILI_APP_SEC = 'af125a0d5279fd576c1b4418a3e8276d'
const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export function normalizeBiliCookie(raw: string): string {
  const parts = raw
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
  const dedup = new Map<string, string>()
  for (const part of parts) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const key = part.slice(0, eq).trim()
    const val = part.slice(eq + 1).trim()
    if (!key || !val) continue
    dedup.set(key, val)
  }
  return Array.from(dedup.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ')
}

export function extractCookieValue(rawCookie: string, name: string): string {
  const normalized = normalizeBiliCookie(rawCookie)
  const parts = normalized.split(';')
  for (const part of parts) {
    const [k, ...rest] = part.trim().split('=')
    if (k === name) return rest.join('=')
  }
  return ''
}

function md5Hex(input: string): string {
  return CryptoJS.MD5(input).toString(CryptoJS.enc.Hex)
}

export function appSignBiliParams(
  params: Record<string, string | number>,
  appKey = BILI_APP_KEY,
  appSec = BILI_APP_SEC,
): Record<string, string | number> {
  const merged: Record<string, string | number> = { ...params, appkey: appKey }
  const sorted = Object.keys(merged)
    .toSorted()
    .map((k) => `${k}=${encodeURIComponent(String(merged[k]))}`)
    .join('&')
  const sign = md5Hex(sorted + appSec)
  return { ...merged, sign }
}

let cachedWbiKeys: { imgKey: string; subKey: string; fetchedAt: number } | null = null

async function getBiliWbiKeys(cookie?: string): Promise<{ imgKey: string; subKey: string }> {
  if (cachedWbiKeys && Date.now() - cachedWbiKeys.fetchedAt < 10 * 60_000) {
    return { imgKey: cachedWbiKeys.imgKey, subKey: cachedWbiKeys.subKey }
  }
  const resp = await biliFetchRaw('https://api.bilibili.com/x/web-interface/nav', {
    cookie,
  })
  const data = resp.json as
    | { data?: { wbi_img?: { img_url?: string; sub_url?: string } } }
    | undefined
  const imgUrl = data?.data?.wbi_img?.img_url ?? ''
  const subUrl = data?.data?.wbi_img?.sub_url ?? ''
  const imgKey = imgUrl.slice(imgUrl.lastIndexOf('/') + 1, imgUrl.lastIndexOf('.'))
  const subKey = subUrl.slice(subUrl.lastIndexOf('/') + 1, subUrl.lastIndexOf('.'))
  if (imgKey && subKey) {
    cachedWbiKeys = { imgKey, subKey, fetchedAt: Date.now() }
  }
  return { imgKey, subKey }
}

export async function encWbi(
  params: Record<string, string | number | boolean | null | undefined>,
  cookie?: string,
): Promise<Record<string, string | number>> {
  const { imgKey, subKey } = await getBiliWbiKeys(cookie)
  const rawKey = imgKey + subKey
  const mixinKey = MIXIN_KEY_ENC_TAB.map((n) => rawKey[n] ?? '')
    .join('')
    .slice(0, 32)
  const wts = Math.round(Date.now() / 1000)
  const next: Record<string, string | number> = { wts }
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue
    next[k] = typeof v === 'number' ? v : String(v).replace(/[!'()*]/g, '')
  }
  const query = Object.keys(next)
    .toSorted()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(next[k]))}`)
    .join('&')
  next.w_rid = md5Hex(query + mixinKey)
  return next
}

export interface BiliFetchOptions {
  method?: string
  cookie?: string
  headers?: Record<string, string>
  query?: Record<string, string | number | boolean | null | undefined>
  bodyText?: string
  bodyMultipart?: FormData
  bodyForm?: Record<string, string | number | boolean | null | undefined>
  bodyJson?: unknown
  timeoutMs?: number
  signal?: AbortSignal
  captureSetCookie?: boolean
}

export interface BiliFetchResult {
  status: number
  ok: boolean
  url: string
  headers: Record<string, string>
  setCookies: string[]
  text: string
  json: unknown
}

export async function biliFetchRaw(
  rawUrl: string,
  options: BiliFetchOptions = {},
): Promise<BiliFetchResult> {
  const url = new URL(rawUrl)
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v === null || v === undefined) continue
      url.searchParams.set(k, String(v))
    }
  }

  const headers: Record<string, string> = {
    'User-Agent': DEFAULT_UA,
    Referer: 'https://live.bilibili.com/',
    ...options.headers,
  }
  if (options.cookie) {
    headers.Cookie = normalizeBiliCookie(options.cookie)
  }

  let body: BodyInit | undefined = options.bodyMultipart ?? options.bodyText
  if (options.bodyForm) {
    const form = new URLSearchParams()
    for (const [k, v] of Object.entries(options.bodyForm)) {
      if (v === null || v === undefined) continue
      form.set(k, String(v))
    }
    body = form.toString()
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded'
    }
  } else if (options.bodyJson !== undefined) {
    body = JSON.stringify(options.bodyJson)
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json'
    }
  }

  const fetcher = isTauriRuntime() ? tauriFetch : fetch
  const resp = await fetcher(url.toString(), {
    method: options.method ?? 'GET',
    headers,
    body,
    signal: options.timeoutMs
      ? AbortSignal.any([
          AbortSignal.timeout(options.timeoutMs),
          ...(options.signal ? [options.signal] : []),
        ])
      : options.signal,
  })
  const text = await resp.text()
  let json: unknown = undefined
  try {
    json = JSON.parse(text)
  } catch {
    // 非 JSON 响应
  }
  const respHeaders: Record<string, string> = {}
  resp.headers.forEach((v, k) => {
    if (k.toLowerCase() !== 'set-cookie') {
      respHeaders[k.toLowerCase()] = v
    }
  })
  return {
    status: resp.status,
    ok: resp.ok,
    url: resp.url || url.toString(),
    headers: respHeaders,
    setCookies: options.captureSetCookie ? resp.headers.getSetCookie() : [],
    text,
    json,
  }
}

export function readBiliResponseData<T>(res: BiliFetchResult): T {
  const payload = res.json as
    | { code?: number; message?: string; msg?: string; data?: T }
    | undefined
  if (!payload || typeof payload !== 'object') {
    throw new Error(`B站接口返回异常 (HTTP ${res.status})`)
  }
  if (payload.code !== 0) {
    throw new Error(payload.message || payload.msg || `B站接口错误 (${payload.code ?? res.status})`)
  }
  return payload.data as T
}

export async function biliGetJson<T = unknown>(
  url: string,
  cookie?: string,
  query?: Record<string, string | number | boolean | null | undefined>,
  options?: Pick<BiliFetchOptions, 'signal' | 'headers' | 'timeoutMs'>,
): Promise<T> {
  const res = await biliFetchRaw(url, { ...options, method: 'GET', cookie, query })
  return readBiliResponseData<T>(res)
}

export async function biliPostFormJson<T = unknown>(
  url: string,
  cookie: string,
  form: Record<string, string | number | boolean | null | undefined>,
  query?: Record<string, string | number | boolean | null | undefined>,
  options?: Pick<BiliFetchOptions, 'signal' | 'headers' | 'timeoutMs'>,
): Promise<T> {
  const csrf = extractCookieValue(cookie, 'bili_jct')
  const res = await biliFetchRaw(url, {
    ...options,
    method: 'POST',
    cookie,
    query,
    bodyForm: {
      ...form,
      ...(csrf && form.csrf === undefined ? { csrf } : {}),
      ...(csrf && form.csrf_token === undefined ? { csrf_token: csrf } : {}),
    },
  })
  return readBiliResponseData<T>(res)
}

export interface CookieCloudConfig {
  host: string
  uuid: string
  password: string
  enabled?: boolean
  lastSyncAt?: number
}

const DEFAULT_COOKIE_CLOUD_HOST = 'https://cookie.vtsuru.live'

function decryptCookieCloudPayload(
  encrypted: string,
  uuid: string,
  password: string,
): Record<string, Record<string, Array<{ name: string; value: string }>>> {
  const key = md5Hex(`${uuid}-${password}`).slice(0, 16)
  const decrypted = CryptoJS.AES.decrypt(encrypted, key).toString(CryptoJS.enc.Utf8)
  if (!decrypted) {
    throw new Error('CookieCloud 解密失败，请检查 UUID 与密码是否正确')
  }
  const parsed = JSON.parse(decrypted) as {
    cookie_data?: Record<string, Array<{ name: string; value: string }>>
  }
  return { cookie_data: parsed.cookie_data ?? {} }
}

export async function fetchCookieFromCookieCloud(
  config: CookieCloudConfig,
  domains: string[],
): Promise<string> {
  const host = (config.host || DEFAULT_COOKIE_CLOUD_HOST).replace(/\/+$/, '')
  const url = `${host}/get/${encodeURIComponent(config.uuid.trim())}`
  const fetcher = isTauriRuntime() ? tauriFetch : fetch
  const resp = await fetcher(url)
  if (!resp.ok) {
    throw new Error(`拉取 CookieCloud 失败 (HTTP ${resp.status})`)
  }
  const data = (await resp.json()) as { encrypted?: string }
  if (!data?.encrypted) {
    throw new Error('CookieCloud 未返回加密数据')
  }
  const { cookie_data } = decryptCookieCloudPayload(data.encrypted, config.uuid, config.password)
  const pairs: string[] = []
  for (const [domain, items] of Object.entries(cookie_data ?? {})) {
    if (!domains.some((d) => domain.includes(d))) continue
    for (const item of items) {
      if (item.name && item.value) {
        pairs.push(`${item.name}=${item.value}`)
      }
    }
  }
  const normalized = normalizeBiliCookie(pairs.join('; '))
  if (!normalized) {
    throw new Error(`CookieCloud 中未找到 ${domains.join('/')} 域名下的凭据`)
  }
  return normalized
}

export async function fetchBiliRoomKey(
  roomId: number,
  cookie: string,
): Promise<{ token: string; host: string; port: number } | null> {
  try {
    const query = await encWbi({ id: roomId, type: 0 }, cookie)
    const data = await biliGetJson<{
      token?: string
      host_list?: Array<{ host: string; wss_port: number }>
    }>('https://api.live.bilibili.com/xlive/web-room/v1/index/getDanmuInfo', cookie, query)
    const first = data?.host_list?.[0]
    if (!data?.token || !first) return null
    return { token: data.token, host: first.host, port: first.wss_port }
  } catch {
    return null
  }
}

export async function fetchBiliBuvid(cookie?: string): Promise<string> {
  try {
    const data = await biliGetJson<{ b_3?: string; b_4?: string }>(
      'https://api.bilibili.com/x/frontend/finger/spi',
      cookie,
    )
    return data?.b_3 ?? ''
  } catch {
    return ''
  }
}
