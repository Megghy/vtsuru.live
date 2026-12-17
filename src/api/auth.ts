import { StorageSerializers } from '@vueuse/core'
import { ref } from 'vue'

import { usePersistedStorage } from '@/shared/storage/persist'

export interface AuthCookie {
  cookie: string
  refreshDate: number
  /** 静态永久 Token（不支持 refresh-token 换发 JWT，跳过日常刷新） */
  staticToken?: boolean
}

export type AuthSyncMessage =
  | { type: 'logout' }
  | { type: 'cookie-updated'; cookie: AuthCookie }

const AUTH_BROADCAST_CHANNEL = 'vtsuru:auth'
const DEMO_SESSION_TOKEN_KEY = 'vtsuru.demoSessionToken'
const authChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(AUTH_BROADCAST_CHANNEL) : null

function readDemoSessionToken(): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null
    const raw = sessionStorage.getItem(DEMO_SESSION_TOKEN_KEY)?.trim()
    return raw || null
  } catch {
    return null
  }
}

/** 当前标签页隔离的只读演示会话 JWT，不写入持久化存储，关闭标签页自动清理。 */
export const demoSessionToken = ref<string | null>(readDemoSessionToken())

export function setDemoSessionToken(token: string) {
  const trimmed = token.trim()
  demoSessionToken.value = trimmed || null
  try {
    if (typeof sessionStorage === 'undefined') return
    if (trimmed) sessionStorage.setItem(DEMO_SESSION_TOKEN_KEY, trimmed)
    else sessionStorage.removeItem(DEMO_SESSION_TOKEN_KEY)
  } catch {
    // 忽略隐私模式等禁用 sessionStorage 的环境
  }
}

export function clearDemoSessionToken() {
  demoSessionToken.value = null
  try {
    if (typeof sessionStorage === 'undefined') return
    sessionStorage.removeItem(DEMO_SESSION_TOKEN_KEY)
  } catch {
    // 忽略存储异常
  }
}

export function broadcastAuthSync(event: AuthSyncMessage) {
  authChannel?.postMessage(event)
}

export function onAuthSync(handler: (event: AuthSyncMessage) => void) {
  if (!authChannel) return () => {}
  const listener = (event: MessageEvent<AuthSyncMessage>) => {
    if (event.data && typeof event.data === 'object' && 'type' in event.data) {
      handler(event.data)
    }
  }
  authChannel.addEventListener('message', listener)
  return () => authChannel.removeEventListener('message', listener)
}

// 允许在登出/失效时清空
export const cookie = usePersistedStorage<AuthCookie | undefined>(
  'Cookie',
  { cookie: '', refreshDate: 0 },
  { serializer: StorageSerializers.object },
)

export function getActiveAuthToken(): string | undefined {
  return cookie.value?.cookie || demoSessionToken.value || undefined
}
