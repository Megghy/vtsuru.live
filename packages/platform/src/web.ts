import { createLogger } from '@vtsuru/shared'

import type {
  AsyncKeyValueStorage,
  PlatformAdapter,
  TelemetryClient,
  TelemetryConfig,
} from './types'

const telemetryLog = createLogger('telemetry')

export function createNoopTelemetryClient(config: TelemetryConfig): TelemetryClient {
  return {
    captureException(error, context) {
      telemetryLog.error(`exception (${config.host})`, { error, context })
    },
    captureEvent(event, properties) {
      if (config.enableAnalytics === false) return
      telemetryLog.debug(`event:${event} (${config.host})`, properties)
    },
    identify(userId) {
      telemetryLog.debug(`identify (${config.host})`, { userId })
    },
    reset() {
      telemetryLog.debug(`reset (${config.host})`)
    },
  }
}

export function createMemoryStorage(): AsyncKeyValueStorage {
  const store = new Map<string, unknown>()
  return {
    async get<T>(key: string) {
      return (store.get(key) as T | undefined) ?? null
    },
    async set<T>(key: string, value: T) {
      store.set(key, value)
    },
    async remove(key: string) {
      store.delete(key)
    },
  }
}

export function createWebPlatformAdapter(config: TelemetryConfig): PlatformAdapter {
  const memory = createMemoryStorage()
  return {
    runtime: 'web',
    storage: memory,
    telemetry: createNoopTelemetryClient(config),
    async openExternal(url) {
      if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer')
      }
    },
  }
}
