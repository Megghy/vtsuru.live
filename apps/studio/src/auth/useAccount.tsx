import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import {
  extractBootstrapToken,
  getDefaultAuthSession,
  getSelectedBiliCredential,
  useAuthCredentialRevision,
  useSelectedBiliCredential,
  unwrapOk,
  writeSelectedBiliToken,
} from '@vtsuru/api'
import type { ResponseBiliAuthModel } from '@vtsuru/api/generated'
import { getApiPointUserGrantsCount } from '@vtsuru/api/generated/point'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'

import {
  createDemoBiliAuth,
  fetchSelfAccount,
  type AccountInfo,
  type AccountSettings,
  type BiliUserAuthInfo,
} from './account'
import { createAccountStore } from './account-store'
import {
  buildBiliAuthHeaders,
  captureBiliAuthHash,
  fetchStandaloneBiliInfo,
  migrateStandaloneBiliToken,
  removeStoredBiliToken,
  rotateStandaloneBiliSession,
  useStoredBiliTokens,
} from './biliAuth'

type AccountStore = ReturnType<typeof createAccountStore>
const AccountStoreContext = createContext<AccountStore | null>(null)
const AccountQueryContext = createContext<AccountQueryState | null>(null)
const DEMO_BILI_AUTH = createDemoBiliAuth()
const SELF = ['account', 'self'] as const
const STANDALONE = ['bili-auth', 'standalone-info'] as const
const GRANTS = ['user-center', 'grants-count'] as const

function useAccountStore(): AccountStore {
  const store = useContext(AccountStoreContext)
  if (!store) throw new Error('useAccount must be used inside AccountProvider')
  return store
}

export function useAccountDemoMode(): boolean {
  return useStore(useAccountStore(), (state) => state.isDemoMode)
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createAccountStore)
  useEffect(() => {
    const auth = getDefaultAuthSession()
    const token = extractBootstrapToken({
      devLoginToken: import.meta.env.VITE_DEV_LOGIN_TOKEN,
      isDev: import.meta.env.DEV,
      suppressed: auth.isDevAutoLoginSuppressed(),
    })
    if (token && token !== auth.token) auth.setToken(token)
    captureBiliAuthHash()
    if (new URLSearchParams(window.location.search).get('demo') === '1')
      store.getState().setDemoMode(true)
  }, [store])

  return (
    <AccountStoreContext.Provider value={store}>
      <AccountQueries>{children}</AccountQueries>
    </AccountStoreContext.Provider>
  )
}

function normalizeBiliAuth(
  raw: ResponseBiliAuthModel | null,
  account: AccountInfo | null,
): BiliUserAuthInfo | null {
  if (raw && raw.id > 0) {
    return {
      id: raw.id,
      uid: raw.userId,
      name: raw.name || `用户 ${raw.userId}`,
      avatarUrl: raw.avatar ?? '',
      isAuthed: true,
    }
  }
  if (!account?.isBiliVerified) return null
  return {
    id: account.id,
    uid: account.biliId,
    name: account.name,
    avatarUrl: account.avatarUrl,
    isAuthed: true,
  }
}

function useAccountQueries() {
  const isDemoMode = useAccountDemoMode()
  const authRevision = useAuthCredentialRevision()
  const { token: biliSelectedToken, revision: biliRevision } = useSelectedBiliCredential()
  const impersonatingAs = useLocation({
    select: (location) => {
      const value = location.search.as
      return typeof value === 'string' || typeof value === 'number'
        ? String(value).trim() || null
        : null
    },
  })
  const hasStationSession = Boolean(getDefaultAuthSession().token)
  const selfKey = useMemo(
    () => [...SELF, authRevision, impersonatingAs] as const,
    [authRevision, impersonatingAs],
  )
  const self = useQuery({
    queryKey: selfKey,
    queryFn: ({ signal }) => fetchSelfAccount(impersonatingAs, signal),
    enabled: !isDemoMode && hasStationSession,
    staleTime: 30_000,
    refetchInterval: impersonatingAs ? false : 60_000,
    retry: false,
  })
  const standalone = useQuery({
    queryKey: [...STANDALONE, biliRevision],
    queryFn: ({ signal }) => fetchStandaloneBiliInfo(biliSelectedToken!, signal),
    enabled: !isDemoMode && !hasStationSession && Boolean(biliSelectedToken),
    staleTime: 60_000,
    retry: false,
  })
  const account = hasStationSession ? (self.data ?? null) : null
  const biliAuthRaw = hasStationSession
    ? (account?.biliUserAuthInfo ?? null)
    : (standalone.data?.info ?? null)
  const biliAuth = useMemo(() => normalizeBiliAuth(biliAuthRaw, account), [biliAuthRaw, account])
  const grants = useQuery({
    queryKey: [...GRANTS, authRevision, biliRevision, account?.id ?? 0, biliAuth?.id ?? 0],
    queryFn: async ({ signal }) => {
      const headers = buildBiliAuthHeaders(hasStationSession)
      if (!hasStationSession && biliSelectedToken) headers['Bili-Auth'] = biliSelectedToken
      return unwrapOk(await getApiPointUserGrantsCount({ signal, headers }))
    },
    enabled: !isDemoMode && Boolean(biliAuth?.isAuthed),
    staleTime: 30_000,
    retry: false,
  })
  const isLoading =
    !isDemoMode &&
    (hasStationSession ? self.isPending : Boolean(biliSelectedToken) && standalone.isPending)
  const biliLegacyMigrationToken = !hasStationSession && Boolean(standalone.data?.requiresMigration)
  return {
    selfKey,
    account,
    biliAuth,
    biliAuthRaw,
    biliSelectedToken,
    isLoading,
    impersonatingAs,
    biliLegacyMigrationToken,
    userUnclaimedGrantCount: grants.data ?? 0,
  }
}

type AccountQueryState = ReturnType<typeof useAccountQueries> &
  ReturnType<typeof createAccountActions>

function createAccountActions(
  store: AccountStore,
  client: QueryClient,
  selfKey: ReturnType<typeof useAccountQueries>['selfKey'],
) {
  const isDemo = () => store.getState().isDemoMode
  const hasStationSession = () => Boolean(getDefaultAuthSession().token) && !isDemo()
  const refresh = async (queryKey: readonly unknown[]) => {
    if (!isDemo()) await client.invalidateQueries({ queryKey })
  }
  const selectBili = async (token: string) => {
    writeSelectedBiliToken(token)
    const selected = getSelectedBiliCredential()
    if (!isDemo() && selected.token) {
      await client.fetchQuery({
        queryKey: [...STANDALONE, selected.revision],
        queryFn: ({ signal }) => fetchStandaloneBiliInfo(selected.token!, signal),
        staleTime: 60_000,
      })
    }
  }
  const replaceBili = async (replace: (token: string) => Promise<string>) => {
    const selected = getSelectedBiliCredential()
    const authRevision = getDefaultAuthSession().credentialRevision
    if (!selected.token || hasStationSession()) throw new Error('当前无独立快捷认证会话')
    const next = await replace(selected.token)
    if (
      selected !== getSelectedBiliCredential() ||
      authRevision !== getDefaultAuthSession().credentialRevision
    )
      return
    await selectBili(next)
  }
  const patchAccount = (update: (account: AccountInfo) => AccountInfo) => {
    if (isDemo()) store.setState((state) => ({ demoAccount: update(state.demoAccount) }))
    else if (selfKey[2] === getDefaultAuthSession().credentialRevision) {
      client.setQueryData<AccountInfo | null>(selfKey, (account) => account && update(account))
    }
  }
  const exitDemoMode = () => store.getState().setDemoMode(false)
  return {
    refreshAccount: () => refresh(SELF),
    refreshBiliAuth: () => refresh(hasStationSession() ? SELF : STANDALONE),
    refreshGrantCount: () => refresh(GRANTS),
    async switchBiliToken(token: string) {
      if (hasStationSession()) throw new Error('请先退出站内账号，再切换独立快捷认证账号')
      await selectBili(token)
      await client.invalidateQueries({ queryKey: ['user-center'] })
    },
    removeBiliToken(tokenOrId: string | number) {
      removeStoredBiliToken(tokenOrId)
    },
    rotateBiliToken: () => replaceBili(rotateStandaloneBiliSession),
    async migrateBiliToken() {
      if (hasStationSession()) return false
      const { revision } = getSelectedBiliCredential()
      const data = client.getQueryData<Awaited<ReturnType<typeof fetchStandaloneBiliInfo>>>([
        ...STANDALONE,
        revision,
      ])
      if (!data?.requiresMigration) return false
      await replaceBili(migrateStandaloneBiliToken)
      return true
    },
    enterDemoMode: () => store.getState().setDemoMode(true),
    exitDemoMode,
    logout() {
      exitDemoMode()
      getDefaultAuthSession().clear('manual-logout')
      client.removeQueries({ queryKey: SELF })
    },
    patchLocalSettings<K extends keyof AccountSettings>(key: K, value: AccountSettings[K]) {
      patchAccount((account) => ({ ...account, settings: { ...account.settings, [key]: value } }))
    },
    patchLocalAccount(patch: Partial<AccountInfo>) {
      patchAccount((account) => ({ ...account, ...patch }))
    },
  }
}

function AccountQueries({ children }: { children: ReactNode }) {
  const query = useAccountQueries()
  const store = useAccountStore()
  const client = useQueryClient()
  const actions = useMemo(
    () => createAccountActions(store, client, query.selfKey),
    [store, client, query.selfKey],
  )
  return (
    <AccountQueryContext.Provider value={{ ...query, ...actions }}>
      {children}
    </AccountQueryContext.Provider>
  )
}

export function useAccount() {
  const query = useContext(AccountQueryContext)
  if (!query) throw new Error('useAccount must be used inside AccountProvider')
  const store = useAccountStore()
  const isDemoMode = useStore(store, (state) => state.isDemoMode)
  const demoAccount = useStore(store, (state) => (state.isDemoMode ? state.demoAccount : null))
  const biliTokenList = useStoredBiliTokens((state) => state.entries)
  return {
    ...query,
    isDemoMode,
    account: isDemoMode ? demoAccount : query.account,
    biliAuth: isDemoMode ? DEMO_BILI_AUTH : query.biliAuth,
    biliAuthRaw: isDemoMode ? (demoAccount?.biliUserAuthInfo ?? null) : query.biliAuthRaw,
    biliLegacyMigrationToken: !isDemoMode && query.biliLegacyMigrationToken,
    biliTokenList,
    userUnclaimedGrantCount: isDemoMode ? 1 : query.userUnclaimedGrantCount,
  }
}
