import { invoke, isTauri } from '@tauri-apps/api/core'
import { arch as osArch, platform as osPlatform } from '@tauri-apps/plugin-os'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

const REQUIRED_CLIENT_VERSION = '0.1.14'
const CLIENT_API_LEVEL = 3

type ClientFeatureKey =
  | 'global-shortcut'
  | 'rpc'
  | 'transcription'
  | 'tool-manager'
  | 'obs-config'
  | 'vts-config'
  | 'port-probe'
  | 'universal-rpc'
  | 'overlay-hotzone'
  | 'netease-local-music'

export interface ClientFeatureSpec {
  key: ClientFeatureKey
  label: string
  minVersion: string
  requiredCapability?: string
}

export const CLIENT_FEATURES: readonly ClientFeatureSpec[] = [
  {
    key: 'global-shortcut',
    label: '全局快捷键',
    minVersion: '0.1.8',
    requiredCapability: 'global_shortcut',
  },
  {
    key: 'rpc',
    label: '本地开放 RPC (127.0.0.1:29304)',
    minVersion: '0.1.9',
    requiredCapability: 'rpc',
  },
  {
    key: 'transcription',
    label: 'FFmpeg 实时语音转写',
    minVersion: '0.1.11',
    requiredCapability: 'transcription',
  },
  {
    key: 'tool-manager',
    label: 'OBS / VTS 托管工具探测与启停',
    minVersion: '0.1.14',
    requiredCapability: 'tool_discovery',
  },
  {
    key: 'obs-config',
    label: 'OBS WebSocket 配置读写',
    minVersion: '0.1.14',
    requiredCapability: 'obs_config_read',
  },
  {
    key: 'vts-config',
    label: 'VTube Studio 配置读写',
    minVersion: '0.1.14',
    requiredCapability: 'vts_config_read',
  },
  {
    key: 'port-probe',
    label: '本机端口探测',
    minVersion: '0.1.14',
    requiredCapability: 'port_probe',
  },
  {
    key: 'universal-rpc',
    label: '通用防 SSRF HTTP / 流媒体代理 / 授权文件总线',
    minVersion: '0.1.16',
    requiredCapability: 'universal_http',
  },
  {
    key: 'overlay-hotzone',
    label: '悬浮窗穿透热区豁免',
    minVersion: '0.1.14',
    requiredCapability: 'overlay_click_through_hotzone',
  },
  {
    key: 'netease-local-music',
    label: '网易云音乐原生协议与本地曲库',
    minVersion: '0.1.16',
    requiredCapability: 'netease_local_music',
  },
] as const

export interface ClientCapabilitiesSnapshot {
  version: string
  apiLevel: number
  os: string
  arch: string
  features: string[]
}

export interface ClientDiagnosticsInfo {
  version?: string
  os?: string
  arch?: string
  autostartLaunch?: boolean
  logDir?: string
  logFiles?: string[]
  rpc?: {
    running?: boolean
    port?: number
    connections?: number
  }
  heartbeat?: {
    lastBeatAt?: number
    autoReload?: boolean
  }
  ffmpeg?: {
    available?: boolean
    path?: string
    version?: string
  }
  activeFfmpegJobs?: Array<{ jobId: string; status: string }>
  memoryTotal?: number
  memoryFree?: number
  [key: string]: unknown
}

export interface ManagedToolSnapshot {
  obs?: {
    installed?: boolean
    running?: boolean
    executablePath?: string
    configDir?: string
    pluginDir?: string
    wsEnabled?: boolean
    wsPort?: number
    wsAuthRequired?: boolean
    wsPassword?: string
    hasSpoutPlugin?: boolean
    hasNdiPlugin?: boolean
  }
  vts?: {
    installed?: boolean
    running?: boolean
    steamInstalled?: boolean
    executablePath?: string
    rootDir?: string
    modelsDir?: string
    itemsDir?: string
    configDir?: string
    backgroundsDir?: string
    apiEnabled?: boolean
    apiPort?: number
  }
  [key: string]: unknown
}

type FeatureBlockReason = 'not-tauri' | 'version-unknown' | 'outdated' | 'missing-capability'

interface FeatureCheckResult {
  supported: boolean
  reason?: FeatureBlockReason
  minVersion: string
  currentVersion: string | null
}

export function isTauriRuntime(): boolean {
  try {
    return isTauri()
  } catch {
    return false
  }
}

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

export async function safeInvoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T | null> {
  if (!isTauriRuntime()) return null
  try {
    return await invoke<T>(command, args)
  } catch {
    return null
  }
}

export async function strictInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauriRuntime()) {
    throw new Error(`命令 ${command} 仅可在桌面客户端运行时执行`)
  }
  return invoke<T>(command, args)
}

interface ClientRuntimeState {
  isTauri: boolean
  version: string | null
  apiLevel: number
  os: string
  arch: string
  features: string[]
  autostartLaunch: boolean
  ready: boolean
  needsUpgradeBanner: boolean
  refresh: () => Promise<void>
  checkFeature: (key: ClientFeatureKey) => FeatureCheckResult
}

export const clientRuntimeStore = createStore<ClientRuntimeState>((set, get) => ({
  isTauri: isTauriRuntime(),
  version: null,
  apiLevel: isTauriRuntime() ? CLIENT_API_LEVEL : 0,
  os: typeof navigator !== 'undefined' ? navigator.platform : 'unknown',
  arch: 'x64',
  features: [],
  autostartLaunch: false,
  ready: false,
  needsUpgradeBanner: false,

  async refresh() {
    const inTauri = isTauriRuntime()
    if (!inTauri) {
      set({
        isTauri: false,
        version: '2.0.0-web',
        apiLevel: 0,
        features: [],
        ready: true,
        needsUpgradeBanner: false,
      })
      return
    }

    const [caps, autostart] = await Promise.all([
      safeInvoke<ClientCapabilitiesSnapshot>('get_client_capabilities'),
      safeInvoke<boolean>('is_autostart_launch'),
    ])
    const version = caps?.version ?? null
    let detectedOs = caps?.os
    let detectedArch = caps?.arch
    if (!detectedOs || !detectedArch) {
      try {
        detectedOs = detectedOs ?? osPlatform()
        detectedArch = detectedArch ?? osArch()
      } catch {
        // ignore outside Tauri
      }
    }
    set({
      isTauri: true,
      version,
      apiLevel: caps?.apiLevel ?? CLIENT_API_LEVEL,
      os: detectedOs ?? 'windows',
      arch: detectedArch ?? 'x86_64',
      features: Array.isArray(caps?.features) ? caps.features : [],
      autostartLaunch: Boolean(autostart),
      ready: true,
      needsUpgradeBanner: Boolean(version && compareSemver(version, REQUIRED_CLIENT_VERSION) < 0),
    })
  },

  checkFeature(key) {
    const spec = CLIENT_FEATURES.find((item) => item.key === key)
    const minVersion = spec?.minVersion ?? REQUIRED_CLIENT_VERSION
    const { isTauri: inTauri, version, features } = get()
    if (!inTauri) {
      return { supported: false, reason: 'not-tauri', minVersion, currentVersion: version }
    }
    if (!version) {
      return { supported: false, reason: 'version-unknown', minVersion, currentVersion: null }
    }
    if (compareSemver(version, minVersion) < 0) {
      return { supported: false, reason: 'outdated', minVersion, currentVersion: version }
    }
    if (
      spec?.requiredCapability &&
      features.length > 0 &&
      !features.includes(spec.requiredCapability)
    ) {
      return {
        supported: false,
        reason: 'missing-capability',
        minVersion,
        currentVersion: version,
      }
    }
    return { supported: true, minVersion, currentVersion: version }
  },
}))

export function useClientRuntime<T>(selector: (state: ClientRuntimeState) => T): T {
  return useStore(clientRuntimeStore, selector)
}
