import { unwrapOk } from '@vtsuru/api'
import {
  getApiObsSceneId,
  getApiObsSceneList,
  postApiObsSceneIdSwitchScene,
} from '@vtsuru/api/generated/obs-scene'
import {
  fetchObsSceneItems,
  syncObsSceneLayout,
  upsertObsBrowserSource,
} from '@vtsuru/platform/obs-layout'
import type {
  RpcObsFilterCapabilities,
  RpcObsSceneItemRef,
  RpcObsSceneItemsResult,
  RpcObsStageFilterAssetParams,
  RpcObsStageFilterAssetResult,
  RpcObsStatus,
  RpcObsSyncFiltersParams,
  RpcObsSyncFiltersResult,
  RpcObsSyncSceneLayoutParams,
  RpcObsSyncSceneLayoutResult,
  RpcObsUpsertBrowserSourceParams,
  RpcObsUpsertBrowserSourceResult,
} from '@vtsuru/platform/rpc'
import { normalizeSceneDocument, type ObsSceneItem } from '@vtsuru/scene-core/obs-scene'
import type OBSWebSocket from 'obs-websocket-js'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import {
  fetchObsFilterCapabilities,
  stageObsFilterAssetLocally,
  syncObsSourceFilters,
} from '../obs/obsHelpers'
import { isTauriRuntime } from '../tauri/runtime'
import { desktopKvGet, desktopKvSet } from '../tauri/storage'
import { desktopAuthStore } from './desktopAuthStore'

interface ObsPerfStats {
  cpuUsage: number
  memoryUsage: number
  fps: number
  averageRenderTimeMs: number
  renderSkippedFrames: number
  renderTotalFrames: number
  outputSkippedFrames: number
  outputTotalFrames: number
  bitrateKbps: number
}

interface ObsAudioInputState {
  name: string
  kind: string
  muted: boolean
  volumeDb: number
  volumeMul: number
  level: number
}

export interface ObsSceneAutomationConfig {
  startScene: string
  stopScene: string
  waitingScene: string
  autoSwitchEnabled: boolean
  autoToggleStream: boolean
}

interface CloudObsSceneProjectSummary {
  id: number
  name: string
  shareKey: string
  activeSceneId?: string | null
  subScenes: Array<Pick<ObsSceneItem, 'id' | 'name' | 'obsSceneBinding'>>
}

const OBS_CFG_KEY = 'webfetcher.obsConfig'
const OBS_SCENE_CFG_KEY = 'webfetcher.obsSceneConfig'

interface ObsStoreState {
  address: string
  password: string
  connected: boolean
  connecting: boolean
  error: string
  autoReconnect: boolean
  streamActive: boolean
  recordActive: boolean
  recordPaused: boolean
  virtualCamActive: boolean
  replayBufferActive: boolean
  scenes: string[]
  currentScene: string
  profiles: string[]
  currentProfile: string
  sceneCollections: string[]
  currentSceneCollection: string
  baseWidth: number
  baseHeight: number
  sceneItems: RpcObsSceneItemRef[]
  audioInputs: ObsAudioInputState[]
  stats: ObsPerfStats
  sceneConfig: ObsSceneAutomationConfig
  cloudProjects: CloudObsSceneProjectSummary[]
  selectedCloudProjectId: number | null
  init: () => Promise<void>
  setCredentials: (address: string, password: string) => Promise<void>
  setSceneConfig: (patch: Partial<ObsSceneAutomationConfig>) => Promise<void>
  connect: (address?: string, password?: string) => Promise<boolean>
  disconnect: () => Promise<void>
  refreshAll: () => Promise<void>
  switchScene: (sceneName: string) => Promise<{ ok: boolean; message?: string }>
  switchProfile: (profileName: string) => Promise<void>
  switchSceneCollection: (collectionName: string) => Promise<void>
  toggleStream: (streaming?: boolean) => Promise<{ ok: boolean; message?: string }>
  toggleRecord: (recording?: boolean) => Promise<{ ok: boolean; message?: string }>
  pauseRecord: (paused?: boolean) => Promise<{ ok: boolean; message?: string }>
  toggleVirtualCam: (active?: boolean) => Promise<{ ok: boolean; message?: string }>
  toggleReplayBuffer: (active?: boolean) => Promise<{ ok: boolean; message?: string }>
  saveReplayBuffer: () => Promise<{ ok: boolean; savedPath?: string; message: string }>
  setSourceVisible: (
    sceneName: string,
    sourceName: string,
    visible: boolean,
  ) => Promise<{ ok: boolean; message?: string }>
  setSourceFilterEnabled: (
    sourceName: string,
    filterName: string,
    enabled: boolean,
  ) => Promise<void>
  setInputMute: (inputName: string, muted?: boolean) => Promise<void>
  setInputVolume: (inputName: string, volumeMul: number) => Promise<void>
  captureScreenshot: (sourceName: string, width?: number, height?: number) => Promise<string | null>
  inspectPreflight: () => Promise<{ streamReady: boolean; scenes: string[] }>
  setStreamServiceSettings: (server: string, key: string) => Promise<void>
  insertVtsCaptureSource: (mode: 'spout' | 'ndi' | 'game', sceneName?: string) => Promise<void>
  getStatusSnapshot: () => RpcObsStatus
  getSceneItemsSnapshot: (sceneName?: string) => Promise<RpcObsSceneItemsResult>
  upsertBrowserSource: (
    params: RpcObsUpsertBrowserSourceParams,
  ) => Promise<RpcObsUpsertBrowserSourceResult>
  syncLayout: (params: RpcObsSyncSceneLayoutParams) => Promise<RpcObsSyncSceneLayoutResult>
  getFilterCapabilities: () => Promise<RpcObsFilterCapabilities>
  syncFilters: (params: RpcObsSyncFiltersParams) => Promise<RpcObsSyncFiltersResult>
  stageFilterAsset: (params: RpcObsStageFilterAssetParams) => Promise<RpcObsStageFilterAssetResult>
  refreshCloudProjects: () => Promise<void>
  switchCloudSubScene: (projectId: number, subSceneId: string) => Promise<void>
}

let obsClient: OBSWebSocket | null = null
let statsPollTimer: ReturnType<typeof setInterval> | null = null
let prevBytesSent = 0
let prevBytesTs = 0

const sceneChangeListeners = new Set<(sceneName: string) => void>()
const statusChangeListeners = new Set<(status: RpcObsStatus) => void>()
const volumeListeners = new Map<string, Set<(level: number) => void>>()

export function subscribeObsSceneChanged(fn: (sceneName: string) => void): () => void {
  sceneChangeListeners.add(fn)
  return () => sceneChangeListeners.delete(fn)
}

export function subscribeObsStatusChanged(fn: (status: RpcObsStatus) => void): () => void {
  statusChangeListeners.add(fn)
  return () => statusChangeListeners.delete(fn)
}

export function subscribeObsInputVolume(
  inputName: string,
  fn: (level: number) => void,
): () => void {
  const bucket = volumeListeners.get(inputName) ?? new Set()
  bucket.add(fn)
  volumeListeners.set(inputName, bucket)
  return () => {
    bucket.delete(fn)
    if (bucket.size === 0) volumeListeners.delete(inputName)
  }
}

function emitStatus() {
  const snap = obsStore.getState().getStatusSnapshot()
  for (const fn of statusChangeListeners) fn(snap)
}

export const obsStore = createStore<ObsStoreState>((set, get) => ({
  address: 'ws://127.0.0.1:4455',
  password: '',
  connected: false,
  connecting: false,
  error: '',
  autoReconnect: true,
  streamActive: false,
  recordActive: false,
  recordPaused: false,
  virtualCamActive: false,
  replayBufferActive: false,
  scenes: [],
  currentScene: '',
  profiles: [],
  currentProfile: '',
  sceneCollections: [],
  currentSceneCollection: '',
  baseWidth: 1920,
  baseHeight: 1080,
  sceneItems: [],
  audioInputs: [],
  stats: {
    cpuUsage: 0,
    memoryUsage: 0,
    fps: 60,
    averageRenderTimeMs: 0,
    renderSkippedFrames: 0,
    renderTotalFrames: 0,
    outputSkippedFrames: 0,
    outputTotalFrames: 0,
    bitrateKbps: 0,
  },
  sceneConfig: {
    startScene: '',
    stopScene: '',
    waitingScene: '',
    autoSwitchEnabled: false,
    autoToggleStream: false,
  },
  cloudProjects: [],
  selectedCloudProjectId: null,

  async init() {
    const [cfg, sceneCfg] = await Promise.all([
      desktopKvGet<{ address?: string; password?: string }>(OBS_CFG_KEY),
      desktopKvGet<Partial<ObsSceneAutomationConfig>>(OBS_SCENE_CFG_KEY),
    ])
    set((s) => ({
      address: cfg?.address || s.address,
      password: cfg?.password || '',
      sceneConfig: { ...s.sceneConfig, ...sceneCfg },
    }))
    if (desktopAuthStore.getState().isDemoMode) {
      set({
        connected: true,
        scenes: ['主舞台', '歌会近景', '聊天全屏', '开播等待'],
        currentScene: '主舞台',
        profiles: ['VTsuru默认配置'],
        currentProfile: 'VTsuru默认配置',
        sceneCollections: ['日常直播场景集'],
        currentSceneCollection: '日常直播场景集',
        audioInputs: [
          {
            name: '麦克风/Aux',
            kind: 'wasapi_input_capture',
            muted: false,
            volumeDb: -2,
            volumeMul: 0.8,
            level: 0.42,
          },
          {
            name: '桌面音频',
            kind: 'wasapi_output_capture',
            muted: false,
            volumeDb: -6,
            volumeMul: 0.5,
            level: 0.28,
          },
        ],
        sceneItems: [
          {
            sceneItemId: 1,
            sourceName: 'VTsuru 场景槽位',
            inputKind: 'browser_source',
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
            rotation: 0,
            enabled: true,
          },
          {
            sceneItemId: 2,
            sourceName: 'VTube Studio Spout2',
            inputKind: 'spout_capture',
            x: 560,
            y: 120,
            width: 800,
            height: 960,
            rotation: 0,
            enabled: true,
          },
        ],
      })
    }
    void get().refreshCloudProjects()
  },

  async setCredentials(address, password) {
    set({ address, password })
    await desktopKvSet(OBS_CFG_KEY, { address, password })
  },

  async setSceneConfig(patch) {
    const next = { ...get().sceneConfig, ...patch }
    set({ sceneConfig: next })
    await desktopKvSet(OBS_SCENE_CFG_KEY, next)
  },

  async connect(overrideAddr, overridePwd) {
    const address = (overrideAddr ?? get().address).trim()
    const password = overridePwd ?? get().password
    await get().setCredentials(address, password)

    if (desktopAuthStore.getState().isDemoMode) {
      set({ connected: true, connecting: false, error: '' })
      emitStatus()
      return true
    }

    await get().disconnect()
    set({ connecting: true, error: '' })
    try {
      const { default: ObsWs, EventSubscription } = await import('obs-websocket-js')
      const obs = new ObsWs()
      await obs.connect(address, password || undefined, {
        rpcVersion: 1,
        eventSubscriptions: EventSubscription.All | EventSubscription.InputVolumeMeters,
      })
      obsClient = obs

      obs.on('ConnectionClosed', () => {
        if (obsClient === obs) {
          obsClient = null
          if (statsPollTimer) {
            clearInterval(statsPollTimer)
            statsPollTimer = null
          }
          set({ connected: false, connecting: false })
          emitStatus()
        }
      })

      obs.on('CurrentProgramSceneChanged', (ev) => {
        set({ currentScene: ev.sceneName })
        for (const fn of sceneChangeListeners) fn(ev.sceneName)
        emitStatus()
        void get().getSceneItemsSnapshot(ev.sceneName)
      })

      obs.on('SceneListChanged', (ev) => {
        const nextScenes = (ev.scenes ?? [])
          .map((s) => String((s as Record<string, unknown>).sceneName ?? ''))
          .filter(Boolean)
        set({ scenes: nextScenes })
        emitStatus()
      })

      obs.on('StreamStateChanged', (ev) => {
        set({ streamActive: ev.outputActive })
        emitStatus()
      })

      obs.on('RecordStateChanged', (ev) => {
        set({
          recordActive: ev.outputActive,
          recordPaused: ev.outputState === 'OBS_WEBSOCKET_OUTPUT_PAUSED',
        })
        emitStatus()
      })

      obs.on('ReplayBufferStateChanged', (ev) => {
        set({ replayBufferActive: ev.outputActive })
        emitStatus()
      })

      obs.on('InputMuteStateChanged', (ev) => {
        set((s) => ({
          audioInputs: s.audioInputs.map((a) =>
            a.name === ev.inputName ? { ...a, muted: ev.inputMuted } : a,
          ),
        }))
      })

      obs.on('InputVolumeChanged', (ev) => {
        set((s) => ({
          audioInputs: s.audioInputs.map((a) =>
            a.name === ev.inputName
              ? { ...a, volumeDb: ev.inputVolumeDb, volumeMul: ev.inputVolumeMul }
              : a,
          ),
        }))
      })

      obs.on('InputVolumeMeters', (ev) => {
        const inputs = (ev.inputs ?? []) as Array<{
          inputName?: string
          inputLevelsMul?: number[][]
        }>
        const levelsMap = new Map<string, number>()
        for (const inp of inputs) {
          if (!inp.inputName) continue
          const peak = Math.max(...(inp.inputLevelsMul?.flat() ?? [0]))
          levelsMap.set(inp.inputName, Math.min(1, Math.max(0, peak)))
          const listeners = volumeListeners.get(inp.inputName)
          if (listeners) {
            for (const fn of listeners) fn(Math.min(1, Math.max(0, peak)))
          }
        }
        if (levelsMap.size > 0) {
          set((s) => ({
            audioInputs: s.audioInputs.map((a) =>
              levelsMap.has(a.name) ? { ...a, level: levelsMap.get(a.name)! } : a,
            ),
          }))
        }
      })

      set({ connected: true, connecting: false, error: '' })
      await get().refreshAll()

      statsPollTimer = setInterval(() => {
        if (!obsClient) return
        void (async () => {
          try {
            const [st, stream] = await Promise.all([
              obsClient!.call('GetStats'),
              obsClient!.call('GetStreamStatus'),
            ])
            const now = Date.now()
            let kbps = 0
            if (prevBytesTs > 0 && now > prevBytesTs && stream.outputBytes >= prevBytesSent) {
              kbps = Math.round(
                ((stream.outputBytes - prevBytesSent) * 8) / ((now - prevBytesTs) / 1000) / 1000,
              )
            }
            prevBytesSent = stream.outputBytes
            prevBytesTs = now

            set({
              streamActive: stream.outputActive,
              stats: {
                cpuUsage: st.cpuUsage ?? 0,
                memoryUsage: st.memoryUsage ?? 0,
                fps: st.activeFps ?? 0,
                averageRenderTimeMs: st.averageFrameRenderTime ?? 0,
                renderSkippedFrames: st.renderSkippedFrames ?? 0,
                renderTotalFrames: st.renderTotalFrames ?? 0,
                outputSkippedFrames: st.outputSkippedFrames ?? 0,
                outputTotalFrames: st.outputTotalFrames ?? 0,
                bitrateKbps: kbps,
              },
            })
          } catch {
            // ignore poll tick error
          }
        })()
      }, 2000)

      emitStatus()
      return true
    } catch (err) {
      obsClient = null
      const msg = err instanceof Error ? err.message : '连接 OBS WebSocket 失败'
      set({ connected: false, connecting: false, error: msg })
      emitStatus()
      return false
    }
  },

  async disconnect() {
    if (statsPollTimer) {
      clearInterval(statsPollTimer)
      statsPollTimer = null
    }
    const client = obsClient
    obsClient = null
    if (client) {
      await client.disconnect().catch(() => {})
    }
    set({ connected: false, connecting: false })
    emitStatus()
  },

  async refreshAll() {
    if (!obsClient) return
    const [sceneList, profilesRes, collRes, videoRes, inputsRes, streamRes, recordRes, replayRes] =
      await Promise.all([
        obsClient.call('GetSceneList'),
        obsClient.call('GetProfileList').catch(() => null),
        obsClient.call('GetSceneCollectionList').catch(() => null),
        obsClient.call('GetVideoSettings').catch(() => null),
        obsClient.call('GetInputList').catch(() => null),
        obsClient.call('GetStreamStatus').catch(() => null),
        obsClient.call('GetRecordStatus').catch(() => null),
        obsClient.call('GetReplayBufferStatus').catch(() => null),
      ])

    const scenes = (sceneList.scenes ?? [])
      .map((s) => String((s as Record<string, unknown>).sceneName ?? ''))
      .filter(Boolean)
    const currentScene = sceneList.currentProgramSceneName || scenes[0] || ''
    const baseWidth = videoRes?.baseWidth || 1920
    const baseHeight = videoRes?.baseHeight || 1080

    const rawInputs = (inputsRes?.inputs ?? []) as Array<{
      inputName?: string
      inputKind?: string
    }>
    const audioInputs: ObsAudioInputState[] = []
    for (const inp of rawInputs) {
      const name = inp.inputName || ''
      if (!name) continue
      const [muteRes, volRes] = await Promise.all([
        obsClient.call('GetInputMute', { inputName: name }).catch(() => null),
        obsClient.call('GetInputVolume', { inputName: name }).catch(() => null),
      ])
      if (muteRes !== null || volRes !== null) {
        audioInputs.push({
          name,
          kind: inp.inputKind || 'unknown',
          muted: Boolean(muteRes?.inputMuted),
          volumeDb: volRes?.inputVolumeDb ?? 0,
          volumeMul: volRes?.inputVolumeMul ?? 1,
          level: 0,
        })
      }
    }

    set({
      scenes,
      currentScene,
      profiles: profilesRes?.profiles ?? [],
      currentProfile: profilesRes?.currentProfileName ?? '',
      sceneCollections: collRes?.sceneCollections ?? [],
      currentSceneCollection: collRes?.currentSceneCollectionName ?? '',
      baseWidth,
      baseHeight,
      audioInputs,
      streamActive: Boolean(streamRes?.outputActive),
      recordActive: Boolean(recordRes?.outputActive),
      recordPaused: Boolean(recordRes?.outputPaused),
      replayBufferActive: Boolean(replayRes?.outputActive),
    })

    if (currentScene) {
      await get().getSceneItemsSnapshot(currentScene)
    }
    emitStatus()
  },

  async switchScene(sceneName) {
    if (desktopAuthStore.getState().isDemoMode) {
      set({ currentScene: sceneName })
      for (const fn of sceneChangeListeners) fn(sceneName)
      emitStatus()
      return { ok: true, message: `已切换演示场景: ${sceneName}` }
    }
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    await obsClient.call('SetCurrentProgramScene', { sceneName })
    set({ currentScene: sceneName })
    return { ok: true }
  },

  async switchProfile(profileName) {
    if (!obsClient) return
    await obsClient.call('SetCurrentProfile', { profileName })
    set({ currentProfile: profileName })
  },

  async switchSceneCollection(collectionName) {
    if (!obsClient) return
    await obsClient.call('SetCurrentSceneCollection', { sceneCollectionName: collectionName })
    set({ currentSceneCollection: collectionName })
    await get().refreshAll()
  },

  async toggleStream(streaming) {
    if (desktopAuthStore.getState().isDemoMode) {
      const next = streaming ?? !get().streamActive
      set({ streamActive: next })
      emitStatus()
      return { ok: true, message: next ? '演示推流已开启' : '演示推流已停止' }
    }
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    const target = streaming ?? !get().streamActive
    await obsClient.call(target ? 'StartStream' : 'StopStream')
    set({ streamActive: target })
    return { ok: true }
  },

  async toggleRecord(recording) {
    if (desktopAuthStore.getState().isDemoMode) {
      const next = recording ?? !get().recordActive
      set({ recordActive: next, recordPaused: false })
      return { ok: true }
    }
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    const target = recording ?? !get().recordActive
    await obsClient.call(target ? 'StartRecord' : 'StopRecord')
    set({ recordActive: target })
    return { ok: true }
  },

  async pauseRecord(paused) {
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    const target = paused ?? !get().recordPaused
    await obsClient.call(target ? 'PauseRecord' : 'ResumeRecord')
    set({ recordPaused: target })
    return { ok: true }
  },

  async toggleVirtualCam(active) {
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    const target = active ?? !get().virtualCamActive
    await obsClient.call(target ? 'StartVirtualCam' : 'StopVirtualCam')
    set({ virtualCamActive: target })
    return { ok: true }
  },

  async toggleReplayBuffer(active) {
    if (desktopAuthStore.getState().isDemoMode) {
      set({ replayBufferActive: active ?? !get().replayBufferActive })
      return { ok: true }
    }
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    const target = active ?? !get().replayBufferActive
    await obsClient.call(target ? 'StartReplayBuffer' : 'StopReplayBuffer')
    set({ replayBufferActive: target })
    return { ok: true }
  },

  async saveReplayBuffer() {
    if (desktopAuthStore.getState().isDemoMode) {
      return { ok: true, savedPath: 'C:/Videos/Replay_Demo.mp4', message: '已模拟保存回放切片' }
    }
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    await obsClient.call('SaveReplayBuffer')
    const last = await obsClient.call('GetLastReplayBufferReplay').catch(() => null)
    return {
      ok: true,
      savedPath: last?.savedReplayPath,
      message: last?.savedReplayPath ? `已保存回放: ${last.savedReplayPath}` : '已触发保存回放',
    }
  },

  async setSourceVisible(sceneName, sourceName, visible) {
    if (desktopAuthStore.getState().isDemoMode) {
      set((s) => ({
        sceneItems: s.sceneItems.map((i) =>
          i.sourceName === sourceName ? { ...i, enabled: visible } : i,
        ),
      }))
      return { ok: true }
    }
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    const items = await fetchObsSceneItems(obsClient, sceneName)
    const found = items.items.find((i) => i.sourceName === sourceName)
    if (!found) return { ok: false, message: `未找到源 ${sourceName}` }
    await obsClient.call('SetSceneItemEnabled', {
      sceneName,
      sceneItemId: found.sceneItemId,
      sceneItemEnabled: visible,
    })
    await get().getSceneItemsSnapshot(sceneName)
    return { ok: true }
  },

  async setSourceFilterEnabled(sourceName, filterName, enabled) {
    if (!obsClient) throw new Error('OBS 未连接')
    await obsClient.call('SetSourceFilterEnabled', {
      sourceName,
      filterName,
      filterEnabled: enabled,
    })
  },

  async setInputMute(inputName, muted) {
    const prev = get().audioInputs.find((a) => a.name === inputName)
    const nextMuted = muted ?? !prev?.muted
    set((s) => ({
      audioInputs: s.audioInputs.map((a) =>
        a.name === inputName ? { ...a, muted: nextMuted } : a,
      ),
    }))
    if (obsClient) {
      await obsClient.call('SetInputMute', { inputName, inputMuted: nextMuted })
    }
  },

  async setInputVolume(inputName, volumeMul) {
    const clamped = Math.max(0, Math.min(1, volumeMul))
    set((s) => ({
      audioInputs: s.audioInputs.map((a) =>
        a.name === inputName ? { ...a, volumeMul: clamped } : a,
      ),
    }))
    if (obsClient) {
      await obsClient.call('SetInputVolume', { inputName, inputVolumeMul: clamped })
    }
  },

  async captureScreenshot(sourceName, width = 480, height = 270) {
    if (!obsClient) return null
    const res = await obsClient
      .call('GetSourceScreenshot', {
        sourceName,
        imageFormat: 'png',
        imageWidth: width,
        imageHeight: height,
      })
      .catch(() => null)
    return res?.imageData ?? null
  },

  async inspectPreflight() {
    const client = obsClient
    if (!get().connected) throw new Error('OBS 未连接')
    if (desktopAuthStore.getState().isDemoMode) {
      return { streamReady: true, scenes: get().scenes }
    }
    if (!client) throw new Error('OBS 未连接')
    const [stream, sceneList] = await Promise.all([
      client.call('GetStreamServiceSettings'),
      client.call('GetSceneList'),
    ])
    if (client !== obsClient) throw new Error('OBS 连接已变化，请重新检查')
    const { server, key } = stream.streamServiceSettings
    return {
      streamReady: Boolean(server && key),
      scenes: sceneList.scenes.map((scene) => String(scene.sceneName)),
    }
  },

  async setStreamServiceSettings(server, key) {
    if (!obsClient) throw new Error('OBS 未连接')
    await obsClient.call('SetStreamServiceSettings', {
      streamServiceType: 'rtmp_custom',
      streamServiceSettings: { server, key },
    })
  },

  async insertVtsCaptureSource(mode, sceneName) {
    const targetScene = sceneName || get().currentScene
    if (!targetScene) throw new Error('未选择目标 OBS 场景')
    if (!obsClient) throw new Error('OBS 未连接')
    const kind = mode === 'spout' ? 'spout_capture' : mode === 'ndi' ? 'ndi_source' : 'game_capture'
    const name =
      mode === 'spout' ? 'VTS Spout2 捕获' : mode === 'ndi' ? 'VTS NDI 捕获' : 'VTS 游戏捕获'
    await obsClient.call('CreateInput', {
      sceneName: targetScene,
      inputName: name,
      inputKind: kind,
      inputSettings:
        mode === 'game'
          ? { allow_transparency: true, capture_mode: 'window' }
          : ({} as Record<string, never>),
      sceneItemEnabled: true,
    })
    await get().getSceneItemsSnapshot(targetScene)
  },

  getStatusSnapshot() {
    const s = get()
    return {
      connected: s.connected,
      address: s.address,
      scenes: s.scenes,
      currentScene: s.currentScene,
      baseWidth: s.baseWidth,
      baseHeight: s.baseHeight,
      streaming: s.streamActive,
      recording: s.recordActive,
      recordPaused: s.recordPaused,
      virtualCamActive: s.virtualCamActive,
      replayBufferActive: s.replayBufferActive,
      fps: s.stats.fps,
      kbps: s.stats.bitrateKbps,
    }
  },

  async getSceneItemsSnapshot(sceneName) {
    const target = sceneName || get().currentScene
    if (!obsClient || !target) {
      return {
        sceneName: target,
        baseWidth: get().baseWidth,
        baseHeight: get().baseHeight,
        items: get().sceneItems,
      }
    }
    const res = await fetchObsSceneItems(obsClient, target)
    set({
      baseWidth: res.baseWidth,
      baseHeight: res.baseHeight,
      sceneItems: res.items,
    })
    return res
  },

  async upsertBrowserSource(params) {
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    return upsertObsBrowserSource(obsClient, params)
  },

  async syncLayout(params) {
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    return syncObsSceneLayout(obsClient, params)
  },

  async getFilterCapabilities() {
    if (!obsClient) {
      return {
        filterKinds: ['color_filter_v2', 'color_grade_filter'],
        hasShaderFilter: false,
        hasCompositeBlur: false,
        canStageLocalAssets: isTauriRuntime(),
      }
    }
    return fetchObsFilterCapabilities(obsClient, isTauriRuntime())
  },

  async syncFilters(params) {
    if (!obsClient) return { ok: false, message: 'OBS 未连接' }
    return syncObsSourceFilters(obsClient, params)
  },

  stageFilterAsset(params) {
    return stageObsFilterAssetLocally(params)
  },

  async refreshCloudProjects() {
    if (desktopAuthStore.getState().isDemoMode) {
      set({
        cloudProjects: [
          {
            id: 1,
            name: '日常歌回大舞台',
            shareKey: 'demo-scene-key',
            activeSceneId: 'main-stage',
            subScenes: [
              { id: 'main-stage', name: '主舞台', obsSceneBinding: '主舞台' },
              { id: 'break-scene', name: '中场休息', obsSceneBinding: '开播等待' },
            ],
          },
        ],
        selectedCloudProjectId: 1,
      })
      return
    }
    if (!desktopAuthStore.getState().account) return
    try {
      const list = unwrapOk(await getApiObsSceneList()) ?? []
      const cloudProjects = await Promise.all(
        list.map(async ({ id }) => {
          const { name, shareKey, activeSceneId, publishedJson, draftJson } = unwrapOk(
            await getApiObsSceneId(id),
          )
          const document = normalizeSceneDocument(JSON.parse(publishedJson || draftJson))
          const sceneArray = document?.sceneOrder.map((sceneId) => document.scenes[sceneId]!) ?? []
          return {
            id,
            name,
            shareKey,
            activeSceneId,
            subScenes: sceneArray.map((sc) => ({
              id: sc.id,
              name: sc.name,
              obsSceneBinding: sc.obsSceneBinding,
            })),
          }
        }),
      )
      set((state) => ({
        cloudProjects,
        selectedCloudProjectId:
          cloudProjects.find((p) => p.id === state.selectedCloudProjectId)?.id ??
          cloudProjects[0]?.id ??
          null,
      }))
    } catch {
      // ignore
    }
  },

  async switchCloudSubScene(projectId, subSceneId) {
    if (desktopAuthStore.getState().isDemoMode) {
      const proj = get().cloudProjects.find((p) => p.id === projectId)
      const target = proj?.subScenes.find((sc) => sc.id === subSceneId)
      set((s) => ({
        selectedCloudProjectId: projectId,
        cloudProjects: s.cloudProjects.map((p) =>
          p.id === projectId ? { ...p, activeSceneId: subSceneId } : p,
        ),
      }))
      if (target?.obsSceneBinding && get().connected) {
        await get().switchScene(target.obsSceneBinding)
      }
      return
    }
    const { activeSceneId } = unwrapOk(
      await postApiObsSceneIdSwitchScene(projectId, { sceneId: subSceneId }),
    )
    set((state) => ({
      selectedCloudProjectId: projectId,
      cloudProjects: state.cloudProjects.map((project) =>
        project.id === projectId ? { ...project, activeSceneId } : project,
      ),
    }))
    const proj = get().cloudProjects.find((p) => p.id === projectId)
    const target = proj?.subScenes.find((sc) => sc.id === activeSceneId)
    if (target?.obsSceneBinding && get().connected) {
      await get().switchScene(target.obsSceneBinding)
    }
  },
}))

export function useObsStore<T>(selector: (state: ObsStoreState) => T): T {
  return useStore(obsStore, selector)
}
