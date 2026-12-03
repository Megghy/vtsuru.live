import { usePlatform } from '@vtsuru/platform'
import {
  fetchObsSceneItems,
  syncObsSceneLayout,
  upsertObsBrowserSource,
} from '@vtsuru/platform/obs-layout'
import type {
  RpcObsSceneItemRef,
  RpcObsSyncSceneLayoutParams,
  RpcObsUpsertBrowserSourceParams,
} from '@vtsuru/platform/rpc'
import {
  buildObsFilterPayloads,
  VTSURU_OBS_FILTER_PREFIX,
  type BuiltObsFilterPayload,
  type ObsNativeFilterConfig,
} from '@vtsuru/scene-core/obs-scene'
import { OBSWebSocket } from 'obs-websocket-js'
import { useCallback, useEffect, useRef, useState } from 'react'

export interface ObsFilterCapabilitySnapshot {
  filterKinds: string[]
  hasShaderFilter: boolean
  hasCompositeBlur: boolean
  canStageLocalAssets: boolean
}

export type ObsBridgeTransport = 'disconnected' | 'client-rpc' | 'direct-ws'

interface RawObsFilterItem {
  filterName?: string
  filterKind?: string
  filterEnabled?: boolean
}

async function syncFiltersViaDirectObs(
  obs: OBSWebSocket,
  sourceName: string,
  filters: BuiltObsFilterPayload[],
): Promise<{ appliedCount: number; warnings: string[] }> {
  const target = sourceName.trim()
  if (!target) throw new Error('目标 OBS 源或场景名不能为空')
  const warnings: string[] = []
  let appliedCount = 0

  const listRes = await obs.call('GetSourceFilterList', { sourceName: target })
  const existing = ((listRes.filters ?? []) as unknown as RawObsFilterItem[]).filter(
    (f) => typeof f.filterName === 'string' && f.filterName.startsWith(VTSURU_OBS_FILTER_PREFIX),
  )
  const existingByName = new Map(existing.map((f) => [f.filterName!, f]))
  const desiredNames = new Set(filters.map((f) => f.name))

  await Promise.all(
    existing
      .filter(
        (old) => old.filterName && !desiredNames.has(old.filterName) && old.filterEnabled !== false,
      )
      .map((old) =>
        obs
          .call('SetSourceFilterEnabled', {
            sourceName: target,
            filterName: old.filterName!,
            filterEnabled: false,
          })
          .catch(() => {}),
      ),
  )

  await filters.reduce<Promise<void>>(async (chain, spec) => {
    await chain
    const prev = existingByName.get(spec.name)
    try {
      if (!prev) {
        if (!spec.enabled) return
        await obs.call('CreateSourceFilter', {
          sourceName: target,
          filterName: spec.name,
          filterKind: spec.kind,
          filterSettings: spec.settings as Record<string, never>,
        })
        appliedCount += 1
      } else if (prev.filterKind && prev.filterKind !== spec.kind) {
        await obs.call('RemoveSourceFilter', { sourceName: target, filterName: spec.name })
        if (spec.enabled) {
          await obs.call('CreateSourceFilter', {
            sourceName: target,
            filterName: spec.name,
            filterKind: spec.kind,
            filterSettings: spec.settings as Record<string, never>,
          })
          appliedCount += 1
        }
      } else {
        if (spec.enabled) {
          await obs.call('SetSourceFilterSettings', {
            sourceName: target,
            filterName: spec.name,
            filterSettings: spec.settings as Record<string, never>,
            overlay: false,
          })
          appliedCount += 1
        }
        await obs.call('SetSourceFilterEnabled', {
          sourceName: target,
          filterName: spec.name,
          filterEnabled: spec.enabled,
        })
      }
    } catch (err) {
      warnings.push(
        `滤镜「${spec.name}」写入失败: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }, Promise.resolve())

  return { appliedCount, warnings }
}

const DEFAULT_CAPABILITIES: ObsFilterCapabilitySnapshot = {
  filterKinds: [],
  hasShaderFilter: false,
  hasCompositeBlur: false,
  canStageLocalAssets: false,
}

const LS_ADDR_KEY = 'vtsuru:obs-scene:direct-address'
const LS_PWD_KEY = 'vtsuru:obs-scene:direct-password'

export function useObsLocalBridge() {
  const platform = usePlatform()
  const directObsRef = useRef<OBSWebSocket | null>(null)

  const [transport, setTransport] = useState<ObsBridgeTransport>('disconnected')
  const [connected, setConnected] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const [directAddress, setDirectAddressState] = useState(() => {
    try {
      return localStorage.getItem(LS_ADDR_KEY) || 'ws://127.0.0.1:4455'
    } catch {
      return 'ws://127.0.0.1:4455'
    }
  })
  const [directPassword, setDirectPasswordState] = useState(() => {
    try {
      return localStorage.getItem(LS_PWD_KEY) || ''
    } catch {
      return ''
    }
  })
  const [scenes, setScenes] = useState<string[]>([])
  const [currentScene, setCurrentScene] = useState('')
  const [baseWidth, setBaseWidth] = useState(1920)
  const [baseHeight, setBaseHeight] = useState(1080)
  const [sceneItems, setSceneItems] = useState<RpcObsSceneItemRef[]>([])
  const [filterCapabilities, setFilterCapabilities] =
    useState<ObsFilterCapabilitySnapshot>(DEFAULT_CAPABILITIES)

  const setDirectAddress = useCallback((addr: string) => {
    setDirectAddressState(addr)
    try {
      localStorage.setItem(LS_ADDR_KEY, addr)
    } catch {
      // Ignore storage error
    }
  }, [])

  const setDirectPassword = useCallback((pwd: string) => {
    setDirectPasswordState(pwd)
    try {
      localStorage.setItem(LS_PWD_KEY, pwd)
    } catch {
      // Ignore storage error
    }
  }, [])

  const refreshDirectScenes = useCallback(async (obs: OBSWebSocket) => {
    const res = await obs.call('GetSceneList')
    const nextScenes = (res.scenes ?? [])
      .map((s) => String((s as Record<string, unknown>).sceneName ?? ''))
      .filter(Boolean)
    setScenes(nextScenes)
    if (typeof res.currentProgramSceneName === 'string') {
      setCurrentScene(res.currentProgramSceneName)
    }
  }, [])

  const refreshFilterCapabilities = useCallback(async (): Promise<ObsFilterCapabilitySnapshot> => {
    const bridge = platform.liveBridge
    if (!directObsRef.current && bridge?.obsGetFilterCapabilities) {
      try {
        const caps = await bridge.obsGetFilterCapabilities()
        setFilterCapabilities(caps)
        return caps
      } catch {
        setFilterCapabilities(DEFAULT_CAPABILITIES)
        return DEFAULT_CAPABILITIES
      }
    }
    const obs = directObsRef.current
    if (obs) {
      try {
        const res = await obs.call('GetSourceFilterKindList')
        const filterKinds = Array.isArray(res.sourceFilterKinds)
          ? res.sourceFilterKinds.map((k) => String(k))
          : []
        const lowerSet = new Set(filterKinds.map((k) => k.toLowerCase()))
        const caps: ObsFilterCapabilitySnapshot = {
          filterKinds,
          hasShaderFilter: lowerSet.has('shader_filter'),
          hasCompositeBlur:
            lowerSet.has('obs_composite_blur') || lowerSet.has('composite_blur_filter'),
          canStageLocalAssets: false,
        }
        setFilterCapabilities(caps)
        return caps
      } catch {
        setFilterCapabilities(DEFAULT_CAPABILITIES)
        return DEFAULT_CAPABILITIES
      }
    }
    return DEFAULT_CAPABILITIES
  }, [platform.liveBridge])

  const disconnect = useCallback(async () => {
    if (directObsRef.current) {
      await directObsRef.current.disconnect().catch(() => {})
      directObsRef.current = null
    }
    setConnected(false)
    setTransport('disconnected')
    setScenes([])
    setCurrentScene('')
    setSceneItems([])
    setFilterCapabilities(DEFAULT_CAPABILITIES)
    setError('')
  }, [])

  const connectDirect = useCallback(
    async (addressOverride?: string, passwordOverride?: string): Promise<boolean> => {
      const addr = (addressOverride ?? directAddress).trim()
      const pwd = passwordOverride ?? directPassword
      if (!addr) {
        setError('请输入 OBS WebSocket 地址（例如 ws://127.0.0.1:4455）')
        return false
      }
      setConnecting(true)
      setError('')
      try {
        await disconnect()
        const obs = new OBSWebSocket()
        obs.on('CurrentProgramSceneChanged', (event) => {
          if (event?.sceneName) setCurrentScene(event.sceneName)
        })
        obs.on('SceneListChanged', () => {
          void refreshDirectScenes(obs).catch(() => {})
        })
        obs.on('ConnectionClosed', () => {
          if (directObsRef.current === obs) {
            directObsRef.current = null
            setConnected(false)
            setTransport('disconnected')
          }
        })
        await obs.connect(addr, pwd || undefined)
        directObsRef.current = obs
        setTransport('direct-ws')
        setConnected(true)

        const [videoSettings] = await Promise.all([
          obs.call('GetVideoSettings').catch(() => ({ baseWidth: 1920, baseHeight: 1080 })),
          refreshDirectScenes(obs),
          refreshFilterCapabilities(),
        ])
        if (typeof videoSettings.baseWidth === 'number' && videoSettings.baseWidth > 0) {
          setBaseWidth(videoSettings.baseWidth)
        }
        if (typeof videoSettings.baseHeight === 'number' && videoSettings.baseHeight > 0) {
          setBaseHeight(videoSettings.baseHeight)
        }
        return true
      } catch (err) {
        setError(err instanceof Error ? err.message : '直连 OBS WebSocket 失败')
        setConnected(false)
        setTransport('disconnected')
        return false
      } finally {
        setConnecting(false)
      }
    },
    [directAddress, directPassword, disconnect, refreshDirectScenes, refreshFilterCapabilities],
  )

  const testDesktopBridge = useCallback(async (): Promise<boolean> => {
    const bridge = platform.liveBridge
    if (!bridge?.obsGetStatus) return false
    setConnecting(true)
    setError('')
    try {
      const status = await bridge.obsGetStatus()
      if (!status.connected) throw new Error('桌面客户端尚未连接 OBS')
      const caps = (await bridge.obsGetFilterCapabilities?.()) ?? DEFAULT_CAPABILITIES
      await disconnect()
      setFilterCapabilities(caps)
      setScenes(status.scenes)
      setCurrentScene(status.currentScene)
      setBaseWidth(status.baseWidth)
      setBaseHeight(status.baseHeight)
      setTransport('client-rpc')
      setConnected(true)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : '桌面桥接探测失败')
      return false
    } finally {
      setConnecting(false)
    }
  }, [disconnect, platform.liveBridge])

  const refreshSceneItems = useCallback(
    async (sceneName?: string): Promise<RpcObsSceneItemRef[]> => {
      const target = sceneName || currentScene || scenes[0]
      if (!target) return []
      const obs = directObsRef.current
      const result = obs
        ? await fetchObsSceneItems(obs, target)
        : await platform.liveBridge?.obsGetSceneItems?.(target)
      if (!result) return []
      setSceneItems(result.items)
      return result.items
    },
    [currentScene, platform.liveBridge, scenes],
  )

  const switchObsScene = useCallback(
    async (sceneName: string): Promise<{ ok: boolean; message?: string }> => {
      const bridge = platform.liveBridge
      if (transport === 'client-rpc' && bridge?.obsSwitchScene) {
        try {
          await bridge.obsSwitchScene(sceneName)
          setCurrentScene(sceneName)
          return { ok: true }
        } catch (err) {
          return { ok: false, message: err instanceof Error ? err.message : '切换 OBS 场景失败' }
        }
      }
      const obs = directObsRef.current
      if (obs) {
        try {
          await obs.call('SetCurrentProgramScene', { sceneName })
          setCurrentScene(sceneName)
          return { ok: true }
        } catch (err) {
          return { ok: false, message: err instanceof Error ? err.message : '切换 OBS 场景失败' }
        }
      }
      return { ok: false, message: '未连接本地 OBS 或桌面客户端' }
    },
    [platform.liveBridge, transport],
  )

  const syncNativeFilters = useCallback(
    async (
      targetSourceName: string,
      filterConfig: ObsNativeFilterConfig | undefined,
    ): Promise<{ ok: boolean; appliedCount: number; warnings: string[]; message?: string }> => {
      const target = targetSourceName.trim()
      if (!target) {
        return { ok: false, appliedCount: 0, warnings: [], message: '请先指定 OBS 源或场景名称' }
      }
      const payloads = buildObsFilterPayloads(filterConfig)
      const bridge = platform.liveBridge
      if (transport === 'client-rpc' && bridge?.obsSyncFilters) {
        try {
          await bridge.obsSyncFilters({
            targetSourceName: target,
            managedPrefix: VTSURU_OBS_FILTER_PREFIX,
            filters: payloads,
          })
          return { ok: true, appliedCount: payloads.length, warnings: [] }
        } catch (err) {
          return {
            ok: false,
            appliedCount: 0,
            warnings: [],
            message: err instanceof Error ? err.message : '客户端桥接同步滤镜失败',
          }
        }
      }
      const obs = directObsRef.current
      if (obs) {
        try {
          const res = await syncFiltersViaDirectObs(obs, target, payloads)
          return { ok: true, appliedCount: res.appliedCount, warnings: res.warnings }
        } catch (err) {
          return {
            ok: false,
            appliedCount: 0,
            warnings: [],
            message: err instanceof Error ? err.message : 'OBS WebSocket 同步滤镜失败',
          }
        }
      }
      return {
        ok: false,
        appliedCount: 0,
        warnings: [],
        message: '未连接桌面客户端或本地 OBS WebSocket',
      }
    },
    [platform.liveBridge, transport],
  )

  const pushBrowserSource = useCallback(
    async (params: RpcObsUpsertBrowserSourceParams) => {
      const obs = directObsRef.current
      if (obs) return upsertObsBrowserSource(obs, params)
      try {
        const result = await platform.liveBridge?.obsUpsertBrowserSource?.(params)
        return result ?? { ok: false, message: '请先连接 OBS' }
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : '写入浏览器源失败' }
      }
    },
    [platform.liveBridge],
  )

  const syncSceneLayout = useCallback(
    async (params: RpcObsSyncSceneLayoutParams) => {
      const obs = directObsRef.current
      if (obs) return syncObsSceneLayout(obs, params)
      try {
        const result = await platform.liveBridge?.obsSyncSceneLayout?.(params)
        return result ?? { ok: false, message: '请先连接 OBS' }
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : '同步分层布局失败' }
      }
    },
    [platform.liveBridge],
  )

  useEffect(() => {
    return () => {
      void directObsRef.current?.disconnect().catch(() => {})
      directObsRef.current = null
    }
  }, [])

  const hasBridge = connected

  return {
    transport,
    connected,
    hasBridge,
    connecting,
    error,
    directAddress,
    setDirectAddress,
    directPassword,
    setDirectPassword,
    scenes,
    currentScene,
    baseWidth,
    baseHeight,
    sceneItems,
    filterCapabilities,
    connectDirect,
    testDesktopBridge,
    disconnect,
    refreshFilterCapabilities,
    refreshSceneItems,
    switchObsScene,
    syncNativeFilters,
    pushBrowserSource,
    syncSceneLayout,
  }
}

export type ObsLocalBridgeHandle = ReturnType<typeof useObsLocalBridge>
