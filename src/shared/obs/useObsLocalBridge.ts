import { useStorage } from '@vueuse/core'
import OBSWebSocket from 'obs-websocket-js'
import { computed, onUnmounted, ref } from 'vue'

import { fetchObsFilterCapabilities, syncObsSourceFilters } from '@/shared/obs/obsWebsocketFilters'
import { getUserErrorMessage } from '@/shared/utils/userError'
import {
  fetchObsSceneItems,
  fetchObsSourceScreenshot,
  fetchObsVideoCanvasSize,
  syncObsSceneLayout,
  upsertObsBrowserSource,
} from '@/shared/obs/obsWebsocketScene'
import type { RpcClient } from '@/shared/rpc/client'
import { connectLocalFetcher, probeLocalFetcher } from '@/shared/rpc/client'
import type {
  RpcObsFilterCapabilities,
  RpcObsSceneItemRef,
  RpcObsSourceScreenshotParams,
  RpcObsSourceScreenshotResult,
  RpcObsStageFilterAssetParams,
  RpcObsStageFilterAssetResult,
  RpcObsSyncFiltersParams,
  RpcObsSyncFiltersResult,
  RpcObsSyncSceneLayoutParams,
  RpcObsSyncSceneLayoutResult,
  RpcObsUpsertBrowserSourceParams,
  RpcObsUpsertBrowserSourceResult,
  RpcVtsSceneActionParams,
  RpcVtsStatus,
} from '@/shared/rpc/contract'

export type ObsBridgeTransport = 'disconnected' | 'client-rpc' | 'direct-ws'

/**
 * 统一本地 OBS 双向桥接：
 * 1. 优先复用桌面端 vtsuru-fetcher-client 的本地 RPC (ws://127.0.0.1:19304/rpc)，免二次配密码
 * 2. 未开客户端时支持网页直接通过 obs-websocket-js 连接本地 ws://127.0.0.1:4455
 */
export function useObsLocalBridge() {
  const transport = ref<ObsBridgeTransport>('disconnected')
  const connected = ref(false)
  const connecting = ref(false)
  const error = ref('')

  const directAddress = useStorage('vtsuru:obs-scene:direct-address', 'ws://127.0.0.1:4455')
  const directPassword = useStorage('vtsuru:obs-scene:direct-password', '')
  const autoSyncScene = useStorage('vtsuru:obs-scene:auto-sync-scene', true)
  const showReferenceOverlay = useStorage('vtsuru:obs-scene:show-reference-overlay', true)

  const scenes = ref<string[]>([])
  const currentScene = ref('')
  const baseWidth = ref(1920)
  const baseHeight = ref(1080)
  const referenceSceneName = ref('')
  const referenceItems = ref<RpcObsSceneItemRef[]>([])
  const loadingReferences = ref(false)
  const sourcePreviews = ref<Record<string, string>>({})
  const vtsStatus = ref<RpcVtsStatus | null>(null)
  const vtsConnected = computed(() => Boolean(vtsStatus.value?.connected))
  const filterCapabilities = ref<RpcObsFilterCapabilities>({
    filterKinds: [],
    hasShaderFilter: false,
    hasCompositeBlur: false,
    canStageLocalAssets: false,
  })

  let rpcClient: RpcClient | null = null
  let directObs: OBSWebSocket | null = null
  let disposed = false
  let connectToken = 0
  const sceneChangeListeners = new Set<(sceneName: string) => void>()

  function emitSceneChange(sceneName: string) {
    if (!sceneName) return
    currentScene.value = sceneName
    for (const listener of sceneChangeListeners) {
      listener(sceneName)
    }
  }

  function onObsSceneChanged(cb: (sceneName: string) => void) {
    sceneChangeListeners.add(cb)
    return () => {
      sceneChangeListeners.delete(cb)
    }
  }

  function resetState() {
    connected.value = false
    transport.value = 'disconnected'
    scenes.value = []
    currentScene.value = ''
    vtsStatus.value = null
    filterCapabilities.value = {
      filterKinds: [],
      hasShaderFilter: false,
      hasCompositeBlur: false,
      canStageLocalAssets: false,
    }
  }

  async function closeActiveConnections() {
    const prevRpc = rpcClient
    rpcClient = null
    if (prevRpc) {
      try {
        await Promise.all([
          prevRpc.rpc.obsUnsubscribeEvents().catch(() => {}),
          prevRpc.rpc.vtsUnsubscribeEvents().catch(() => {}),
        ])
      } finally {
        prevRpc.close()
      }
    }
    const prevObs = directObs
    directObs = null
    if (prevObs) {
      await prevObs.disconnect().catch(() => {})
    }
    resetState()
  }

  async function disconnect() {
    connectToken += 1
    error.value = ''
    await closeActiveConnections()
  }

  /** 尝试通过桌面客户端本地 RPC 接入 */
  async function connectViaClientRpc(): Promise<boolean> {
    if (disposed) return false
    const token = ++connectToken
    connecting.value = true
    error.value = ''
    let createdClient: RpcClient | null = null
    try {
      const health = await probeLocalFetcher(800)
      if (disposed || token !== connectToken || !health) {
        return false
      }
      await closeActiveConnections()
      if (disposed || token !== connectToken) {
        return false
      }
      const client = await connectLocalFetcher(
        {
          onObsSceneChanged: (sceneName) => {
            if (rpcClient !== client) return
            emitSceneChange(sceneName)
          },
          onObsStatusChanged: (status) => {
            if (rpcClient !== client) return
            connected.value = status.connected
            scenes.value = status.scenes
            currentScene.value = status.currentScene
            baseWidth.value = status.baseWidth
            baseHeight.value = status.baseHeight
          },
          onVtsStatusChanged: (status) => {
            if (rpcClient !== client) return
            vtsStatus.value = status
          },
        },
        () => {
          if (rpcClient === client) {
            rpcClient = null
            resetState()
          }
        },
        health.port != null ? { port: health.port } : undefined,
      )
      createdClient = client
      if (disposed || token !== connectToken) {
        client.close()
        return false
      }

      rpcClient = client
      transport.value = 'client-rpc'
      await client.rpc.obsSubscribeEvents()
      if (disposed || token !== connectToken) {
        await closeActiveConnections()
        return false
      }
      const status = await client.rpc.obsGetStatus()
      if (disposed || token !== connectToken) {
        await closeActiveConnections()
        return false
      }
      connected.value = status.connected
      scenes.value = status.scenes
      currentScene.value = status.currentScene
      baseWidth.value = status.baseWidth
      baseHeight.value = status.baseHeight

      // 兼容旧版本桌面客户端：VTS RPC 接口探测失败时不阻断 OBS 桥接
      try {
        await client.rpc.vtsSubscribeEvents()
        if (disposed || token !== connectToken) {
          await closeActiveConnections()
          return false
        }
        vtsStatus.value = await client.rpc.vtsGetStatus()
      } catch {
        if (!disposed && token === connectToken) {
          vtsStatus.value = null
        }
      }
      if (disposed || token !== connectToken) {
        await closeActiveConnections()
        return false
      }

      if (!status.connected) {
        error.value = '已连上桌面客户端，但客户端尚未连接 OBS WebSocket'
      } else {
        void refreshFilterCapabilities()
      }
      return true
    } catch (err) {
      if (createdClient) {
        if (rpcClient === createdClient) rpcClient = null
        createdClient.close()
      }
      if (!disposed && token === connectToken) {
        resetState()
        error.value = getUserErrorMessage(err, '连接桌面客户端失败')
      }
      return false
    } finally {
      if (token === connectToken) {
        connecting.value = false
      }
    }
  }

  /** 网页端直连本地 OBS WebSocket */
  async function connectDirect(address?: string, password?: string): Promise<boolean> {
    if (disposed) return false
    if (address !== undefined) directAddress.value = address.trim()
    if (password !== undefined) directPassword.value = password

    const addr = directAddress.value.trim()
    if (!addr) {
      error.value = '请输入 OBS WebSocket 地址（例如 ws://127.0.0.1:4455）'
      return false
    }

    const token = ++connectToken
    connecting.value = true
    error.value = ''
    let createdObs: OBSWebSocket | null = null
    try {
      await closeActiveConnections()
      if (disposed || token !== connectToken) {
        return false
      }
      const obs = new OBSWebSocket()
      obs.on('CurrentProgramSceneChanged', (event) => {
        if (directObs !== obs) return
        if (event?.sceneName) emitSceneChange(event.sceneName)
      })
      obs.on('SceneListChanged', () => {
        if (directObs !== obs) return
        void refreshDirectScenes()
      })
      obs.on('ConnectionClosed', () => {
        if (directObs === obs) {
          directObs = null
          resetState()
        }
      })

      await obs.connect(addr, directPassword.value || undefined)
      createdObs = obs
      if (disposed || token !== connectToken) {
        await obs.disconnect().catch(() => {})
        return false
      }
      directObs = obs
      transport.value = 'direct-ws'
      connected.value = true

      const [size] = await Promise.all([fetchObsVideoCanvasSize(obs), refreshDirectScenes(), refreshFilterCapabilities()])
      if (disposed || token !== connectToken) {
        await closeActiveConnections()
        return false
      }
      baseWidth.value = size.baseWidth
      baseHeight.value = size.baseHeight
      return true
    } catch (err) {
      if (createdObs) {
        if (directObs === createdObs) directObs = null
        await createdObs.disconnect().catch(() => {})
      }
      if (!disposed && token === connectToken) {
        error.value = getUserErrorMessage(err, '直连 OBS WebSocket 失败')
        resetState()
      }
      return false
    } finally {
      if (token === connectToken) {
        connecting.value = false
      }
    }
  }

  async function refreshDirectScenes() {
    if (!directObs) return
    const res = await directObs.call('GetSceneList')
    scenes.value = (res.scenes ?? [])
      .map((s) => String((s as Record<string, unknown>).sceneName ?? ''))
      .filter(Boolean)
    if (typeof res.currentProgramSceneName === 'string') {
      currentScene.value = res.currentProgramSceneName
    }
  }

  /** 优先连客户端 RPC，未检测到客户端时尝试用保存的地址直连 */
  async function connectAuto(): Promise<boolean> {
    if (disposed) return false
    const viaRpc = await connectViaClientRpc()
    if (disposed) return false
    if (viaRpc) return connected.value
    if (directAddress.value) {
      return connectDirect()
    }
    return false
  }

  async function refreshStatus() {
    if (transport.value === 'client-rpc' && rpcClient) {
      const status = await rpcClient.rpc.obsGetStatus()
      connected.value = status.connected
      scenes.value = status.scenes
      currentScene.value = status.currentScene
      baseWidth.value = status.baseWidth
      baseHeight.value = status.baseHeight
    } else if (transport.value === 'direct-ws' && directObs) {
      await refreshDirectScenes()
    }
  }

  async function switchObsScene(sceneName: string): Promise<{ ok: boolean; message?: string }> {
    if (!connected.value) return { ok: false, message: 'OBS 未连接' }
    if (transport.value === 'client-rpc' && rpcClient) {
      return rpcClient.rpc.obsSwitchScene(sceneName)
    }
    if (transport.value === 'direct-ws' && directObs) {
      await directObs.call('SetCurrentProgramScene', { sceneName })
      currentScene.value = sceneName
      return { ok: true }
    }
    return { ok: false, message: '未建立有效连接' }
  }

  async function refreshSceneItems(sceneName?: string): Promise<RpcObsSceneItemRef[]> {
    if (!connected.value) throw new Error('OBS 未连接')
    loadingReferences.value = true
    try {
      const target = sceneName || currentScene.value || scenes.value[0]
      if (!target) throw new Error('当前 OBS 中没有可用场景')

      const result =
        transport.value === 'client-rpc' && rpcClient
          ? await rpcClient.rpc.obsGetSceneItems(target)
          : directObs
            ? await fetchObsSceneItems(directObs, target)
            : null

      if (!result) throw new Error('未建立有效连接')
      referenceSceneName.value = result.sceneName
      baseWidth.value = result.baseWidth
      baseHeight.value = result.baseHeight
      referenceItems.value = result.items
      return result.items
    } finally {
      loadingReferences.value = false
    }
  }

  function clearReferenceItems() {
    referenceItems.value = []
    referenceSceneName.value = ''
  }

  async function pushOverlayToObs(
    params: RpcObsUpsertBrowserSourceParams,
  ): Promise<RpcObsUpsertBrowserSourceResult> {
    if (!connected.value) return { ok: false, message: 'OBS 未连接' }
    if (transport.value === 'client-rpc' && rpcClient) {
      return rpcClient.rpc.obsUpsertBrowserSource(params)
    }
    if (transport.value === 'direct-ws' && directObs) {
      return upsertObsBrowserSource(directObs, params)
    }
    return { ok: false, message: '未建立有效连接' }
  }

  async function captureSourceScreenshot(
    params: RpcObsSourceScreenshotParams,
  ): Promise<RpcObsSourceScreenshotResult> {
    if (!connected.value) return { ok: false, message: 'OBS 未连接' }
    const res =
      transport.value === 'client-rpc' && rpcClient
        ? await rpcClient.rpc.obsGetSourceScreenshot(params)
        : directObs
          ? await fetchObsSourceScreenshot(directObs, params)
          : { ok: false, message: '未建立有效连接' }

    if (res.ok && res.imageData) {
      sourcePreviews.value = {
        ...sourcePreviews.value,
        [params.sourceName.trim()]: res.imageData,
      }
    }
    return res
  }

  async function syncSceneLayoutToObs(
    params: RpcObsSyncSceneLayoutParams,
  ): Promise<RpcObsSyncSceneLayoutResult> {
    if (!connected.value) return { ok: false, message: 'OBS 未连接' }
    if (transport.value === 'client-rpc' && rpcClient) {
      return rpcClient.rpc.obsSyncSceneLayout(params)
    }
    if (transport.value === 'direct-ws' && directObs) {
      return syncObsSceneLayout(directObs, params)
    }
    return { ok: false, message: '未建立有效连接' }
  }

  async function refreshFilterCapabilities(): Promise<RpcObsFilterCapabilities> {
    if (transport.value === 'client-rpc' && rpcClient) {
      try {
        filterCapabilities.value = await rpcClient.rpc.obsGetFilterCapabilities()
      } catch {
        filterCapabilities.value = {
          filterKinds: [],
          hasShaderFilter: false,
          hasCompositeBlur: false,
          canStageLocalAssets: false,
        }
      }
      return filterCapabilities.value
    }
    if (transport.value === 'direct-ws' && directObs) {
      filterCapabilities.value = await fetchObsFilterCapabilities(directObs, false)
      return filterCapabilities.value
    }
    return filterCapabilities.value
  }

  async function syncSourceFiltersToObs(params: RpcObsSyncFiltersParams): Promise<RpcObsSyncFiltersResult> {
    if (!connected.value) return { ok: false, message: 'OBS 未连接' }
    if (transport.value === 'client-rpc' && rpcClient) {
      return rpcClient.rpc.obsSyncSourceFilters(params)
    }
    if (transport.value === 'direct-ws' && directObs) {
      return syncObsSourceFilters(directObs, params)
    }
    return { ok: false, message: '未建立有效连接' }
  }

  async function stageFilterAssetToClient(params: RpcObsStageFilterAssetParams): Promise<RpcObsStageFilterAssetResult> {
    if (transport.value === 'client-rpc' && rpcClient) {
      try {
        return await rpcClient.rpc.obsStageFilterAsset(params)
      } catch (err) {
        return { ok: false, message: getUserErrorMessage(err, '客户端版本暂不支持写入滤镜文件') }
      }
    }
    return { ok: false, message: '需连接桌面客户端以自动写入本地 LUT / Shader 文件' }
  }

  async function refreshVtsStatus(): Promise<RpcVtsStatus | null> {
    if (transport.value !== 'client-rpc' || !rpcClient) return null
    try {
      vtsStatus.value = await rpcClient.rpc.vtsGetStatus()
      return vtsStatus.value
    } catch {
      return null
    }
  }

  async function runVtsSceneAction(
    params: RpcVtsSceneActionParams,
  ): Promise<{ ok: boolean; message?: string }> {
    if (transport.value !== 'client-rpc' || !rpcClient) {
      return { ok: false, message: '请先运行并连接 VTsuru 桌面客户端以联动 VTube Studio' }
    }
    try {
      return await rpcClient.rpc.vtsRunSceneAction(params)
    } catch (err) {
      return { ok: false, message: getUserErrorMessage(err, '执行 VTube Studio 联动动作失败') }
    }
  }

  const transportLabel = computed(() => {
    if (transport.value === 'client-rpc') return connected.value ? '桌面客户端已连接' : '桌面客户端未连 OBS'
    if (transport.value === 'direct-ws') return connected.value ? '浏览器直连 OBS' : '直连已断开'
    return '未连接 OBS'
  })

  onUnmounted(() => {
    disposed = true
    void disconnect()
  })

  return {
    transport,
    transportLabel,
    connected,
    connecting,
    error,
    directAddress,
    directPassword,
    autoSyncScene,
    showReferenceOverlay,
    scenes,
    currentScene,
    baseWidth,
    baseHeight,
    referenceSceneName,
    referenceItems,
    loadingReferences,
    sourcePreviews,
    vtsStatus,
    vtsConnected,
    filterCapabilities,
    connectViaClientRpc,
    connectDirect,
    connectAuto,
    disconnect,
    refreshStatus,
    switchObsScene,
    refreshSceneItems,
    clearReferenceItems,
    pushOverlayToObs,
    captureSourceScreenshot,
    syncSceneLayoutToObs,
    refreshFilterCapabilities,
    syncSourceFiltersToObs,
    stageFilterAssetToClient,
    refreshVtsStatus,
    runVtsSceneAction,
    onObsSceneChanged,
  }
}
