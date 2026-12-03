import {
  biliFetchRaw,
  biliGetJson,
  extractCookieValue,
  normalizeBiliCookie,
  readBiliResponseData,
} from './biliHttp'

export interface BiliQrGenerateResult {
  url: string
  qrcodeKey: string
}

export interface BiliQrPollResult {
  code: number
  message: string
  cookie?: string
  refreshToken?: string
}

export async function generateBiliQrLogin(): Promise<BiliQrGenerateResult> {
  const data = await biliGetJson<{ url: string; qrcode_key: string }>(
    'https://passport.bilibili.com/x/passport-login/web/qrcode/generate',
  )
  return { url: data.url, qrcodeKey: data.qrcode_key }
}

export async function pollBiliQrLogin(qrcodeKey: string): Promise<BiliQrPollResult> {
  const res = await biliFetchRaw('https://passport.bilibili.com/x/passport-login/web/qrcode/poll', {
    query: { qrcode_key: qrcodeKey },
  })
  const payload = res.json as {
    code?: number
    data?: {
      code?: number
      message?: string
      url?: string
      refresh_token?: string
    }
  }
  const inner = payload?.data
  if (!inner) {
    return { code: -1, message: '未获取到扫码状态' }
  }
  const statusCode = Number(inner.code ?? -1)
  if (statusCode === 0 && inner.url) {
    const parsedUrl = new URL(inner.url)
    const pairs: string[] = []
    for (const key of ['DedeUserID', 'DedeUserID__ckMd5', 'SESSDATA', 'bili_jct', 'sid']) {
      const val = parsedUrl.searchParams.get(key)
      if (val) pairs.push(`${key}=${val}`)
    }
    return {
      code: 0,
      message: '扫码登录成功',
      cookie: normalizeBiliCookie(pairs.join('; ')),
      refreshToken: inner.refresh_token,
    }
  }
  return {
    code: statusCode,
    message:
      inner.message ||
      (statusCode === 86038
        ? '二维码已过期'
        : statusCode === 86090
          ? '已扫码，等待确认'
          : '等待扫码'),
  }
}

interface BiliAccountProfile {
  mid: number
  name: string
  face: string
}

export type AccountCheckResult =
  | { valid: true; profile: BiliAccountProfile }
  | { valid: false; code: number; message: string }
  | { valid: null; message: string }

export async function verifyBiliCookieAccount(rawCookie: string): Promise<AccountCheckResult> {
  const cookie = normalizeBiliCookie(rawCookie)
  if (!cookie) {
    return { valid: false, code: -101, message: 'Cookie 为空' }
  }
  try {
    const res = await biliFetchRaw('https://api.bilibili.com/x/space/myinfo', {
      cookie,
      timeoutMs: 8000,
    })
    const payload = res.json as {
      code?: number
      message?: string
      data?: { mid?: number; name?: string; face?: string }
    }
    if (!payload || typeof payload.code !== 'number') {
      return { valid: null, message: `HTTP ${res.status}` }
    }
    if (payload.code === 0 && payload.data?.mid) {
      return {
        valid: true,
        profile: {
          mid: payload.data.mid,
          name: payload.data.name || `UID ${payload.data.mid}`,
          face: payload.data.face || '',
        },
      }
    }
    if (payload.code === -101 || payload.code === -111) {
      return {
        valid: false,
        code: payload.code,
        message: payload.message || '账号 Cookie 已失效',
      }
    }
    // -412 风控或其他临时错误不判定为永久失效
    return { valid: null, message: payload.message || `临时异常 (${payload.code})` }
  } catch (err) {
    return {
      valid: null,
      message: err instanceof Error ? err.message : '网络异常',
    }
  }
}

const BILI_REFRESH_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDLgd2OAkcGVtoE3ThUREbio0Eg
Uc/prcajMKXvkCKFCWhJYJcLkcM2DKKcSeFpD/j6Boy538YXnR6VhcuUJOhH2x71
nzPjfdTcqMz7djHum0qSZA0AyCBDABUqCrfNgCiJ00Ra7GmRj+YCK1NJEuewlb40
JNrRuoEUXpabUzGB8QIDAQAB
-----END PUBLIC KEY-----`

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s+/g, '')
  const binary = atob(b64)
  const buf = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return buf
}

async function computeCorrespondPath(timestamp: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'spki',
    pemToArrayBuffer(BILI_REFRESH_PUBLIC_KEY_PEM),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  )
  const encoded = new TextEncoder().encode(`refresh_${timestamp}`)
  const encrypted = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, key, encoded)
  return Array.from(new Uint8Array(encrypted))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

const loginCookieNames = ['DedeUserID', 'DedeUserID__ckMd5', 'SESSDATA', 'bili_jct', 'sid']
const loginCookiePattern =
  /(?:^|,\s*)(DedeUserID|DedeUserID__ckMd5|SESSDATA|bili_jct|sid)=([^;,]+)/g

function readRefreshedCookie(responseCookies: string[], redirectUrl?: string) {
  const cookies = new Map<string, string>()
  if (redirectUrl) {
    const params = new URL(redirectUrl).searchParams
    for (const name of loginCookieNames) {
      const value = params.get(name)
      if (value) cookies.set(name, value)
    }
  }
  for (const header of responseCookies) {
    for (const [, name, value] of header.matchAll(loginCookiePattern)) {
      if (name && value) cookies.set(name, value.trim())
    }
  }
  if (!cookies.get('SESSDATA') || !cookies.get('bili_jct')) {
    throw new Error('刷新接口未返回完整的新 Cookie')
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ')
}

export async function refreshBiliCookieToken(
  rawCookie: string,
  refreshToken: string,
  force: boolean,
) {
  const cookie = normalizeBiliCookie(rawCookie)
  const csrf = extractCookieValue(cookie, 'bili_jct')
  if (!csrf) throw new Error('Cookie 缺少 bili_jct，请重新登录 B 站账号')

  const status = await biliFetchRaw(
    'https://passport.bilibili.com/x/passport-login/web/cookie/info',
    {
      cookie,
      query: { csrf },
      timeoutMs: 8000,
    },
  )
  const info = readBiliResponseData<{ refresh: boolean; timestamp: number }>(status)
  if (!Number.isFinite(info?.timestamp)) throw new Error('未获取到有效的续期状态')
  if (!force && !info.refresh) return null

  const correspondPath = await computeCorrespondPath(info.timestamp)
  const correspondence = await biliFetchRaw(
    `https://www.bilibili.com/correspond/1/${correspondPath}`,
    { cookie, timeoutMs: 8000 },
  )
  const refreshCsrf = correspondence.text.match(/<div id="1-name">([^<]+)<\/div>/)?.[1]?.trim()
  if (!correspondence.ok || !refreshCsrf) throw new Error('未能取得续期校验凭据')

  const response = await biliFetchRaw(
    'https://passport.bilibili.com/x/passport-login/web/cookie/refresh',
    {
      method: 'POST',
      cookie,
      timeoutMs: 8000,
      captureSetCookie: true,
      bodyForm: {
        csrf,
        refresh_csrf: refreshCsrf,
        source: 'main_web',
        refresh_token: refreshToken,
      },
    },
  )
  const data = readBiliResponseData<{ url?: string; refresh_token?: string }>(response)
  if (!data?.refresh_token) throw new Error('刷新接口未下发新的续期令牌')
  const nextCookie = readRefreshedCookie(response.setCookies, data.url)
  return {
    cookie: normalizeBiliCookie(`${cookie}; ${nextCookie}`),
    refreshToken: data.refresh_token,
  }
}

export async function confirmBiliCookieRefresh(cookie: string, previousRefreshToken: string) {
  const response = await biliFetchRaw(
    'https://passport.bilibili.com/x/passport-login/web/confirm/refresh',
    {
      method: 'POST',
      cookie,
      timeoutMs: 8000,
      bodyForm: {
        csrf: extractCookieValue(cookie, 'bili_jct'),
        refresh_token: previousRefreshToken,
      },
    },
  )
  readBiliResponseData(response)
}
