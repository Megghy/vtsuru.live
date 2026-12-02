export { PlatformProvider, usePlatform, type PlatformProviderProps } from './context'
export {
  createIndexedDbStorage,
  createMemoryStorage,
  readLocalPref,
  removeLocalPref,
  writeLocalPref,
} from './storage'
export { createTelemetryClient } from './telemetry'
export {
  BUGSINK_IGNORE_ERRORS,
  canInitHyperDX,
  isLocalhostRuntime,
  shouldIgnoreErrorMessage,
} from './telemetry-guards'
export type {
  AsyncKeyValueStorage,
  LiveBridgeCapabilities,
  LivePlatformBridge,
  LiveRoomStatsSnapshot,
  ObsNativeFilterSyncPayload,
  PlatformAdapter,
  PlatformRuntime,
  TelemetryClient,
  TelemetryConfig,
} from './types'
export { createWebPlatformAdapter } from './web'
