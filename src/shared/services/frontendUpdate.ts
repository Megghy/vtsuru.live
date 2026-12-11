import { readonly, ref } from 'vue'

export interface PendingFrontendUpdate {
  version: string
  detectedAt: number
}

export type RemoteEntryAssetCheckResult =
  | { status: 'changed'; remoteSrc: string }
  | { status: 'unchanged'; remoteSrc: string }
  | { status: 'unavailable' }
  | { status: 'skipped' }

export const FRONTEND_RELOAD_COOLDOWN_KEY = 'vtsuru:frontend-reload-at'
export const FRONTEND_RELOAD_TARGET_KEY = 'vtsuru:frontend-reload-target'
export const FRONTEND_RELOAD_COOLDOWN_MS = 2 * 60 * 1000
export const FRONTEND_ASSET_CHECK_TIMEOUT_MS = 10_000
export const FRONTEND_OVERLAY_RELOAD_EVENT = 'vtsuru:frontend-reload-overlays'

const pendingFrontendUpdateState = ref<PendingFrontendUpdate | null>(null)

export const pendingFrontendUpdate = readonly(pendingFrontendUpdateState)

export function markFrontendUpdatePending(version: string, now = Date.now()) {
  const normalized = version.trim()
  if (!normalized) return
  if (pendingFrontendUpdateState.value?.version === normalized) return
  pendingFrontendUpdateState.value = {
    version: normalized,
    detectedAt: pendingFrontendUpdateState.value?.detectedAt ?? now,
  }
}

export function clearFrontendUpdatePending() {
  pendingFrontendUpdateState.value = null
}

export function canPerformFrontendReload(
  now = Date.now(),
  lastRaw?: string | null,
  targetSrc?: string | null,
  lastTargetRaw?: string | null,
): boolean {
  if (targetSrc && lastTargetRaw && targetSrc === lastTargetRaw) {
    return false
  }
  const last = Number(lastRaw || 0)
  if (!Number.isFinite(last) || last <= 0) return true
  return now - last >= FRONTEND_RELOAD_COOLDOWN_MS
}

export function recordFrontendReload(
  storage: Pick<Storage, 'setItem'> | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null,
  now = Date.now(),
  targetSrc?: string | null,
) {
  if (!storage) return
  storage.setItem(FRONTEND_RELOAD_COOLDOWN_KEY, String(now))
  if (targetSrc) {
    storage.setItem(FRONTEND_RELOAD_TARGET_KEY, targetSrc)
  }
}

function normalizeScriptPathname(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.suki.club'
    const url = new URL(trimmed, base)
    return `${url.pathname}${url.search}`
  } catch {
    return trimmed
  }
}

export function extractEntryScriptSrc(html: string): string | null {
  const scriptTagRe = /<script\b([^>]*)>/gi
  for (const match of html.matchAll(scriptTagRe)) {
    const attrs = match[1] ?? ''
    if (!/\btype\s*=\s*(?:["']module["']|module\b)/i.test(attrs)) continue
    const srcMatch = /\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(attrs)
    const rawSrc = srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? ''
    const normalized = normalizeScriptPathname(rawSrc)
    if (normalized) return normalized
  }
  return null
}

export function getCurrentEntryScriptSrc(
  doc: Pick<Document, 'querySelectorAll'> | null = typeof document !== 'undefined' ? document : null,
): string | null {
  if (!doc) return null
  const scripts = doc.querySelectorAll('script[type="module"][src]')
  for (const el of scripts) {
    const src = el.getAttribute('src')
    if (!src) continue
    const normalized = normalizeScriptPathname(src)
    if (normalized) return normalized
  }
  return null
}

/**
 * 对比当前页面已加载的入口脚本与服务端最新 HTML 入口脚本是否一致，带请求超时中止保护。
 */
export async function checkRemoteEntryScript(
  currentSrc: string | null,
  fetchFn: typeof fetch = fetch,
  pageUrl = '/client/',
  timeoutMs = FRONTEND_ASSET_CHECK_TIMEOUT_MS,
): Promise<RemoteEntryAssetCheckResult> {
  if (!currentSrc) return { status: 'skipped' }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  let timer: ReturnType<typeof setTimeout> | undefined
  if (controller && timeoutMs > 0) {
    timer = setTimeout(() => controller.abort(), timeoutMs)
  }

  try {
    const resp = await fetchFn(pageUrl, {
      method: 'GET',
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
      ...(controller ? { signal: controller.signal } : {}),
    })
    if (!resp.ok) return { status: 'unavailable' }
    const html = await resp.text()
    const remoteSrc = extractEntryScriptSrc(html)
    if (!remoteSrc) return { status: 'unavailable' }
    if (remoteSrc === currentSrc) return { status: 'unchanged', remoteSrc }
    return { status: 'changed', remoteSrc }
  } catch {
    return { status: 'unavailable' }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
