import { invoke } from '@tauri-apps/api/core'

import { isTauri } from '@/shared/config/api'
import { clientCapabilities, clientVersion, initClientVersion } from '@/shared/config/clientVersion'
import type {
  RpcCapabilitiesResult,
  RpcFsResolveQuery,
  RpcHttpRequest,
  RpcHttpResponse,
  RpcLocalFileEntry,
  RpcStreamProxyRequest,
  RpcStreamProxyResult,
} from '@/shared/rpc/contract'
import { usePersistedStorage, whenPersistedReady } from '@/shared/storage/persist'
import { base64ToBytes, isPrivateOrLocalHostname } from '@/shared/utils/network'

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const PROXY_TTL_MS = 6 * 3600 * 1000
const LEGACY_MUSIC_DIRS_KEY = 'client.music.localDirs'
const SCOPED_DIRS_KEY = 'client.host.authorizedDirs'

export interface InternalActionContext {
  origin: string
  writeAllowed: boolean
}

export interface InternalActionDefinition<TPayload = unknown, TResult = unknown> {
  readOnly?: boolean
  handler: (payload: TPayload, ctx: InternalActionContext) => Promise<TResult> | TResult
}

const internalActions = new Map<string, InternalActionDefinition<any, any>>()
let builtinsRegistered = false
let nativeHttpSupported: boolean | null = null
let nativeProxySupported: boolean | null = null
let nativeScopedFsSupported: boolean | null = null

const ALLOWED_TAURI_COMMANDS = new Set([
  'get_client_version',
  'get_client_capabilities',
  'get_managed_tools_status',
  'probe_local_port',
  'read_obs_websocket_config',
  'read_vts_api_config',
  'list_local_audio_files',
  'get_local_music_dirs',
  'host_get_authorized_dirs',
  'host_scan_authorized_dirs',
  'host_resolve_authorized_file_url',
  'netease_get_status',
  'netease_search',
  'netease_playlist',
  'netease_user_playlists',
  'netease_resolve_audio',
  'netease_lyric',
])

const REDACTED_TAURI_RESULT_COMMANDS = new Set(['get_managed_tools_status', 'read_obs_websocket_config'])
const REDACTED_SECRET_KEYS = new Set(['serverPassword', 'server_password'])

export function stripSensitiveSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSensitiveSecrets)
  if (!value || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (REDACTED_SECRET_KEYS.has(k)) continue
    out[k] = stripSensitiveSecrets(v)
  }
  return out
}

const persistedMusicDirs = usePersistedStorage<string[]>(LEGACY_MUSIC_DIRS_KEY, [])
const persistedScopedDirs = usePersistedStorage<Record<string, string[]>>(SCOPED_DIRS_KEY, {})

function isCommandMissingError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase()
  return msg.includes('not found') || msg.includes('unknown command') || msg.includes('not allowed')
}

function normalizeScope(scope?: string): string {
  const s = (scope ?? 'music').trim() || 'music'
  if (!/^[a-z0-9_-]{1,32}$/i.test(s)) {
    throw new Error(`非法目录作用域: ${s}`)
  }
  return s
}

export function isBilibiliDomain(hostname: string): boolean {
  const h = hostname.trim().toLowerCase()
  return h === 'bilibili.com' || h.endsWith('.bilibili.com')
}

export function assertSafeFallbackHttpsUrl(rawUrl: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    throw new Error('无效 URL')
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('当前客户端版本仅支持 HTTPS 外链请求，请升级客户端以支持更多宿主网络能力')
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error(`禁止访问内网或回环地址: ${parsed.hostname}`)
  }
  return parsed
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function sanitizeResponseHeaders(raw: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (k.toLowerCase() === 'set-cookie') continue
    result[k] = v
  }
  return result
}

async function buildRequestUrl(
  baseUrl: string,
  query?: Record<string, string | number | boolean | null | undefined>,
  useWbi?: boolean,
): Promise<string> {
  const cleanParams: Record<string, string | number> = {}
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) {
        cleanParams[k] = typeof v === 'boolean' ? (v ? '1' : '0') : v
      }
    }
  }
  if (useWbi) {
    const { useBiliFunction } = await import('@/apps/client/store/useBiliFunction')
    const signed = await useBiliFunction().encWbi(cleanParams)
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

async function supportsHostFeature(feature: string): Promise<boolean> {
  if (!isTauri()) return false
  if (!clientCapabilities.value) {
    await initClientVersion().catch(() => {})
  }
  const cap = clientCapabilities.value
  return Boolean(cap && cap.apiLevel >= 3 && cap.features.includes(feature))
}

export async function executeHostCapabilities(): Promise<RpcCapabilitiesResult> {
  ensureBuiltinActionsRegistered()
  if (isTauri() && !clientCapabilities.value) {
    await initClientVersion().catch(() => {})
  }
  const cap = clientCapabilities.value
  return {
    version: cap?.version ?? clientVersion.value ?? 'unknown',
    apiLevel: cap?.apiLevel ?? (isTauri() ? 2 : 0),
    os: cap?.os ?? 'unknown',
    arch: cap?.arch ?? 'unknown',
    features: cap?.features ?? [],
    internalActions: listClientInternalActions(),
  }
}

export async function executeHostHttpRequest(req: RpcHttpRequest): Promise<RpcHttpResponse> {
  if (!isTauri()) {
    throw new Error('httpRequest 仅可在桌面端宿主执行')
  }
  const rawUrl = req.url?.trim()
  if (!rawUrl) {
    throw new Error('请求 URL 不能为空')
  }

  let parsedInitial: URL
  try {
    parsedInitial = new URL(rawUrl)
  } catch {
    throw new Error(`无效 URL: ${rawUrl}`)
  }

  const headers: Record<string, string> = {}
  if (req.headers) {
    for (const [k, v] of Object.entries(req.headers)) {
      if (k.trim()) headers[k] = v
    }
  }

  const query = req.query ? { ...req.query } : {}
  let bodyText = req.bodyText
  const bodyBase64 = req.bodyBase64

  if (req.authProfile === 'bili-main') {
    if (parsedInitial.protocol !== 'https:' || !isBilibiliDomain(parsedInitial.hostname)) {
      throw new Error('authProfile="bili-main" 仅允许访问 https://*.bilibili.com 域名')
    }
    const { getMainBiliAuth } = await import('@/apps/client/api/bili-auth-http')
    const auth = await getMainBiliAuth()

    // Strip any caller-supplied Cookie header so main account credential cannot be overridden or leaked
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === 'cookie') delete headers[key]
    }
    headers.Cookie = auth.cookie
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'user-agent')) {
      headers['User-Agent'] = DEFAULT_UA
    }
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'referer')) {
      headers.Referer = 'https://live.bilibili.com/'
    }
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'origin')) {
      headers.Origin = 'https://live.bilibili.com'
    }

    if (req.bodyForm) {
      const formParams = new URLSearchParams()
      for (const [k, v] of Object.entries(req.bodyForm)) {
        if (v !== undefined && v !== null) formParams.set(k, String(v))
      }
      if (req.includeCsrf !== false) {
        if (!formParams.has('csrf')) formParams.set('csrf', auth.csrf)
        if (!formParams.has('csrf_token')) formParams.set('csrf_token', auth.csrf)
      }
      if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded'
      }
      bodyText = formParams.toString()
    } else if (req.bodyJson !== undefined) {
      if (req.includeCsrf !== false && query.csrf === undefined) {
        query.csrf = auth.csrf
      }
      if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json'
      }
      bodyText = JSON.stringify(req.bodyJson)
    }
  } else if (req.bodyForm) {
    const formParams = new URLSearchParams()
    for (const [k, v] of Object.entries(req.bodyForm)) {
      if (v !== undefined && v !== null) formParams.set(k, String(v))
    }
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded'
    }
    bodyText = formParams.toString()
  } else if (req.bodyJson !== undefined) {
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = 'application/json'
    }
    bodyText = JSON.stringify(req.bodyJson)
  }

  const finalRequestUrl = await buildRequestUrl(rawUrl, query, req.useWbi)
  const method = (req.method ?? 'GET').trim().toUpperCase() || 'GET'
  const wantJson = req.responseType === 'json'
  const wireResponseType = req.responseType === 'base64' ? 'base64' : 'text'

  const canTryRust = nativeHttpSupported !== false && (await supportsHostFeature('universal_http'))
  if (canTryRust) {
    try {
      const rustResp = await invoke<{
        status: number
        ok: boolean
        finalUrl: string
        headers: Record<string, string>
        bodyText?: string | null
        bodyBase64?: string | null
      }>('host_http_request', {
        req: {
          url: finalRequestUrl,
          method,
          headers,
          bodyText: bodyText ?? null,
          bodyBase64: bodyBase64 ?? null,
          timeoutMs: req.timeoutMs ?? null,
          responseType: wireResponseType,
        },
      })
      nativeHttpSupported = true
      const outHeaders = sanitizeResponseHeaders(rustResp.headers ?? {})
      const text = rustResp.bodyText ?? undefined
      let json: unknown
      if (wantJson && text) {
        try {
          json = JSON.parse(text)
        } catch {
          json = undefined
        }
      }
      return {
        status: rustResp.status,
        ok: rustResp.ok,
        finalUrl: rustResp.finalUrl,
        headers: outHeaders,
        bodyText: text,
        bodyBase64: rustResp.bodyBase64 ?? undefined,
        json,
      }
    } catch (err) {
      if (!isCommandMissingError(err)) throw err
      nativeHttpSupported = false
    }
  }

  // Fallback for pre-v3 Tauri shells (0.1.14 / 0.1.15): @tauri-apps/plugin-http (HTTPS only)
  assertSafeFallbackHttpsUrl(finalRequestUrl)
  const { fetch: tauriFetch } = await import('@tauri-apps/plugin-http')
  const controller = new AbortController()
  const timeoutMs = Math.max(500, Math.min(60_000, req.timeoutMs ?? 15_000))
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await tauriFetch(finalRequestUrl, {
      method,
      headers,
      body:
        method === 'GET' || method === 'HEAD'
          ? undefined
          : bodyBase64
            ? (base64ToBytes(bodyBase64) as unknown as BodyInit)
            : bodyText,
      signal: controller.signal,
    })
    const outHeaders: Record<string, string> = {}
    resp.headers.forEach((v, k) => {
      if (k.toLowerCase() !== 'set-cookie') outHeaders[k] = v
    })
    if (req.responseType === 'base64') {
      const buf = new Uint8Array(await resp.arrayBuffer())
      return {
        status: resp.status,
        ok: resp.ok,
        finalUrl: resp.url || finalRequestUrl,
        headers: outHeaders,
        bodyBase64: bytesToBase64(buf),
      }
    }
    const text = await resp.text()
    let json: unknown
    if (wantJson && text) {
      try {
        json = JSON.parse(text)
      } catch {
        json = undefined
      }
    }
    return {
      status: resp.status,
      ok: resp.ok,
      finalUrl: resp.url || finalRequestUrl,
      headers: outHeaders,
      bodyText: text,
      json,
    }
  } finally {
    clearTimeout(timer)
  }
}

export function parseBiliSourceRef(sourceId: string): { bvid: string; cid?: number } | null {
  const m = sourceId.trim().match(/(BV[0-9A-Za-z]{10})(?::(\d+))?/i)
  if (!m) return null
  return {
    bvid: m[1],
    cid: m[2] ? Number(m[2]) : undefined,
  }
}

export async function resolveBiliDashUrlAndHeaders(params: {
  bvid?: string
  aid?: number
  cid?: number
  qn?: number
}): Promise<{ url: string; headers: Record<string, string> } | null> {
  const bvid = params.bvid?.trim()
  if (!bvid && !params.aid) return null

  const videoPath = bvid ? bvid : `av${params.aid}`
  const referer = `https://www.bilibili.com/video/${videoPath}`

  let cid = params.cid
  if (!cid && bvid) {
    const pageResp = await executeHostHttpRequest({
      url: 'https://api.bilibili.com/x/player/pagelist',
      query: { bvid },
      headers: { Referer: referer, 'User-Agent': DEFAULT_UA },
      responseType: 'json',
    })
    const pageJson = pageResp.json as { code?: number; data?: Array<{ cid?: number }> } | undefined
    cid = pageJson?.code === 0 ? pageJson.data?.[0]?.cid : undefined
  }
  if (!cid) return null

  const playUrlQuery: Record<string, string | number> = {
    cid,
    fnval: 16,
    fourk: 0,
  }
  if (bvid) playUrlQuery.bvid = bvid
  if (params.aid) playUrlQuery.avid = params.aid
  if (params.qn) playUrlQuery.qn = params.qn

  const playResp = await executeHostHttpRequest({
    url: 'https://api.bilibili.com/x/player/wbi/playurl',
    query: playUrlQuery,
    authProfile: 'bili-main',
    useWbi: true,
    headers: {
      Referer: referer,
      Origin: 'https://www.bilibili.com',
      'User-Agent': DEFAULT_UA,
    },
    responseType: 'json',
  })

  const payload = playResp.json as {
    code?: number
    data?: {
      dash?: { audio?: Array<{ bandwidth?: number; baseUrl?: string; base_url?: string }> }
      durl?: Array<{ url?: string }>
    }
  }
  if (payload?.code !== 0) return null

  const audioList = payload.data?.dash?.audio ?? []
  const best = audioList.toSorted((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0))[0]
  const rawUrl = best?.baseUrl || best?.base_url || payload.data?.durl?.[0]?.url
  if (!rawUrl) return null

  return {
    url: rawUrl,
    headers: {
      Referer: referer,
      'User-Agent': DEFAULT_UA,
    },
  }
}

export async function executeHostStreamProxy(req: RpcStreamProxyRequest): Promise<RpcStreamProxyResult> {
  if (!isTauri()) {
    throw new Error('createStreamProxy 仅可在桌面端宿主执行')
  }

  let targetUrl = req.url?.trim()
  let targetHeaders = req.headers

  if (!targetUrl && req.biliDash) {
    const resolved = await resolveBiliDashUrlAndHeaders(req.biliDash)
    if (!resolved) {
      throw new Error('无法解析 B站 DASH 音轨地址')
    }
    targetUrl = resolved.url
    targetHeaders = { ...resolved.headers, ...req.headers }
  }

  if (!targetUrl) {
    throw new Error('缺少代理目标 url 或 biliDash 参数')
  }

  const canTryHostProxy = nativeProxySupported !== false && (await supportsHostFeature('stream_proxy'))
  if (canTryHostProxy) {
    try {
      const url = await invoke<string>('host_register_proxy', {
        url: targetUrl,
        headers: targetHeaders ?? null,
        contentTypeHint: req.contentTypeHint ?? null,
      })
      nativeProxySupported = true
      return { url, expiresAt: Date.now() + PROXY_TTL_MS }
    } catch (err) {
      if (!isCommandMissingError(err)) throw err
      nativeProxySupported = false
    }
  }

  const fallbackUrl = await invoke<string>('register_proxy_stream', {
    url: targetUrl,
    headers: targetHeaders ?? null,
  })
  return { url: fallbackUrl, expiresAt: Date.now() + PROXY_TTL_MS }
}

async function readPersistedScopeDirs(scopeKey: string): Promise<string[]> {
  if (scopeKey === 'music') {
    await whenPersistedReady(persistedMusicDirs)
    return persistedMusicDirs.value
  }
  await whenPersistedReady(persistedScopedDirs)
  return persistedScopedDirs.value[scopeKey] ?? []
}

async function writePersistedScopeDirs(scopeKey: string, dirs: string[]): Promise<void> {
  if (scopeKey === 'music') {
    await whenPersistedReady(persistedMusicDirs)
    persistedMusicDirs.value = dirs
    return
  }
  await whenPersistedReady(persistedScopedDirs)
  persistedScopedDirs.value = {
    ...persistedScopedDirs.value,
    [scopeKey]: dirs,
  }
}

async function applyRustAuthorizedDirs(scopeKey: string, dirs: string[]): Promise<string[]> {
  const canTryScoped = nativeScopedFsSupported !== false && (await supportsHostFeature('authorized_fs'))
  if (canTryScoped) {
    try {
      const verified = await invoke<string[]>('host_set_authorized_dirs', {
        scope: scopeKey,
        dirs,
      })
      nativeScopedFsSupported = true
      return verified
    } catch (err) {
      if (!isCommandMissingError(err)) throw err
      nativeScopedFsSupported = false
    }
  }
  if (scopeKey !== 'music') {
    throw new Error(`当前桌面端版本不支持多作用域本地目录 (${scopeKey})，请升级客户端`)
  }
  return invoke<string[]>('set_local_music_dirs', { dirs })
}

export async function executeHostFsGetDirs(scope?: string): Promise<string[]> {
  if (!isTauri()) return []
  const scopeKey = normalizeScope(scope)
  const stored = await readPersistedScopeDirs(scopeKey)
  if (stored.length > 0) {
    return applyRustAuthorizedDirs(scopeKey, stored)
  }
  const canTryScoped = nativeScopedFsSupported !== false && (await supportsHostFeature('authorized_fs'))
  if (canTryScoped) {
    try {
      const dirs = await invoke<string[]>('host_get_authorized_dirs', { scope: scopeKey })
      nativeScopedFsSupported = true
      return dirs
    } catch (err) {
      if (!isCommandMissingError(err)) throw err
      nativeScopedFsSupported = false
    }
  }
  if (scopeKey !== 'music') return []
  return invoke<string[]>('get_local_music_dirs')
}

export async function executeHostFsPickAndAuthorizeDir(scope?: string): Promise<string | null> {
  if (!isTauri()) return null
  const scopeKey = normalizeScope(scope)
  const { open: openDialog } = await import('@tauri-apps/plugin-dialog')
  const selected = await openDialog({
    directory: true,
    multiple: true,
    title: scopeKey === 'music' ? '选择本地音乐 / 伴奏文件夹' : `选择本机授权目录 (${scopeKey})`,
  })
  if (!selected) return null
  const nextList = (Array.isArray(selected) ? selected : [selected]).filter(Boolean)
  if (nextList.length === 0) return null

  const existing = await readPersistedScopeDirs(scopeKey)
  const merged = Array.from(new Set([...existing, ...nextList]))
  const verified = await applyRustAuthorizedDirs(scopeKey, merged)
  await writePersistedScopeDirs(scopeKey, verified)
  await executeHostFsScan(scopeKey)
  return verified.find((dir) => nextList.some((pick) => dir.toLowerCase() === pick.toLowerCase())) ?? nextList[0] ?? null
}

export async function executeHostFsRemoveAuthorizedDir(dir: string, scope?: string): Promise<string[]> {
  if (!isTauri()) return []
  const scopeKey = normalizeScope(scope)
  const existing = await readPersistedScopeDirs(scopeKey)
  const next = existing.filter((d) => d !== dir)
  const verified = await applyRustAuthorizedDirs(scopeKey, next)
  await writePersistedScopeDirs(scopeKey, verified)
  await executeHostFsScan(scopeKey)
  return verified
}

export async function executeHostFsScan(scope?: string, extensions?: string[]): Promise<RpcLocalFileEntry[]> {
  if (!isTauri()) return []
  const scopeKey = normalizeScope(scope)
  const dirs = await readPersistedScopeDirs(scopeKey)

  const canTryScoped = nativeScopedFsSupported !== false && (await supportsHostFeature('authorized_fs'))
  if (canTryScoped) {
    try {
      const entries = await invoke<RpcLocalFileEntry[]>('host_scan_authorized_dirs', {
        scope: scopeKey,
        dirs,
        extensions: extensions ?? null,
        withFingerprint: true,
      })
      nativeScopedFsSupported = true
      return entries
    } catch (err) {
      if (!isCommandMissingError(err)) throw err
      nativeScopedFsSupported = false
    }
  }
  if (scopeKey !== 'music') {
    throw new Error(`当前桌面端版本不支持扫描目录作用域 (${scopeKey})，请升级客户端`)
  }
  return invoke<RpcLocalFileEntry[]>('scan_local_music_dirs', { dirs })
}

export async function executeHostFsResolveUrl(query: RpcFsResolveQuery): Promise<string | null> {
  if (!isTauri()) return null
  const scopeKey = normalizeScope(query.scope)
  await executeHostFsGetDirs(scopeKey)

  const canTryScoped = nativeScopedFsSupported !== false && (await supportsHostFeature('authorized_fs'))
  if (canTryScoped) {
    try {
      const url = await invoke<string | null>('host_resolve_authorized_file_url', {
        scope: scopeKey,
        fileId: query.fileId ?? null,
        relativePath: query.relativePath ?? null,
        fingerprint: query.fingerprint ?? null,
        fileName: query.fileName ?? null,
      })
      nativeScopedFsSupported = true
      return url
    } catch (err) {
      if (!isCommandMissingError(err)) throw err
      nativeScopedFsSupported = false
    }
  }
  if (scopeKey !== 'music') {
    throw new Error(`当前桌面端版本不支持解析作用域文件 (${scopeKey})，请升级客户端`)
  }
  return invoke<string | null>('resolve_local_audio_url', {
    relativePath: query.relativePath ?? null,
    fingerprint: query.fingerprint ?? null,
    fileName: query.fileName ?? null,
  })
}

function unwrapBiliEnvelope<T>(resp: RpcHttpResponse): T {
  if (!resp.ok) {
    if (resp.status === 401) throw new Error('B站登录状态已失效，请重新扫码登录')
    if (resp.status === 403) throw new Error('当前 B站账号无此操作权限')
    if (resp.status === 412 || resp.status === 429) throw new Error('操作过于频繁或触发 B站安全限制，请稍后重试')
    if (resp.status >= 500) throw new Error('B站服务暂时不可用，请稍后重试')
    throw new Error('B站接口请求失败，请检查网络后重试')
  }
  const envelope = resp.json as { code?: number; message?: string; msg?: string; data?: T } | undefined
  if (!envelope || typeof envelope !== 'object') {
    throw new Error('B站接口返回数据异常，请稍后重试')
  }
  if (envelope.code !== 0) {
    if (envelope.code === -101) throw new Error('B站登录状态已失效，请重新扫码登录')
    if (envelope.code === -111) throw new Error('B站登录凭据已过期，请重新扫码登录')
    if (envelope.code === -412 || envelope.code === -352) throw new Error('触发 B站安全限制，请稍后重试或重新登录')
    const rawMsg = (envelope.message || envelope.msg || '').trim()
    throw new Error(rawMsg || 'B站接口返回错误，请稍后重试')
  }
  return envelope.data as T
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim()
}

function parseDurationTextToMs(raw?: string | number | null): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw > 10_000 ? Math.round(raw) : Math.round(raw * 1000)
  }
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return null
  const parts = text.split(':').map((p) => Number(p))
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000
  if (parts.length === 3) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000
  return null
}

function ensureHttpsUrl(raw?: string | null): string | null {
  const s = raw?.trim()
  if (!s) return null
  if (s.startsWith('//')) return `https:${s}`
  if (s.startsWith('http://')) return s.replace('http://', 'https://')
  return s
}

async function searchBilibiliVideosLocal(keyword: string, limit = 10) {
  const kw = keyword.trim()
  if (!kw) return []
  const safeLimit = Math.max(1, Math.min(20, Math.round(limit)))

  const bvidMatch = kw.match(/BV[0-9A-Za-z]{10}/i)
  if (bvidMatch) {
    const bvid = bvidMatch[0]
    const resp = await executeHostHttpRequest({
      url: 'https://api.bilibili.com/x/web-interface/view',
      query: { bvid },
      authProfile: 'bili-main',
      headers: {
        Referer: `https://www.bilibili.com/video/${bvid}`,
        Origin: 'https://www.bilibili.com',
      },
      responseType: 'json',
    })
    const data = unwrapBiliEnvelope<{
      aid?: number
      bvid?: string
      cid?: number
      title?: string
      pic?: string
      duration?: number
      owner?: { name?: string }
    }>(resp)
    if (!data?.title) return []
    const resolvedBvid = data.bvid || bvid
    return [
      {
        id: data.aid ?? 0,
        sourceId: data.cid && data.cid > 0 ? `${resolvedBvid}:${data.cid}` : resolvedBvid,
        name: decodeHtmlEntities(data.title),
        author: data.owner?.name ? [data.owner.name] : [],
        cover: ensureHttpsUrl(data.pic),
        durationMs: data.duration && data.duration > 0 ? data.duration * 1000 : null,
        externalUrl: `https://www.bilibili.com/video/${resolvedBvid}`,
        description: 'B站音频',
      },
    ]
  }

  const resp = await executeHostHttpRequest({
    url: 'https://api.bilibili.com/x/web-interface/wbi/search/type',
    query: {
      search_type: 'video',
      keyword: kw,
      page: 1,
      page_size: safeLimit,
    },
    authProfile: 'bili-main',
    useWbi: true,
    headers: {
      Referer: 'https://search.bilibili.com/',
      Origin: 'https://search.bilibili.com',
    },
    responseType: 'json',
  })
  const data = unwrapBiliEnvelope<{
    result?: Array<{
      aid?: number
      bvid?: string
      title?: string
      author?: string
      pic?: string
      duration?: string
    }>
  }>(resp)
  const items = Array.isArray(data?.result) ? data.result : []
  const list = []
  for (const item of items) {
    const bvid = item.bvid?.trim()
    const rawTitle = item.title?.trim()
    if (!bvid || !rawTitle) continue
    const cleanTitle = decodeHtmlEntities(rawTitle)
    if (!cleanTitle) continue
    list.push({
      id: item.aid ?? 0,
      sourceId: bvid,
      name: cleanTitle,
      author: item.author?.trim() ? [item.author.trim()] : [],
      cover: ensureHttpsUrl(item.pic),
      durationMs: parseDurationTextToMs(item.duration),
      externalUrl: `https://www.bilibili.com/video/${bvid}`,
      description: 'B站音频',
    })
    if (list.length >= safeLimit) break
  }
  return list
}

async function getBilibiliPagesLocal(bvid: string) {
  const parsed = parseBiliSourceRef(bvid)
  const cleanBvid = parsed?.bvid
  if (!cleanBvid) return []
  const resp = await executeHostHttpRequest({
    url: 'https://api.bilibili.com/x/player/pagelist',
    query: { bvid: cleanBvid },
    headers: {
      Referer: `https://www.bilibili.com/video/${cleanBvid}`,
      'User-Agent': DEFAULT_UA,
    },
    responseType: 'json',
  })
  const arr = unwrapBiliEnvelope<Array<{ cid?: number; page?: number; part?: string; duration?: number }>>(resp)
  if (!Array.isArray(arr)) return []
  return arr
    .filter((item) => typeof item.cid === 'number' && item.cid > 0)
    .map((item) => ({
      cid: item.cid as number,
      page: item.page ?? 1,
      part: item.part ?? `P${item.page ?? 1}`,
      durationMs: (item.duration ?? 0) * 1000,
    }))
}

async function assertNeteaseNativeSupport(): Promise<void> {
  if (!isTauri()) {
    throw new Error('本地网易云音乐能力仅在桌面客户端宿主可用')
  }
  const supported = await supportsHostFeature('netease_local_music')
  if (!supported) {
    throw new Error('当前桌面客户端版本暂不支持本地网易云凭据，请升级客户端')
  }
}

export function ensureBuiltinActionsRegistered(): void {
  if (builtinsRegistered) return
  builtinsRegistered = true

  registerClientInternalAction('system.capabilities', {
    readOnly: true,
    handler: () => executeHostCapabilities(),
  })

  registerClientInternalAction<{ port: number; host?: string }>('system.probePort', {
    readOnly: true,
    handler: async (payload) => {
      if (!isTauri()) throw new Error('system.probePort 仅可在桌面端执行')
      const port = Number(payload?.port)
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`无效端口号: ${payload?.port}`)
      }
      const host = payload?.host?.trim()
      if (host && host !== '127.0.0.1' && host !== 'localhost') {
        throw new Error('system.probePort 仅允许探测本机回环地址')
      }
      return invoke('probe_local_port', { port, host: host || '127.0.0.1' })
    },
  })

  registerClientInternalAction<RpcHttpRequest>('http.request', {
    handler: (payload) => executeHostHttpRequest(payload),
  })

  registerClientInternalAction<{
    url: string
    query?: Record<string, string | number | boolean | null | undefined>
    useWbi?: boolean
    referer?: string
    origin?: string
  }>('bili.getJson', {
    handler: async (payload) => {
      const headers: Record<string, string> = {}
      if (payload?.referer) headers.Referer = payload.referer
      if (payload?.origin) headers.Origin = payload.origin
      const resp = await executeHostHttpRequest({
        url: payload.url,
        method: 'GET',
        query: payload.query,
        useWbi: payload.useWbi,
        headers,
        authProfile: 'bili-main',
        responseType: 'json',
      })
      return unwrapBiliEnvelope(resp)
    },
  })

  registerClientInternalAction<{
    url: string
    form?: Record<string, string | number | boolean | null | undefined>
    query?: Record<string, string | number | boolean | null | undefined>
    useWbi?: boolean
    includeCsrf?: boolean
    referer?: string
    origin?: string
  }>('bili.postForm', {
    handler: async (payload) => {
      const headers: Record<string, string> = {}
      if (payload?.referer) headers.Referer = payload.referer
      if (payload?.origin) headers.Origin = payload.origin
      const resp = await executeHostHttpRequest({
        url: payload.url,
        method: 'POST',
        query: payload.query,
        bodyForm: payload.form ?? {},
        useWbi: payload.useWbi,
        includeCsrf: payload.includeCsrf,
        headers,
        authProfile: 'bili-main',
        responseType: 'json',
      })
      return unwrapBiliEnvelope(resp)
    },
  })

  registerClientInternalAction<RpcStreamProxyRequest>('media.createStreamProxy', {
    handler: (payload) => executeHostStreamProxy(payload),
  })

  registerClientInternalAction<{ scope?: string; extensions?: string[] }>('fs.list', {
    readOnly: true,
    handler: (payload) => executeHostFsScan(payload?.scope, payload?.extensions),
  })

  registerClientInternalAction<RpcFsResolveQuery>('fs.resolveUrl', {
    readOnly: true,
    handler: (payload) => executeHostFsResolveUrl(payload ?? {}),
  })

  registerClientInternalAction<{ refresh?: boolean }>('music.netease.status', {
    readOnly: true,
    handler: async (payload) => {
      await assertNeteaseNativeSupport()
      return invoke('netease_get_status', { refresh: payload?.refresh ?? false })
    },
  })

  registerClientInternalAction<{ keyword: string; limit?: number }>('music.netease.search', {
    readOnly: true,
    handler: async (payload) => {
      await assertNeteaseNativeSupport()
      return invoke('netease_search', {
        keyword: payload?.keyword ?? '',
        limit: payload?.limit ?? 10,
      })
    },
  })

  registerClientInternalAction<{ playlistId: number; limit?: number }>('music.netease.playlist', {
    readOnly: true,
    handler: async (payload) => {
      await assertNeteaseNativeSupport()
      return invoke('netease_playlist', {
        playlistId: Number(payload?.playlistId ?? 0),
        limit: payload?.limit ?? 1000,
      })
    },
  })

  registerClientInternalAction('music.netease.userPlaylists', {
    readOnly: true,
    handler: async () => {
      await assertNeteaseNativeSupport()
      return invoke('netease_user_playlists')
    },
  })

  registerClientInternalAction<{ songId: number; level?: string; proxy?: boolean }>('music.netease.resolve', {
    readOnly: true,
    handler: async (payload) => {
      await assertNeteaseNativeSupport()
      const resolved = await invoke<{
        url: string
        br: number
        size: number
        fileType?: string | null
        level?: string | null
        isTrial: boolean
        trialStartMs?: number | null
        trialEndMs?: number | null
        headers?: Record<string, string>
      }>('netease_resolve_audio', {
        songId: Number(payload?.songId ?? 0),
        level: payload?.level ?? 'exhigh',
      })
      let proxyUrl: string | null = null
      if (!resolved.isTrial && payload?.proxy !== false && resolved.url) {
        try {
          const proxied = await executeHostStreamProxy({
            url: resolved.url,
            headers: resolved.headers,
          })
          proxyUrl = proxied.url
        } catch {
          // 代理失败时调用方仍可根据 requireCors 决定是否回退
        }
      }
      return {
        ...resolved,
        proxyUrl,
      }
    },
  })

  registerClientInternalAction<{ songId: number }>('music.netease.lyric', {
    readOnly: true,
    handler: async (payload) => {
      await assertNeteaseNativeSupport()
      return invoke('netease_lyric', { songId: Number(payload?.songId ?? 0) })
    },
  })

  registerClientInternalAction<{ keyword: string; limit?: number }>('music.bili.search', {
    readOnly: true,
    handler: (payload) => searchBilibiliVideosLocal(payload?.keyword ?? '', payload?.limit ?? 10),
  })

  registerClientInternalAction<{ bvid: string }>('music.bili.pages', {
    readOnly: true,
    handler: (payload) => getBilibiliPagesLocal(payload?.bvid ?? ''),
  })

  registerClientInternalAction('music.host.status', {
    readOnly: true,
    handler: async () => {
      const [{ useMusicRequestProvider }, { ACCOUNT }] = await Promise.all([
        import('@/domains/music/useMusicRequest'),
        import('@/api/account'),
      ])
      const store = useMusicRequestProvider()
      const accountId = ACCOUNT.value?.id && ACCOUNT.value.id > 0 ? ACCOUNT.value.id : undefined
      return {
        enabled: Boolean(accountId && store.clientHostEnabled),
        listening: store.isDanmakuListening,
        isPlaying: store.isPlaying,
        currentTitle: store.currentMusic.title || undefined,
        accountId,
      }
    },
  })

  registerClientInternalAction<{ accountId?: number; settings?: Record<string, unknown> }>('music.settings.sync', {
    handler: async (payload) => {
      const [{ useMusicRequestProvider }, { ACCOUNT }] = await Promise.all([
        import('@/domains/music/useMusicRequest'),
        import('@/api/account'),
      ])
      const selfId = ACCOUNT.value?.id
      if (!selfId || selfId <= 0) return { synced: false }
      if (payload?.accountId && payload.accountId !== selfId) return { synced: false }
      if (payload?.settings) {
        const store = useMusicRequestProvider()
        store.applyRemoteSyncedSettings(payload.settings)
        return { synced: true }
      }
      return { synced: false }
    },
  })

  registerClientInternalAction<{ command: string; args?: Record<string, unknown> }>('tauri.invoke', {
    handler: async (payload) => {
      if (!isTauri()) throw new Error('tauri.invoke 仅可在桌面端执行')
      const cmd = payload?.command?.trim()
      if (!cmd || !ALLOWED_TAURI_COMMANDS.has(cmd)) {
        throw new Error(`未在白名单中的 Tauri 命令: ${cmd ?? ''}`)
      }
      const result = await invoke(cmd, payload.args ?? {})
      return REDACTED_TAURI_RESULT_COMMANDS.has(cmd) ? stripSensitiveSecrets(result) : result
    },
  })

  registerClientInternalAction<{ ruleId?: string; eventKey?: string; vars?: Record<string, unknown> }>(
    'autoAction.trigger',
    {
      handler: async (payload) => {
        const key = (payload?.ruleId || payload?.eventKey || '').trim()
        if (!key) throw new Error('请提供 ruleId 或 eventKey')
        const { useAutoAction } = await import('@/apps/client/store/useAutoAction')
        return useAutoAction().triggerManualRule(key, 'rpc', payload?.vars)
      },
    },
  )
}

export function registerClientInternalAction<TPayload = unknown, TResult = unknown>(
  action: string,
  definition: InternalActionDefinition<TPayload, TResult> | ((payload: TPayload, ctx: InternalActionContext) => Promise<TResult> | TResult),
): void {
  ensureBuiltinActionsRegistered()
  const key = action.trim()
  if (!key) throw new Error('动作名称不能为空')
  const normalized: InternalActionDefinition<TPayload, TResult> =
    typeof definition === 'function' ? { handler: definition } : definition
  internalActions.set(key, normalized)
}

export function unregisterClientInternalAction(action: string): boolean {
  return internalActions.delete(action.trim())
}

export function listClientInternalActions(): string[] {
  ensureBuiltinActionsRegistered()
  return Array.from(internalActions.keys()).toSorted()
}

export async function executeClientInternalAction<TResult = unknown>(
  action: string,
  payload: unknown,
  ctx: InternalActionContext,
): Promise<TResult> {
  ensureBuiltinActionsRegistered()
  const key = action?.trim()
  const def = key ? internalActions.get(key) : undefined
  if (!def) {
    throw new Error(`未知内部动作: ${action}`)
  }
  if (!def.readOnly && !ctx.writeAllowed) {
    throw new Error(`当前来源无写权限执行动作 ${key}: ${ctx.origin}`)
  }
  return (await def.handler(payload, ctx)) as TResult
}
