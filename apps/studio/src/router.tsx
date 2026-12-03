import {
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
  Outlet,
  redirect,
  retainSearchParams,
} from '@tanstack/react-router'
import { ConfirmHost, Spin, Toaster } from '@vtsuru/ui'
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'

import { AccountProvider } from './auth/useAccount'
import { ManageLayout } from './layout/ManageLayout'

function LazyRouteView({
  component: Component,
  withManageLayout = false,
}: {
  component: ComponentType
  withManageLayout?: boolean
}) {
  const inner = (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex-center">
          <Spin label="正在加载页面..." />
        </div>
      }
    >
      <Component />
    </Suspense>
  )
  return withManageLayout ? <ManageLayout>{inner}</ManageLayout> : inner
}

function wrapLazy(
  loader: () => Promise<{ default: ComponentType }>,
  withManageLayout = false,
): () => ReactNode {
  const LazyComp = lazy(loader)
  return function RouteComponent() {
    return (
      <LazyRouteView
        component={LazyComp}
        withManageLayout={withManageLayout}
      />
    )
  }
}

function wrapNamedLazy<K extends string>(
  loader: () => Promise<{ [P in K]: ComponentType }>,
  exportName: K,
  withManageLayout = false,
): () => ReactNode {
  const LazyComp = lazy(async () => {
    const mod = await loader()
    const Component: ComponentType = mod[exportName]
    return { default: Component }
  })
  return function RouteComponent() {
    return (
      <LazyRouteView
        component={LazyComp}
        withManageLayout={withManageLayout}
      />
    )
  }
}

function parseStudioSearch(searchStr: string): Record<string, string | string[]> {
  const params = new URLSearchParams(searchStr)
  return Object.fromEntries(
    [...new Set(params.keys())].map((key) => {
      const values = params.getAll(key)
      return [key, values.length === 1 ? params.get(key)! : values]
    }),
  )
}

function stringifyStudioSearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) {
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry != null) params.append(key, String(entry))
    }
  }
  const result = params.toString()
  return result ? `?${result}` : ''
}

const rootRoute = createRootRoute({
  validateSearch: (search: Record<string, unknown>): { as?: string } => {
    const as = search.as
    return typeof as === 'string' || typeof as === 'number'
      ? { as: String(as).trim() || undefined }
      : {}
  },
  search: { middlewares: [retainSearchParams(['as'])] },
  component: () => (
    <AccountProvider>
      <main
        data-host="studio"
        className="min-h-screen bg-background text-foreground"
      >
        <Outlet />
        <ConfirmHost />
        <Toaster richColors />
      </main>
    </AccountProvider>
  ),
})

// --- 主站与公共页 ---
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: wrapLazy(() => import('./pages/site/HomePage')),
})

const liveDirectoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/live',
  component: wrapLazy(() => import('./pages/site/LiveDirectoryPage')),
})

const docsIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/docs',
  component: wrapLazy(() => import('./pages/site/DocsPage')),
})

const docsArticleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/docs/$',
  component: wrapLazy(() => import('./pages/site/DocsPage')),
})

const biliAuthRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/bili-auth',
  component: wrapLazy(() => import('./pages/site/BiliAuthPage')),
})

const verifyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/verify',
  component: wrapNamedLazy(() => import('./pages/site/AccountActionPages'), 'VerifyEmailPage'),
})

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: wrapNamedLazy(() => import('./pages/site/AccountActionPages'), 'ResetPasswordPage'),
})

const downloadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/download',
  component: wrapNamedLazy(() => import('./pages/site/AccountActionPages'), 'DownloadPage'),
})

function replaceLegacyPath(
  path: string,
  location: { searchStr: string; hash: string },
  reloadDocument = false,
): never {
  throw redirect({
    href: `${path}${location.searchStr}${location.hash ? `#${location.hash}` : ''}`,
    replace: true,
    reloadDocument,
  })
}

const clientDownloadAliasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/client-download',
  beforeLoad: ({ location }) => replaceLegacyPath('/download', location),
})

const desktopOverlayAliasRoutes = (['/danmaku-window', '/gift-window'] as const).map((path) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path,
    beforeLoad: ({ location }) => replaceLegacyPath(`/client${path}`, location, true),
  }),
)

const aboutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/about',
  component: wrapNamedLazy(() => import('./pages/site/AccountActionPages'), 'AboutPage'),
})

function feedbackView(withManageLayout = false) {
  return wrapNamedLazy(
    () => import('./pages/site/account/FeedbackPage'),
    'FeedbackPage',
    withManageLayout,
  )
}

const feedbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/feedback/{-$id}',
  component: feedbackView(),
})

const manageFeedbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/feedback/{-$id}',
  component: feedbackView(true),
})

const joinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/join',
  component: wrapNamedLazy(() => import('./pages/org/OrgPages'), 'OrgJoinPage'),
})

const orgJoinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/org/join',
  component: wrapNamedLazy(() => import('./pages/org/OrgPages'), 'OrgJoinPage'),
})

const obsStoreRootRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/obs-store',
  component: wrapLazy(() => import('./pages/manage/ObsStoreManagePage'), true),
})

const obsStoreLegacyManageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/obs-store/$widgetManage',
  beforeLoad: ({ params, location }) => {
    const legacy = /^(gamepad|counter|clock|pngtuber)-manage$/.exec(params.widgetManage)
    if (!legacy?.[1]) return
    const search = new URLSearchParams(location.searchStr)
    search.set('component', legacy[1])
    replaceLegacyPath('/manage/obs-store', { searchStr: `?${search}`, hash: location.hash })
  },
  component: wrapLazy(() => import('./pages/manage/ObsStoreManagePage'), true),
})

// --- 实时播控台（跨宿主共享包 @vtsuru/live-dashboard） ---
const liveDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/live-dashboard',
  component: wrapLazy(() => import('./pages/manage/LiveDashboardPage'), false),
})

// --- 主播管理工作台 (/manage/*) ---
const manageIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage',
  component: wrapLazy(() => import('./pages/manage/DashboardPage'), true),
})

const manageSongListRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/song-list',
  component: wrapLazy(() => import('./pages/manage/SongListManagePage'), true),
})

const manageLiveRequestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/live-request',
  component: wrapLazy(() => import('./pages/manage/LiveRequestManagePage'), true),
})

const manageMusicRequestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/music-request',
  component: wrapLazy(() => import('./pages/manage/MusicRequestManagePage'), true),
})

const manageDanmujiRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/danmuji',
  component: wrapLazy(() => import('./pages/manage/DanmujiManagePage'), true),
})

const manageScheduleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/schedule',
  component: wrapLazy(() => import('./pages/manage/ScheduleManagePage'), true),
})

const manageQuestionBoxRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/question-box',
  component: wrapLazy(() => import('./pages/manage/QuestionBoxManagePage'), true),
})

const questionDisplayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/question-display',
  component: wrapLazy(() => import('./pages/manage/question-box/QuestionDisplayStage'), false),
})

const managePointRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/point',
  component: wrapLazy(() => import('./pages/manage/PointManagePage'), true),
})

const manageQueueRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/queue',
  component: wrapLazy(() => import('./pages/manage/QueueManagePage'), true),
})

const manageLotteryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/lottery',
  component: wrapNamedLazy(
    () => import('./pages/manage/LotteryManagePage'),
    'DynamicLotteryPage',
    true,
  ),
})

const manageLiveLotteryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/live-lottery',
  component: wrapNamedLazy(
    () => import('./pages/manage/LotteryManagePage'),
    'LiveLotteryPage',
    true,
  ),
})

const manageVoteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/vote',
  component: wrapLazy(() => import('./pages/manage/VoteManagePage'), true),
})

const manageVideoCollectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/video-collect',
  component: wrapLazy(() => import('./pages/manage/VideoCollectManagePage'), true),
})

const manageVideoCollectDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/video-collect/$id',
  component: wrapLazy(() => import('./pages/manage/video-collect/VideoCollectDetailPage'), true),
})

const siteVideoCollectPublicRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/video-collect/$id',
  component: wrapLazy(() => import('./pages/site/VideoCollectPublicPage')),
})

const siteVideoCollectListRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/video-collect/list/$id',
  component: wrapLazy(() => import('./pages/site/VideoCollectListPage')),
})

const manageHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/history',
  component: wrapNamedLazy(
    () => import('./pages/manage/AnalyticsManagePages'),
    'HistoryManagePage',
    true,
  ),
})

const manageLiveRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/live',
  component: wrapNamedLazy(
    () => import('./pages/manage/AnalyticsManagePages'),
    'LiveRecordsManagePage',
    true,
  ),
})

const manageLiveDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/live/$id',
  component: wrapNamedLazy(
    () => import('./pages/manage/AnalyticsManagePages'),
    'LiveDetailManagePage',
    true,
  ),
})

const manageAnalyzeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/analyze',
  component: wrapNamedLazy(
    () => import('./pages/manage/AnalyticsManagePages'),
    'LiveAnalyzeManagePage',
    true,
  ),
})

const manageEventRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/event',
  component: wrapNamedLazy(
    () => import('./pages/manage/AnalyticsManagePages'),
    'GuardScEventManagePage',
    true,
  ),
})

const manageFansRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/fans',
  component: wrapNamedLazy(
    () => import('./pages/manage/CommunityManagePages'),
    'FanProfileManagePage',
    true,
  ),
})

const manageForumRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/forum',
  component: wrapNamedLazy(
    () => import('./pages/manage/CommunityManagePages'),
    'ForumManagePage',
    true,
  ),
})

const manageSpeechRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/speech',
  component: wrapNamedLazy(
    () => import('./pages/manage/CommunityManagePages'),
    'SpeechManagePage',
    true,
  ),
})

const manageQqBotRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/qq-bot',
  component: wrapNamedLazy(
    () => import('./pages/manage/CommunityManagePages'),
    'QqBotManagePage',
    true,
  ),
})

const manageToolsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/tools',
  component: wrapNamedLazy(
    () => import('./pages/manage/CommunityManagePages'),
    'ToolsDashboardPage',
    true,
  ),
})

const manageToolDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/tools/$tool',
  component: wrapNamedLazy(
    () => import('./pages/manage/CommunityManagePages'),
    'ToolDetailManagePage',
    true,
  ),
})

const manageObsStoreRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/obs-store',
  component: wrapLazy(() => import('./pages/manage/ObsStoreManagePage'), true),
})

// --- 两大可视化编辑器 ---
const manageObsSceneEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/obs-scene-editor',
  component: wrapLazy(() => import('./editors/obs-scene/ObsSceneEditorPage'), true),
})

const manageUserPageBuilderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user-page-builder',
  component: wrapLazy(() => import('./editors/user-page-builder/UserPageBuilderPage'), true),
})

// --- 观众个人中心 (/manage/user/*) ---
const biliUserSections = new Set([
  'points',
  'grants',
  'orders',
  'history',
  'qa',
  'video-collect',
  'requests',
  'forum',
  'fan-card',
  'settings',
])

const legacyBiliUserRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/bili-user/{-$section}',
  beforeLoad: ({ params, location }) => {
    const section = params.section?.toLowerCase() ?? 'points'
    if (!biliUserSections.has(section)) throw notFound()
    replaceLegacyPath(`/manage/user/${section}`, location)
  },
})

const userIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserPointsPage', true),
})

const userPointsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/points',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserPointsPage', true),
})

const userGrantsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/grants',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserGrantsPage', true),
})

const userOrdersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/orders',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserOrdersPage', true),
})

const userHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/history',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserHistoryPage', true),
})

const userQaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/qa',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserQaPage', true),
})

const userVideoCollectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/video-collect',
  component: wrapNamedLazy(
    () => import('./pages/manage/UserCenterPages'),
    'UserVideoCollectPage',
    true,
  ),
})

const userRequestsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/requests',
  component: wrapNamedLazy(
    () => import('./pages/manage/UserCenterPages'),
    'UserRequestsPage',
    true,
  ),
})

const userForumRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/forum',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserForumPage', true),
})

const userFanCardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/fan-card',
  component: wrapNamedLazy(() => import('./pages/manage/UserCenterPages'), 'UserFanCardPage', true),
})

const userSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manage/user/settings',
  component: wrapNamedLazy(
    () => import('./pages/manage/UserCenterPages'),
    'UserSettingsPage',
    true,
  ),
})

// --- 组织协作 (/org/*) ---
const orgIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/org',
  component: wrapNamedLazy(() => import('./pages/org/OrgPages'), 'OrgIndexPage', true),
})

const orgDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/org/$orgId',
  component: wrapNamedLazy(() => import('./pages/org/OrgPages'), 'OrgDetailPage', true),
})

// --- 开放直播 (/open-live/*) ---
const openLiveIndexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/open-live',
  component: wrapNamedLazy(() => import('./pages/open-live/OpenLivePages'), 'OpenLiveIndexPage'),
})

const openLiveToolsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/open-live/tools',
  component: wrapNamedLazy(() => import('./pages/open-live/OpenLivePages'), 'OpenLiveToolsPage'),
})

const openLiveToolDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/open-live/tools/$tool',
  component: wrapNamedLazy(
    () => import('./pages/open-live/OpenLivePages'),
    'OpenLiveToolDetailPage',
  ),
})

const openLiveToolRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/open-live/$module',
  component: wrapNamedLazy(() => import('./pages/open-live/OpenLivePages'), 'OpenLiveModulePage'),
})

// 兜底：未知路径回退到首页
const notFoundRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '$',
  component: wrapLazy(() => import('./pages/site/HomePage')),
})

const routeTree = rootRoute.addChildren([
  homeRoute,
  liveDirectoryRoute,
  docsIndexRoute,
  docsArticleRoute,
  biliAuthRoute,
  verifyRoute,
  resetPasswordRoute,
  downloadRoute,
  clientDownloadAliasRoute,
  ...desktopOverlayAliasRoutes,
  aboutRoute,
  feedbackRoute,
  manageFeedbackRoute,
  joinRoute,
  orgJoinRoute,
  obsStoreRootRoute,
  obsStoreLegacyManageRoute,
  liveDashboardRoute,
  manageIndexRoute,
  manageSongListRoute,
  manageLiveRequestRoute,
  manageMusicRequestRoute,
  manageDanmujiRoute,
  manageScheduleRoute,
  manageQuestionBoxRoute,
  questionDisplayRoute,
  managePointRoute,
  manageQueueRoute,
  manageLotteryRoute,
  manageLiveLotteryRoute,
  manageVoteRoute,
  manageVideoCollectRoute,
  manageVideoCollectDetailRoute,
  siteVideoCollectPublicRoute,
  siteVideoCollectListRoute,
  manageHistoryRoute,
  manageLiveRoute,
  manageLiveDetailRoute,
  manageAnalyzeRoute,
  manageEventRoute,
  manageFansRoute,
  manageForumRoute,
  manageSpeechRoute,
  manageQqBotRoute,
  manageToolsRoute,
  manageToolDetailRoute,
  manageObsStoreRoute,
  manageObsSceneEditorRoute,
  manageUserPageBuilderRoute,
  legacyBiliUserRoute,
  userIndexRoute,
  userPointsRoute,
  userGrantsRoute,
  userOrdersRoute,
  userHistoryRoute,
  userQaRoute,
  userVideoCollectRoute,
  userRequestsRoute,
  userForumRoute,
  userFanCardRoute,
  userSettingsRoute,
  orgIndexRoute,
  orgDetailRoute,
  openLiveIndexRoute,
  openLiveToolsRoute,
  openLiveToolDetailRoute,
  openLiveToolRoute,
  notFoundRoute,
])

export const studioRouter = createRouter({
  routeTree,
  parseSearch: parseStudioSearch,
  stringifySearch: stringifyStudioSearch,
  defaultPreload: 'intent',
  scrollRestoration: true,
})
