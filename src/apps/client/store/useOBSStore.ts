import OBSWebSocket, { EventSubscription } from 'obs-websocket-js'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import { fetchObsFilterCapabilities, syncObsSourceFilters } from '@/shared/obs/obsWebsocketFilters'
import {
  fetchObsSceneItems,
  fetchObsSourceScreenshot,
  fetchObsVideoCanvasSize,
  syncObsSceneLayout,
  upsertObsBrowserSource,
} from '@/shared/obs/obsWebsocketScene'
import type {
  RpcObsFilterCapabilities,
  RpcObsSceneItemsResult,
  RpcObsSourceScreenshotParams,
  RpcObsSourceScreenshotResult,
  RpcObsSyncFiltersParams,
  RpcObsSyncFiltersResult,
  RpcObsSyncSceneLayoutParams,
  RpcObsSyncSceneLayoutResult,
  RpcObsUpsertBrowserSourceParams,
  RpcObsUpsertBrowserSourceResult,
} from '@/shared/rpc/contract'

import { formatClientError, getClientErrorMessage } from '@/apps/client/utils/clientError'
import { useTauriStore } from './useTauriStore'

// OBS配置接口
export interface ObsConfigState {
  address: string
  password?: string
}

// 场景配置接口
export interface ObsSceneConfig {
  startScene?: string // 开播场景
  stopScene?: string // 下播场景
  waitingScene?: string // 等待场景
  autoSwitchEnabled: boolean // 是否启用自动切换
  autoToggleStream: boolean // 是否在开播下播后自动切换OBS推流状态
}

// OBS统计信息接口
export interface ObsStats {
  cpuUsage: number | null
  memoryUsage: number | null
  fps: number | null
  averageRenderTimeMs: number | null
  renderSkippedFrames: number | null
  renderTotalFrames: number | null
  outputSkippedFrames: number | null
  outputTotalFrames: number | null
  bitrateKbps: number | null
}

export interface ObsInputVolume {
  inputName: string
  volume: number
  muted: boolean
}

export type ObsAudioTrackNumber = '1' | '2' | '3' | '4' | '5' | '6'
export type ObsAudioTrackFlags = Record<ObsAudioTrackNumber, boolean>
export type ObsAudioMonitorType =
  | 'OBS_MONITORING_TYPE_NONE'
  | 'OBS_MONITORING_TYPE_MONITOR_ONLY'
  | 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT'

export interface ObsAudioInputDetail {
  inputName: string
  inputKind: string
  muted: boolean
  volumeMul: number
  tracks: ObsAudioTrackFlags
  monitorType: ObsAudioMonitorType
  isDesktopAudio: boolean
  isProcessCapture: boolean
  windowSpec: string | null
}

export const useOBSStore = defineStore('obs', () => {
  // 基础配置
  const OBS_CONFIG_KEY = 'webfetcher.obsConfig'
  const OBS_SCENE_CONFIG_KEY = 'webfetcher.obsSceneConfig'
  const tauriStore = useTauriStore()

  // 连接状态
  const obsAddress = ref('ws://127.0.0.1:4455')
  const obsPassword = ref('')
  const obsConnected = ref(false)
  const obsConnecting = ref(false)
  const obsError = ref('')
  const obsAutoReconnect = ref(false)

  // 推流状态
  const obsStreamActive = ref(false)
  const obsStreamReconnecting = ref(false)
  const isTogglingObsStream = ref(false)

  // 统计信息
  const obsStats = ref<ObsStats>({
    cpuUsage: null,
    memoryUsage: null,
    fps: null,
    averageRenderTimeMs: null,
    renderSkippedFrames: null,
    renderTotalFrames: null,
    outputSkippedFrames: null,
    outputTotalFrames: null,
    bitrateKbps: null,
  })

  // 场景控制
  const obsScenes = ref<string[]>([])
  const currentObsScene = ref('')
  const obsProfiles = ref<string[]>([])
  const currentObsProfile = ref('')
  const obsSceneCollections = ref<string[]>([])
  const currentObsSceneCollection = ref('')
  const obsReplayBufferActive = ref(false)
  const obsAudioStates = ref<Record<string, { muted: boolean; volumeMul: number }>>({})
  const isSwitchingScene = ref(false)
  const obsSceneError = ref('')
  const obsSceneConfig = ref<ObsSceneConfig>({
    autoSwitchEnabled: false,
    autoToggleStream: true, // 默认开启
  })

  const obsInputs = ref<string[]>([])
  const volumeSubscribers = new Set<(sample: ObsInputVolume) => void>()
  const inputMuted = new Map<string, boolean>()
  let inputGeneration = 0

  function emitVolume(sample: ObsInputVolume) {
    for (const subscriber of volumeSubscribers) subscriber(sample)
  }

  async function fetchObsInputs() {
    const client = obs
    if (!client || !obsConnected.value) return
    const generation = ++inputGeneration
    const result = await client.call('GetInputList')
    if (generation !== inputGeneration || !obsConnected.value) return
    const names = result.inputs.map((input) => String(input.inputName))
    for (const name of inputMuted.keys())
      if (!names.includes(name)) {
        inputMuted.delete(name)
        emitVolume({ inputName: name, volume: 0, muted: true })
      }
    await Promise.all(
      names.map(async (inputName) => {
        // Unknown/non-audio inputs remain muted until OBS confirms their state.
        try {
          const [muteResult, volResult] = await Promise.all([
            client.call('GetInputMute', { inputName }),
            client.call('GetInputVolume', { inputName }).catch(() => ({ inputVolumeMul: 1 })),
          ])
          if (generation === inputGeneration) {
            inputMuted.set(inputName, muteResult.inputMuted)
            obsAudioStates.value = {
              ...obsAudioStates.value,
              [inputName]: {
                muted: muteResult.inputMuted,
                volumeMul: Number.isFinite(volResult.inputVolumeMul) ? volResult.inputVolumeMul : 1,
              },
            }
          }
        } catch (cause) {
          // OBS 604 (InputHasNoAudio) is expected for image/browser-only inputs.
          if (!(cause && typeof cause === 'object' && 'code' in cause && cause.code === 604)) throw cause
        }
      }),
    )
    if (generation === inputGeneration && obsConnected.value) {
      obsInputs.value = names.filter((name) => inputMuted.has(name))
    }
  }

  function subscribeInputVolume(subscriber: (sample: ObsInputVolume) => void) {
    volumeSubscribers.add(subscriber)
    if (obsConnected.value)
      obs?.reidentify({ eventSubscriptions: EventSubscription.All | EventSubscription.InputVolumeMeters })
    return () => {
      volumeSubscribers.delete(subscriber)
      if (!volumeSubscribers.size && obsConnected.value) obs?.reidentify({ eventSubscriptions: EventSubscription.All })
    }
  }

  // OBS实例和定时器
  let obs: OBSWebSocket | null = null
  let obsStatsTimer: number | null = null
  let obsReconnectTimer: number | null = null
  let lastObsBytes = 0
  let lastObsBytesTimestamp = 0

  // 初始化OBS实例
  function ensureObsInstance() {
    if (!obs) {
      obs = new OBSWebSocket()
      obs.on('InputVolumeMeters', (event) => {
        for (const input of event.inputs) {
          const name = String(input.inputName)
          const channels = input.inputLevelsMul as number[][]
          const rms = Math.max(0, ...channels.map((channel) => (Number.isFinite(channel[0]) ? channel[0] : 0)))
          const muted = inputMuted.get(name) ?? true
          emitVolume({ inputName: name, volume: muted ? 0 : Math.min(100, rms * 220), muted })
        }
      })
      obs.on('InputMuteStateChanged', (event) => {
        inputMuted.set(event.inputName, event.inputMuted)
        obsAudioStates.value = {
          ...obsAudioStates.value,
          [event.inputName]: {
            muted: event.inputMuted,
            volumeMul: obsAudioStates.value[event.inputName]?.volumeMul ?? 1,
          },
        }
        if (event.inputMuted) emitVolume({ inputName: event.inputName, volume: 0, muted: true })
      })
      obs.on('InputVolumeChanged', (event) => {
        obsAudioStates.value = {
          ...obsAudioStates.value,
          [event.inputName]: {
            muted: obsAudioStates.value[event.inputName]?.muted ?? inputMuted.get(event.inputName) ?? false,
            volumeMul: event.inputVolumeMul,
          },
        }
      })
      obs.on('CurrentProfileChanged', (event) => {
        if (event?.profileName) currentObsProfile.value = event.profileName
      })
      obs.on('CurrentSceneCollectionChanged', (event) => {
        if (event?.sceneCollectionName) currentObsSceneCollection.value = event.sceneCollectionName
        void fetchObsScenes().catch(() => {})
      })
      obs.on('ReplayBufferStateChanged', (event) => {
        obsReplayBufferActive.value = Boolean(event?.outputActive)
      })
      const refreshInputs = () => {
        void fetchObsInputs().catch((err) => {
          obsError.value = getClientErrorMessage(err, '读取 OBS 音频输入失败', 'obs')
        })
      }
      obs.on('InputCreated', refreshInputs)
      obs.on('InputRemoved', refreshInputs)
      obs.on('InputNameChanged', refreshInputs)
      obs.on('CurrentProgramSceneChanged', (event) => {
        if (event?.sceneName) {
          currentObsScene.value = event.sceneName
        }
      })
      obs.on('SceneListChanged', () => {
        void fetchObsScenes().catch(() => {})
      })
      obs.on('ConnectionClosed', () => {
        inputGeneration++
        inputMuted.clear()
        obsInputs.value = []
        obsAudioStates.value = {}
        obsProfiles.value = []
        currentObsProfile.value = ''
        obsSceneCollections.value = []
        currentObsSceneCollection.value = ''
        obsReplayBufferActive.value = false
        emitVolume({ inputName: '', volume: 0, muted: true })
        obsConnected.value = false
        obsStreamActive.value = false
        stopObsStatsLoop()
      })
    }
  }

  // 更新OBS统计信息
  async function updateObsStats() {
    if (!obs || !obsConnected.value) return

    try {
      const stats: any = await obs.call('GetStats')
      obsStats.value.cpuUsage = typeof stats.cpuUsage === 'number' ? stats.cpuUsage : null
      obsStats.value.memoryUsage = typeof stats.memoryUsage === 'number' ? stats.memoryUsage : null
      obsStats.value.fps = typeof stats.activeFps === 'number' ? stats.activeFps : null
      obsStats.value.averageRenderTimeMs =
        typeof stats.averageFrameRenderTime === 'number' ? stats.averageFrameRenderTime : null
      obsStats.value.renderSkippedFrames =
        typeof stats.renderSkippedFrames === 'number' ? stats.renderSkippedFrames : null
      obsStats.value.renderTotalFrames = typeof stats.renderTotalFrames === 'number' ? stats.renderTotalFrames : null
      obsStats.value.outputSkippedFrames =
        typeof stats.outputSkippedFrames === 'number' ? stats.outputSkippedFrames : null
      obsStats.value.outputTotalFrames = typeof stats.outputTotalFrames === 'number' ? stats.outputTotalFrames : null

      const streamStatus: any = await obs.call('GetStreamStatus')
      obsStreamActive.value = !!streamStatus.outputActive
      obsStreamReconnecting.value = !!streamStatus.outputReconnecting

      // 计算码率
      const now = Date.now()
      const bytes = typeof streamStatus.outputBytes === 'number' ? streamStatus.outputBytes : 0
      if (lastObsBytesTimestamp && now > lastObsBytesTimestamp && bytes >= lastObsBytes) {
        const deltaBytes = bytes - lastObsBytes
        const deltaSeconds = (now - lastObsBytesTimestamp) / 1000
        if (deltaSeconds > 0) {
          const kbps = (deltaBytes * 8) / 1000 / deltaSeconds
          obsStats.value.bitrateKbps = Number.isFinite(kbps) ? kbps : null
        }
      }
      lastObsBytes = bytes
      lastObsBytesTimestamp = now

      // 获取当前场景
      await updateCurrentScene()
    } catch (err) {
      console.error('获取 OBS 统计失败:', err)
    }
  }

  // 启动统计循环
  function startObsStatsLoop() {
    if (obsStatsTimer !== null) return
    obsStatsTimer = window.setInterval(() => {
      void updateObsStats()
    }, 1000)
  }

  // 停止统计循环
  function stopObsStatsLoop() {
    if (obsStatsTimer !== null) {
      clearInterval(obsStatsTimer)
      obsStatsTimer = null
    }
  }

  // 启动自动重连循环
  function startObsAutoReconnectLoop() {
    if (obsReconnectTimer !== null) return

    // 如果当前条件满足，立即尝试连接一次（允许无密码的本地 OBS WebSocket）
    if (obsAutoReconnect.value && obsAddress.value && !obsConnected.value && !obsConnecting.value) {
      void handleObsConnect()
    }

    // 启动定时重连循环
    obsReconnectTimer = window.setInterval(() => {
      if (!obsAutoReconnect.value) return
      if (!obsAddress.value) return
      if (obsConnected.value || obsConnecting.value) return
      void handleObsConnect()
    }, 10000)
  }

  // 停止自动重连循环
  function stopObsAutoReconnectLoop() {
    if (obsReconnectTimer !== null) {
      clearInterval(obsReconnectTimer)
      obsReconnectTimer = null
    }
  }

  // 连接OBS
  async function handleObsConnect() {
    console.log('handleObsConnect called')
    console.log('obsConnected:', obsConnected.value, 'obsConnecting:', obsConnecting.value)

    if (obsConnected.value || obsConnecting.value) {
      console.log('Early return: already connected or connecting')
      return
    }

    console.log('Starting OBS connection process...')
    obsError.value = ''
    obsConnecting.value = true

    try {
      ensureObsInstance()
      if (!obs) {
        throw new Error('OBS 实例未初始化')
      }

      const address = obsAddress.value || 'ws://127.0.0.1:4455'
      const password = obsPassword.value || undefined

      await obs.connect(address, password, {
        rpcVersion: 1,
        eventSubscriptions: EventSubscription.All | (volumeSubscribers.size ? EventSubscription.InputVolumeMeters : 0),
      })

      obsConnected.value = true
      obsConnecting.value = false
      obsAutoReconnect.value = true
      startObsAutoReconnectLoop()

      // 保存配置
      try {
        await tauriStore.set(OBS_CONFIG_KEY, {
          address,
          password: obsPassword.value || undefined,
        })
      } catch (err) {
        console.error('保存 OBS 配置失败:', err)
      }

      startObsStatsLoop()
      void updateObsStats()

      // 连接成功后获取场景、配置集、音频与回放缓存状态
      void fetchObsScenes()
      void fetchObsProfiles().catch(() => {})
      void fetchObsSceneCollections().catch(() => {})
      void fetchReplayBufferStatus().catch(() => {})
      void fetchObsInputs().catch((err) => {
        obsError.value = getClientErrorMessage(err, '读取 OBS 音频输入失败', 'obs')
      })
    } catch (err: any) {
      console.error('连接 OBS 失败:', err)
      obsError.value = getClientErrorMessage(err, '无法连接到 OBS，请确认 OBS 已启动并开启 WebSocket 服务', 'obs')
      obsConnected.value = false
      obsConnecting.value = false
    }
  }

  // 断开OBS连接
  async function handleObsDisconnect() {
    obsError.value = ''
    obsAutoReconnect.value = false
    stopObsStatsLoop()
    stopObsAutoReconnectLoop()

    try {
      if (obs) {
        await obs.disconnect()
      }
    } catch (err) {
      console.error('断开 OBS 失败:', err)
    } finally {
      obsConnected.value = false
      obsStreamActive.value = false
    }
  }

  // 切换推流状态
  async function handleObsToggleStream() {
    if (!obs || !obsConnected.value) {
      toast.error('请先连接 OBS')
      return
    }

    try {
      isTogglingObsStream.value = true
      const result: any = await obs.call('ToggleStream')
      if (typeof result?.outputActive === 'boolean') {
        obsStreamActive.value = result.outputActive
      }
      toast.success(obsStreamActive.value ? '已开始 OBS 推流' : '已停止 OBS 推流')
      void updateObsStats()
    } catch (err: any) {
      console.error('切换 OBS 推流状态失败:', err)
      toast.error(formatClientError('切换 OBS 推流状态失败', err, 'obs'))
    } finally {
      isTogglingObsStream.value = false
    }
  }

  // 开始推流
  async function startObsStream() {
    if (!obs || !obsConnected.value) {
      console.warn('OBS 未连接，无法开始推流')
      return false
    }

    if (obsStreamActive.value) {
      console.log('OBS 已在推流中')
      return true
    }

    try {
      isTogglingObsStream.value = true
      await obs.call('StartStream')
      obsStreamActive.value = true
      toast.success('已开始 OBS 推流')
      void updateObsStats()
      return true
    } catch (err: any) {
      console.error('开始 OBS 推流失败:', err)
      toast.error(formatClientError('开始 OBS 推流失败', err, 'obs'))
      return false
    } finally {
      isTogglingObsStream.value = false
    }
  }

  // 停止推流
  async function stopObsStream() {
    if (!obs || !obsConnected.value) {
      console.warn('OBS 未连接，无法停止推流')
      return false
    }

    if (!obsStreamActive.value) {
      console.log('OBS 未在推流中')
      return true
    }

    try {
      isTogglingObsStream.value = true
      await obs.call('StopStream')
      obsStreamActive.value = false
      toast.success('已停止 OBS 推流')
      void updateObsStats()
      return true
    } catch (err: any) {
      console.error('停止 OBS 推流失败:', err)
      toast.error(formatClientError('停止 OBS 推流失败', err, 'obs'))
      return false
    } finally {
      isTogglingObsStream.value = false
    }
  }

  // 同步推流码到 OBS
  async function syncStreamKeyToObs(server: string, key: string) {
    if (!obs || !obsConnected.value) {
      toast.error('请先连接 OBS')
      return false
    }

    try {
      // 获取当前的流设置
      const streamSettings: any = await obs.call('GetStreamServiceSettings')

      // 更新服务器和推流码
      await obs.call('SetStreamServiceSettings', {
        streamServiceType: streamSettings.streamServiceType || 'rtmp_custom',
        streamServiceSettings: {
          ...streamSettings.streamServiceSettings,
          server,
          key,
        },
      })

      toast.success('推流码已同步到 OBS')
      return true
    } catch (err: any) {
      console.error('同步推流码到 OBS 失败:', err)
      toast.error(formatClientError('同步推流码失败', err, 'obs'))
      return false
    }
  }

  // 获取OBS场景列表
  async function fetchObsScenes() {
    if (!obs || !obsConnected.value) return

    try {
      const sceneList: any = await obs.call('GetSceneList')
      obsScenes.value = sceneList.scenes.map((scene: any) => scene.sceneName as string)
      console.log('获取到OBS场景列表:', obsScenes.value)
    } catch (err: any) {
      console.error('获取OBS场景列表失败:', err)
      obsSceneError.value = getClientErrorMessage(err, '获取场景列表失败', 'obs')
    }
  }

  // 更新当前场景
  async function updateCurrentScene() {
    if (!obs || !obsConnected.value) return

    try {
      const currentScene: any = await obs.call('GetCurrentProgramScene')
      currentObsScene.value = currentScene.currentProgramSceneName || ''
    } catch (err: any) {
      console.error('获取当前场景失败:', err)
    }
  }

  // 切换到指定场景
  async function switchToScene(sceneName: string): Promise<boolean> {
    if (!obs || !obsConnected.value) {
      toast.error('OBS未连接')
      return false
    }

    if (!sceneName || !obsScenes.value.includes(sceneName)) {
      toast.error('无效的场景名称')
      return false
    }

    // 防止重复切换到相同场景
    if (currentObsScene.value === sceneName) {
      console.log(`已在场景: ${sceneName}，无需切换`)
      return true
    }

    try {
      isSwitchingScene.value = true
      obsSceneError.value = ''

      await obs.call('SetCurrentProgramScene', {
        sceneName,
      })

      currentObsScene.value = sceneName
      console.log(`已切换到场景: ${sceneName}`)
      toast.success(`已切换到场景: ${sceneName}`)
      return true
    } catch (err: any) {
      console.error('切换场景失败:', err)
      obsSceneError.value = getClientErrorMessage(err, '切换场景失败', 'obs')
      toast.error(formatClientError('切换场景失败', err, 'obs'))
      return false
    } finally {
      isSwitchingScene.value = false
    }
  }

  async function inspectPreflight() {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    const [stream, scenes] = await Promise.all([obs.call('GetStreamServiceSettings'), obs.call('GetSceneList')])
    // 自检只返回是否已填写，不把推流密钥带到面板或诊断结果中。
    return {
      streamReady: Boolean(stream.streamServiceSettings.server && stream.streamServiceSettings.key),
      scenes: scenes.scenes.map((scene) => String(scene.sceneName)),
    }
  }

  async function saveReplayBuffer(): Promise<{ ok: boolean; savedPath?: string; message: string }> {
    if (!obs || !obsConnected.value) {
      return { ok: false, message: 'OBS 未连接' }
    }
    try {
      const status = await obs.call('GetReplayBufferStatus')
      if (!status.outputActive) {
        return { ok: false, message: 'OBS 回放缓存未开启，请在 OBS 中先开启「回放缓存」' }
      }
      await obs.call('SaveReplayBuffer')
      let savedPath: string | undefined
      try {
        const last = await obs.call('GetLastReplayBufferReplay')
        savedPath = last.savedReplayPath || undefined
      } catch {
        // 部分 OBS 版本 Save 后写入异步完成，路径可能尚未就绪
      }
      return { ok: true, savedPath, message: '已触发保存 OBS 回放缓存' }
    } catch (err: any) {
      return { ok: false, message: getClientErrorMessage(err, '保存 OBS 回放缓存失败', 'obs') }
    }
  }

  async function getVideoCanvasSize() {
    if (!obs || !obsConnected.value) {
      return { baseWidth: 1920, baseHeight: 1080 }
    }
    return fetchObsVideoCanvasSize(obs)
  }

  async function getSceneItems(sceneName?: string): Promise<RpcObsSceneItemsResult> {
    if (!obs || !obsConnected.value) {
      throw new Error('OBS 未连接')
    }
    const targetScene = (sceneName || currentObsScene.value || obsScenes.value[0] || '').trim()
    if (!targetScene) {
      throw new Error('未找到可用的 OBS 场景')
    }
    return fetchObsSceneItems(obs, targetScene)
  }

  async function upsertBrowserSource(
    params: RpcObsUpsertBrowserSourceParams,
  ): Promise<RpcObsUpsertBrowserSourceResult> {
    if (!obs || !obsConnected.value) {
      return { ok: false, message: 'OBS 未连接，请先在客户端中连接 OBS WebSocket' }
    }
    return upsertObsBrowserSource(obs, params)
  }

  async function getSourceScreenshot(
    params: RpcObsSourceScreenshotParams,
  ): Promise<RpcObsSourceScreenshotResult> {
    if (!obs || !obsConnected.value) {
      return { ok: false, message: 'OBS 未连接' }
    }
    return fetchObsSourceScreenshot(obs, params)
  }

  async function syncSceneLayout(
    params: RpcObsSyncSceneLayoutParams,
  ): Promise<RpcObsSyncSceneLayoutResult> {
    if (!obs || !obsConnected.value) {
      return { ok: false, message: 'OBS 未连接，请先在客户端中连接 OBS WebSocket' }
    }
    return syncObsSceneLayout(obs, params)
  }

  async function getFilterCapabilities(): Promise<RpcObsFilterCapabilities> {
    if (!obs || !obsConnected.value) {
      return { filterKinds: [], hasShaderFilter: false, hasCompositeBlur: false, canStageLocalAssets: true }
    }
    return fetchObsFilterCapabilities(obs, true)
  }

  async function syncSourceFilters(params: RpcObsSyncFiltersParams): Promise<RpcObsSyncFiltersResult> {
    if (!obs || !obsConnected.value) {
      return { ok: false, message: 'OBS 未连接，请先在客户端中连接 OBS WebSocket' }
    }
    return syncObsSourceFilters(obs, params)
  }

  async function fetchObsProfiles() {
    if (!obs || !obsConnected.value) return
    const res = await obs.call('GetProfileList')
    obsProfiles.value = res.profiles ?? []
    currentObsProfile.value = res.currentProfileName ?? ''
  }

  async function switchObsProfile(profileName: string) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetCurrentProfile', { profileName })
    currentObsProfile.value = profileName
    toast.success(`已切换 OBS 配置文件: ${profileName}`)
  }

  async function fetchObsSceneCollections() {
    if (!obs || !obsConnected.value) return
    const res = await obs.call('GetSceneCollectionList')
    obsSceneCollections.value = res.sceneCollections ?? []
    currentObsSceneCollection.value = res.currentSceneCollectionName ?? ''
  }

  async function switchObsSceneCollection(sceneCollectionName: string) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetCurrentSceneCollection', { sceneCollectionName })
    currentObsSceneCollection.value = sceneCollectionName
    await fetchObsScenes().catch(() => {})
    toast.success(`已切换 OBS 场景集合: ${sceneCollectionName}`)
  }

  async function fetchReplayBufferStatus() {
    if (!obs || !obsConnected.value) return
    const status = await obs.call('GetReplayBufferStatus')
    obsReplayBufferActive.value = Boolean(status.outputActive)
  }

  async function toggleReplayBuffer() {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    const res = await obs.call('ToggleReplayBuffer')
    obsReplayBufferActive.value = Boolean(res.outputActive)
    toast.success(obsReplayBufferActive.value ? '已开启 OBS 回放缓存' : '已关闭 OBS 回放缓存')
    return obsReplayBufferActive.value
  }

  async function setInputMute(inputName: string, inputMutedState: boolean) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetInputMute', { inputName, inputMuted: inputMutedState })
  }

  async function toggleInputMute(inputName: string) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    const res = await obs.call('ToggleInputMute', { inputName })
    return res.inputMuted
  }

  async function setInputVolume(inputName: string, inputVolumeMul: number) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    const clamped = Math.max(0, Math.min(2, inputVolumeMul))
    await obs.call('SetInputVolume', { inputName, inputVolumeMul: clamped })
  }

  async function setSceneItemEnabled(sceneName: string, sceneItemId: number, enabled: boolean) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetSceneItemEnabled', {
      sceneName,
      sceneItemId,
      sceneItemEnabled: enabled,
    })
  }

  async function setSceneItemEnabledByName(sourceName: string, enabled: boolean, sceneName?: string) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    const targetScene = (sceneName || currentObsScene.value || obsScenes.value[0] || '').trim()
    if (!targetScene) throw new Error('未找到可用的 OBS 场景')
    const list = await obs.call('GetSceneItemList', { sceneName: targetScene })
    const matched = list.sceneItems.filter((item) => String(item.sourceName) === sourceName)
    if (matched.length === 0) throw new Error(`场景「${targetScene}」中未找到源「${sourceName}」`)
    for (const item of matched) {
      await obs.call('SetSceneItemEnabled', {
        sceneName: targetScene,
        sceneItemId: Number(item.sceneItemId),
        sceneItemEnabled: enabled,
      })
    }
  }

  async function getSourceFilters(sourceName: string): Promise<Array<{
    filterName: string
    filterKind: string
    filterEnabled: boolean
    filterIndex: number
  }>> {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    const res = await obs.call('GetSourceFilterList', { sourceName })
    return (res.filters ?? []).map((f: any) => ({
      filterName: String(f.filterName ?? ''),
      filterKind: String(f.filterKind ?? ''),
      filterEnabled: Boolean(f.filterEnabled),
      filterIndex: Number(f.filterIndex ?? 0),
    }))
  }

  async function setSourceFilterEnabled(sourceName: string, filterName: string, enabled: boolean) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetSourceFilterEnabled', {
      sourceName,
      filterName,
      filterEnabled: enabled,
    })
  }

  /** 一键向 OBS 目标场景插入 VTube Studio 采集源 (Spout2 / NDI / 透明游戏采集) */
  async function insertVtsCaptureSource(options: {
    mode: 'spout2' | 'ndi' | 'game_capture'
    sceneName?: string
    sourceName?: string
  }): Promise<{ ok: boolean; message: string; sourceName?: string }> {
    if (!obs || !obsConnected.value) {
      return { ok: false, message: 'OBS 未连接，请先连接 OBS WebSocket' }
    }
    const targetScene = (options.sceneName || currentObsScene.value || obsScenes.value[0] || '').trim()
    if (!targetScene) {
      return { ok: false, message: '当前没有可用的 OBS 场景' }
    }

    const { inputKinds } = await obs.call('GetInputKindList', { unversioned: false })
    const findKind = (candidates: string[]) => candidates.find((k) => inputKinds.includes(k))

    let inputKind: string | undefined
    let inputSettings: Record<string, any> = {}
    let defaultName = 'VTube Studio'

    if (options.mode === 'spout2') {
      inputKind = findKind(['spout_capture'])
      if (!inputKind) {
        return { ok: false, message: 'OBS 未检测到 Spout2 插件 (win-spout)，请先安装 obs-spout2-plugin 后重启 OBS' }
      }
      defaultName = 'VTube Studio (Spout2)'
      inputSettings = {
        spout_sender_name: 'VTubeStudioSpout',
        composite_mode: 1,
      }
    } else if (options.mode === 'ndi') {
      inputKind = findKind(['ndi_source'])
      if (!inputKind) {
        return { ok: false, message: 'OBS 未检测到 NDI 插件 (DistroAV / obs-ndi)，请先安装后重启 OBS' }
      }
      defaultName = 'VTube Studio (NDI)'
      inputSettings = {
        ndi_source_name: 'VTube Studio',
      }
    } else {
      inputKind = findKind(['game_capture'])
      if (!inputKind) {
        return { ok: false, message: '当前平台 OBS 不支持游戏采集源，建议改用 Spout2 或 NDI' }
      }
      defaultName = 'VTube Studio (透明采集)'
      inputSettings = {
        capture_mode: 'window',
        window: 'VTube Studio:UnityWndClass:VTube Studio.exe',
        allow_transparency: true,
        capture_cursor: false,
      }
    }

    const inputName = options.sourceName?.trim() || defaultName
    const existingInputs = await obs.call('GetInputList')
    const alreadyExists = existingInputs.inputs.some((i) => String(i.inputName) === inputName)

    if (alreadyExists) {
      const items = await obs.call('GetSceneItemList', { sceneName: targetScene })
      const inScene = items.sceneItems.some((item) => String(item.sourceName) === inputName)
      if (!inScene) {
        await obs.call('CreateSceneItem', { sceneName: targetScene, sourceName: inputName, sceneItemEnabled: true })
      }
      await obs.call('SetInputSettings', { inputName, inputSettings, overlay: true })
      return { ok: true, sourceName: inputName, message: `已更新并关联「${inputName}」到场景「${targetScene}」` }
    }

    await obs.call('CreateInput', {
      sceneName: targetScene,
      inputName,
      inputKind,
      inputSettings,
      sceneItemEnabled: true,
    })
    return { ok: true, sourceName: inputName, message: `已在场景「${targetScene}」中创建「${inputName}」` }
  }

  async function saveObsConfig() {
    await tauriStore.set(OBS_CONFIG_KEY, {
      address: obsAddress.value || 'ws://127.0.0.1:4455',
      password: obsPassword.value || undefined,
    })
  }

  // 保存场景配置
  async function saveSceneConfig() {
    try {
      await tauriStore.set(OBS_SCENE_CONFIG_KEY, obsSceneConfig.value)
      console.log('场景配置已保存')
    } catch (err) {
      console.error('保存场景配置失败:', err)
    }
  }

  // 加载场景配置
  async function loadSceneConfig() {
    try {
      const saved = await tauriStore.get<ObsSceneConfig | null>(OBS_SCENE_CONFIG_KEY)
      if (saved) {
        obsSceneConfig.value = saved
        console.log('已加载场景配置:', saved)
      }
    } catch (err) {
      console.error('加载场景配置失败:', err)
    }
  }

  async function setTextSourceText(inputName: string, text: string) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetInputSettings', {
      inputName,
      inputSettings: { text },
      overlay: true,
    })
  }

  function normalizeAudioTracks(raw: Record<string, unknown> | undefined): ObsAudioTrackFlags {
    return {
      '1': raw?.['1'] !== false,
      '2': raw?.['2'] !== false,
      '3': raw?.['3'] !== false,
      '4': raw?.['4'] !== false,
      '5': raw?.['5'] !== false,
      '6': raw?.['6'] !== false,
    }
  }

  async function getAudioInputsDetail(): Promise<ObsAudioInputDetail[]> {
    if (!obs || !obsConnected.value) return []
    const client = obs
    const result = await client.call('GetInputList')
    const details = await Promise.all(
      result.inputs.map(async (input): Promise<ObsAudioInputDetail | null> => {
        const inputName = String(input.inputName ?? '')
        const inputKind = String(input.inputKind ?? '')
        if (!inputName) return null
        try {
          const [muteRes, volRes, tracksRes, monitorRes, settingsRes] = await Promise.all([
            client.call('GetInputMute', { inputName }),
            client.call('GetInputVolume', { inputName }).catch(() => ({ inputVolumeMul: 1 })),
            client.call('GetInputAudioTracks', { inputName }).catch(() => ({ inputAudioTracks: undefined })),
            client
              .call('GetInputAudioMonitorType', { inputName })
              .catch(() => ({ monitorType: 'OBS_MONITORING_TYPE_NONE' })),
            inputKind === 'wasapi_process_output_capture'
              ? client.call('GetInputSettings', { inputName }).catch(() => ({ inputSettings: {} }))
              : Promise.resolve({ inputSettings: {} }),
          ])
          const monitorType = String(monitorRes.monitorType ?? 'OBS_MONITORING_TYPE_NONE') as ObsAudioMonitorType
          const rawWindow = (settingsRes.inputSettings as Record<string, unknown> | undefined)?.window
          return {
            inputName,
            inputKind,
            muted: Boolean(muteRes.inputMuted),
            volumeMul: Number.isFinite(volRes.inputVolumeMul) ? volRes.inputVolumeMul : 1,
            tracks: normalizeAudioTracks(tracksRes.inputAudioTracks as Record<string, unknown> | undefined),
            monitorType,
            isDesktopAudio: inputKind === 'wasapi_output_capture' || inputKind === 'coreaudio_output_capture',
            isProcessCapture: inputKind === 'wasapi_process_output_capture',
            windowSpec: typeof rawWindow === 'string' && rawWindow.trim() ? rawWindow.trim() : null,
          }
        } catch (cause) {
          if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 604) return null
          return null
        }
      }),
    )
    return details.filter((item): item is ObsAudioInputDetail => item !== null)
  }

  async function setInputAudioTracks(inputName: string, tracks: Partial<ObsAudioTrackFlags>) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetInputAudioTracks', {
      inputName,
      inputAudioTracks: tracks as Record<string, boolean>,
    })
  }

  async function setInputAudioMonitorType(inputName: string, monitorType: ObsAudioMonitorType) {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    await obs.call('SetInputAudioMonitorType', {
      inputName,
      monitorType,
    })
  }

  async function setDesktopAudioMuted(muted: boolean): Promise<string[]> {
    if (!obs || !obsConnected.value) throw new Error('OBS 未连接')
    const list = await getAudioInputsDetail()
    const desktopInputs = list.filter((item) => item.isDesktopAudio)
    await Promise.all(desktopInputs.map((item) => setInputMute(item.inputName, muted)))
    return desktopInputs.map((item) => item.inputName)
  }

  async function ensureProcessAudioCapture(options: {
    sceneName?: string
    inputName: string
    windowSpec: string
    muteDesktopAudio?: boolean
    tracks?: Partial<ObsAudioTrackFlags>
  }): Promise<{ ok: boolean; sourceName?: string; message: string }> {
    if (!obs || !obsConnected.value) {
      return { ok: false, message: 'OBS 未连接，请先连接 OBS WebSocket' }
    }
    const targetScene = (options.sceneName || currentObsScene.value || obsScenes.value[0] || '').trim()
    if (!targetScene) {
      return { ok: false, message: '当前没有可用的 OBS 场景' }
    }
    const { inputKinds } = await obs.call('GetInputKindList', { unversioned: false })
    if (!inputKinds.includes('wasapi_process_output_capture')) {
      return { ok: false, message: '当前 OBS 版本或系统不支持「应用程序音频捕获」(wasapi_process_output_capture)，建议升级至 OBS 28+' }
    }

    const inputName = options.inputName.trim()
    const inputSettings = {
      window: options.windowSpec,
      priority: 2, // 按可执行文件名优先匹配，避免窗口标题变化失效
    }
    const existingInputs = await obs.call('GetInputList')
    const alreadyExists = existingInputs.inputs.some((i) => String(i.inputName) === inputName)

    if (alreadyExists) {
      const items = await obs.call('GetSceneItemList', { sceneName: targetScene })
      const inScene = items.sceneItems.some((item) => String(item.sourceName) === inputName)
      if (!inScene) {
        await obs.call('CreateSceneItem', { sceneName: targetScene, sourceName: inputName, sceneItemEnabled: true })
      }
      await obs.call('SetInputSettings', { inputName, inputSettings, overlay: true })
    } else {
      await obs.call('CreateInput', {
        sceneName: targetScene,
        inputName,
        inputKind: 'wasapi_process_output_capture',
        inputSettings,
        sceneItemEnabled: true,
      })
    }

    if (options.tracks) {
      await setInputAudioTracks(inputName, options.tracks)
    }
    if (options.muteDesktopAudio) {
      await setDesktopAudioMuted(true)
    }
    await fetchObsInputs()
    return {
      ok: true,
      sourceName: inputName,
      message: alreadyExists ? `已更新分轨源「${inputName}」` : `已在场景「${targetScene}」创建分轨源「${inputName}」`,
    }
  }

  // 加载OBS配置
  async function loadObsConfig() {
    try {
      const saved = await tauriStore.get<ObsConfigState | null>(OBS_CONFIG_KEY)
      if (saved?.address) {
        obsAddress.value = saved.address
        // 只有在设置了地址和密码时才启用自动重连
        if (saved?.password !== undefined) {
          obsPassword.value = saved.password || ''
          obsAutoReconnect.value = true
        }
      }
    } catch (err) {
      console.error('加载OBS配置失败:', err)
    }
  }

  // 初始化
  async function init() {
    await loadObsConfig()
    await loadSceneConfig()

    // 只有在设置了地址和密码后才启动自动重连
    if (obsAutoReconnect.value && obsAddress.value) {
      startObsAutoReconnectLoop()
    }
  }

  // 清理资源
  function cleanup() {
    stopObsAutoReconnectLoop()
    stopObsStatsLoop()
    if (obs) {
      void obs.disconnect().catch(() => {})
      obs = null
    }
  }

  return {
    obsInputs,
    fetchObsInputs,
    subscribeInputVolume,
    inspectPreflight,
    saveReplayBuffer,
    // 状态
    obsAddress,
    obsPassword,
    obsConnected,
    obsConnecting,
    obsError,
    obsAutoReconnect,
    obsStreamActive,
    obsStreamReconnecting,
    isTogglingObsStream,
    obsStats,
    obsScenes,
    currentObsScene,
    obsProfiles,
    currentObsProfile,
    obsSceneCollections,
    currentObsSceneCollection,
    obsReplayBufferActive,
    obsAudioStates,
    isSwitchingScene,
    obsSceneError,
    obsSceneConfig,

    // 方法
    handleObsConnect,
    connectObs: handleObsConnect,
    handleObsDisconnect,
    saveObsConfig,
    handleObsToggleStream,
    startObsStream,
    stopObsStream,
    syncStreamKeyToObs,
    fetchObsScenes,
    fetchObsProfiles,
    switchObsProfile,
    fetchObsSceneCollections,
    switchObsSceneCollection,
    fetchReplayBufferStatus,
    toggleReplayBuffer,
    setInputMute,
    toggleInputMute,
    setInputVolume,
    getAudioInputsDetail,
    setInputAudioTracks,
    setInputAudioMonitorType,
    setDesktopAudioMuted,
    ensureProcessAudioCapture,
    setTextSourceText,
    setSceneItemEnabled,
    setSceneItemEnabledByName,
    getSourceFilters,
    setSourceFilterEnabled,
    insertVtsCaptureSource,
    updateCurrentScene,
    switchToScene,
    getVideoCanvasSize,
    getSceneItems,
    upsertBrowserSource,
    getSourceScreenshot,
    syncSceneLayout,
    getFilterCapabilities,
    syncSourceFilters,
    saveSceneConfig,
    loadSceneConfig,
    loadObsConfig,
    init,
    cleanup,
  }
})

// 热模块替换支持
if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useOBSStore, import.meta.hot))
}
