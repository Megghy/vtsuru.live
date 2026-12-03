import { lazy, Suspense } from 'react'

import { OBSLayout } from './obs-layout'

const ObsHomePage = lazy(() => import('./pages/ObsHomePage'))
const DanmujiPage = lazy(() => import('./pages/DanmujiPage'))
const LiveRequestPage = lazy(() => import('./pages/LiveRequestPage'))
const LiveRequestLyricPage = lazy(() => import('./pages/LiveRequestLyricPage'))
const MusicRequestPage = lazy(() => import('./pages/MusicRequestPage'))
const QueuePage = lazy(() => import('./pages/QueuePage'))
const LiveLotteryPage = lazy(() => import('./pages/LiveLotteryPage'))
const DanmakuVotePage = lazy(() => import('./pages/DanmakuVotePage'))
const QuestionDisplayPage = lazy(() => import('./pages/QuestionDisplayPage'))
const WebFetcherPage = lazy(() => import('./pages/WebFetcherPage'))
const ObsScenePlayerPage = lazy(() => import('./scene/ObsScenePlayerPage'))
const ObsWidgetHost = lazy(() => import('./widgets/ObsWidgetHost'))

function resolveObsRoute(pathname: string, params: URLSearchParams) {
  const normalized = pathname.replace(/\/+$/, '') || '/obs'

  const storeMatch = normalized.match(/^\/obs-store\/([^/]+)$/)
  if (storeMatch?.[1] && !storeMatch[1].endsWith('-manage')) {
    return (
      <ObsWidgetHost
        componentId={storeMatch[1]}
        params={params}
      />
    )
  }

  const widgetMatch = normalized.match(/^\/obs\/widget\/([^/]+)$/)
  if (widgetMatch?.[1]) {
    return (
      <ObsWidgetHost
        componentId={widgetMatch[1]}
        params={params}
      />
    )
  }

  switch (normalized) {
    case '/obs/danmuji':
      return <DanmujiPage params={params} />
    case '/obs/live-request':
    case '/obs/song-request':
      return (
        <LiveRequestPage
          params={params}
          mode="active"
        />
      )
    case '/obs/live-request-today':
      return (
        <LiveRequestPage
          params={params}
          mode="today"
        />
      )
    case '/obs/live-request-lyric':
      return <LiveRequestLyricPage params={params} />
    case '/obs/music-request':
      return <MusicRequestPage params={params} />
    case '/obs/queue':
      return <QueuePage params={params} />
    case '/obs/live-lottery':
      return <LiveLotteryPage params={params} />
    case '/obs/danmaku-vote':
      return <DanmakuVotePage params={params} />
    case '/obs/question-display':
      return (
        <QuestionDisplayPage
          params={params}
          scenePreview={params.get('preview') === 'scene'}
          embedded={params.get('embedded') === 'true'}
        />
      )
    case '/obs/web-fetcher':
      return <WebFetcherPage params={params} />
    case '/obs/scene':
      return <ObsScenePlayerPage params={params} />
    default:
      return <ObsHomePage pathname={normalized} />
  }
}

export function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/obs'
  const params =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams()

  return (
    <OBSLayout>
      <Suspense fallback={null}>{resolveObsRoute(pathname, params)}</Suspense>
    </OBSLayout>
  )
}
