import { createIndexedDbStorage } from './storage'
import { createTelemetryClient } from './telemetry'
import type { PlatformAdapter, TelemetryConfig } from './types'

export function createWebPlatformAdapter(config: TelemetryConfig): PlatformAdapter {
  return {
    runtime: 'web',
    storage: createIndexedDbStorage(),
    telemetry: createTelemetryClient(config),
    async openExternal(url) {
      if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer')
      }
    },
  }
}
