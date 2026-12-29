import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref } from 'vue'

import {
  useOBSStore,
  type ObsAudioInputDetail,
  type ObsAudioMonitorType,
  type ObsAudioTrackFlags,
} from '@/apps/client/store/useOBSStore'
import { useTauriStore } from '@/apps/client/store/useTauriStore'
import { checkClientFeature } from '@/shared/config/clientVersion'
import { getClientErrorMessage } from '@/apps/client/utils/clientError'
import { invokeTauri, isTauri } from '@/shared/platform'

export type VbCableKind = 'standard' | 'a' | 'b' | 'c' | 'd'

export interface AudioDeviceInfo {
  id: string
  name: string
  flow: 'render' | 'capture'
  isDefaultConsole: boolean
  isDefaultCommunications: boolean
  muted: boolean
  volume: number
  sampleRate: number | null
  channels: number | null
  bitsPerSample: number | null
  vbCableKind: VbCableKind | null
}

export interface AudioSessionInfo {
  pid: number
  processName: string
  displayName: string
  exePath: string | null
  windowTitle: string | null
  obsWindowSpec: string | null
  volume: number
  muted: boolean
  state: 'active' | 'inactive' | 'expired'
  peak: number
  isSystemSounds: boolean
}

export interface VbCableChannelStatus {
  kind: VbCableKind
  label: string
  renderDeviceId: string | null
  renderDeviceName: string | null
  renderSampleRate: number | null
  renderMuted: boolean
  renderVolume: number | null
  captureDeviceId: string | null
  captureDeviceName: string | null
  captureSampleRate: number | null
  captureMuted: boolean
  captureVolume: number | null
}

export interface VbCableIssue {
  code: 'not_installed' | 'default_render_hijacked' | 'sample_rate_mismatch' | 'cable_muted' | 'cable_low_volume'
  severity: 'error' | 'warning' | 'info'
  title: string
  detail: string
  canAutoFix: boolean
  deviceId?: string | null
}

export interface VbCableDiagnostics {
  installed: boolean
  channels: VbCableChannelStatus[]
  defaultRenderIsVbCable: boolean
  defaultRenderDeviceId: string | null
  defaultRenderDeviceName: string | null
  recommendedPhysicalRenderId: string | null
  recommendedPhysicalRenderName: string | null
  defaultCaptureSampleRate: number | null
  issues: VbCableIssue[]
}

export interface AudioAppRouteItem {
  pid: number
  processName: string
  outputDeviceId: string | null
}

export interface AudioAppRoutesSnapshot {
  supported: boolean
  reason: string | null
  routes: AudioAppRouteItem[]
}

export interface AudioAppRouteSetResult {
  applied: boolean
  fallbackOpenedSettings: boolean
  message: string | null
}

export interface AudioMixConfig {
  micDeviceId: string | null
  micVolume: number
  micMuted: boolean
  appPids: number[]
  appVolume: number
  appMuted: boolean
  outputDeviceId: string
  monitorDeviceId: string | null
  monitorAppOnly: boolean
  monitorVolume: number
}

export interface AudioMixStatus {
  running: boolean
  config: AudioMixConfig | null
  micPeak: number
  appPeak: number
  outputPeak: number
  activeAppPids: number[]
  outputSampleRate: number | null
  lastError: string | null
}

interface AudioMixMeterEvent {
  micPeak: number
  appPeak: number
  outputPeak: number
  activeAppPids: number[]
  lastError: string | null
}

interface PersistedAudioPrefs {
  micDeviceId: string | null
  outputDeviceId: string
  monitorDeviceId: string | null
  micVolume: number
  appVolume: number
  monitorVolume: number
  monitorAppOnly: boolean
  /** 记住上次勾选混入伴奏的进程名，重启后自动重新匹配 PID */
  selectedAppProcessNames: string[]
}

export const VBCABLE_OFFICIAL_URL = 'https://vb-audio.com/Cable/'
const PREFS_STORAGE_KEY = 'client.audioManager.prefs'

export function formatSampleRate(hz: number | null | undefined): string {
  if (!hz || !Number.isFinite(hz)) return '未知'
  const khz = hz / 1000
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`
}

export function buildObsAudioSourceName(session: Pick<AudioSessionInfo, 'displayName' | 'processName'>): string {
  const base = (session.displayName || session.processName || '应用音频')
    .replace(/\.exe$/i, '')
    .trim()
  return `分轨 · ${base || '应用音频'}`
}

export function buildFallbackObsWindowSpec(session: Pick<AudioSessionInfo, 'windowTitle' | 'processName'>): string {
  const title = (session.windowTitle || '').replaceAll('#', '#23').replaceAll(':', '#3A')
  const exe = session.processName || ''
  return `${title}::${exe}`
}

export function isSessionCapturedInObs(
  session: Pick<AudioSessionInfo, 'processName' | 'obsWindowSpec'>,
  obsAudioInputs: ObsAudioInputDetail[],
): ObsAudioInputDetail | undefined {
  const targetExe = session.processName.trim().toLowerCase()
  return obsAudioInputs.find((input) => {
    if (!input.isProcessCapture || !input.windowSpec) return false
    if (session.obsWindowSpec && input.windowSpec === session.obsWindowSpec) return true
    const parts = input.windowSpec.split(':')
    const exePart = (parts[parts.length - 1] ?? '').trim().toLowerCase()
    return Boolean(targetExe && exePart === targetExe)
  })
}

export const useAudioManager = defineStore('clientAudioManager', () => {
  const tauriStore = useTauriStore()
  const obsStore = useOBSStore()

  const devices = ref<AudioDeviceInfo[]>([])
  const sessions = ref<AudioSessionInfo[]>([])
  const obsAudioInputs = ref<ObsAudioInputDetail[]>([])
  const obsMeters = ref<Record<string, number>>({})
  const vbCableDiag = ref<VbCableDiagnostics | null>(null)
  const appRoutes = ref<AudioAppRoutesSnapshot>({
    supported: false,
    reason: null,
    routes: [],
  })
  const mixStatus = ref<AudioMixStatus>({
    running: false,
    config: null,
    micPeak: 0,
    appPeak: 0,
    outputPeak: 0,
    activeAppPids: [],
    outputSampleRate: null,
    lastError: null,
  })

  const mixDraft = ref<AudioMixConfig>({
    micDeviceId: null,
    micVolume: 1,
    micMuted: false,
    appPids: [],
    appVolume: 0.6,
    appMuted: false,
    outputDeviceId: '',
    monitorDeviceId: null,
    monitorAppOnly: true,
    monitorVolume: 0.8,
  })
  const preferredAppProcessNames = ref<string[]>([])

  const loadingDevices = ref(false)
  const loadingSessions = ref(false)
  const loadingObs = ref(false)
  const loadingVbCable = ref(false)
  const busyMix = ref(false)
  const lastError = ref<string | null>(null)
  const initialized = ref(false)
  const hasHydratedAppPids = ref(false)

  let unlistenMixMeter: (() => void) | null = null
  let unsubscribeObsMeters: (() => void) | null = null

  const sessionFeature = computed(() => checkClientFeature('audio-session'))
  const bridgeFeature = computed(() => checkClientFeature('audio-bridge'))

  const renderDevices = computed(() => devices.value.filter((d) => d.flow === 'render'))
  const captureDevices = computed(() => devices.value.filter((d) => d.flow === 'capture'))
  const vbCableRenderDevices = computed(() => renderDevices.value.filter((d) => d.vbCableKind !== null))
  const physicalRenderDevices = computed(() => renderDevices.value.filter((d) => d.vbCableKind === null))
  const physicalCaptureDevices = computed(() => captureDevices.value.filter((d) => d.vbCableKind === null))

  const routeMapByPid = computed(() => {
    const map = new Map<number, string | null>()
    for (const item of appRoutes.value.routes) {
      map.set(item.pid, item.outputDeviceId)
    }
    return map
  })

  const desktopAudioInputs = computed(() => obsAudioInputs.value.filter((item) => item.isDesktopAudio))
  const isLeakProofActive = computed(
    () =>
      obsStore.obsConnected &&
      (desktopAudioInputs.value.length === 0 || desktopAudioInputs.value.every((item) => item.muted)),
  )

  async function loadPrefs() {
    if (!isTauri()) return
    try {
      const saved = await tauriStore.get<PersistedAudioPrefs | null>(PREFS_STORAGE_KEY)
      if (!saved) return
      mixDraft.value = {
        ...mixDraft.value,
        micDeviceId: saved.micDeviceId ?? null,
        outputDeviceId: saved.outputDeviceId || '',
        monitorDeviceId: saved.monitorDeviceId ?? null,
        micVolume: typeof saved.micVolume === 'number' ? saved.micVolume : 1,
        appVolume: typeof saved.appVolume === 'number' ? saved.appVolume : 0.6,
        monitorVolume: typeof saved.monitorVolume === 'number' ? saved.monitorVolume : 0.8,
        monitorAppOnly: saved.monitorAppOnly !== false,
      }
      preferredAppProcessNames.value = Array.isArray(saved.selectedAppProcessNames) ? saved.selectedAppProcessNames : []
    } catch {
      // 忽略本地偏好读取异常
    }
  }

  async function savePrefs() {
    if (!isTauri()) return
    const selectedNames = Array.from(
      new Set(
        mixDraft.value.appPids
          .map((pid) => sessions.value.find((s) => s.pid === pid)?.processName)
          .filter((name): name is string => Boolean(name)),
      ),
    )
    preferredAppProcessNames.value = selectedNames
    const payload: PersistedAudioPrefs = {
      micDeviceId: mixDraft.value.micDeviceId,
      outputDeviceId: mixDraft.value.outputDeviceId,
      monitorDeviceId: mixDraft.value.monitorDeviceId,
      micVolume: mixDraft.value.micVolume,
      appVolume: mixDraft.value.appVolume,
      monitorVolume: mixDraft.value.monitorVolume,
      monitorAppOnly: mixDraft.value.monitorAppOnly,
      selectedAppProcessNames: preferredAppProcessNames.value,
    }
    try {
      await tauriStore.set(PREFS_STORAGE_KEY, payload)
    } catch {
      // 忽略持久化失败
    }
  }

  async function refreshDevices() {
    if (!sessionFeature.value.supported) return
    loadingDevices.value = true
    try {
      devices.value = await invokeTauri<AudioDeviceInfo[]>('audio_list_devices')
      // 若尚未选定混音输出目标，自动优先选中 VB-Cable 播放端点
      if (!mixDraft.value.outputDeviceId || !renderDevices.value.some((d) => d.id === mixDraft.value.outputDeviceId)) {
        const preferredCable =
          vbCableRenderDevices.value.find((d) => d.vbCableKind === 'standard') ?? vbCableRenderDevices.value[0]
        if (preferredCable) {
          mixDraft.value.outputDeviceId = preferredCable.id
        }
      }
    } catch (err) {
      lastError.value = getClientErrorMessage(err, '获取音频设备列表失败', 'audio')
    } finally {
      loadingDevices.value = false
    }
  }

  async function refreshSessions() {
    if (!sessionFeature.value.supported) return
    loadingSessions.value = true
    try {
      sessions.value = await invokeTauri<AudioSessionInfo[]>('audio_list_sessions')
      // 仅首次加载且尚未勾选任何 PID 时，按上次保存的进程名自动还原一次
      if (!hasHydratedAppPids.value) {
        hasHydratedAppPids.value = true
        if (!mixStatus.value.running && mixDraft.value.appPids.length === 0 && preferredAppProcessNames.value.length > 0) {
          const matched = sessions.value
            .filter((s) => !s.isSystemSounds && preferredAppProcessNames.value.includes(s.processName))
            .map((s) => s.pid)
          if (matched.length > 0) {
            mixDraft.value.appPids = matched
          }
        }
      }
    } catch (err) {
      lastError.value = getClientErrorMessage(err, '获取应用音频会话失败', 'audio')
    } finally {
      loadingSessions.value = false
    }
  }

  async function refreshVbCableDiagnostics() {
    if (!sessionFeature.value.supported) return
    loadingVbCable.value = true
    try {
      vbCableDiag.value = await invokeTauri<VbCableDiagnostics>('audio_get_vbcable_diagnostics')
    } catch (err) {
      lastError.value = getClientErrorMessage(err, '读取 VB-Cable 诊断信息失败', 'audio')
    } finally {
      loadingVbCable.value = false
    }
  }

  async function refreshAppRoutes() {
    if (!bridgeFeature.value.supported) return
    try {
      appRoutes.value = await invokeTauri<AudioAppRoutesSnapshot>('audio_get_app_routes')
    } catch (err) {
      appRoutes.value = {
        supported: false,
        reason: getClientErrorMessage(err, '暂无法读取系统应用音频路由', 'audio'),
        routes: [],
      }
    }
  }

  async function refreshMixStatus() {
    if (!bridgeFeature.value.supported) return
    try {
      const status = await invokeTauri<AudioMixStatus>('audio_mix_status')
      mixStatus.value = status
      if (status.running && status.config) {
        mixDraft.value = { ...status.config }
      }
    } catch (err) {
      lastError.value = getClientErrorMessage(err, '获取混音状态失败', 'audio')
    }
  }

  async function refreshObsAudio() {
    if (!obsStore.obsConnected) {
      obsAudioInputs.value = []
      obsMeters.value = {}
      return
    }
    loadingObs.value = true
    try {
      const nextInputs = await obsStore.getAudioInputsDetail()
      obsAudioInputs.value = nextInputs
      const validNames = new Set(nextInputs.map((item) => item.inputName))
      const pruned: Record<string, number> = {}
      for (const [name, level] of Object.entries(obsMeters.value)) {
        if (validNames.has(name)) pruned[name] = level
      }
      obsMeters.value = pruned
    } catch (err) {
      lastError.value = getClientErrorMessage(err, '获取 OBS 音频输入失败', 'obs')
    } finally {
      loadingObs.value = false
    }
  }

  async function refreshAll() {
    lastError.value = null
    await Promise.all([
      refreshDevices(),
      refreshSessions(),
      refreshVbCableDiagnostics(),
      refreshAppRoutes(),
      refreshMixStatus(),
      refreshObsAudio(),
    ])
  }

  async function setSessionVolume(pid: number, volume: number) {
    const clamped = Math.max(0, Math.min(1, volume))
    const target = sessions.value.find((s) => s.pid === pid)
    if (target) target.volume = clamped
    await invokeTauri('audio_set_session_volume', { pid, volume: clamped })
  }

  async function setSessionMute(pid: number, muted: boolean) {
    const target = sessions.value.find((s) => s.pid === pid)
    if (target) target.muted = muted
    await invokeTauri('audio_set_session_mute', { pid, muted })
  }

  async function setDeviceVolume(deviceId: string, volume: number) {
    const clamped = Math.max(0, Math.min(1, volume))
    const target = devices.value.find((d) => d.id === deviceId)
    if (target) target.volume = clamped
    await invokeTauri('audio_set_device_volume', { deviceId, volume: clamped })
  }

  async function setDeviceMute(deviceId: string, muted: boolean) {
    const target = devices.value.find((d) => d.id === deviceId)
    if (target) target.muted = muted
    await invokeTauri('audio_set_device_mute', { deviceId, muted })
  }

  async function setDefaultDevice(deviceId: string, role: 'all' | 'console' | 'multimedia' | 'communications' = 'all') {
    await invokeTauri('audio_set_default_device', { deviceId, role })
    await Promise.all([refreshDevices(), refreshVbCableDiagnostics()])
  }

  async function setAppOutput(pid: number, deviceId: string | null): Promise<AudioAppRouteSetResult> {
    const res = await invokeTauri<AudioAppRouteSetResult>('audio_set_app_output', {
      pid,
      deviceId,
    })
    await refreshAppRoutes()
    return res
  }

  async function openSystemSoundSettings(page: 'apps-volume' | 'sound' | 'mmsys' = 'apps-volume') {
    await invokeTauri('audio_open_system_sound_settings', { page })
  }

  async function startMix() {
    if (!mixDraft.value.outputDeviceId) {
      throw new Error('请先选择输出设备（通常为 VB-Cable 的 CABLE Input）')
    }
    busyMix.value = true
    try {
      await savePrefs()
      mixStatus.value = await invokeTauri<AudioMixStatus>('audio_mix_start', {
        config: { ...mixDraft.value },
      })
      return mixStatus.value
    } finally {
      busyMix.value = false
    }
  }

  async function updateMix(patch?: Partial<AudioMixConfig>) {
    if (patch) {
      mixDraft.value = { ...mixDraft.value, ...patch }
    }
    await savePrefs()
    if (!mixStatus.value.running) return mixStatus.value
    busyMix.value = true
    try {
      mixStatus.value = await invokeTauri<AudioMixStatus>('audio_mix_update', {
        config: { ...mixDraft.value },
      })
      return mixStatus.value
    } finally {
      busyMix.value = false
    }
  }

  async function stopMix() {
    busyMix.value = true
    try {
      mixStatus.value = await invokeTauri<AudioMixStatus>('audio_mix_stop')
      return mixStatus.value
    } finally {
      busyMix.value = false
    }
  }

  async function toggleMixAppMute(): Promise<boolean> {
    if (!mixStatus.value.running) {
      await refreshMixStatus()
      if (!mixStatus.value.running) {
        throw new Error('连麦伴奏混音尚未启动，请先在「音频与分轨」页启动混音')
      }
    }
    const nextMuted = !mixDraft.value.appMuted
    await updateMix({ appMuted: nextMuted })
    return nextMuted
  }

  async function toggleMixMicMute(): Promise<boolean> {
    if (!mixStatus.value.running) {
      await refreshMixStatus()
      if (!mixStatus.value.running) {
        throw new Error('连麦伴奏混音尚未启动，请先在「音频与分轨」页启动混音')
      }
    }
    const nextMuted = !mixDraft.value.micMuted
    await updateMix({ micMuted: nextMuted })
    return nextMuted
  }

  async function setObsInputTracks(inputName: string, tracks: Partial<ObsAudioTrackFlags>) {
    const item = obsAudioInputs.value.find((i) => i.inputName === inputName)
    if (item) {
      item.tracks = { ...item.tracks, ...tracks }
    }
    await obsStore.setInputAudioTracks(inputName, tracks)
  }

  async function setObsInputMonitorType(inputName: string, monitorType: ObsAudioMonitorType) {
    const item = obsAudioInputs.value.find((i) => i.inputName === inputName)
    if (item) {
      item.monitorType = monitorType
    }
    await obsStore.setInputAudioMonitorType(inputName, monitorType)
  }

  async function toggleObsDesktopAudioMute(): Promise<boolean> {
    const nextMuted = !isLeakProofActive.value
    await obsStore.setDesktopAudioMuted(nextMuted)
    await refreshObsAudio()
    return nextMuted
  }

  async function addSessionToObsSplit(session: AudioSessionInfo, options?: { muteDesktopAudio?: boolean }) {
    const windowSpec = session.obsWindowSpec || buildFallbackObsWindowSpec(session)
    const inputName = buildObsAudioSourceName(session)
    const res = await obsStore.ensureProcessAudioCapture({
      inputName,
      windowSpec,
      muteDesktopAudio: options?.muteDesktopAudio ?? false,
      tracks: { '1': true, '2': true },
    })
    if (res.ok) {
      await refreshObsAudio()
    }
    return res
  }

  async function attachListeners() {
    if (isTauri() && !unlistenMixMeter) {
      try {
        const { listen } = await import('@tauri-apps/api/event')
        unlistenMixMeter = await listen<AudioMixMeterEvent>('audio://mix-meter', (event) => {
          const p = event.payload
          mixStatus.value = {
            ...mixStatus.value,
            micPeak: p.micPeak,
            appPeak: p.appPeak,
            outputPeak: p.outputPeak,
            activeAppPids: p.activeAppPids ?? mixStatus.value.activeAppPids,
            lastError: p.lastError ?? null,
          }
        })
      } catch {
        // 忽略非 Tauri 或旧版事件监听异常
      }
    }
    if (!unsubscribeObsMeters) {
      unsubscribeObsMeters = obsStore.subscribeInputVolume((sample) => {
        obsMeters.value = {
          ...obsMeters.value,
          [sample.inputName]: sample.muted ? 0 : sample.volume,
        }
      })
    }
  }

  function detachListeners() {
    if (unlistenMixMeter) {
      unlistenMixMeter()
      unlistenMixMeter = null
    }
    if (unsubscribeObsMeters) {
      unsubscribeObsMeters()
      unsubscribeObsMeters = null
    }
  }

  async function init() {
    if (!initialized.value) {
      initialized.value = true
      await loadPrefs()
    }
    await attachListeners()
    await refreshAll()
  }

  return {
    devices,
    sessions,
    obsAudioInputs,
    obsMeters,
    vbCableDiag,
    appRoutes,
    mixStatus,
    mixDraft,
    loadingDevices,
    loadingSessions,
    loadingObs,
    loadingVbCable,
    busyMix,
    lastError,
    sessionFeature,
    bridgeFeature,
    renderDevices,
    captureDevices,
    vbCableRenderDevices,
    physicalRenderDevices,
    physicalCaptureDevices,
    routeMapByPid,
    desktopAudioInputs,
    isLeakProofActive,
    init,
    refreshAll,
    refreshDevices,
    refreshSessions,
    refreshVbCableDiagnostics,
    refreshAppRoutes,
    refreshMixStatus,
    refreshObsAudio,
    setSessionVolume,
    setSessionMute,
    setDeviceVolume,
    setDeviceMute,
    setDefaultDevice,
    setAppOutput,
    openSystemSoundSettings,
    startMix,
    updateMix,
    stopMix,
    toggleMixAppMute,
    toggleMixMicMute,
    setObsInputTracks,
    setObsInputMonitorType,
    toggleObsDesktopAudioMute,
    addSessionToObsSplit,
    detachListeners,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAudioManager, import.meta.hot))
}
