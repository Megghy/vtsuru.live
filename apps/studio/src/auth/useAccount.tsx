import { useQuery, useQueryClient } from '@tanstack/react-query'
import { extractBootstrapToken, getDefaultAuthSession } from '@vtsuru/api'
import type { ResponseBiliAuthModel } from '@vtsuru/api/generated'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import {
  createDemoAccount,
  createDemoBiliAuth,
  fetchSelfAccount,
  getImpersonationTarget,
  type AccountInfo,
  type AccountSettings,
  type BiliUserAuthInfo,
} from './account'
import {
  biliGet,
  captureBiliAuthHash,
  fetchStandaloneBiliInfo,
  migrateStandaloneBiliToken,
  readSelectedBiliToken,
  readStoredBiliTokens,
  removeStoredBiliToken,
  rotateStandaloneBiliSession,
  writeSelectedBiliToken,
  type StoredBiliTokenEntry,
} from './biliAuth'

const KEY_DEMO_MODE = 'vtsuru:studio:demo-mode'

export interface AccountContextValue {
  account: AccountInfo | null
  biliAuth: BiliUserAuthInfo | null
  biliAuthRaw: ResponseBiliAuthModel | null
  biliSelectedToken: string | null
  biliTokenList: StoredBiliTokenEntry[]
  biliLegacyMigrationToken: string | null
  userUnclaimedGrantCount: number
  isLoading: boolean
  isDemoMode: boolean
  impersonatingAs: string | null
  refreshAccount: () => Promise<void>
  refreshBiliAuth: () => Promise<void>
  refreshGrantCount: () => Promise<void>
  switchBiliToken: (token: string) => Promise<void>
  removeBiliToken: (tokenOrId: string | number) => void
  rotateBiliToken: () => Promise<void>
  migrateBiliToken: () => Promise<boolean>
  enterDemoMode: () => void
  exitDemoMode: () => void
  logout: () => void
  patchLocalSettings: <K extends keyof AccountSettings>(key: K, value: AccountSettings[K]) => void
  patchLocalAccount: (patch: Partial<AccountInfo>) => void
}

const AccountContext = createContext<AccountContextValue | null>(null)

function readInitialDemoFlag(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  if (params.get('demo') === '1') {
    sessionStorage.setItem(KEY_DEMO_MODE, '1')
    return true
  }
  return sessionStorage.getItem(KEY_DEMO_MODE) === '1'
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const auth = getDefaultAuthSession()
  const [authVersion, setAuthVersion] = useState(0)
  const [isDemoMode, setIsDemoMode] = useState<boolean>(readInitialDemoFlag)
  const [demoAccount, setDemoAccount] = useState<AccountInfo>(createDemoAccount)
  const [demoBiliAuth] = useState<BiliUserAuthInfo>(createDemoBiliAuth)
  const [biliSelectedToken, setBiliSelectedToken] = useState<string | null>(
    () => captureBiliAuthHash() ?? readSelectedBiliToken(),
  )
  const [biliTokenRevision, setBiliTokenRevision] = useState(0)
  const impersonatingAs = getImpersonationTarget()

  useEffect(() => {
    const devToken =
      typeof import.meta.env.VITE_DEV_LOGIN_TOKEN === 'string'
        ? import.meta.env.VITE_DEV_LOGIN_TOKEN
        : undefined
    const bootToken = extractBootstrapToken({
      devLoginToken: devToken,
      isDev: import.meta.env.DEV,
      suppressed: auth.isDevAutoLoginSuppressed(),
    })
    if (bootToken && bootToken !== auth.token) {
      auth.setToken(bootToken)
    }

    return auth.subscribe(() => {
      setAuthVersion((v) => v + 1)
      void queryClient.invalidateQueries({ queryKey: ['account', 'self'] })
    })
  }, [auth, queryClient])

  const accountQuery = useQuery({
    queryKey: ['account', 'self', authVersion, impersonatingAs],
    queryFn: fetchSelfAccount,
    enabled: !isDemoMode && Boolean(auth.token),
    staleTime: 30_000,
    refetchInterval: impersonatingAs ? false : 60_000,
    retry: false,
  })

  const account = isDemoMode ? demoAccount : (accountQuery.data ?? null)
  const hasStationSession = !isDemoMode && Boolean(auth.token)

  const standaloneBiliQuery = useQuery({
    queryKey: ['bili-auth', 'standalone-info', biliSelectedToken ?? ''],
    queryFn: () => fetchStandaloneBiliInfo(biliSelectedToken ?? ''),
    enabled: !isDemoMode && !hasStationSession && Boolean(biliSelectedToken),
    staleTime: 60_000,
    retry: false,
  })

  const biliTokenList = useMemo(() => {
    void biliTokenRevision
    const stored = readStoredBiliTokens()
    const info = standaloneBiliQuery.data?.info
    if (!info || !biliSelectedToken) return stored
    const entry: StoredBiliTokenEntry = {
      id: info.id,
      uId: info.userId,
      name: info.name ?? undefined,
      token: biliSelectedToken,
    }
    const idx = stored.findIndex(
      (item) => (entry.id > 0 && item.id === entry.id) || item.token === entry.token,
    )
    return idx >= 0 ? stored.map((item, i) => (i === idx ? entry : item)) : [...stored, entry]
  }, [biliSelectedToken, biliTokenRevision, standaloneBiliQuery.data?.info])

  const stationBiliRaw = account?.biliUserAuthInfo ?? null
  const biliAuthRaw = isDemoMode
    ? (demoAccount.biliUserAuthInfo ?? null)
    : hasStationSession
      ? stationBiliRaw
      : (standaloneBiliQuery.data?.info ?? null)

  const biliAuth: BiliUserAuthInfo | null = isDemoMode
    ? demoBiliAuth
    : biliAuthRaw && biliAuthRaw.id > 0
      ? {
          id: biliAuthRaw.id,
          uid: biliAuthRaw.userId,
          name: biliAuthRaw.name || `用户 ${biliAuthRaw.userId}`,
          avatarUrl: biliAuthRaw.avatar ?? '',
          isAuthed: true,
        }
      : account?.isBiliVerified
        ? {
            id: account.id,
            uid: account.biliId,
            name: account.name,
            avatarUrl: account.avatarUrl,
            isAuthed: true,
          }
        : null

  const grantCountQuery = useQuery({
    queryKey: [
      'user-center',
      'grants-count',
      account?.id ?? 0,
      biliAuth?.id ?? 0,
      biliSelectedToken ?? '',
    ],
    queryFn: async () => {
      try {
        const count = await biliGet<number>(
          '/api/point/user/grants/count',
          undefined,
          hasStationSession,
        )
        return typeof count === 'number' ? count : 0
      } catch {
        return 0
      }
    },
    enabled: !isDemoMode && Boolean(biliAuth?.isAuthed),
    staleTime: 30_000,
    retry: false,
  })

  const refreshAccount = useCallback(async () => {
    if (isDemoMode) return
    await queryClient.invalidateQueries({ queryKey: ['account', 'self'] })
  }, [isDemoMode, queryClient])

  const refreshBiliAuth = useCallback(async () => {
    if (isDemoMode) return
    if (hasStationSession) {
      await queryClient.invalidateQueries({ queryKey: ['account', 'self'] })
    } else {
      await queryClient.invalidateQueries({ queryKey: ['bili-auth', 'standalone-info'] })
    }
  }, [hasStationSession, isDemoMode, queryClient])

  const refreshGrantCount = useCallback(async () => {
    if (isDemoMode) return
    await queryClient.invalidateQueries({ queryKey: ['user-center', 'grants-count'] })
  }, [isDemoMode, queryClient])

  const switchBiliToken = useCallback(
    async (token: string) => {
      if (hasStationSession) {
        throw new Error('请先退出站内账号，再切换独立快捷认证账号')
      }
      writeSelectedBiliToken(token)
      setBiliSelectedToken(token)
      await queryClient.invalidateQueries({ queryKey: ['bili-auth', 'standalone-info'] })
      await queryClient.invalidateQueries({ queryKey: ['user-center'] })
    },
    [hasStationSession, queryClient],
  )

  const removeBiliToken = useCallback(
    (tokenOrId: string | number) => {
      removeStoredBiliToken(tokenOrId)
      setBiliTokenRevision((v) => v + 1)
      setBiliSelectedToken(readSelectedBiliToken())
      void queryClient.invalidateQueries({ queryKey: ['bili-auth', 'standalone-info'] })
    },
    [queryClient],
  )

  const rotateBiliToken = useCallback(async () => {
    if (!biliSelectedToken) throw new Error('当前无独立快捷认证会话')
    const nextToken = await rotateStandaloneBiliSession(biliSelectedToken)
    setBiliSelectedToken(nextToken)
    await refreshBiliAuth()
  }, [biliSelectedToken, refreshBiliAuth])

  const migrateBiliToken = useCallback(async () => {
    const legacy = standaloneBiliQuery.data?.requiresMigrationToken
    if (!legacy) return false
    const nextToken = await migrateStandaloneBiliToken(legacy)
    setBiliSelectedToken(nextToken)
    await refreshBiliAuth()
    return true
  }, [refreshBiliAuth, standaloneBiliQuery.data?.requiresMigrationToken])

  const enterDemoMode = () => {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(KEY_DEMO_MODE, '1')
    }
    setIsDemoMode(true)
  }

  const exitDemoMode = () => {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(KEY_DEMO_MODE)
    }
    setIsDemoMode(false)
  }

  const logout = () => {
    exitDemoMode()
    auth.clear('manual-logout')
    queryClient.setQueryData(['account', 'self'], null)
  }

  const patchLocalSettings = <K extends keyof AccountSettings>(
    key: K,
    value: AccountSettings[K],
  ) => {
    if (isDemoMode) {
      setDemoAccount((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          [key]: value,
        },
      }))
      return
    }
    queryClient.setQueryData<AccountInfo | null>(
      ['account', 'self', authVersion, impersonatingAs],
      (prev) =>
        prev
          ? {
              ...prev,
              settings: {
                ...prev.settings,
                [key]: value,
              },
            }
          : prev,
    )
  }

  const patchLocalAccount = (patch: Partial<AccountInfo>) => {
    if (isDemoMode) {
      setDemoAccount((prev) => ({ ...prev, ...patch }))
      return
    }
    queryClient.setQueryData<AccountInfo | null>(
      ['account', 'self', authVersion, impersonatingAs],
      (prev) => (prev ? { ...prev, ...patch } : prev),
    )
  }

  return (
    <AccountContext.Provider
      value={{
        account,
        biliAuth,
        biliAuthRaw,
        biliSelectedToken,
        biliTokenList,
        biliLegacyMigrationToken: standaloneBiliQuery.data?.requiresMigrationToken ?? null,
        userUnclaimedGrantCount: isDemoMode ? 1 : (grantCountQuery.data ?? 0),
        isLoading:
          !isDemoMode &&
          ((Boolean(auth.token) && accountQuery.isPending) ||
            (!hasStationSession && Boolean(biliSelectedToken) && standaloneBiliQuery.isPending)),
        isDemoMode,
        impersonatingAs,
        refreshAccount,
        refreshBiliAuth,
        refreshGrantCount,
        switchBiliToken,
        removeBiliToken,
        rotateBiliToken,
        migrateBiliToken,
        enterDemoMode,
        exitDemoMode,
        logout,
        patchLocalSettings,
        patchLocalAccount,
      }}
    >
      {children}
    </AccountContext.Provider>
  )
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext)
  if (!ctx) {
    throw new Error('useAccount must be used inside AccountProvider')
  }
  return ctx
}
