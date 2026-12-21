import { computed, ref } from 'vue'

import { isTauri } from '@/shared/platform'

import {
  persistedGetItemRaw,
  persistedSetItemRaw,
  usePersistedStorage,
  whenPersistedReady,
} from '@/shared/storage/persist'

const releaseAPI = `https://api.vtsuru.suki.club/`
const failoverAPI = `https://failover-api.vtsuru.suki.club/`

export const isDev = import.meta.env.DEV || import.meta.env.MODE === 'development'

const devBackendUrl = (import.meta.env.VITE_DEBUG_DEV_API as string) || 'http://localhost:5010/'
const releaseBackendUrl = (import.meta.env.VITE_DEBUG_RELEASE_API as string) || releaseAPI

// 仅当明确声明 VITE_API === 'dev' 时才使用本地开发后端；默认未配置时一律连接线上 releaseAPI，避免本地未启动后端导致无法显示内容
const debugAPI: string = import.meta.env.VITE_API === 'dev' ? devBackendUrl : releaseBackendUrl

export const apiFail = ref(false)

const API_MANUAL_SELECTION_KEY = 'vtsuru:settings:api-selection-manual'
const API_FAILOVER_SESSION_KEY = 'vtsuru:runtime:api-failover'

export { isTauri }

/** 本地 dev 网页调试模式（非 Tauri 壳，允许初始化纯前端客户端 Store 与本地 WebSocket 功能） */
export const isClientWebDebug = () => !isTauri() && isDev
/** 允许使用本地 VTube Studio（桌面客户端，或本地 dev 网页直连 ws://127.0.0.1） */
export const canUseVts = () => isTauri() || isDev

export interface APIConfig {
  name: string
  url: string
  key: string
}

export type APIKey = 'main' | 'failover'

export const availableAPIs: APIConfig[] = [
  { name: '主API (国内)', url: releaseAPI, key: 'main' },
  { name: '备用API (国外)', url: failoverAPI, key: 'failover' },
]

export const selectedAPIKey = usePersistedStorage<APIKey>('Settings.SelectedAPI', 'main')
export const isManualAPISelection = ref(false)
export const currentAPIKey = computed<APIKey>(() => (apiFail.value ? 'failover' : selectedAPIKey.value))
export const isAutomaticAPIFailover = computed(() => apiFail.value && !isManualAPISelection.value)

function readSessionFailover(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(API_FAILOVER_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

function writeSessionFailover(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (enabled) window.sessionStorage.setItem(API_FAILOVER_SESSION_KEY, '1')
    else window.sessionStorage.removeItem(API_FAILOVER_SESSION_KEY)
  } catch {
    // 隐私模式或禁用 sessionStorage 时跳过持久化
  }
}

export async function initializeAPISelection() {
  if (isDev) return

  await whenPersistedReady(selectedAPIKey)
  const hasManualSelection = (await persistedGetItemRaw(API_MANUAL_SELECTION_KEY)) === '1'
  const savedSelection = await persistedGetItemRaw('Settings.SelectedAPI')

  if (hasManualSelection) {
    isManualAPISelection.value = true
    if (savedSelection === 'main' || savedSelection === 'failover') {
      selectedAPIKey.value = savedSelection
    }
    apiFail.value = false
    writeSessionFailover(false)
    return
  }

  // Ignore legacy node preferences until a new manual choice is recorded.
  isManualAPISelection.value = false
  selectedAPIKey.value = 'main'
  await persistedSetItemRaw('Settings.SelectedAPI', 'main')
  apiFail.value = readSessionFailover()
}

export async function setSelectedAPIKey(key: APIKey) {
  selectedAPIKey.value = key
  isManualAPISelection.value = true
  apiFail.value = false
  writeSessionFailover(false)
  await persistedSetItemRaw('Settings.SelectedAPI', key)
  await persistedSetItemRaw(API_MANUAL_SELECTION_KEY, '1')
}

export function markAPIFailover() {
  if (isDev || selectedAPIKey.value !== 'main' || apiFail.value) return false
  apiFail.value = true
  writeSessionFailover(true)
  return true
}

export function getAPIUrl(key: APIKey): string {
  return availableAPIs.find((api) => api.key === key)?.url || releaseAPI
}

function hasSameOrigin(url: string, base: string): boolean {
  try {
    return new URL(url).origin === new URL(base).origin
  } catch {
    return false
  }
}

export function isManagedAPIUrl(url: string): boolean {
  if (hasSameOrigin(url, releaseAPI) || hasSameOrigin(url, failoverAPI)) return true
  if (isDev && hasSameOrigin(url, debugAPI)) return true
  return hasSameOrigin(url, getCurrentAPIUrl())
}

export function getCurrentAPIUrl(): string {
  if (isDev) {
    return debugAPI
  }
  return getAPIUrl(currentAPIKey.value)
}

export function getApiBaseUrl(): string {
  return new URL('api/', getCurrentAPIUrl()).toString()
}

export function getHubBaseUrl(): string {
  return new URL('hub/', getCurrentAPIUrl()).toString()
}

const FILE_PATH = /^\/f\/\d+(?:\?.*)?$/

/** 后端下发的 /f/{id} 拼到当前 API 源站。已是绝对地址的原样返回。 */
export function resolveFileUrl(path: string | null | undefined): string {
  if (!path) return ''
  if (!FILE_PATH.test(path)) return path
  return new URL(path, getCurrentAPIUrl()).href
}

export function mapToCurrentAPI(url: string): string {
  if (isDev) {
    return url.replace(releaseAPI, debugAPI).replace(failoverAPI, debugAPI)
  }
  const currentAPI = getCurrentAPIUrl()
  return url.replace(releaseAPI, currentAPI).replace(failoverAPI, currentAPI)
}

export const BASE_URL = isDev ? debugAPI : apiFail.value ? failoverAPI : releaseAPI

export const BASE_API_URL = `${BASE_URL}api/`
export const BASE_HUB_URL = `${BASE_URL}hub/`
