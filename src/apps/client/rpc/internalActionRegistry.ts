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
  'get_media_server_info',
  'list_local_audio_files',
  'get_local_music_dirs',
  'host_get_authorized_dirs',
  'host_scan_authorized_dirs',
  'host_resolve_authorized_file_url',
])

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

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '')
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h === '::1') return true
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!ipv4) return false
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
  if (a === 10 || a === 127 || a === 0) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  return false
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

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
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
      throw new Error('无法解析 B 站 DASH 音轨地址')
    }
    targetUrl = resolved.url
    targetHeaders = { ...resolved.headers, ...(req.headers ?? {}) }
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
    const snippet = resp.bodyText ? `: ${resp.bodyText.slice(0, 120)}` : ''
    throw new Error(`B 站接口 HTTP ${resp.status}${snippet}`)
  }
  const envelope = resp.json as { code?: number; message?: string; msg?: string; data?: T } | undefined
  if (!envelope || typeof envelope !== 'object') {
    throw new Error('B 站接口返回内容不是有效 JSON')
  }
  if (envelope.code !== 0) {
    throw new Error(`${envelope.message || envelope.msg || 'B 站接口返回错误'} (code: ${envelope.code})`)
  }
  return envelope.data as T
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

  registerClientInternalAction<{ command: string; args?: Record<string, unknown> }>('tauri.invoke', {
    handler: async (payload) => {
      if (!isTauri()) throw new Error('tauri.invoke 仅可在桌面端执行')
      const cmd = payload?.command?.trim()
      if (!cmd || !ALLOWED_TAURI_COMMANDS.has(cmd)) {
        throw new Error(`未在白名单中的 Tauri 命令: ${cmd ?? ''}`)
      }
      return invoke(cmd, payload.args ?? {})
    },
  })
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
