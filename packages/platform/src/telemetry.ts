import { createLogger } from '@vtsuru/shared'

import {
  BUGSINK_IGNORE_ERRORS,
  canInitHyperDX,
  isLocalhostRuntime,
  shouldIgnoreErrorMessage,
} from './telemetry-guards'
import type { TelemetryClient, TelemetryConfig } from './types'

const log = createLogger('telemetry')

const DEFAULT_BUGSINK_DSN = 'https://cc64380340634181a0dc73f6c453b60d@bugsink.suki.club/1'
const DEFAULT_HYPERDX_KEY = '7d1eb66c-24b8-445e-a406-dc2329fa9423'
const DEFAULT_POSTHOG_KEY = 'phc_xoWy9iMXuhtqNAiw6hguyrjvGmy9KnXXSAWZpWBdpS76'
const DEFAULT_POSTHOG_HOST = 'https://us.i.posthog.com'
const DEVICE_FP_KEY = 'vtsuru:device:fingerprint'
const MAX_QUEUED_EVENTS = 30

interface QueuedEvent {
  event: string
  properties?: Record<string, unknown>
}

export function createTelemetryClient(config: TelemetryConfig): TelemetryClient {
  const isObs = config.host === 'obs'
  const bugsinkDsn =
    config.bugsinkDsn ??
    (import.meta.env?.VITE_BUGSINK_DSN as string | undefined) ??
    DEFAULT_BUGSINK_DSN
  const hyperdxKey =
    config.hyperdxApiKey ??
    (import.meta.env?.VITE_HYPERDX_API_KEY as string | undefined) ??
    DEFAULT_HYPERDX_KEY
  const posthogKey =
    config.posthogKey ??
    (import.meta.env?.VITE_POSTHOG_KEY as string | undefined) ??
    DEFAULT_POSTHOG_KEY
  const posthogHost =
    config.posthogHost ??
    (import.meta.env?.VITE_POSTHOG_HOST as string | undefined) ??
    DEFAULT_POSTHOG_HOST

  let sentryModule: typeof import('@sentry/react') | null = null
  let hyperdxModule: typeof import('@hyperdx/browser').default | null = null
  let posthogInstance: typeof import('posthog-js').default | null = null
  let initialized = false
  const eventQueue: QueuedEvent[] = []

  const flushPosthogQueue = () => {
    if (!posthogInstance) return
    while (eventQueue.length > 0) {
      const next = eventQueue.shift()
      if (next) {
        posthogInstance.capture(next.event, next.properties)
      }
    }
  }

  const initBugsink = async () => {
    if (!bugsinkDsn || (import.meta.env?.DEV && !config.enableInDev)) return
    const Sentry = await import('@sentry/react')
    Sentry.init({
      dsn: bugsinkDsn,
      environment: (import.meta.env?.MODE as string | undefined) ?? 'production',
      initialScope: { tags: { app: `vtsuru-web:${config.host}` } },
      ignoreErrors: BUGSINK_IGNORE_ERRORS,
      denyUrls: [/hyperdx-vendor/],
    })
    sentryModule = Sentry

    if (!isObs && typeof localStorage !== 'undefined') {
      let fp = localStorage.getItem(DEVICE_FP_KEY)
      if (!fp) {
        const FingerprintJS = await import('@fingerprintjs/fingerprintjs')
        const agent = await FingerprintJS.load()
        const result = await agent.get()
        fp = result.visitorId
        localStorage.setItem(DEVICE_FP_KEY, fp)
      }
      Sentry.setTag('device_fingerprint', fp)
    }
  }

  const initHyperDX = async () => {
    if (isObs || !hyperdxKey || !canInitHyperDX()) return
    const { default: HyperDX } = await import('@hyperdx/browser')
    HyperDX.init({
      apiKey: hyperdxKey,
      service: `vtsuru-web-${config.host}`,
      tracePropagationTargets: [/^https:\/\/(api|failover-api)\.vtsuru\.suki\.club\//i],
      advancedNetworkCapture: true,
      ignoreUrls: [/localhost/i, /^https:\/\/files\.vtsuru\.suki\.club\//i],
    })
    hyperdxModule = HyperDX
  }

  const initPostHog = async () => {
    if (isObs || config.enableAnalytics === false || !posthogKey) return
    const enableInDev = (import.meta.env?.VITE_POSTHOG_ENABLE_DEV as string | undefined) === 'true'
    if ((import.meta.env?.DEV || isLocalhostRuntime()) && !enableInDev && !config.enableInDev) {
      return
    }
    const { default: posthog } = await import('posthog-js')
    posthog.init(posthogKey, {
      api_host: posthogHost,
      person_profiles: 'identified_only',
      capture_pageview: false,
      capture_pageleave: true,
      autocapture: false,
      disable_session_recording: config.enableSessionReplay !== true,
      persistence: 'localStorage+cookie',
    })
    posthogInstance = posthog
    flushPosthogQueue()
  }

  return {
    async init() {
      if (initialized) return
      initialized = true
      await Promise.allSettled([initBugsink(), initHyperDX(), initPostHog()])
    },
    captureException(error, context) {
      const msg = error instanceof Error ? error.message : String(error)
      if (shouldIgnoreErrorMessage(msg)) return
      if (sentryModule) {
        sentryModule.captureException(error, context ? { extra: context } : undefined)
      } else {
        log.error(`exception (${config.host})`, { error, context })
      }
    },
    captureEvent(event, properties) {
      if (isObs || config.enableAnalytics === false) return
      if (posthogInstance) {
        posthogInstance.capture(event, properties)
        return
      }
      if (eventQueue.length < MAX_QUEUED_EVENTS) {
        eventQueue.push({ event, properties })
      }
    },
    trackPageView(pathname, feature) {
      if (isObs || config.enableAnalytics === false) return
      this.captureEvent('$pageview', { $current_url: pathname, host: config.host })
      if (feature) {
        this.captureEvent('feature_used', { feature, pathname, host: config.host })
      }
    },
    identify(userId, traits) {
      sentryModule?.setUser({
        id: userId,
        username: typeof traits?.name === 'string' ? traits.name : undefined,
      })
      hyperdxModule?.setGlobalAttributes({
        userId,
        userName: typeof traits?.name === 'string' ? traits.name : '',
      })
      posthogInstance?.identify(userId, traits)
    },
    reset() {
      sentryModule?.setUser(null)
      posthogInstance?.reset()
    },
  }
}
