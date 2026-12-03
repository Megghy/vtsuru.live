import type { ServerFunctions } from './rpc/contract'

export type PlatformRuntime = 'web' | 'desktop'

export interface TelemetryConfig {
  host: 'studio' | 'public-page' | 'obs' | 'desktop'
  bugsinkDsn?: string
  hyperdxApiKey?: string
  posthogKey?: string
  posthogHost?: string
  enableSessionReplay?: boolean
  enableAnalytics?: boolean
  enableInDev?: boolean
}

export interface TelemetryClient {
  init: () => Promise<void>
  captureException: (error: unknown, context?: Record<string, unknown>) => void
  captureEvent: (event: string, properties?: Record<string, unknown>) => void
  trackPageView: (pathname: string, feature?: string) => void
  identify: (userId: string, traits?: Record<string, unknown>) => void
  reset: () => void
}

export interface AsyncKeyValueStorage {
  get: <T>(key: string) => Promise<T | null>
  set: <T>(key: string, value: T) => Promise<void>
  remove: (key: string) => Promise<void>
  keys: (prefix?: string) => Promise<string[]>
}

export interface LiveBridgeCapabilities {
  canSendDanmaku: boolean
  canManageRoom: boolean
  canControlObs: boolean
  canControlVts: boolean
  canSaveClip: boolean
  canTranscript: boolean
  canRpc?: boolean
}

interface ObsFilterCapabilitySnapshot {
  filterKinds: string[]
  hasShaderFilter: boolean
  hasCompositeBlur: boolean
  canStageLocalAssets: boolean
}

export interface LiveRoomStatsSnapshot {
  isLive: boolean
  title: string
  onlineCount: number
  watchedCount?: number
  likeCount?: number
  obsConnected?: boolean
  obsStreaming?: boolean
  obsRecording?: boolean
  obsRecordPaused?: boolean
  obsVirtualCamActive?: boolean
  obsReplayBufferActive?: boolean
  obsCurrentScene?: string
  obsScenes?: string[]
  obsFps?: number
  obsKbps?: number
}

export interface ObsNativeFilterSyncPayload {
  targetSourceName: string
  managedPrefix?: string
  filters: Array<{
    name: string
    kind: string
    enabled: boolean
    settings: Record<string, unknown>
  }>
}

export interface LivePlatformBridge {
  getCapabilities: () => LiveBridgeCapabilities
  sendDanmaku?: (roomId: number, message: string) => Promise<void>
  updateRoomTitle?: (roomId: number, title: string) => Promise<void>
  banRoomUser?: (roomId: number, uid: number, hour?: number) => Promise<void>
  unbanRoomUser?: (roomId: number, uid: number) => Promise<void>
  addRoomAdmin?: (roomId: number, uid: number) => Promise<void>
  removeRoomAdmin?: (roomId: number, uid: number) => Promise<void>
  muteRoomUser?: (roomId: number, uid: number, hour?: number) => Promise<void>
  toggleRoomMute?: (roomId: number, level: number) => Promise<void>
  obsGetStatus?: ServerFunctions['obsGetStatus']
  obsGetSceneItems?: ServerFunctions['obsGetSceneItems']
  obsUpsertBrowserSource?: ServerFunctions['obsUpsertBrowserSource']
  obsSyncSceneLayout?: ServerFunctions['obsSyncSceneLayout']
  obsSwitchScene?: (sceneName: string) => Promise<void>
  obsToggleStream?: (streaming: boolean) => Promise<void>
  obsToggleRecord?: (recording: boolean) => Promise<void>
  obsPauseRecord?: (paused: boolean) => Promise<void>
  obsToggleVirtualCam?: (active: boolean) => Promise<void>
  obsToggleSource?: (sceneName: string, sourceName: string, visible: boolean) => Promise<void>
  obsGetFilterCapabilities?: () => Promise<ObsFilterCapabilitySnapshot>
  obsSyncFilters?: (payload: ObsNativeFilterSyncPayload) => Promise<void>
  obsSaveReplayBuffer?: () => Promise<void>
  obsToggleReplayBuffer?: (active: boolean) => Promise<void>
  vtsTriggerHotkey?: (hotkeyId: string) => Promise<void>
  vtsTriggerExpression?: (expressionFile: string, active: boolean) => Promise<void>
  vtsTriggerMacro?: (macroId: string) => Promise<void>
  getLiveRoomStats?: (roomId: number, uid: number) => Promise<LiveRoomStatsSnapshot | null>
  getNowPlaying?: () => Promise<{ title: string; artist?: string; playing?: boolean } | null>
  pingDesktopRpc?: () => Promise<boolean>
}

export interface PlatformAdapter {
  readonly runtime: PlatformRuntime
  readonly storage: AsyncKeyValueStorage
  readonly telemetry: TelemetryClient
  readonly liveBridge?: LivePlatformBridge
  openExternal: (url: string) => Promise<void>
}
