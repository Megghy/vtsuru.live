import { computed, ref } from 'vue'

import { isTauri } from '@/shared/platform'
import { getUserErrorMessage } from '@/shared/utils/userError'
import type { RpcClient, RpcHealth } from '@/shared/rpc/client'
import { connectLocalFetcher, probeLocalFetcher } from '@/shared/rpc/client'
import type {
  RpcCapabilitiesResult,
  RpcFsResolveQuery,
  RpcHttpRequest,
  RpcHttpResponse,
  RpcLocalFileEntry,
  RpcMusicHostStatus,
  RpcStreamProxyRequest,
  RpcStreamProxyResult,
} from '@/shared/rpc/contract'

const PROBE_NEGATIVE_TTL_MS = 5000

const rpcClientRef = ref<RpcClient | null>(null)
export const desktopBridgeHealth = ref<RpcHealth | null>(null)
export const desktopCapabilities = ref<RpcCapabilitiesResult | null>(null)
export const desktopMusicHostStatus = ref<RpcMusicHostStatus | null>(null)
export const desktopBridgeError = ref<string | null>(null)
export const desktopBridgeProbing = ref(false)

export const desktopBridgeSource = computed<'tauri' | 'rpc' | 'none'>(() => {
  if (isTauri()) return 'tauri'
  if (rpcClientRef.value) return 'rpc'
  return 'none'
})

export const isDesktopBridgeAvailable = computed(() => desktopBridgeSource.value !== 'none')

let lastFailedProbeAt = 0
let inFlightProbe: Promise<boolean> | null = null

function clearRpcConnection(errorMessage?: string | null) {
  const current = rpcClientRef.value
  rpcClientRef.value = null
  if (current) {
    try {
      current.close()
    } catch {
      // ignore close errors
    }
  }
  desktopBridgeHealth.value = null
  desktopCapabilities.value = null
  desktopMusicHostStatus.value = null
  desktopBridgeError.value = errorMessage ?? null
}

interface DesktopHostActions {
  executeHostCapabilities(): Promise<RpcCapabilitiesResult>
  executeHostHttpRequest(req: RpcHttpRequest): Promise<RpcHttpResponse>
  executeHostStreamProxy(req: RpcStreamProxyRequest): Promise<RpcStreamProxyResult>
  executeClientInternalAction<T>(action: string, payload: unknown, context: { origin: string; writeAllowed: boolean }): Promise<T>
  executeHostFsGetDirs(scope: string): Promise<string[]>
  executeHostFsPickAndAuthorizeDir(scope: string): Promise<string | null>
  executeHostFsRemoveAuthorizedDir(dir: string, scope: string): Promise<string[]>
  executeHostFsScan(scope: string, extensions?: string[]): Promise<RpcLocalFileEntry[]>
  executeHostFsResolveUrl(query: RpcFsResolveQuery): Promise<string | null>
}

let loadHostActions: (() => Promise<DesktopHostActions>) | undefined

export function setDesktopHostRegistryLoader(loader: () => Promise<DesktopHostActions>) {
  loadHostActions = loader
}

async function getRegistry(): Promise<DesktopHostActions> {
  if (!loadHostActions) throw new Error('Desktop host actions are not registered')
  return loadHostActions()
}

export async function refreshDesktopBridgeAvailability(force = false): Promise<boolean> {
  if (isTauri()) {
    try {
      const reg = await getRegistry()
      desktopCapabilities.value = await reg.executeHostCapabilities()
    } catch {
      // keep available inside Tauri even if optional capability query failed
    }
    desktopBridgeError.value = null
    return true
  }

  if (rpcClientRef.value) {
    if (force && !desktopCapabilities.value) {
      try {
        desktopCapabilities.value = await rpcClientRef.value.rpc.getCapabilities()
      } catch {
        // pre-v3 remote shell bundle may not expose getCapabilities
      }
    }
    return true
  }

  if (!force && lastFailedProbeAt > 0 && Date.now() - lastFailedProbeAt < PROBE_NEGATIVE_TTL_MS) {
    return false
  }

  if (inFlightProbe) return inFlightProbe

  inFlightProbe = (async () => {
    desktopBridgeProbing.value = true
    try {
      let health: RpcHealth | null = null
      try {
        health = await probeLocalFetcher(force ? 1000 : 450)
      } catch (err) {
        lastFailedProbeAt = Date.now()
        clearRpcConnection(getUserErrorMessage(err, '无法连接桌面客户端'))
        return false
      }
      if (!health) {
        lastFailedProbeAt = Date.now()
        clearRpcConnection(null)
        return false
      }

      const client = await connectLocalFetcher(
        {
          onMusicHostChanged: (status) => {
            desktopMusicHostStatus.value = status
          },
        },
        () => {
          rpcClientRef.value = null
          desktopBridgeHealth.value = null
          desktopCapabilities.value = null
          desktopMusicHostStatus.value = null
        },
        health.port != null ? { port: health.port } : undefined,
      )
      rpcClientRef.value = client
      desktopBridgeHealth.value = health
      desktopBridgeError.value = null
      lastFailedProbeAt = 0

      try {
        desktopCapabilities.value = await client.rpc.getCapabilities()
      } catch {
        desktopCapabilities.value = {
          version: health.version,
          apiLevel: health.apiLevel ?? 2,
          os: 'unknown',
          arch: 'unknown',
          features: health.features ?? [],
          internalActions: [],
        }
      }
      if (desktopCapabilities.value.internalActions.includes('music.host.status')) {
        try {
          desktopMusicHostStatus.value = await client.rpc.invokeInternal<RpcMusicHostStatus>('music.host.status')
        } catch {
          // 忽略旧版或未初始化状态拉取失败
        }
      }
      return true
    } catch (err) {
      lastFailedProbeAt = Date.now()
      clearRpcConnection(getUserErrorMessage(err, '无法连接桌面客户端'))
      return false
    } finally {
      desktopBridgeProbing.value = false
      inFlightProbe = null
    }
  })()

  return inFlightProbe
}

const GENERIC_OFFLINE_BRIDGE_ERRORS = new Set([
  '无法连接桌面客户端',
  '无法连接本地桌面客户端',
  '未检测到运行中的桌面客户端',
])

async function ensureRpcClient(requireConnectedError = '请先在后台启动桌面客户端'): Promise<RpcClient> {
  if (rpcClientRef.value) return rpcClientRef.value
  const ok = await refreshDesktopBridgeAvailability(true)
  if (!ok || !rpcClientRef.value) {
    const specificError = desktopBridgeError.value?.trim()
    if (specificError && !GENERIC_OFFLINE_BRIDGE_ERRORS.has(specificError)) {
      throw new Error(specificError)
    }
    throw new Error(requireConnectedError || '请先在后台启动桌面客户端')
  }
  return rpcClientRef.value
}

export async function desktopHttpRequest(req: RpcHttpRequest): Promise<RpcHttpResponse> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeHostHttpRequest(req)
  }
  const client = await ensureRpcClient('请先在后台启动桌面客户端')
  return client.rpc.httpRequest(req)
}

export async function desktopCreateStreamProxy(req: RpcStreamProxyRequest): Promise<RpcStreamProxyResult> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeHostStreamProxy(req)
  }
  const client = await ensureRpcClient('请先在后台启动桌面客户端')
  return client.rpc.createStreamProxy(req)
}

export async function desktopInvokeInternal<TResult = unknown>(
  action: string,
  payload?: unknown,
): Promise<TResult> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeClientInternalAction<TResult>(action, payload, {
      origin: window.location.origin,
      writeAllowed: true,
    })
  }
  const client = await ensureRpcClient('请先在后台启动桌面客户端')
  return client.rpc.invokeInternal<TResult>(action, payload)
}

export async function desktopFsGetDirs(scope = 'music'): Promise<string[]> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeHostFsGetDirs(scope)
  }
  const ok = await refreshDesktopBridgeAvailability(false)
  if (!ok || !rpcClientRef.value) return []
  return rpcClientRef.value.rpc.fsGetAuthorizedDirs(scope)
}

export async function desktopFsPickDir(scope = 'music'): Promise<string | null> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeHostFsPickAndAuthorizeDir(scope)
  }
  const client = await ensureRpcClient('请在后台启动桌面客户端后再选择本机目录')
  return client.rpc.fsPickAndAuthorizeDir(scope)
}

export async function desktopFsRemoveDir(dir: string, scope = 'music'): Promise<string[]> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeHostFsRemoveAuthorizedDir(dir, scope)
  }
  const client = await ensureRpcClient('未连接桌面客户端，无法移除目录')
  return client.rpc.fsRemoveAuthorizedDir(dir, scope)
}

export async function desktopFsScan(scope = 'music', extensions?: string[]): Promise<RpcLocalFileEntry[]> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeHostFsScan(scope, extensions)
  }
  const ok = await refreshDesktopBridgeAvailability(false)
  if (!ok || !rpcClientRef.value) return []
  return rpcClientRef.value.rpc.fsScanAuthorizedDirs(scope, extensions)
}

export async function desktopFsResolveUrl(query: RpcFsResolveQuery): Promise<string | null> {
  if (isTauri()) {
    const reg = await getRegistry()
    return reg.executeHostFsResolveUrl(query)
  }
  const ok = await refreshDesktopBridgeAvailability(false)
  if (!ok || !rpcClientRef.value) return null
  return rpcClientRef.value.rpc.fsResolveFileUrl(query)
}

export async function refreshDesktopMusicHostStatus(force = false): Promise<RpcMusicHostStatus | null> {
  if (isTauri()) return null
  const ok = await refreshDesktopBridgeAvailability(force)
  if (!ok || !rpcClientRef.value) {
    desktopMusicHostStatus.value = null
    return null
  }
  if (!desktopCapabilities.value?.internalActions.includes('music.host.status')) {
    return desktopMusicHostStatus.value
  }
  try {
    const status = await rpcClientRef.value.rpc.invokeInternal<RpcMusicHostStatus>('music.host.status')
    desktopMusicHostStatus.value = status
    return status
  } catch {
    return desktopMusicHostStatus.value
  }
}

export function disconnectDesktopBridge(): void {
  lastFailedProbeAt = 0
  clearRpcConnection(null)
}
