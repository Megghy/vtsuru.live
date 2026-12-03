import { extractBootstrapToken, getDefaultAuthSession, unwrapOk } from '@vtsuru/api'
import type { ResponseAccountInfo, SettingMusicRequest } from '@vtsuru/api/generated'
import { postApiAccountLogin, postApiAccountSelf } from '@vtsuru/api/generated/account'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'

export interface DesktopAccount {
  id: number
  name: string
  email: string
  biliUserId: number
  biliRoomId: number
  biliUname: string
  biliFace: string
  biliAuthCode: string
  isBiliVerified: boolean
  isBiliAuthed: boolean
  token: string
  musicRequest?: SettingMusicRequest
  biliBlackList?: Record<string, string>
}

const DEMO_MODE_KEY = 'vtsuru:desktop:demo-mode'
const AUTH_IMPORTED_KEY = 'vtsuru:desktop:legacy-auth-imported'

const DEMO_ACCOUNT: DesktopAccount = {
  id: 10001,
  name: 'demo',
  email: 'demo@vtsuru.live',
  biliUserId: 10086,
  biliRoomId: 223344,
  biliUname: '星汐Demo',
  biliFace: 'https://i0.hdslb.com/bfs/face/member/noface.jpg',
  biliAuthCode: 'DEMO-AUTH-CODE',
  isBiliVerified: true,
  isBiliAuthed: true,
  token: 'demo-desktop-token',
}

function normalizeServerAccount(raw: ResponseAccountInfo, token: string): DesktopAccount {
  const biliInfo = raw.biliUserAuthInfo
  const uid = Number(raw.biliId ?? biliInfo?.userId ?? 0)
  const roomId = Number(raw.biliRoomId ?? raw.streamerInfo?.roomId ?? 0)
  return {
    id: raw.id,
    name: raw.name || `User#${raw.id}`,
    email: raw.bindEmail ?? '',
    biliUserId: uid,
    biliRoomId: roomId,
    biliUname: biliInfo?.name || raw.name || 'VTsuru 主播',
    biliFace: biliInfo?.avatar || raw.faceUrl || '',
    biliAuthCode: raw.biliAuthCode ?? '',
    isBiliVerified: Boolean(raw.isBiliVerified),
    isBiliAuthed: Boolean(raw.isBiliVerified || raw.isBiliAuthed || biliInfo?.userId),
    token,
    musicRequest: raw.settings?.musicRequest,
    biliBlackList: raw.biliBlackList,
  }
}

interface DesktopAuthState {
  account: DesktopAccount | null
  loading: boolean
  initialized: boolean
  isDemoMode: boolean
  error: string
  init: () => Promise<void>
  loginWithToken: (token: string) => Promise<void>
  loginWithPassword: (nameOrEmail: string, password: string) => Promise<void>
  enterDemoMode: () => void
  logout: () => void
  refresh: () => Promise<void>
}

export const desktopAuthStore = createStore<DesktopAuthState>((set, get) => ({
  account: null,
  loading: false,
  initialized: false,
  isDemoMode:
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('demo') === '1' ||
      sessionStorage.getItem(DEMO_MODE_KEY) === '1'),
  error: '',

  async init() {
    if (get().isDemoMode) {
      sessionStorage.setItem(DEMO_MODE_KEY, '1')
      set({ account: DEMO_ACCOUNT, initialized: true, loading: false, error: '' })
      return
    }

    const session = getDefaultAuthSession()
    const bootstrapToken = extractBootstrapToken({
      devLoginToken: import.meta.env.VITE_DEV_LOGIN_TOKEN,
      isDev: import.meta.env.DEV,
      suppressed: session.isDevAutoLoginSuppressed(),
    })
    try {
      if (!session.token && !bootstrapToken && !(await desktopKvGet<boolean>(AUTH_IMPORTED_KEY))) {
        const previous = await readPreviousDesktopKv<{ cookie: string }>('vtsuru:cookie')
        if (previous?.cookie && !session.token) session.setToken(previous.cookie)
      }
      if (bootstrapToken && bootstrapToken !== session.token) session.setToken(bootstrapToken)
      await desktopKvSet(AUTH_IMPORTED_KEY, true)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      set({ error: `读取桌面登录信息失败：${message}`, initialized: true, loading: false })
      return
    }

    if (!session.token) {
      set({ account: null, initialized: true, loading: false })
      return
    }

    await get().refresh()
  },

  async refresh() {
    if (get().isDemoMode) {
      set({ account: DEMO_ACCOUNT, initialized: true, loading: false, error: '' })
      return
    }
    const token = getDefaultAuthSession().token
    if (!token) {
      set({ account: null, initialized: true, loading: false })
      return
    }

    set({ loading: true, error: '' })
    try {
      const raw = unwrapOk(await postApiAccountSelf(), '获取账号信息失败')
      set({
        account: normalizeServerAccount(raw, token),
        initialized: true,
        loading: false,
        error: '',
      })
    } catch (err) {
      set({
        account: null,
        initialized: true,
        loading: false,
        error: err instanceof Error ? err.message : '登录状态已失效，请重新登录',
      })
    }
  },

  async loginWithToken(rawToken) {
    const token = rawToken.trim()
    if (!token) {
      throw new Error('请输入有效的 VTsuru Token')
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(DEMO_MODE_KEY)
    }
    getDefaultAuthSession().setToken(token)
    set({ isDemoMode: false })
    await get().refresh()
    if (!get().account) {
      throw new Error(get().error || 'Token 校验失败')
    }
  },

  async loginWithPassword(nameOrEmail, password) {
    set({ loading: true, error: '' })
    try {
      const resp = await postApiAccountLogin({ nameOrEmail, password })
      const { token } = unwrapOk(resp, '登录失败')
      if (!token) throw new Error('未返回登录凭证')
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(DEMO_MODE_KEY)
      }
      getDefaultAuthSession().setToken(token)
      set({ isDemoMode: false })
      await get().refresh()
    } catch (err) {
      const msg = err instanceof Error ? err.message : '登录失败'
      set({ loading: false, error: msg })
      throw new Error(msg)
    }
  },

  enterDemoMode() {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(DEMO_MODE_KEY, '1')
    }
    set({
      isDemoMode: true,
      account: DEMO_ACCOUNT,
      initialized: true,
      loading: false,
      error: '',
    })
  },

  logout() {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(DEMO_MODE_KEY)
    }
    getDefaultAuthSession().clear('manual-logout')
    set({ account: null, isDemoMode: false, error: '', initialized: true })
  },
}))

export function useDesktopAuth<T>(selector: (state: DesktopAuthState) => T): T {
  return useStore(desktopAuthStore, selector)
}
