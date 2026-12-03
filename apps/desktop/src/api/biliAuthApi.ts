import {
  biliFetchRaw,
  biliGetJson,
  biliPostFormJson,
  extractCookieValue,
  normalizeBiliCookie,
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

export async function refreshBiliCookieToken(
  rawCookie: string,
  refreshToken: string,
  force = false,
): Promise<{ refreshed: boolean; cookie?: string; refreshToken?: string; message?: string }> {
  const cookie = normalizeBiliCookie(rawCookie)
  const csrf = extractCookieValue(cookie, 'bili_jct')
  if (!cookie || !csrf || !refreshToken) {
    return { refreshed: false, message: '缺少 refreshToken 或 bili_jct，无法自动续期' }
  }

  const infoRes = await biliGetJson<{ refresh?: boolean; timestamp?: number }>(
    'https://passport.bilibili.com/x/passport-login/web/cookie/info',
    cookie,
    { csrf },
  )
  if (!force && !infoRes?.refresh) {
    return { refreshed: false, message: '当前 Cookie 尚未到续期窗口' }
  }

  const ts = infoRes?.timestamp || Date.now()
  const correspondPath = await computeCorrespondPath(ts)
  const correspondRes = await biliFetchRaw(
    `https://www.bilibili.com/correspond/1/${correspondPath}`,
    { cookie },
  )
  const match = correspondRes.text.match(/<div id="1-name">([^<]+)<\/div>/)
  const refreshCsrf = match?.[1]?.trim()
  if (!refreshCsrf) {
    throw new Error('未能解析 refresh_csrf')
  }

  const refreshRes = await biliPostFormJson<{
    url?: string
    refresh_token?: string
  }>('https://passport.bilibili.com/x/passport-login/web/cookie/refresh', cookie, {
    csrf,
    refresh_csrf: refreshCsrf,
    source: 'main_web',
    refresh_token: refreshToken,
  })

  let nextCookie = cookie
  if (refreshRes?.url) {
    const parsedUrl = new URL(refreshRes.url)
    const parts: string[] = []
    for (const k of ['DedeUserID', 'DedeUserID__ckMd5', 'SESSDATA', 'bili_jct', 'sid']) {
      const val = parsedUrl.searchParams.get(k)
      if (val) parts.push(`${k}=${val}`)
    }
    if (parts.length > 0) {
      nextCookie = normalizeBiliCookie(`${cookie}; ${parts.join('; ')}`)
    }
  }

  const nextCsrf = extractCookieValue(nextCookie, 'bili_jct') || csrf
  await biliPostFormJson(
    'https://passport.bilibili.com/x/passport-login/web/confirm/refresh',
    nextCookie,
    {
      csrf: nextCsrf,
      refresh_token: refreshToken,
    },
  ).catch(() => {})

  return {
    refreshed: true,
    cookie: nextCookie,
    refreshToken: refreshRes?.refresh_token ?? refreshToken,
    message: 'Cookie 续期成功',
  }
}
