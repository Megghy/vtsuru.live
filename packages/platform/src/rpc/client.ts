import { createBirpc, type BirpcReturn } from 'birpc'

import type { LivePlatformBridge } from '../types'
import {
  CLIENT_EVENT_NAMES,
  RPC_HEALTH_URL,
  RPC_MIN_CLIENT_VERSION,
  RPC_WS_URL,
  type ClientFunctions,
  type DanmakuEventName,
  type RpcDanmakuPayload,
  type RpcFsResolveQuery,
  type RpcHealth,
  type RpcHttpRequest,
  type RpcHttpResponse,
  type RpcLocalFileEntry,
  type RpcObsStatus,
  type RpcStreamProxyRequest,
  type RpcStreamProxyResult,
  type RpcVtsStatus,
  type ServerFunctions,
} from './contract'

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] ?? 0
    const db = pb[i] ?? 0
    if (da > db) return 1
    if (da < db) return -1
  }
  return 0
}

const PROBE_NEGATIVE_TTL_MS = 5000
let lastProbeFailureAt = 0

export async function probeLocalFetcher(force = false): Promise<RpcHealth | null> {
  if (typeof fetch === 'undefined') return null
  if (!force && lastProbeFailureAt && Date.now() - lastProbeFailureAt < PROBE_NEGATIVE_TTL_MS) {
    return null
  }

  try {
    const resp = await fetch(RPC_HEALTH_URL, {
      signal: AbortSignal.timeout(800),
      mode: 'cors',
    })
    if (!resp.ok) {
      lastProbeFailureAt = Date.now()
      return null
    }
    const data = (await resp.json()) as RpcHealth
    if (!data?.rpc) {
      lastProbeFailureAt = Date.now()
      return null
    }
    if (data.version && compareSemver(data.version, RPC_MIN_CLIENT_VERSION) < 0) {
      lastProbeFailureAt = Date.now()
      return null
    }
    lastProbeFailureAt = 0
    return data
  } catch {
    lastProbeFailureAt = Date.now()
    return null
  }
}

export interface LocalFetcherConnection {
  rpc: BirpcReturn<ServerFunctions, ClientFunctions>
  health: RpcHealth
  onDanmaku: (
    listener: (eventName: DanmakuEventName, data: RpcDanmakuPayload) => void,
  ) => () => void
  onObsScene: (listener: (sceneName: string) => void) => () => void
  onObsStatus: (listener: (status: RpcObsStatus) => void) => () => void
  onVtsStatus: (listener: (status: RpcVtsStatus) => void) => () => void
  close: () => void
}

export async function connectLocalFetcher(
  timeoutMs = 3000,
): Promise<LocalFetcherConnection | null> {
  const health = await probeLocalFetcher(true)
  if (!health || typeof WebSocket === 'undefined') return null

  return new Promise((resolve) => {
    const ws = new WebSocket(RPC_WS_URL)
    let settled = false

    const danmakuListeners = new Set<
      (eventName: DanmakuEventName, data: RpcDanmakuPayload) => void
    >()
    const obsSceneListeners = new Set<(sceneName: string) => void>()
    const obsStatusListeners = new Set<(status: RpcObsStatus) => void>()
    const vtsStatusListeners = new Set<(status: RpcVtsStatus) => void>()

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        try {
          ws.close()
        } catch {
          // ignore
        }
        resolve(null)
      }
    }, timeoutMs)

    const clientFunctions: ClientFunctions = {
      onDanmakuEvent(eventName, data) {
        for (const fn of danmakuListeners) fn(eventName, data)
      },
      onObsSceneChanged(sceneName) {
        for (const fn of obsSceneListeners) fn(sceneName)
      },
      onObsStatusChanged(status) {
        for (const fn of obsStatusListeners) fn(status)
      },
      onVtsStatusChanged(status) {
        for (const fn of vtsStatusListeners) fn(status)
      },
    }

    ws.addEventListener('open', () => {
      if (settled) return
      settled = true
      clearTimeout(timer)

      const rpc = createBirpc<ServerFunctions, ClientFunctions>(clientFunctions, {
        post: (data) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(data)
          }
        },
        on: (fn) => {
          ws.addEventListener('message', (event) => {
            fn(typeof event.data === 'string' ? event.data : String(event.data))
          })
        },
        serialize: (v) => JSON.stringify(v),
        deserialize: (v) => JSON.parse(String(v)),
        eventNames: [...CLIENT_EVENT_NAMES] as unknown as Array<keyof ServerFunctions>,
      })

      resolve({
        rpc,
        health,
        onDanmaku: (listener) => {
          danmakuListeners.add(listener)
          return () => danmakuListeners.delete(listener)
        },
        onObsScene: (listener) => {
          obsSceneListeners.add(listener)
          return () => obsSceneListeners.delete(listener)
        },
        onObsStatus: (listener) => {
          obsStatusListeners.add(listener)
          return () => obsStatusListeners.delete(listener)
        },
        onVtsStatus: (listener) => {
          vtsStatusListeners.add(listener)
          return () => vtsStatusListeners.delete(listener)
        },
        close: () => {
          ws.close()
        },
      })
    })

    ws.addEventListener('error', () => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        resolve(null)
      }
    })
  })
}

let sharedConnPromise: Promise<LocalFetcherConnection | null> | null = null
let sharedConn: LocalFetcherConnection | null = null

export async function getSharedLocalFetcherConnection(
  forceReconnect = false,
): Promise<LocalFetcherConnection | null> {
  if (sharedConn && !forceReconnect) return sharedConn
  if (forceReconnect && sharedConn) {
    sharedConn.close()
    sharedConn = null
    sharedConnPromise = null
  }
  if (!sharedConnPromise) {
    sharedConnPromise = connectLocalFetcher().then((conn) => {
      sharedConn = conn
      if (!conn) {
        sharedConnPromise = null
      }
      return conn
    })
  }
  return sharedConnPromise
}

export async function desktopHttpRequest(req: RpcHttpRequest): Promise<RpcHttpResponse> {
  const conn = await getSharedLocalFetcherConnection()
  if (!conn) {
    throw new Error('未检测到运行中的 VTsuru 桌面客户端')
  }
  return conn.rpc.httpRequest(req)
}

export async function desktopCreateStreamProxy(
  req: RpcStreamProxyRequest,
): Promise<RpcStreamProxyResult> {
  const conn = await getSharedLocalFetcherConnection()
  if (!conn) {
    throw new Error('未检测到运行中的 VTsuru 桌面客户端')
  }
  return conn.rpc.createStreamProxy(req)
}

export async function desktopInvokeInternal<TResult = unknown>(
  action: string,
  payload?: unknown,
): Promise<TResult> {
  const conn = await getSharedLocalFetcherConnection()
  if (!conn) {
    throw new Error('未检测到运行中的 VTsuru 桌面客户端')
  }
  return conn.rpc.invokeInternal<TResult>(action, payload)
}

export async function desktopFsScanAuthorizedDirs(
  scope?: string,
  extensions?: string[],
): Promise<RpcLocalFileEntry[]> {
  const conn = await getSharedLocalFetcherConnection()
  if (!conn) return []
  return conn.rpc.fsScanAuthorizedDirs(scope, extensions)
}

export async function desktopFsResolveFileUrl(query: RpcFsResolveQuery): Promise<string | null> {
  const conn = await getSharedLocalFetcherConnection()
  if (!conn) return null
  return conn.rpc.fsResolveFileUrl(query)
}

/**
 * 网页端基于本地 RPC (`ws://127.0.0.1:29304/rpc`) 的 LivePlatformBridge 适配器：
 * 供 apps/studio 的播控台与 OBS 场景编辑器检测并联动本地运行中的桌面客户端。
 */
export function createRpcLiveBridge(): LivePlatformBridge {
  let cachedConnected = false

  return {
    getCapabilities() {
      return {
        canSendDanmaku: cachedConnected,
        canManageRoom: cachedConnected,
        canControlObs: cachedConnected,
        canControlVts: cachedConnected,
        canSaveClip: false,
        canTranscript: false,
        canRpc: true,
      }
    },
    async pingDesktopRpc() {
      const health = await probeLocalFetcher(true)
      cachedConnected = Boolean(health?.rpc)
      return cachedConnected
    },
    async sendDanmaku(roomId, message) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      cachedConnected = true
      const res = await conn.rpc.danmakuSend(roomId, message)
      if (res.code !== 0) {
        throw new Error(res.message || '发送弹幕失败')
      }
    },
    async banRoomUser(roomId, uid, hour) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn?.rpc.roomBanUser) throw new Error('桌面客户端未连接或不支持禁言')
      const res = await conn.rpc.roomBanUser(roomId, uid, hour)
      if (!res.ok) throw new Error(res.message || '禁言失败')
    },
    async obsGetStatus() {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      cachedConnected = true
      return conn.rpc.obsGetStatus()
    },
    async obsGetSceneItems(sceneName) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      return conn.rpc.obsGetSceneItems(sceneName)
    },
    async obsUpsertBrowserSource(params) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      return conn.rpc.obsUpsertBrowserSource(params)
    },
    async obsSyncSceneLayout(params) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      return conn.rpc.obsSyncSceneLayout(params)
    },
    async obsSwitchScene(sceneName) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsSwitchScene(sceneName)
      if (!res.ok) throw new Error(res.message || '切换场景失败')
    },
    async obsToggleStream(streaming) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsToggleStream(streaming)
      if (!res.ok) throw new Error(res.message || '推流控制失败')
    },
    async obsToggleRecord(recording) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsToggleRecord(recording)
      if (!res.ok) throw new Error(res.message || '录制控制失败')
    },
    async obsPauseRecord(paused) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsPauseRecord(paused)
      if (!res.ok) throw new Error(res.message || '暂停录制失败')
    },
    async obsToggleVirtualCam(active) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsToggleVirtualCam(active)
      if (!res.ok) throw new Error(res.message || '虚拟摄像头控制失败')
    },
    async obsToggleSource(sceneName, sourceName, visible) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsToggleSource(sceneName, sourceName, visible)
      if (!res.ok) throw new Error(res.message || '源显隐切换失败')
    },
    async obsGetFilterCapabilities() {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) {
        return {
          filterKinds: [],
          hasShaderFilter: false,
          hasCompositeBlur: false,
          canStageLocalAssets: false,
        }
      }
      cachedConnected = true
      return conn.rpc.obsGetFilterCapabilities()
    },
    async obsSyncFilters(payload) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsSyncSourceFilters({
        sourceName: payload.targetSourceName,
        managedPrefix: payload.managedPrefix,
        filters: payload.filters.map((f) => ({
          filterName: f.name,
          filterKind: f.kind,
          enabled: f.enabled,
          settings: f.settings,
        })),
      })
      if (!res.ok) {
        throw new Error(res.message || res.warnings?.join('; ') || '同步 OBS 滤镜失败')
      }
    },
    async obsSaveReplayBuffer() {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsSaveReplayBuffer()
      if (!res.ok) throw new Error(res.message || '保存回放失败')
    },
    async obsToggleReplayBuffer(active) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.obsToggleReplayBuffer(active)
      if (!res.ok) throw new Error(res.message || '回放缓存开关失败')
    },
    async vtsTriggerHotkey(hotkeyId) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.vtsRunSceneAction({ hotkeyId })
      if (!res.ok) throw new Error(res.message || '触发 VTS 热键失败')
    },
    async vtsTriggerExpression(expressionFile, active) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.vtsRunSceneAction({
        expressionFile,
        expressionActive: active,
      })
      if (!res.ok) throw new Error(res.message || '触发 VTS 表情失败')
    },
    async vtsTriggerMacro(macroId) {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) throw new Error('桌面客户端未连接')
      const res = await conn.rpc.vtsRunSceneAction({ macroId })
      if (!res.ok) throw new Error(res.message || '执行 VTS 宏失败')
    },
    async getLiveRoomStats() {
      const conn = await getSharedLocalFetcherConnection()
      if (!conn) return null
      cachedConnected = true
      const [obs, hello] = await Promise.all([
        conn.rpc.obsGetStatus().catch(() => null),
        conn.rpc.hello().catch(() => null),
      ])
      if (!obs && !hello) return null
      return {
        isLive: Boolean(obs?.streaming),
        title: obs?.currentScene ? `OBS 场景: ${obs.currentScene}` : '桌面端已在线',
        onlineCount: 0,
        obsConnected: obs?.connected,
        obsStreaming: obs?.streaming,
        obsRecording: obs?.recording,
        obsRecordPaused: obs?.recordPaused,
        obsVirtualCamActive: obs?.virtualCamActive,
        obsReplayBufferActive: obs?.replayBufferActive,
        obsCurrentScene: obs?.currentScene,
        obsScenes: obs?.scenes,
        obsFps: obs?.fps,
        obsKbps: obs?.kbps,
      }
    },
  }
}
