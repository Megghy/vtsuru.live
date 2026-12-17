export const CHUNK_RELOAD_KEY = 'vtsuru:chunk-reload-at'
export const CHUNK_RELOAD_COOLDOWN_MS = 10_000

const STALE_CHUNK_RE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|is not a valid JavaScript MIME type|Unable to preload CSS/

const OPTIONAL_TELEMETRY_CHUNK_RE = /telemetry-vendor|sentry|hyperdx/i

export function shouldReloadForStaleChunk(now = Date.now(), lastRaw?: string | null) {
  const last = Number(lastRaw || 0)
  if (!Number.isFinite(last) || last <= 0) return true
  return now - last >= CHUNK_RELOAD_COOLDOWN_MS
}

export function isStaleChunkMessage(message: string) {
  return STALE_CHUNK_RE.test(message)
}

export function isOptionalTelemetryChunkMessage(message: string) {
  return OPTIONAL_TELEMETRY_CHUNK_RE.test(message)
}

export type StaleChunkReloadGuard = () => boolean

let staleChunkReloadGuard: StaleChunkReloadGuard | null = null

export function setStaleChunkReloadGuard(guard: StaleChunkReloadGuard | null) {
  staleChunkReloadGuard = guard
}

function getDefaultSessionStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    return null
  }
}

function safeStorageGet(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  key: string,
): { ok: true; value: string | null } | { ok: false; value: null } {
  if (!storage) return { ok: false, value: null }
  try {
    return { ok: true, value: storage.getItem(key) }
  } catch {
    return { ok: false, value: null }
  }
}

function safeStorageSet(storage: Pick<Storage, 'getItem' | 'setItem'> | null, key: string, value: string): boolean {
  if (!storage) return false
  try {
    storage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export function reloadOnStaleChunk(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getDefaultSessionStorage(),
  reload: () => void = () => location.reload(),
  now = Date.now(),
) {
  if (staleChunkReloadGuard && !staleChunkReloadGuard()) return false
  // 无法读写冷却标记时停止自动刷新，避免持续被拦截或存储禁用的环境陷入无限刷新循环
  const last = safeStorageGet(storage, CHUNK_RELOAD_KEY)
  if (!last.ok) return false
  if (!shouldReloadForStaleChunk(now, last.value)) return false
  if (!safeStorageSet(storage, CHUNK_RELOAD_KEY, String(now))) return false
  reload()
  return true
}

export function onVitePreloadError(
  event: { payload?: unknown; preventDefault?: () => void },
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getDefaultSessionStorage(),
  reload: () => void = () => location.reload(),
  now = Date.now(),
) {
  const message = event.payload instanceof Error ? event.payload.message : String(event.payload ?? '')
  if (!isStaleChunkMessage(message) || isOptionalTelemetryChunkMessage(message)) return false
  // preventDefault 会让 Vite 把这次 import 当成成功并 resolve 成 undefined，调用方解构结果会抛
  // "undefined has no properties"。刷新交给 reload，失败的 import 继续 reject。
  return reloadOnStaleChunk(storage, reload, now)
}

let installed = false

export function installStaleChunkReload() {
  if (typeof window === 'undefined' || installed) return
  installed = true

  window.addEventListener('vite:preloadError', (event) => {
    onVitePreloadError(event as Event & { payload?: unknown })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    const message = String(reason?.message ?? reason ?? '')
    if (!isStaleChunkMessage(message) || isOptionalTelemetryChunkMessage(message)) return
    reloadOnStaleChunk()
  })
}
