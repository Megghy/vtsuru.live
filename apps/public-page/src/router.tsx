import { useQuery } from '@tanstack/react-query'
import {
  type AnyRoute,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useNavigate,
  useParams,
} from '@tanstack/react-router'
import { SITE_TEMPLATES } from '@vtsuru/scene-core/user-page'
import { Badge, Button, Empty, Spin, SurfaceCard } from '@vtsuru/ui'
import { AlertCircle, ArrowRight, Compass, RefreshCw, Sparkles, UserX } from 'lucide-react'
import { lazy, type ReactNode, Suspense } from 'react'

import { publicBootstrapQueryOptions } from './api/public-queries'
import { PublicPageProvider, type PublicSearchParams } from './context/public-page-context'

const LazySiteTemplateShell = lazy(() =>
  import('./shell/SiteTemplateShell').then((m) => ({ default: m.SiteTemplateShell })),
)

const LazyHomePage = lazy(() => import('./pages/HomePage'))
const LazySongListPage = lazy(() => import('./pages/SongListPage'))
const LazyQuestionBoxPage = lazy(() => import('./pages/QuestionBoxPage'))
const LazySchedulePage = lazy(() => import('./pages/SchedulePage'))
const LazyGoodsPage = lazy(() => import('./pages/GoodsPage'))
const LazyCheckInPage = lazy(() => import('./pages/CheckInPage'))
const LazyQueuePage = lazy(() => import('./pages/QueuePage'))
const LazyVideoCollectPage = lazy(() => import('./pages/VideoCollectPage'))
const LazyForumPage = lazy(() => import('./pages/ForumPage'))
const LazyForumTopicPage = lazy(() => import('./pages/ForumTopicPage'))

function PageSuspense({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex-center py-12">
          <Spin label="加载页面中..." />
        </div>
      }
    >
      {children}
    </Suspense>
  )
}

function readOptionalParam(raw: unknown): string | undefined {
  if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim()
  return undefined
}

function validatePublicSearch(search: Record<string, unknown>): PublicSearchParams {
  return {
    as:
      typeof search.as === 'number' && Number.isSafeInteger(search.as)
        ? search.as
        : readOptionalParam(search.as),
    draftPreview: readOptionalParam(search.draftPreview),
    builder: search.builder === 'classic' ? 'classic' : undefined,
    preview: readOptionalParam(search.preview),
    template: readOptionalParam(search.template),
    songTemplate: readOptionalParam(search.songTemplate),
    scheduleTemplate: readOptionalParam(search.scheduleTemplate),
    mode: readOptionalParam(search.mode),
    'fan-card': search['fan-card'] === 1 || search['fan-card'] === '1' ? 1 : undefined,
  }
}

export function normalizeEncodedAtPath(): void {
  if (typeof window === 'undefined') return
  const { pathname, search, hash } = window.location
  let nextPath = pathname
  if (nextPath.toLowerCase().startsWith('/_public/%40')) {
    nextPath = `/@${nextPath.slice('/_public/%40'.length)}`
  } else if (nextPath.toLowerCase().startsWith('/%40')) {
    nextPath = `/@${nextPath.slice(4)}`
  } else if (nextPath.startsWith('/_public/@')) {
    nextPath = nextPath.slice('/_public'.length)
  } else if (nextPath.startsWith('/_public/user/')) {
    nextPath = nextPath.slice('/_public'.length)
  }
  if (nextPath !== pathname) {
    window.history.replaceState(null, '', `${nextPath}${search}${hash}`)
  }
}

function PublicLandingView() {
  const navigate = useNavigate()

  return (
    <main
      data-host="public-page"
      className="min-h-screen w-full bg-background px-4 py-10 text-foreground"
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="default"
              className="gap-1"
            >
              <Sparkles className="size-3" />
              <span>VTsuru 公开展示页</span>
            </Badge>
            <Badge variant="outline">React v2</Badge>
          </div>
          <div className="space-y-1.5">
            <h1 className="m-0 text-xl font-bold text-foreground sm:text-2xl">访问主播公开主页</h1>
            <p className="m-0 text-xs leading-relaxed text-muted-foreground">
              通过 /@用户名 或 /user/ID 访问任意主播的公开展示页、歌单、直播日程、提问箱与社区模块。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void navigate({ to: '/$atId', params: { atId: '@demo' } })}>
              <span>打开演示主页 /@demo</span>
              <ArrowRight className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void navigate({
                  to: '/$atId',
                  params: { atId: '@demo' },
                  search: { mode: 'block' },
                })
              }
            >
              <span>区块页面模式</span>
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void navigate({
                  to: '/$atId',
                  params: { atId: '@demo' },
                  search: { mode: 'custom' },
                })
              }
            >
              <span>TSX 沙箱模式</span>
            </Button>
          </div>
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Compass className="size-4 text-primary" />
            <span>整站模板演示入口</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SITE_TEMPLATES.map((tpl) => (
              <Button
                key={tpl.id}
                variant="outline"
                onClick={() =>
                  void navigate({
                    to: '/$atId',
                    params: { atId: '@demo' },
                    search: { template: tpl.id },
                  })
                }
                className="h-auto w-full min-w-0 flex-col items-start gap-1 px-3 py-2.5 text-left whitespace-normal"
              >
                <span className="text-xs font-semibold text-foreground">{tpl.name}</span>
                <span className="line-clamp-1 text-[11px] font-normal text-muted-foreground">
                  {tpl.tagline}
                </span>
              </Button>
            ))}
          </div>
        </SurfaceCard>
      </div>
    </main>
  )
}

function PublicUserShell({
  routeId,
  routePrefix,
  search,
}: {
  routeId: string
  routePrefix: string
  search: PublicSearchParams
}) {
  const navigate = useNavigate()
  const bootstrapQuery = useQuery(
    publicBootstrapQueryOptions({
      routeId,
      asParam: search.as?.toString(),
      draftPreview: search.draftPreview,
      preview: search.preview,
      templateOverride: search.template,
      modeOverride: search.mode,
    }),
  )

  if (bootstrapQuery.isLoading) {
    return (
      <main
        data-host="public-page"
        className="flex-center min-h-screen w-full bg-background p-6 text-foreground"
      >
        <Spin label="正在加载公开展示页..." />
      </main>
    )
  }

  if (bootstrapQuery.isError) {
    return (
      <main
        data-host="public-page"
        className="flex-center min-h-screen w-full bg-background p-6 text-foreground"
      >
        <Empty
          icon={<AlertCircle className="size-5 text-destructive" />}
          title="页面加载失败"
          description={
            bootstrapQuery.error instanceof Error
              ? bootstrapQuery.error.message
              : '网络或服务暂时不可用，请稍后重试。'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="outline"
                onClick={() => void bootstrapQuery.refetch()}
              >
                <RefreshCw className="size-3.5" />
                <span>重新加载</span>
              </Button>
              <Button onClick={() => void navigate({ to: '/$atId', params: { atId: '@demo' } })}>
                查看演示主页
              </Button>
            </div>
          }
        />
      </main>
    )
  }

  const bundle = bootstrapQuery.data
  if (!bundle) {
    return (
      <main
        data-host="public-page"
        className="flex-center min-h-screen w-full bg-background p-6 text-foreground"
      >
        <Empty
          icon={<UserX className="size-5" />}
          title={`未找到用户「${routeId}」`}
          description="请检查访问链接是否正确，或返回演示主页浏览。"
          action={
            <Button onClick={() => void navigate({ to: '/$atId', params: { atId: '@demo' } })}>
              访问演示主页 /@demo
            </Button>
          }
        />
      </main>
    )
  }

  return (
    <PublicPageProvider
      routeId={routeId}
      routePrefix={routePrefix}
      searchParams={search}
      userInfo={bundle.userInfo}
      biliInfo={bundle.biliInfo}
      pagesSettings={bundle.pagesSettings}
      isDemoFallback={bundle.isDemoFallback}
    >
      <Suspense
        fallback={
          <div className="flex-center min-h-screen w-full bg-background text-foreground">
            <Spin label="加载展示页布局..." />
          </div>
        }
      >
        <LazySiteTemplateShell>
          <Outlet />
        </LazySiteTemplateShell>
      </Suspense>
    </PublicPageProvider>
  )
}

const rootRoute = createRootRoute({
  validateSearch: validatePublicSearch,
  component: () => <Outlet />,
  notFoundComponent: PublicLandingView,
})

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: PublicLandingView,
})

const publicBaseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/_public',
  component: PublicLandingView,
})

function AtUserLayoutRouteComponent() {
  const { atId } = atUserLayoutRoute.useParams()
  const search = rootRoute.useSearch()
  const navigate = useNavigate()
  const decoded = decodeURIComponent(atId)

  if (!decoded.startsWith('@') || decoded.length <= 1) {
    return (
      <main
        data-host="public-page"
        className="flex-center min-h-screen w-full bg-background p-6 text-foreground"
      >
        <Empty
          icon={<UserX className="size-5" />}
          title="页面路径无效"
          description="公开主页路径格式应为 /@用户名 或 /user/用户ID。"
          action={
            <Button onClick={() => void navigate({ to: '/$atId', params: { atId: '@demo' } })}>
              前往演示主页
            </Button>
          }
        />
      </main>
    )
  }

  const routeId = decoded.slice(1)
  return (
    <PublicUserShell
      routeId={routeId}
      routePrefix={`/@${routeId}`}
      search={search}
    />
  )
}

const atUserLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$atId',
  component: AtUserLayoutRouteComponent,
})

function UserIdLayoutRouteComponent() {
  const { id } = userIdLayoutRoute.useParams()
  const search = rootRoute.useSearch()
  return (
    <PublicUserShell
      routeId={id}
      routePrefix={`/user/${id}`}
      search={search}
    />
  )
}

const userIdLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/user/$id',
  component: UserIdLayoutRouteComponent,
})

function ForumTopicRouteView() {
  const params = useParams({ strict: false }) as { topicId?: string }
  return (
    <PageSuspense>
      <LazyForumTopicPage topicId={params.topicId ?? ''} />
    </PageSuspense>
  )
}

function createPublicSubRoutes<TParent extends AnyRoute>(parentRoute: TParent) {
  return [
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/',
      component: () => (
        <PageSuspense>
          <LazyHomePage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/song-list',
      component: () => (
        <PageSuspense>
          <LazySongListPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/songs',
      component: () => (
        <PageSuspense>
          <LazySongListPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/live-request',
      component: () => (
        <PageSuspense>
          <LazySongListPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/question-box',
      component: () => (
        <PageSuspense>
          <LazyQuestionBoxPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/qa',
      component: () => (
        <PageSuspense>
          <LazyQuestionBoxPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/schedule',
      component: () => (
        <PageSuspense>
          <LazySchedulePage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/goods',
      component: () => (
        <PageSuspense>
          <LazyGoodsPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/point',
      component: () => (
        <PageSuspense>
          <LazyGoodsPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/check-in',
      component: () => (
        <PageSuspense>
          <LazyCheckInPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/checkin',
      component: () => (
        <PageSuspense>
          <LazyCheckInPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/queue',
      component: () => (
        <PageSuspense>
          <LazyQueuePage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/video-collect',
      component: () => (
        <PageSuspense>
          <LazyVideoCollectPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/forum',
      component: () => (
        <PageSuspense>
          <LazyForumPage />
        </PageSuspense>
      ),
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/forum/topic/$topicId',
      component: ForumTopicRouteView,
    }),
    createRoute({
      getParentRoute: () => parentRoute,
      path: '/$pageSlug',
      component: () => (
        <PageSuspense>
          <LazyHomePage isCustomSlug />
        </PageSuspense>
      ),
    }),
  ]
}

const routeTree = rootRoute.addChildren([
  landingRoute,
  publicBaseRoute,
  userIdLayoutRoute.addChildren(createPublicSubRoutes(userIdLayoutRoute)),
  atUserLayoutRoute.addChildren(createPublicSubRoutes(atUserLayoutRoute)),
])

export function createPublicPageRouter() {
  normalizeEncodedAtPath()
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    pathParamsAllowedCharacters: ['@'],
  })
}
