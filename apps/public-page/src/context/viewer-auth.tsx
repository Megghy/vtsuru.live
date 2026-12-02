import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getDefaultAuthSession } from '@vtsuru/api'
import { createContext, lazy, type ReactNode, Suspense, useContext, useState } from 'react'

import { fetchViewerBiliIdentity, readStoredBiliToken } from '../api/public-queries'
import type { ViewerBiliIdentity } from '../api/types'

const LazyViewerAuthDialog = lazy(() =>
  import('../components/ViewerAuthDialog').then((m) => ({ default: m.ViewerAuthDialog })),
)

const DEMO_VIEWER_STORAGE_KEY = 'vtsuru:public-demo-viewer'

const DEMO_VIEWER_IDENTITY: ViewerBiliIdentity = {
  id: 88001,
  userId: 90001,
  openId: 'demo-viewer-open-id',
  name: '星尘观测员',
  guardInfo: {},
}

export interface ViewerAuthContextValue {
  viewer: ViewerBiliIdentity | null
  isAuthed: boolean
  isSiteLoggedIn: boolean
  isLoading: boolean
  openAuthDialog: () => void
  logoutViewer: () => void
  refreshViewer: () => Promise<void>
  setDemoAuthed: (enabled: boolean) => void
}

const ViewerAuthContext = createContext<ViewerAuthContextValue | null>(null)

function getInitialDemoAuthed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(DEMO_VIEWER_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function ViewerAuthProvider({
  isDemoFallback,
  children,
}: {
  isDemoFallback: boolean
  children: ReactNode
}) {
  const queryClient = useQueryClient()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [demoAuthed, setDemoAuthedState] = useState(getInitialDemoAuthed)
  const [authVersion, setAuthVersion] = useState(0)

  const hasCredential = Boolean(getDefaultAuthSession().token || readStoredBiliToken())

  const viewerQuery = useQuery({
    queryKey: ['public-page', 'viewer-identity', authVersion],
    queryFn: ({ signal }) => fetchViewerBiliIdentity(signal),
    enabled: !isDemoFallback && hasCredential,
    staleTime: 60_000,
  })

  const viewer = isDemoFallback
    ? demoAuthed
      ? DEMO_VIEWER_IDENTITY
      : null
    : (viewerQuery.data ?? null)
  const isSiteLoggedIn = isDemoFallback ? demoAuthed : Boolean(getDefaultAuthSession().token)
  const isAuthed = Boolean(viewer)

  const setDemoAuthed = (enabled: boolean) => {
    setDemoAuthedState(enabled)
    try {
      if (enabled) window.localStorage.setItem(DEMO_VIEWER_STORAGE_KEY, '1')
      else window.localStorage.removeItem(DEMO_VIEWER_STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
  }

  const refreshViewer = async () => {
    setAuthVersion((v) => v + 1)
    await queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-identity'] })
  }

  const logoutViewer = () => {
    if (isDemoFallback) {
      setDemoAuthed(false)
      return
    }
    getDefaultAuthSession().clear('manual-logout')
    try {
      window.localStorage.removeItem('Bili.Auth.Selected')
    } catch {
      // ignore storage errors
    }
    setAuthVersion((v) => v + 1)
    queryClient.setQueryData(['public-page', 'viewer-identity', authVersion + 1], null)
  }

  const value: ViewerAuthContextValue = {
    viewer,
    isAuthed,
    isSiteLoggedIn,
    isLoading: !isDemoFallback && hasCredential && viewerQuery.isLoading,
    openAuthDialog: () => setDialogOpen(true),
    logoutViewer,
    refreshViewer,
    setDemoAuthed,
  }

  return (
    <ViewerAuthContext.Provider value={value}>
      {children}
      {dialogOpen && (
        <Suspense fallback={null}>
          <LazyViewerAuthDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            isDemoFallback={isDemoFallback}
            viewer={viewer}
            onAuthenticated={async () => {
              await refreshViewer()
              setDialogOpen(false)
            }}
            onDemoToggle={(enabled) => {
              setDemoAuthed(enabled)
              if (enabled) setDialogOpen(false)
            }}
            onLogout={logoutViewer}
          />
        </Suspense>
      )}
    </ViewerAuthContext.Provider>
  )
}

export function useViewerAuth(): ViewerAuthContextValue {
  const ctx = useContext(ViewerAuthContext)
  if (!ctx) {
    throw new Error('useViewerAuth must be used inside ViewerAuthProvider')
  }
  return ctx
}
