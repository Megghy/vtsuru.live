import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { ConfirmHost, Spin } from '@vtsuru/ui'
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'

const LazyClientLayout = lazy(() =>
  import('./layout/ClientLayout').then((m) => ({ default: m.ClientLayout })),
)

function normalizeClientPath(pathname: string): string {
  const stripped = pathname.replace(/^\/client(?=\/|$)/, '')
  return stripped || '/'
}

function DesktopWorkspace() {
  const router = useRouter()
  const rawPathname = useRouterState({ select: (s) => s.location.pathname })
  const currentPath = normalizeClientPath(rawPathname)

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex-center">
          <Spin label="正在初始化桌面工作台..." />
        </div>
      }
    >
      <LazyClientLayout
        currentPath={currentPath}
        onNavigate={(to) => {
          void router.navigate({ to: to as '/' })
        }}
      >
        <Outlet />
      </LazyClientLayout>
    </Suspense>
  )
}

function lazyNamedRoute<K extends string>(
  loader: () => Promise<{ [P in K]: ComponentType }>,
  exportName: K,
): () => ReactNode {
  const LazyComp = lazy(async () => {
    const mod = await loader()
    const Component: ComponentType = mod[exportName]
    return { default: Component }
  })
  return function DesktopRouteComponent() {
    return (
      <Suspense
        fallback={
          <div className="min-h-[50vh] flex-center">
            <Spin label="正在加载桌面模块..." />
          </div>
        }
      >
        <LazyComp />
      </Suspense>
    )
  }
}

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <ConfirmHost />
    </>
  ),
  notFoundComponent: () => {
    throw redirect({ to: '/' })
  },
})

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'workspace',
  component: DesktopWorkspace,
})

const indexRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/',
  component: lazyNamedRoute(() => import('./pages/ClientIndexPage'), 'ClientIndexPage'),
})

const toolsRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/tools',
  component: lazyNamedRoute(() => import('./pages/ClientToolsHubPage'), 'ClientToolsHubPage'),
})

const dashboardRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/dashboard',
  component: lazyNamedRoute(
    () => import('./pages/DesktopLiveDashboardPage'),
    'DesktopLiveDashboardPage',
  ),
})

const liveManageRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/live-manage',
  component: lazyNamedRoute(() => import('./pages/ClientLiveManagePage'), 'ClientLiveManagePage'),
})

const musicRequestRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/music-request',
  component: lazyNamedRoute(
    () => import('./pages/ClientMusicRequestPage'),
    'ClientMusicRequestPage',
  ),
})

const danmakuWindowManageRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/danmaku-window-manage',
  component: lazyNamedRoute(
    () => import('./pages/OverlayManagersPages'),
    'DanmakuWindowManagerPage',
  ),
})

const giftWindowManageRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/gift-window-manage',
  component: lazyNamedRoute(() => import('./pages/OverlayManagersPages'), 'GiftWindowManagerPage'),
})

const autoActionRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/auto-action',
  component: lazyNamedRoute(() => import('./pages/ClientAutoActionPage'), 'ClientAutoActionPage'),
})

const fansViewerRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/fans-viewer',
  component: lazyNamedRoute(() => import('./pages/FansViewerPage'), 'FansViewerPage'),
})

const vtsRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/vts',
  component: lazyNamedRoute(() => import('./pages/ClientMediaAndSpeechPages'), 'ClientVtsPage'),
})

const pngtuberRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/pngtuber',
  component: lazyNamedRoute(
    () => import('./pages/ClientMediaAndSpeechPages'),
    'ClientPngtuberPage',
  ),
})

const readDanmakuRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/read-danmaku',
  component: lazyNamedRoute(
    () => import('./pages/ClientMediaAndSpeechPages'),
    'ClientReadDanmakuPage',
  ),
})

const transcriptionRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/transcription',
  component: lazyNamedRoute(
    () => import('./pages/ClientMediaAndSpeechPages'),
    'ClientTranscriptionPage',
  ),
})

const fetcherRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/fetcher',
  component: lazyNamedRoute(() => import('./pages/ClientSystemPages'), 'ClientFetcherPage'),
})

const accountsRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/accounts',
  component: lazyNamedRoute(() => import('./pages/ClientSystemPages'), 'ClientAccountManagePage'),
})

const settingsRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/settings',
  component: lazyNamedRoute(() => import('./pages/ClientSystemPages'), 'ClientSettingsPage'),
})
const testRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/test',
  component: lazyNamedRoute(() => import('./pages/ClientTestPage'), 'ClientTestPage'),
})

const pngtuberModelRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: '/pngtuber/model',
  component: lazyNamedRoute(
    () => import('./pages/ClientPngtuberModelPage'),
    'ClientPngtuberModelPage',
  ),
})

// 独立透明悬浮窗路由（无 ClientLayout 侧栏/标题栏/状态栏）
const danmakuOverlayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/danmaku-window',
  component: lazyNamedRoute(() => import('./pages/OverlayWindowPages'), 'DanmakuOverlayWindowPage'),
})

const giftOverlayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/gift-window',
  component: lazyNamedRoute(() => import('./pages/OverlayWindowPages'), 'GiftOverlayWindowPage'),
})

const routeTree = rootRoute.addChildren([
  workspaceRoute.addChildren([
    indexRoute,
    toolsRoute,
    dashboardRoute,
    liveManageRoute,
    musicRequestRoute,
    danmakuWindowManageRoute,
    giftWindowManageRoute,
    autoActionRoute,
    fansViewerRoute,
    vtsRoute,
    pngtuberRoute,
    readDanmakuRoute,
    transcriptionRoute,
    fetcherRoute,
    accountsRoute,
    settingsRoute,
    testRoute,
    pngtuberModelRoute,
  ]),
  danmakuOverlayRoute,
  giftOverlayRoute,
])

export const desktopRouter = createRouter({
  routeTree,
  basepath: '/client',
  defaultPreload: 'intent',
})
