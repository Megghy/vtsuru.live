export const BUGSINK_IGNORE_ERRORS: Array<string | RegExp> = [
  /未登录|请先登录|登录已过期/,
  /邮箱未验证|未绑定/,
  /功能未开启|功能已关闭/,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /Unable to preload CSS/i,
  /QueryRequestError/i,
  /Failed to fetch/i,
  /Load failed/i,
  /NetworkError/i,
  /网络请求失败/,
  /AbortError/i,
  /ResizeObserver loop/i,
  /takeRecords/i,
  /analytics\.suki\.club/i,
  /Turnstile/i,
  /SignalR|WebSocket closed|WebSocket failed to connect|Handshake was canceled|OperationCanceledException|Server timeout elapsed/i,
  /backing store for indexedDB/i,
]

export function shouldIgnoreErrorMessage(message: string): boolean {
  return BUGSINK_IGNORE_ERRORS.some((rule) =>
    typeof rule === 'string' ? message.includes(rule) : rule.test(message),
  )
}

export function isLocalhostRuntime(): boolean {
  if (typeof window === 'undefined') return true
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '::1'
}

export function canInitHyperDX(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  if (import.meta.env?.DEV || isLocalhostRuntime()) return false
  if (/Quark|UCBrowser/i.test(navigator.userAgent)) return false
  if (typeof MutationObserver === 'undefined' || !MutationObserver.prototype.takeRecords) {
    return false
  }
  return true
}
