import * as Sentry from '@sentry/vue'
import type { App } from 'vue'

export const BUGSINK_DSN = 'https://cc64380340634181a0dc73f6c453b60d@bugsink.suki.club/1'

export const SENTRY_IGNORE_ERRORS: Array<string | RegExp> = [
  /^尚未完成邮箱验证$/,
  /^未登录$/,
  /takeRecords/,
  /register_listener not found/,
  /ResizeObserver loop/,
  /Cannot read properties of undefined \(reading 'startTime'\)/,
  /Failed to fetch dynamically imported module/,
  /error loading dynamically imported module/,
  /Unable to preload CSS/,
  /Importing a module script failed/,
  /is not a valid JavaScript MIME type/,
  /weixinPostMessageHandlers/,
  /Failed to load Turnstile/,
  /Nothing to reset found for provided container/,
  /failed to receive message from webview/,
  /QueryRequestError/,
  /网络请求失败/,
  /Failed to fetch/,
  /set_focus not allowed by ACL/,
  /set_content_protected not allowed by ACL/,
  /fetch_cancel_body not allowed by ACL/,
  /Cannot send data if the connection is not in the 'Connected' State/,
  /Cannot read properties of null \(reading 'contains'\)/,
  /Module "fs" has been externalized for browser compatibility/,
  /analytics\.suki\.club/,
  /Event `CustomEvent` \(type=error\)/,
  /^用户关闭了此功能$/,
  /^Load failed$/,
  /^Type error$/,
  /Fetch is aborted/,
  /Internal error opening backing store for indexedDB/,
  /Invalid type for parameter "container"/,
  /The resource id .* is invalid/,
  /The operation is insecure/,
  /Couldn't resolve component "default"/,
  /Server timeout elapsed without receiving a message from the server/,
  /WebSocket failed to connect/i,
  /Handshake was canceled/i,
  /OperationCanceledException.*ClientTimeoutInterval/i,
  /Failed to complete negotiation with the server/i,
]

export function shouldIgnoreSentryMessage(message: string) {
  return SENTRY_IGNORE_ERRORS.some((pattern) =>
    typeof pattern === 'string' ? message.includes(pattern) : pattern.test(message),
  )
}

const FINGERPRINT_CACHE_KEY = 'vtsuru:device:fingerprint'

function readCachedFingerprint(): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(FINGERPRINT_CACHE_KEY) || ''
  } catch {
    return ''
  }
}

function writeCachedFingerprint(value: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(FINGERPRINT_CACHE_KEY, value)
  } catch {
    // 隐私模式或禁用本地存储时跳过缓存
  }
}

let cachedFingerprint = readCachedFingerprint()
let fpPromise: Promise<import('@fingerprintjs/fingerprintjs').Agent> | null = null

function getFpAgent() {
  if (!fpPromise && typeof window !== 'undefined') {
    fpPromise = import('@fingerprintjs/fingerprintjs').then(({ load }) => load({ monitoring: false }))
  }
  return fpPromise
}

export async function getDeviceFingerprint(): Promise<string> {
  if (cachedFingerprint) return cachedFingerprint
  try {
    const agent = await getFpAgent()
    if (agent) {
      const result = await agent.get()
      if (result.visitorId) {
        cachedFingerprint = result.visitorId
        writeCachedFingerprint(cachedFingerprint)
        return cachedFingerprint
      }
    }
  } catch (e) {
    console.warn('[sentry] 获取设备指纹失败:', e)
  }
  return 'anonymous'
}

let currentAccount: { id?: number | string; name?: string } | null = null

export function initSentry(app?: App) {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/obs')) {
    return
  }

  Sentry.init({
    app,
    dsn: BUGSINK_DSN,
    environment: import.meta.env.MODE || 'production',
    ignoreErrors: SENTRY_IGNORE_ERRORS,
    denyUrls: [/hyperdx-vendor/],
    initialScope: {
      tags: {
        app: 'vtsuru.live',
      },
      user: {
        id: cachedFingerprint || 'anonymous',
      },
    },
  })

  void getDeviceFingerprint().then((fp) => {
    Sentry.setTag('device_fingerprint', fp)
    if (!currentAccount?.id) {
      Sentry.setUser({ id: fp })
    }
  })
}

export function setSentryUser(user: { id?: number | string; name?: string } | null) {
  currentAccount = user
  if (user?.id) {
    Sentry.setUser({
      id: String(user.id),
      username: user.name,
    })
  } else {
    Sentry.setUser({
      id: cachedFingerprint || 'anonymous',
    })
  }
}
