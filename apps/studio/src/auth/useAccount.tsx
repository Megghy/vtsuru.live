import { useQuery, useQueryClient } from '@tanstack/react-query'
import { extractBootstrapToken, getDefaultAuthSession } from '@vtsuru/api'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import {
  createDemoAccount,
  createDemoBiliAuth,
  fetchSelfAccount,
  getImpersonationTarget,
  type AccountInfo,
  type AccountSettings,
  type BiliUserAuthInfo,
} from './account'

const KEY_DEMO_MODE = 'vtsuru:studio:demo-mode'

export interface AccountContextValue {
  account: AccountInfo | null
  biliAuth: BiliUserAuthInfo | null
  isLoading: boolean
  isDemoMode: boolean
  impersonatingAs: string | null
  refreshAccount: () => Promise<void>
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
  const biliAuth = isDemoMode ? demoBiliAuth : null

  const refreshAccount = async () => {
    if (isDemoMode) return
    await queryClient.invalidateQueries({ queryKey: ['account', 'self'] })
  }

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
        isLoading: !isDemoMode && Boolean(auth.token) && accountQuery.isPending,
        isDemoMode,
        impersonatingAs,
        refreshAccount,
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
