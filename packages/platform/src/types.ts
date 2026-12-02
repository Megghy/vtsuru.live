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

export interface PlatformAdapter {
  readonly runtime: PlatformRuntime
  readonly storage: AsyncKeyValueStorage
  readonly telemetry: TelemetryClient
  openExternal: (url: string) => Promise<void>
}
