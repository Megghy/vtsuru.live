import './home/home.css'
import { useQuery } from '@tanstack/react-query'
import { unwrapOk } from '@vtsuru/api'
import { getApiVtsuruGetIndexData } from '@vtsuru/api/generated/vtsuru'

import { withAsParam } from '../../auth/account'
import { IndexAmbientBackdrop } from './home/IndexAmbientBackdrop'
import { FALLBACK_STREAMERS, FALLBACK_USER_COUNT, type IndexStreamerModel } from './home/indexData'
import { IndexFeatureBento } from './home/IndexFeatureBento'
import { IndexFlagshipShowcase } from './home/IndexFlagshipShowcase'
import { IndexFooter } from './home/IndexFooter'
import { IndexHeader } from './home/IndexHeader'
import { IndexHeroSection } from './home/IndexHeroSection'
import { IndexObsWidgetsStrip } from './home/IndexObsWidgetsStrip'
import { IndexStreamerShowcase } from './home/IndexStreamerShowcase'
import { useHomeScroll } from './home/useHomeMotion'

interface ResolvedIndexData {
  userCount: number
  streamers: readonly IndexStreamerModel[]
  isFallback: boolean
}

export default function HomePage() {
  const { scrollY, scrollProgress, isScrolled, activeSectionId, isReduced } = useHomeScroll()

  const indexQuery = useQuery<ResolvedIndexData>({
    queryKey: ['site', 'index-data'],
    queryFn: async () => {
      try {
        const res = unwrapOk(await getApiVtsuruGetIndexData(withAsParam()))
        const list = Array.isArray(res?.streamers) ? res.streamers : []
        const userCount =
          typeof res?.userCount === 'number' && res.userCount > 0
            ? res.userCount
            : FALLBACK_USER_COUNT
        if (list.length > 0) {
          return {
            userCount,
            streamers: list,
            isFallback: false,
          }
        }
        return {
          userCount,
          streamers: FALLBACK_STREAMERS,
          isFallback: true,
        }
      } catch {
        return {
          userCount: FALLBACK_USER_COUNT,
          streamers: FALLBACK_STREAMERS,
          isFallback: true,
        }
      }
    },
    staleTime: 60_000,
    retry: false,
  })

  const data = indexQuery.data ?? {
    userCount: FALLBACK_USER_COUNT,
    streamers: FALLBACK_STREAMERS,
    isFallback: true,
  }

  const liveCount = data.streamers.filter((item) => item.isStreaming).length

  return (
    <div className="relative min-h-screen flex flex-col bg-background text-foreground selection:bg-brand/20">
      <IndexAmbientBackdrop
        scrollY={scrollY}
        scrollProgress={scrollProgress}
        isReduced={isReduced}
      />

      <div className="relative z-10 flex min-h-screen flex-col">
        <IndexHeader
          isScrolled={isScrolled}
          scrollProgress={scrollProgress}
          activeSectionId={activeSectionId}
          liveCount={liveCount}
        />

        <div className="flex-1">
          <IndexHeroSection
            userCount={data.userCount}
            liveCount={liveCount}
            isReduced={isReduced}
          />

          <IndexFlagshipShowcase />

          <IndexObsWidgetsStrip
            scrollY={scrollY}
            isReduced={isReduced}
          />

          <IndexFeatureBento isReduced={isReduced} />

          <IndexStreamerShowcase
            streamers={data.streamers}
            isLoading={indexQuery.isPending}
            isRefreshing={indexQuery.isFetching}
            isReduced={isReduced}
            isFallback={data.isFallback}
            onRefresh={() => void indexQuery.refetch()}
          />
        </div>

        <IndexFooter />
      </div>
    </div>
  )
}
