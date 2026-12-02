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
}

export interface LiveBridgeCapabilities {
  canSendDanmaku: boolean
  canManageRoom: boolean
  canControlObs: boolean
  canControlVts: boolean
  canSaveClip: boolean
  canTranscript: boolean
}

export interface LiveRoomStatsSnapshot {
  isLive: boolean
  title: string
  onlineCount: number
  watchedCount?: number
  likeCount?: number
  obsConnected?: boolean
  obsStreaming?: boolean
  obsCurrentScene?: string
  obsScenes?: string[]
  obsFps?: number
  obsKbps?: number
}

export interface ObsNativeFilterSyncPayload {
  targetSourceName: string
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
  obsSwitchScene?: (sceneName: string) => Promise<void>
  obsToggleStream?: (streaming: boolean) => Promise<void>
  obsToggleSource?: (sceneName: string, sourceName: string, visible: boolean) => Promise<void>
  obsSyncFilters?: (payload: ObsNativeFilterSyncPayload) => Promise<void>
  obsSaveReplayBuffer?: () => Promise<void>
  vtsTriggerHotkey?: (hotkeyId: string) => Promise<void>
  vtsTriggerExpression?: (expressionFile: string, active: boolean) => Promise<void>
  getLiveRoomStats?: (roomId: number, uid: number) => Promise<LiveRoomStatsSnapshot | null>
}

export interface PlatformAdapter {
  readonly runtime: PlatformRuntime
  readonly storage: AsyncKeyValueStorage
  readonly telemetry: TelemetryClient
  readonly liveBridge?: LivePlatformBridge
  openExternal: (url: string) => Promise<void>
}
