import { createTypedChannel, type TypedChannel } from '@vtsuru/shared'
import { useSyncExternalStore } from 'react'

export interface StoredAuthCookie {
  cookie: string
  refreshDate: number
}

interface AuthChannelEvents extends Record<string, unknown> {
  'cookie-updated': StoredAuthCookie
  logout: { reason?: string }
}

const KEY_COOKIE = 'vtsuru:cookie'
const KEY_JWT = 'vtsuru:jwt-token'
const KEY_DEV_AUTOLOGIN_SUPPRESSED = 'vtsuru.devAutoLoginSuppressed'

function readLocalJson<T>(key: string): T | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export class AuthSessionManager {
  private current: StoredAuthCookie | null
  private revision = 0
  private readonly channel: TypedChannel<AuthChannelEvents>
  private readonly listeners = new Set<(session: StoredAuthCookie | null) => void>()

  constructor() {
    this.current = readLocalJson<StoredAuthCookie>(KEY_COOKIE)
    this.channel = createTypedChannel<AuthChannelEvents>('vtsuru:auth')

    this.channel.subscribe('cookie-updated', (payload) => {
      this.current = payload
      this.notify()
    })
    this.channel.subscribe('logout', () => {
      this.current = null
      this.notify()
    })
  }

  get token(): string | null {
    return this.current?.cookie ?? null
  }

  /** Opaque cache scope; never use the token itself as a query key. */
  get credentialRevision(): number {
    return this.revision
  }

  get session(): StoredAuthCookie | null {
    return this.current
  }

  setToken(token: string): void {
    const next: StoredAuthCookie = { cookie: token, refreshDate: Date.now() }
    this.current = next
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY_COOKIE, JSON.stringify(next))
    }
    this.channel.post('cookie-updated', next)
    this.notify()
  }

  clear(reason?: string): void {
    this.current = null
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(KEY_COOKIE)
      localStorage.removeItem(KEY_JWT)
    }
    if (typeof sessionStorage !== 'undefined' && reason === 'manual-logout') {
      sessionStorage.setItem(KEY_DEV_AUTOLOGIN_SUPPRESSED, '1')
    }
    this.channel.post('logout', { reason })
    this.notify()
  }

  isDevAutoLoginSuppressed(): boolean {
    if (typeof sessionStorage === 'undefined') return false
    return sessionStorage.getItem(KEY_DEV_AUTOLOGIN_SUPPRESSED) === '1'
  }

  subscribe(listener: (session: StoredAuthCookie | null) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  dispose(): void {
    this.listeners.clear()
    this.channel.close()
  }

  private notify(): void {
    this.revision += 1
    for (const listener of this.listeners) {
      listener(this.current)
    }
  }
}

export function extractBootstrapToken(options: {
  search?: string
  pathname?: string
  stripUrlToken?: boolean
  devLoginToken?: string
  isDev?: boolean
  suppressed?: boolean
}): string | null {
  const search = options.search ?? (typeof window !== 'undefined' ? window.location.search : '')
  const pathname =
    options.pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '')
  const params = new URLSearchParams(search)
  const routeToken = params.get('token')?.trim()

  if (routeToken) {
    const shouldKeepToken =
      pathname === '/obs' || pathname.startsWith('/obs/') || pathname === '/join'
    if (options.stripUrlToken !== false && !shouldKeepToken && typeof window !== 'undefined') {
      params.delete('token')
      const nextQuery = params.toString()
      const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
      window.history.replaceState(window.history.state, '', nextUrl)
    }
    return routeToken
  }

  if (options.isDev && !options.suppressed && options.devLoginToken?.trim()) {
    return options.devLoginToken.trim()
  }

  return null
}

let defaultSession: AuthSessionManager | null = null

export function getDefaultAuthSession(): AuthSessionManager {
  if (!defaultSession) {
    defaultSession = new AuthSessionManager()
  }
  return defaultSession
}

function subscribeToAuth(listener: () => void): () => void {
  return getDefaultAuthSession().subscribe(listener)
}

function getAuthRevision(): number {
  return getDefaultAuthSession().credentialRevision
}

export function useAuthCredentialRevision(): number {
  return useSyncExternalStore(subscribeToAuth, getAuthRevision)
}
