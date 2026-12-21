import type { PostHog } from 'posthog-js'
import type { RouteLocationNormalized } from 'vue-router'

import type { ResponseAccountInfo } from '@/api/generated/model'
import { isTauri } from '@/shared/config'
import { isObsRoutePath } from '@/shared/utils/network'

const POSTHOG_KEY =
  import.meta.env.VITE_POSTHOG_KEY?.trim() || 'phc_xoWy9iMXuhtqNAiw6hguyrjvGmy9KnXXSAWZpWBdpS76'
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com'
const UMAMI_SCRIPT_URL = import.meta.env.VITE_UMAMI_SCRIPT_URL?.trim() || ''
const UMAMI_WEBSITE_ID = import.meta.env.VITE_UMAMI_WEBSITE_ID?.trim() || ''
const ATTRIBUTION_STORAGE_KEY = 'vtsuru_growth_attribution_v1'
const SENSITIVE_QUERY_PARAMS = new Set(['token', 'access_token', 'refresh_token', 'id_token', 'jwt', 'key', 'api_key', 'apikey', 'as', 'auth', 'secret'])

export function sanitizeAnalyticsUrl(rawUrl: string): string {
  if (!rawUrl) return ''
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://vtsuru.live'
    const parsed = new URL(rawUrl, base)
    if (isObsRoutePath(parsed.pathname)) {
      return `${parsed.origin}${parsed.pathname}`
    }
    const keysToDelete: string[] = []
    parsed.searchParams.forEach((_value, key) => {
      if (SENSITIVE_QUERY_PARAMS.has(key.toLowerCase())) keysToDelete.push(key)
    })
    for (const key of keysToDelete) parsed.searchParams.delete(key)
    return parsed.toString()
  } catch {
    return ''
  }
}

function sanitizePostHogEvent<T extends { properties?: Record<string, unknown> } | null>(event: T): T {
  if (!event?.properties) return event
  for (const field of ['$current_url', '$initial_current_url', '$referrer', '$initial_referrer']) {
    const value = event.properties[field]
    if (typeof value === 'string') {
      event.properties[field] = sanitizeAnalyticsUrl(value)
    }
  }
  return event
}

interface UmamiTracker {
  track: (event?: string | Record<string, unknown>, data?: Record<string, unknown>) => void
}

declare global {
  interface Window {
    umami?: UmamiTracker
  }
}

type AnalyticsPropValue = string | number | boolean | null | string[]
export type AnalyticsEventProps = Record<string, AnalyticsPropValue | undefined>

let posthogClient: PostHog | null = null
let initPromise: Promise<PostHog | null> | null = null
let umamiScriptInjected = false
let cachedAttribution: Record<string, string> | null = null
let lastIdentifiedKey: string | null = null
let pendingIdentifyAccount: ResponseAccountInfo | null = null
let lastPageKey = ''

const pendingEvents: Array<{ event: string; props: Record<string, AnalyticsPropValue> }> = []
const MAX_PENDING_EVENTS = 30

// 将路由名归一为稳定的功能 key，便于在 PostHog 中按 feature 统计独立用户数
const ROUTE_FEATURE_MAP: Record<string, { feature: string; label: string; section: string }> = {
  'manage-index': { feature: 'manage-dashboard', label: '管理面板', section: 'manage' },
  'manage-userPageBuilder': { feature: 'user-page-builder', label: '主页装修', section: 'manage' },
  'manage-obsSceneEditor': { feature: 'obs-scene-editor', label: 'OBS 场景编辑器', section: 'manage' },
  'manage-obsStore': { feature: 'obs-store', label: 'OBS 组件库', section: 'manage' },
  'manage-pngtuber': { feature: 'pngtuber', label: 'PNGtuber', section: 'manage' },
  'obs-store-index': { feature: 'obs-store-public', label: 'OBS 组件商店（公开）', section: 'obs-store-public' },
  'manage-danmuji': { feature: 'danmuji', label: '弹幕机', section: 'manage' },
  'manage-questionBox': { feature: 'question-box', label: '提问箱', section: 'manage' },
  'manage-songList': { feature: 'song-list', label: '歌单', section: 'manage' },
  'manage-schedule': { feature: 'schedule', label: '日程表', section: 'manage' },
  'manage-liveRequest': { feature: 'live-request', label: '点播', section: 'manage' },
  'manage-musicRequest': { feature: 'music-request', label: '点歌机', section: 'manage' },
  'manage-liveQueue': { feature: 'live-queue', label: '排队', section: 'manage' },
  'manage-liveLottery': { feature: 'live-lottery', label: '弹幕抽奖', section: 'manage' },
  'manage-lottery': { feature: 'dynamic-lottery', label: '动态抽奖', section: 'manage' },
  'manage-speech': { feature: 'speech-tts', label: '读弹幕', section: 'manage' },
  'manage-danmakuVote': { feature: 'danmaku-vote', label: '弹幕投票', section: 'manage' },
  'manage-videoCollect': { feature: 'video-collect', label: '视频征集', section: 'manage' },
  'manage-point': { feature: 'point', label: '积分和礼物', section: 'manage' },
  'manage-event': { feature: 'guard-sc', label: '舰长和SC', section: 'manage' },
  'manage-live': { feature: 'live-record', label: '直播记录', section: 'manage' },
  'manage-analyze': { feature: 'live-analyze', label: '直播数据', section: 'manage' },
  'manage-history': { feature: 'history', label: '历史记录', section: 'manage' },
  'manage-qqBot': { feature: 'qq-bot', label: 'QQ 群机器人', section: 'manage' },
  'manage-tools-dashboard': { feature: 'tools-dashboard', label: '工具箱', section: 'manage' },
  'manage-feedback': { feature: 'feedback', label: '反馈', section: 'manage' },
  'live-dashboard': { feature: 'live-dashboard', label: '中控台', section: 'live' },
  'org-index': { feature: 'org', label: '组织', section: 'org' },
  'org-detail': { feature: 'org', label: '组织', section: 'org' },
}

function isAnalyticsHostAllowed(): boolean {
  if (typeof window === 'undefined') return false
  if (import.meta.env.VITE_POSTHOG_ENABLE_DEV === 'true') return true
  if (import.meta.env.DEV || import.meta.env.MODE === 'development') return false
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1') return false
  return true
}

function canInitPostHog(): boolean {
  return Boolean(POSTHOG_KEY) && isAnalyticsHostAllowed()
}

function canInitUmami(): boolean {
  return Boolean(UMAMI_SCRIPT_URL && UMAMI_WEBSITE_ID) && isAnalyticsHostAllowed()
}

function ensureUmamiLoaded() {
  if (umamiScriptInjected || !canInitUmami() || typeof document === 'undefined') return
  umamiScriptInjected = true
  const script = document.createElement('script')
  script.defer = true
  script.src = UMAMI_SCRIPT_URL
  script.dataset.websiteId = UMAMI_WEBSITE_ID
  script.dataset.autoTrack = 'false'
  document.head.appendChild(script)
}

function readFirstTouchAttribution(): Record<string, string> {
  if (cachedAttribution) return cachedAttribution
  if (typeof window === 'undefined') return {}

  let stored: Record<string, string> = {}
  try {
    const raw = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') stored = parsed as Record<string, string>
    }
  } catch {
    // 忽略隐私模式下 sessionStorage 访问异常
  }

  const next: Record<string, string> = { ...stored }
  const params = new URLSearchParams(window.location.search)
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const) {
    if (next[key]) continue
    const value = params.get(key)?.trim()
    if (value) next[key] = value
  }
  if (!next.landing_path) {
    next.landing_path = window.location.pathname
  }
  if (!next.referrer_domain && document.referrer) {
    try {
      const refUrl = new URL(document.referrer)
      if (refUrl.hostname && refUrl.hostname !== window.location.hostname) {
        next.referrer_domain = refUrl.hostname
      }
    } catch {
      // 忽略非法 referrer URL
    }
  }

  cachedAttribution = next
  try {
    window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 忽略存储配额或隐私模式异常
  }
  return next
}

export function getGrowthAttribution(): Record<string, string> {
  return { ...readFirstTouchAttribution() }
}

function sanitizeProps(props: AnalyticsEventProps): Record<string, AnalyticsPropValue> {
  const result: Record<string, AnalyticsPropValue> = {}
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined) result[key] = value
  }
  return result
}

function applyIdentify(client: PostHog, account: ResponseAccountInfo) {
  if (!account?.id) return
  const enabledFunctions = Array.isArray(account.settings?.enableFunctions)
    ? account.settings.enableFunctions.map(String)
    : []
  const sig = `${account.id}|${account.name ?? ''}|${Boolean(account.isBiliVerified)}|${enabledFunctions.join(',')}`
  if (lastIdentifiedKey === sig) return
  lastIdentifiedKey = sig

  client.identify(String(account.id), {
    name: account.name || undefined,
    is_bili_verified: Boolean(account.isBiliVerified),
    is_email_verified: account.isEmailVerified !== false,
    enabled_functions: enabledFunctions,
    enabled_functions_count: enabledFunctions.length,
  })
}

export function initAnalytics(): Promise<PostHog | null> {
  readFirstTouchAttribution()
  ensureUmamiLoaded()
  if (posthogClient) return Promise.resolve(posthogClient)
  if (initPromise) return initPromise
  if (!canInitPostHog()) return Promise.resolve(null)

  initPromise = import('posthog-js')
    .then((mod) => {
      const client = (mod.default ?? mod) as PostHog
      client.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        person_profiles: 'identified_only',
        capture_pageview: false,
        capture_pageleave: true,
        autocapture: false,
        disable_session_recording: true,
        persistence: 'localStorage+cookie',
        before_send: sanitizePostHogEvent,
      })
      posthogClient = client

      if (pendingIdentifyAccount?.id) {
        applyIdentify(client, pendingIdentifyAccount)
        pendingIdentifyAccount = null
      }

      if (pendingEvents.length > 0) {
        for (const item of pendingEvents.splice(0, pendingEvents.length)) {
          client.capture(item.event, item.props)
        }
      }

      return client
    })
    .catch((err) => {
      console.warn('[analytics] PostHog 初始化失败', err)
      initPromise = null
      return null
    })

  return initPromise
}

export function identifyAnalyticsUser(account: ResponseAccountInfo | null | undefined) {
  if (!account?.id) return
  if (posthogClient) {
    applyIdentify(posthogClient, account)
    return
  }
  pendingIdentifyAccount = account
}

export function resetAnalyticsUser() {
  lastIdentifiedKey = null
  pendingIdentifyAccount = null
  posthogClient?.reset()
}

export function captureAnalyticsEvent(event: string, props: AnalyticsEventProps = {}) {
  const cleanProps = sanitizeProps(props)
  if (canInitUmami() && typeof window !== 'undefined' && window.umami && event !== '$pageview') {
    try {
      window.umami.track(event, cleanProps)
    } catch {
      // 忽略第三方脚本异常
    }
  }
  if (!canInitPostHog()) return
  if (posthogClient) {
    posthogClient.capture(event, cleanProps)
    return
  }
  if (pendingEvents.length < MAX_PENDING_EVENTS) {
    pendingEvents.push({ event, props: cleanProps })
  }
}

export function trackGrowthEvent(event: string, props: AnalyticsEventProps = {}) {
  captureAnalyticsEvent(event, {
    ...readFirstTouchAttribution(),
    ...props,
  })
}

function getQueryComponentSlug(to: RouteLocationNormalized): string {
  const raw = to.query.component ?? to.query.active
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' ? value.trim() : ''
}

function resolveRouteFeature(to: RouteLocationNormalized): {
  feature?: string
  label?: string
  section: string
} {
  const routeName = to.name?.toString() ?? ''
  if (routeName === 'obs-store-index' || routeName === 'manage-obsStore') {
    const componentSlug = getQueryComponentSlug(to)
    if (componentSlug) {
      return {
        feature: `obs-widget:${componentSlug}`,
        label: componentSlug,
        section: routeName === 'obs-store-index' ? 'obs-store-public' : 'manage',
      }
    }
  }
  const parentName = typeof to.meta.parent === 'string' ? to.meta.parent : ''
  const matched = ROUTE_FEATURE_MAP[routeName] ?? ROUTE_FEATURE_MAP[parentName]
  if (matched) return matched

  if (to.path.startsWith('/manage/tools/')) {
    const slug = to.path.slice('/manage/tools/'.length).split('/')[0] || 'unknown'
    return {
      feature: `tool:${slug}`,
      label: typeof to.meta.title === 'string' ? to.meta.title : slug,
      section: 'tools',
    }
  }
  if (to.path.startsWith('/client')) {
    const slug = routeName || to.path.replace(/^\/client\/?/, '') || 'home'
    return {
      feature: `client:${slug}`,
      label: typeof to.meta.title === 'string' ? to.meta.title : slug,
      section: 'client',
    }
  }
  if (to.path.startsWith('/obs-store/')) {
    const slug = to.path.slice('/obs-store/'.length).split('/')[0] || 'widget'
    return {
      feature: `obs-widget:${slug}`,
      label: typeof to.meta.title === 'string' ? to.meta.title : slug,
      section: 'obs',
    }
  }
  if (to.path.startsWith('/obs/')) {
    const slug = to.path.slice('/obs/'.length).split('/')[0] || 'overlay'
    return {
      feature: `obs:${slug}`,
      label: typeof to.meta.title === 'string' ? to.meta.title : slug,
      section: 'obs',
    }
  }
  if (to.path.startsWith('/@') || to.path.startsWith('/user/')) {
    return { section: 'public-page' }
  }
  if (to.path.startsWith('/manage')) {
    return { section: 'manage' }
  }
  return { section: 'web' }
}

export function trackPageView(to: RouteLocationNormalized) {
  if (typeof window === 'undefined') return
  const attribution = readFirstTouchAttribution()
  const hasPostHog = canInitPostHog()
  const hasUmami = canInitUmami()
  if (!hasPostHog && !hasUmami) return

  const routeName = to.name?.toString() || undefined
  const componentSlug =
    routeName === 'obs-store-index' || routeName === 'manage-obsStore' ? getQueryComponentSlug(to) : ''
  const pageKey = `${to.path}|${routeName ?? ''}|${componentSlug}`
  if (pageKey === lastPageKey) return
  lastPageKey = pageKey

  const resolved = resolveRouteFeature(to)
  const title = typeof to.meta.title === 'string' ? to.meta.title : undefined
  const tauri = isTauri()

  if (hasUmami && window.umami) {
    try {
      const safeUrl = componentSlug ? `${to.path}?component=${encodeURIComponent(componentSlug)}` : to.path
      window.umami.track({
        url: safeUrl,
        title: document.title || title || to.path,
      })
    } catch {
      // 忽略第三方脚本异常
    }
  }

  if (isObsRoutePath(to.path)) {
    return
  }

  captureAnalyticsEvent('$pageview', {
    $current_url: sanitizeAnalyticsUrl(window.location.href),
    route_name: routeName,
    page_title: title,
    section: resolved.section,
    feature: resolved.feature,
    is_tauri: tauri,
    ...attribution,
  })

  if (resolved.feature) {
    captureAnalyticsEvent('feature_used', {
      feature: resolved.feature,
      feature_label: resolved.label,
      section: resolved.section,
      route_name: routeName,
      is_tauri: tauri,
      ...attribution,
    })
  }
}

export function trackManageToolSuccess(tool: string, action: string, data: AnalyticsEventProps = {}) {
  captureAnalyticsEvent('manage_tool_success', {
    feature: `tool:${tool}`,
    tool,
    action,
    ...data,
  })
}
