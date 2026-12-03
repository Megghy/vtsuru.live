import { open } from '@tauri-apps/plugin-dialog'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import type {
  RpcFsResolveQuery,
  RpcHttpRequest,
  RpcHttpResponse,
  RpcLocalFileEntry,
  RpcStreamProxyRequest,
  RpcStreamProxyResult,
} from '@vtsuru/platform/rpc'

import { biliFetchRaw, encWbi, extractCookieValue } from '../api/biliHttp'
import { biliAccountStore } from '../stores/biliAccountStore'
import { clientRuntimeStore, isTauriRuntime, safeInvoke, strictInvoke } from '../tauri/runtime'
import { desktopKvGet, desktopKvSet } from '../tauri/storage'

const AUTH_DIRS_KEY = 'client.host.authorizedDirs'
const MUSIC_DIRS_KEY = 'client.music.localDirs'

const ALLOWED_TAURI_COMMANDS = new Set([
  'get_client_version',
  'get_client_capabilities',
  'get_managed_tools_status',
  'probe_local_port',
  'read_obs_websocket_config',
  'read_vts_api_config',
  'get_media_server_info',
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

interface InternalActionSpec {
  name: string
  readOnly: boolean
  handler: (payload: unknown) => Promise<unknown>
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === 'localhost' || host === '::1' || host.endsWith('.local')) return true
  if (host.startsWith('127.') || host.startsWith('10.') || host.startsWith('192.168.')) return true
  const m172 = host.match(/^172\.(\d+)\./)
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true
  return false
}

export async function executeHostHttpRequest(req: RpcHttpRequest): Promise<RpcHttpResponse> {
  const urlObj = new URL(req.url)
  const { apiLevel, features } = clientRuntimeStore.getState()

  if (req.authProfile === 'bili-main') {
    if (!urlObj.hostname.endsWith('bilibili.com')) {
      throw new Error('authProfile="bili-main" 仅允许请求 *.bilibili.com 域名')
    }
    const main = biliAccountStore.getState().getMainAccount()
    if (!main?.isValid) {
      throw new Error('桌面端主号 B 站 Cookie 未登录或已失效')
    }
    const csrf = extractCookieValue(main.cookie, 'bili_jct')
    let nextQuery = req.query ? { ...req.query } : {}
    if (req.useWbi) {
      nextQuery = await encWbi(nextQuery, main.cookie)
    }
    const form =
      req.bodyForm && req.includeCsrf !== false && csrf
        ? { ...req.bodyForm, csrf, csrf_token: csrf }
        : req.bodyForm

    const res = await biliFetchRaw(req.url, {
      method: req.method ?? 'GET',
      cookie: main.cookie,
      headers: req.headers,
      query: nextQuery,
      bodyText: req.bodyText,
      bodyForm: form,
      bodyJson: req.bodyJson,
      timeoutMs: req.timeoutMs,
    })
    return {
      status: res.status,
      ok: res.ok,
      finalUrl: res.url,
      headers: res.headers,
      bodyText: req.responseType === 'text' || !req.responseType ? res.text : undefined,
      json: res.json,
    }
  }

  if (isTauriRuntime() && apiLevel >= 3 && features.includes('universal_http')) {
    return strictInvoke<RpcHttpResponse>('host_http_request', { request: req })
  }

  if (urlObj.protocol !== 'https:' || isPrivateOrLocalHostname(urlObj.hostname)) {
    throw new Error('降级代理模式仅允许访问公网 HTTPS 资源')
  }

  if (req.query) {
    for (const [k, v] of Object.entries(req.query)) {
      if (v !== null && v !== undefined) urlObj.searchParams.set(k, String(v))
    }
  }

  const fetcher = isTauriRuntime() ? tauriFetch : fetch
  const resp = await fetcher(urlObj.toString(), {
    method: req.method ?? 'GET',
    headers: req.headers,
    body: req.bodyText ?? (req.bodyJson ? JSON.stringify(req.bodyJson) : undefined),
    signal: req.timeoutMs ? AbortSignal.timeout(req.timeoutMs) : undefined,
  })
  const text = await resp.text()
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    // ignore
  }
  const respHeaders: Record<string, string> = {}
  resp.headers.forEach((v, k) => {
    if (k.toLowerCase() !== 'set-cookie') respHeaders[k.toLowerCase()] = v
  })
  return {
    status: resp.status,
    ok: resp.ok,
    finalUrl: resp.url || urlObj.toString(),
    headers: respHeaders,
    bodyText: text,
    json,
  }
}

export async function executeHostStreamProxy(
  req: RpcStreamProxyRequest,
): Promise<RpcStreamProxyResult> {
  let targetUrl = req.url?.trim() || ''
  let headers = { ...req.headers }

  if (!targetUrl && req.biliDash) {
    const main = biliAccountStore.getState().getMainAccount()
    const cookie = main?.cookie
    let cid = req.biliDash.cid
    if (!cid && (req.biliDash.bvid || req.biliDash.aid)) {
      const pageRes = await biliFetchRaw('https://api.bilibili.com/x/player/pagelist', {
        cookie,
        query: req.biliDash.bvid ? { bvid: req.biliDash.bvid } : { aid: req.biliDash.aid },
      })
      const pJson = pageRes.json as { data?: Array<{ cid?: number }> }
      cid = pJson?.data?.[0]?.cid
    }
    if (!cid) {
      throw new Error('解析 B 站分 P cid 失败')
    }
    const wbiQuery = await encWbi(
      {
        ...(req.biliDash.bvid ? { bvid: req.biliDash.bvid } : { avid: req.biliDash.aid }),
        cid,
        fnval: 16,
        fnver: 0,
        fourk: 1,
      },
      cookie,
    )
    const playRes = await biliFetchRaw('https://api.bilibili.com/x/player/wbi/playurl', {
      cookie,
      query: wbiQuery,
    })
    const playJson = playRes.json as {
      data?: {
        dash?: { audio?: Array<{ baseUrl?: string; base_url?: string; bandwidth?: number }> }
      }
    }
    const audios = (playJson?.data?.dash?.audio ?? []).toSorted(
      (a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0),
    )
    targetUrl = audios[0]?.baseUrl || audios[0]?.base_url || ''
    headers = {
      Referer: 'https://www.bilibili.com/',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ...headers,
    }
  }

  if (!targetUrl) {
    throw new Error('缺少可用流媒体地址')
  }

  if (!isTauriRuntime()) {
    return { url: targetUrl, expiresAt: Date.now() + 6 * 3600_000 }
  }

  const hostRes = await safeInvoke<RpcStreamProxyResult>('host_register_proxy', {
    request: { url: targetUrl, headers, contentTypeHint: req.contentTypeHint },
  })
  if (hostRes?.url) return hostRes

  const legacyRes = await strictInvoke<RpcStreamProxyResult>('register_proxy_stream', {
    url: targetUrl,
    headers,
  })
  return legacyRes
}

let pendingDirectoryOperation: Promise<unknown> = Promise.resolve()
const indexedScopes = new Set<string>()

function runDirectoryOperation<T>(action: () => Promise<T>): Promise<T> {
  // Scoped directory grants share one persisted record, and a scan changes the native index.
  const result = pendingDirectoryOperation.then(action, action)
  pendingDirectoryOperation = result
  return result
}

async function readSavedDirectories(scope: string): Promise<string[] | undefined> {
  if (scope === 'music') return (await desktopKvGet<string[]>(MUSIC_DIRS_KEY)) ?? undefined
  const scopes = await desktopKvGet<Record<string, string[]>>(AUTH_DIRS_KEY)
  return scopes?.[scope]
}

export async function getAuthorizedDirsForScope(scope = 'music'): Promise<string[]> {
  if (!isTauriRuntime()) return []
  scope = scope.trim().toLowerCase()
  const saved = await readSavedDirectories(scope)
  return saved ?? strictInvoke<string[]>('host_get_authorized_dirs', { scope })
}

async function replaceAuthorizedDirectories(scope: string, dirs: string[]): Promise<string[]> {
  const approved = await strictInvoke<string[]>('host_set_authorized_dirs', { scope, dirs })
  indexedScopes.delete(scope)
  if (scope === 'music') {
    await desktopKvSet(MUSIC_DIRS_KEY, approved)
  } else {
    const scopes = (await desktopKvGet<Record<string, string[]>>(AUTH_DIRS_KEY)) ?? {}
    await desktopKvSet(AUTH_DIRS_KEY, { ...scopes, [scope]: approved })
  }
  return approved
}

export async function pickAndAuthorizeDirForScope(scope = 'music'): Promise<string | null> {
  if (!isTauriRuntime()) return null
  scope = scope.trim().toLowerCase()
  const picked = await open({ directory: true, multiple: false, title: `选择授权目录 (${scope})` })
  if (typeof picked !== 'string' || !picked) return null
  return runDirectoryOperation(async () => {
    const current = await getAuthorizedDirsForScope(scope)
    if (!current.includes(picked)) await replaceAuthorizedDirectories(scope, [...current, picked])
    return picked
  })
}

export async function removeAuthorizedDirForScope(dir: string, scope = 'music'): Promise<string[]> {
  if (!isTauriRuntime()) return []
  scope = scope.trim().toLowerCase()
  return runDirectoryOperation(async () => {
    const current = await getAuthorizedDirsForScope(scope)
    return replaceAuthorizedDirectories(
      scope,
      current.filter((value) => value !== dir),
    )
  })
}

async function indexAuthorizedFiles(scope: string, extensions?: string[]) {
  const dirs = await readSavedDirectories(scope)
  const files = await strictInvoke<RpcLocalFileEntry[]>('host_scan_authorized_dirs', {
    scope,
    dirs,
    extensions,
  })
  indexedScopes.add(scope)
  return files
}

export async function scanAuthorizedDirsForScope(
  scope = 'music',
  extensions?: string[],
): Promise<RpcLocalFileEntry[]> {
  if (!isTauriRuntime()) return []
  scope = scope.trim().toLowerCase()
  return runDirectoryOperation(() => indexAuthorizedFiles(scope, extensions))
}

export async function resolveAuthorizedFileUrl(query: RpcFsResolveQuery): Promise<string | null> {
  if (!isTauriRuntime()) return null
  const { scope = 'music', fileId, relativePath, fingerprint, fileName } = query
  const scopeKey = scope.trim().toLowerCase()
  return runDirectoryOperation(async () => {
    if (!indexedScopes.has(scopeKey)) await indexAuthorizedFiles(scopeKey)
    return strictInvoke<string | null>('host_resolve_authorized_file_url', {
      scope: scopeKey,
      fileId,
      relativePath,
      fingerprint,
      fileName,
    })
  })
}

const REGISTRY: InternalActionSpec[] = [
  {
    name: 'system.capabilities',
    readOnly: true,
    async handler() {
      const rt = clientRuntimeStore.getState()
      return {
        version: rt.version ?? '2.0.0',
        apiLevel: rt.apiLevel,
        os: rt.os,
        arch: rt.arch,
        features: rt.features,
        internalActions: REGISTRY.map((a) => a.name),
      }
    },
  },
  {
    name: 'system.probePort',
    readOnly: true,
    async handler(payload) {
      const p = (payload ?? {}) as { host?: string; port: number; timeoutMs?: number }
      const host = (p.host || '127.0.0.1').toLowerCase()
      if (host !== '127.0.0.1' && host !== 'localhost') {
        throw new Error('probePort 仅限本机地址')
      }
      return strictInvoke<boolean>('probe_local_port', {
        host,
        port: Number(p.port),
        timeoutMs: p.timeoutMs ?? 800,
      })
    },
  },
  {
    name: 'http.request',
    readOnly: false,
    handler: (payload) => executeHostHttpRequest(payload as RpcHttpRequest),
  },
  {
    name: 'bili.getJson',
    readOnly: false,
    async handler(payload) {
      const p = payload as {
        url: string
        query?: Record<string, string | number>
        useWbi?: boolean
      }
      const res = await executeHostHttpRequest({
        url: p.url,
        method: 'GET',
        query: p.query,
        authProfile: 'bili-main',
        useWbi: p.useWbi,
        responseType: 'json',
      })
      const json = res.json as { code?: number; message?: string; data?: unknown }
      if (json?.code !== 0) throw new Error(json?.message || 'B站接口错误')
      return json.data
    },
  },
  {
    name: 'bili.postForm',
    readOnly: false,
    async handler(payload) {
      const p = payload as { url: string; form: Record<string, string | number> }
      const res = await executeHostHttpRequest({
        url: p.url,
        method: 'POST',
        bodyForm: p.form,
        authProfile: 'bili-main',
        includeCsrf: true,
        responseType: 'json',
      })
      const json = res.json as { code?: number; message?: string; data?: unknown }
      if (json?.code !== 0) throw new Error(json?.message || 'B站接口错误')
      return json.data
    },
  },
  {
    name: 'media.createStreamProxy',
    readOnly: false,
    handler: (payload) => executeHostStreamProxy(payload as RpcStreamProxyRequest),
  },
  {
    name: 'fs.list',
    readOnly: true,
    handler: (payload) => {
      const p = (payload ?? {}) as { scope?: string; extensions?: string[] }
      return scanAuthorizedDirsForScope(p.scope, p.extensions)
    },
  },
  {
    name: 'fs.resolveUrl',
    readOnly: true,
    handler: (payload) => resolveAuthorizedFileUrl((payload ?? {}) as RpcFsResolveQuery),
  },
  {
    name: 'music.netease.status',
    readOnly: true,
    handler: () => strictInvoke('netease_get_status'),
  },
  {
    name: 'music.netease.search',
    readOnly: true,
    handler: (payload) => strictInvoke('netease_search', payload as Record<string, unknown>),
  },
  {
    name: 'music.netease.playlist',
    readOnly: true,
    handler: (payload) => strictInvoke('netease_playlist', payload as Record<string, unknown>),
  },
  {
    name: 'music.netease.userPlaylists',
    readOnly: true,
    handler: (payload) =>
      strictInvoke('netease_user_playlists', payload as Record<string, unknown>),
  },
  {
    name: 'music.netease.resolve',
    readOnly: true,
    async handler(payload) {
      const resolved = await strictInvoke<{
        url?: string
        isTrial?: boolean
        headers?: Record<string, string>
        [key: string]: unknown
      }>('netease_resolve_audio', payload as Record<string, unknown>)
      if (resolved?.url && !resolved.isTrial) {
        const proxy = await executeHostStreamProxy({ url: resolved.url, headers: resolved.headers })
        return { ...resolved, proxyUrl: proxy.url }
      }
      return resolved
    },
  },
  {
    name: 'music.netease.lyric',
    readOnly: true,
    handler: (payload) => strictInvoke('netease_lyric', payload as Record<string, unknown>),
  },
  {
    name: 'music.bili.search',
    readOnly: true,
    async handler(payload) {
      const p = (payload ?? {}) as { keyword: string; page?: number }
      if (/^BV[0-9A-Za-z]{10}$/i.test(p.keyword.trim())) {
        const res = await biliFetchRaw('https://api.bilibili.com/x/web-interface/view', {
          query: { bvid: p.keyword.trim() },
        })
        return res.json
      }
      const query = await encWbi({
        search_type: 'video',
        keyword: p.keyword,
        page: p.page ?? 1,
      })
      const res = await biliFetchRaw('https://api.bilibili.com/x/web-interface/wbi/search/type', {
        query,
      })
      return res.json
    },
  },
  {
    name: 'music.bili.pages',
    readOnly: true,
    async handler(payload) {
      const p = (payload ?? {}) as { bvid?: string; aid?: number }
      const res = await biliFetchRaw('https://api.bilibili.com/x/player/pagelist', {
        query: p.bvid ? { bvid: p.bvid } : { aid: p.aid },
      })
      return res.json
    },
  },
  {
    name: 'tauri.invoke',
    readOnly: false,
    async handler(payload) {
      const p = payload as { command: string; args?: Record<string, unknown> }
      if (!p?.command || !ALLOWED_TAURI_COMMANDS.has(p.command)) {
        throw new Error(`命令 ${p?.command ?? ''} 不在允许的白名单内`)
      }
      return strictInvoke(p.command, p.args)
    },
  },
]

export function listInternalActionNames(): string[] {
  return REGISTRY.map((a) => a.name)
}

export async function dispatchInternalAction(
  action: string,
  payload: unknown,
  writeAllowed: boolean,
): Promise<unknown> {
  const spec = REGISTRY.find((item) => item.name === action)
  if (!spec) {
    throw new Error(`未知内部动作: ${action}`)
  }
  if (!spec.readOnly && !writeAllowed) {
    throw new Error(`内部动作 ${action} 需要受信任的写操作来源`)
  }
  return spec.handler(payload)
}
