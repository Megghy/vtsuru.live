export type ApiEndpointKey = 'main' | 'failover'

export interface ApiEndpointConfig {
  mainOrigin?: string
  failoverOrigin?: string
  localOrigin?: string
  useLocalDev?: boolean
  isDev?: boolean
}

export const DEFAULT_API_ORIGINS = {
  main: 'https://api.vtsuru.suki.club/',
  failover: 'https://failover-api.vtsuru.suki.club/',
  local: 'http://localhost:5010/',
} as const

const KEY_MANUAL = 'vtsuru:settings:api-selection-manual'
const KEY_SELECTED = 'vtsuru:settings:selected-api'
const KEY_SESSION_FAILOVER = 'vtsuru:runtime:api-failover'

function ensureTrailingSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`
}

function readStorage(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function writeStorage(storage: Storage | undefined, key: string, value: string | null): void {
  try {
    if (!storage) return
    if (value === null) {
      storage.removeItem(key)
    } else {
      storage.setItem(key, value)
    }
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

export class ApiEndpointManager {
  private readonly mainOrigin: string
  private readonly failoverOrigin: string
  private readonly localOrigin: string
  private readonly useLocalDev: boolean
  private readonly isDev: boolean

  private selectedKey: ApiEndpointKey = 'main'
  private failedOver = false
  private readonly listeners = new Set<() => void>()

  constructor(config: ApiEndpointConfig = {}) {
    this.mainOrigin = ensureTrailingSlash(config.mainOrigin ?? DEFAULT_API_ORIGINS.main)
    this.failoverOrigin = ensureTrailingSlash(config.failoverOrigin ?? DEFAULT_API_ORIGINS.failover)
    this.localOrigin = ensureTrailingSlash(config.localOrigin ?? DEFAULT_API_ORIGINS.local)
    this.useLocalDev = Boolean(config.useLocalDev)
    this.isDev = Boolean(config.isDev)
    this.initialize()
  }

  private get localStorageRef(): Storage | undefined {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  }

  private get sessionStorageRef(): Storage | undefined {
    return typeof sessionStorage === 'undefined' ? undefined : sessionStorage
  }

  private initialize(): void {
    if (this.isDev) return
    const manual = readStorage(this.localStorageRef, KEY_MANUAL) === '1'
    if (manual) {
      const saved = readStorage(this.localStorageRef, KEY_SELECTED)
      this.selectedKey = saved === 'failover' ? 'failover' : 'main'
      this.failedOver = false
      writeStorage(this.sessionStorageRef, KEY_SESSION_FAILOVER, null)
      return
    }
    this.selectedKey = 'main'
    this.failedOver = readStorage(this.sessionStorageRef, KEY_SESSION_FAILOVER) === '1'
  }

  get origin(): string {
    if (this.isDev && this.useLocalDev) {
      return this.localOrigin
    }
    if (this.selectedKey === 'failover' || this.failedOver) {
      return this.failoverOrigin
    }
    return this.mainOrigin
  }

  get apiBaseUrl(): string {
    return new URL('api/', this.origin).toString()
  }

  get hubBaseUrl(): string {
    return new URL('hub/', this.origin).toString()
  }

  get activeKey(): ApiEndpointKey {
    return this.selectedKey === 'failover' || this.failedOver ? 'failover' : 'main'
  }

  get isFailedOver(): boolean {
    return this.failedOver
  }

  selectEndpoint(key: ApiEndpointKey, manual = true): void {
    this.selectedKey = key
    this.failedOver = false
    writeStorage(this.localStorageRef, KEY_SELECTED, key)
    writeStorage(this.localStorageRef, KEY_MANUAL, manual ? '1' : null)
    writeStorage(this.sessionStorageRef, KEY_SESSION_FAILOVER, null)
    this.notify()
  }

  markFailover(): boolean {
    if (this.isDev || this.selectedKey !== 'main' || this.failedOver) {
      return false
    }
    this.failedOver = true
    writeStorage(this.sessionStorageRef, KEY_SESSION_FAILOVER, '1')
    this.notify()
    return true
  }

  resolveFileUrl(input: string): string {
    if (input.startsWith('/f/')) {
      return new URL(input.slice(1), this.origin).toString()
    }
    return input
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener()
    }
  }
}

let defaultInstance: ApiEndpointManager | null = null

export function getDefaultApiEndpoints(): ApiEndpointManager {
  if (!defaultInstance) {
    defaultInstance = new ApiEndpointManager({
      isDev: import.meta.env?.DEV ?? false,
      useLocalDev: (import.meta.env?.VITE_API as string | undefined) === 'dev',
      mainOrigin: (import.meta.env?.VITE_DEBUG_RELEASE_API as string | undefined) || undefined,
      localOrigin: (import.meta.env?.VITE_DEBUG_DEV_API as string | undefined) || undefined,
    })
  }
  return defaultInstance
}
