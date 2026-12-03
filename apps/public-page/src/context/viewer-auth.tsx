import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getDefaultAuthSession,
  useAuthCredentialRevision,
  useSelectedBiliCredential,
  writeSelectedBiliToken,
} from '@vtsuru/api'
import { createContext, lazy, type ReactNode, Suspense, useContext, useState } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { fetchViewerBiliIdentity } from '../api/public-queries'
import type { ViewerBiliIdentity } from '../api/types'

const LazyViewerAuthDialog = lazy(() =>
  import('../components/ViewerAuthDialog').then((m) => ({ default: m.ViewerAuthDialog })),
)

const DEMO_VIEWER_STORAGE_KEY = 'vtsuru:public-demo-viewer'
const VIEWER_QUERY_KEY = ['public-page', 'viewer-identity'] as const

const DEMO_VIEWER_IDENTITY: ViewerBiliIdentity = {
  id: 88001,
  userId: 90001,
  openId: 'demo-viewer-open-id',
  name: '星尘观测员',
  guardInfo: {},
}

interface ViewerLocalState {
  dialogOpen: boolean
  demoAuthed: boolean
  setDialogOpen: (open: boolean) => void
  openAuthDialog: () => void
  setDemoAuthed: (enabled: boolean) => void
}

function getInitialDemoAuthed(): boolean {
  try {
    return localStorage.getItem(DEMO_VIEWER_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function createViewerStore() {
  return createStore<ViewerLocalState>()((set) => ({
    dialogOpen: false,
    demoAuthed: getInitialDemoAuthed(),
    setDialogOpen: (dialogOpen) => set({ dialogOpen }),
    openAuthDialog: () => set({ dialogOpen: true }),
    setDemoAuthed: (demoAuthed) => {
      try {
        if (demoAuthed) localStorage.setItem(DEMO_VIEWER_STORAGE_KEY, '1')
        else localStorage.removeItem(DEMO_VIEWER_STORAGE_KEY)
      } catch {
        // Storage may be unavailable in embedded pages.
      }
      set({ demoAuthed })
    },
  }))
}

const ViewerAuthContext = createContext<{
  store: ReturnType<typeof createViewerStore>
  isDemoFallback: boolean
} | null>(null)

function useViewerAuthContext() {
  const ctx = useContext(ViewerAuthContext)
  if (!ctx) throw new Error('useViewerAuth must be used inside ViewerAuthProvider')
  return ctx
}

export function useViewerAuth() {
  const { store, isDemoFallback } = useViewerAuthContext()
  const demoAuthed = useStore(store, (state) => state.demoAuthed)
  const openAuthDialog = useStore(store, (state) => state.openAuthDialog)
  const setDemoAuthed = useStore(store, (state) => state.setDemoAuthed)
  const queryClient = useQueryClient()
  const authRevision = useAuthCredentialRevision()
  const biliCredential = useSelectedBiliCredential()
  const hasSiteToken = Boolean(getDefaultAuthSession().token)
  const hasCredential = hasSiteToken || Boolean(biliCredential.token)
  const viewerQuery = useQuery({
    queryKey: [...VIEWER_QUERY_KEY, authRevision, biliCredential.revision],
    queryFn: ({ signal }) => fetchViewerBiliIdentity(signal),
    enabled: !isDemoFallback && hasCredential,
    staleTime: 60_000,
  })

  const viewer = isDemoFallback
    ? demoAuthed
      ? DEMO_VIEWER_IDENTITY
      : null
    : hasCredential
      ? (viewerQuery.data ?? null)
      : null

  return {
    viewer,
    isAuthed: Boolean(viewer),
    isSiteLoggedIn: isDemoFallback ? demoAuthed : hasSiteToken,
    isLoading: !isDemoFallback && hasCredential && viewerQuery.isLoading,
    openAuthDialog,
    setDemoAuthed,
    async refreshViewer() {
      await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY })
    },
    logoutViewer() {
      if (isDemoFallback) {
        setDemoAuthed(false)
        return
      }
      getDefaultAuthSession().clear('manual-logout')
      writeSelectedBiliToken(null)
      queryClient.removeQueries({ queryKey: VIEWER_QUERY_KEY })
    },
  }
}

function ViewerDialog() {
  const { store, isDemoFallback } = useViewerAuthContext()
  const dialogOpen = useStore(store, (state) => state.dialogOpen)
  return dialogOpen ? <ViewerDialogContent isDemoFallback={isDemoFallback} /> : null
}

function ViewerDialogContent({ isDemoFallback }: { isDemoFallback: boolean }) {
  const { store } = useViewerAuthContext()
  const { viewer, setDemoAuthed, refreshViewer, logoutViewer } = useViewerAuth()
  const { setDialogOpen } = store.getState()
  return (
    <Suspense fallback={null}>
      <LazyViewerAuthDialog
        open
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
  )
}

export function ViewerAuthProvider({
  isDemoFallback,
  children,
}: {
  isDemoFallback: boolean
  children: ReactNode
}) {
  const [store] = useState(createViewerStore)
  return (
    <ViewerAuthContext.Provider value={{ store, isDemoFallback }}>
      {children}
      <ViewerDialog />
    </ViewerAuthContext.Provider>
  )
}
