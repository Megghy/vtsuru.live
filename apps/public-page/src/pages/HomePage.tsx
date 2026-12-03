import { Button, Empty, Spin } from '@vtsuru/ui'
import { FileQuestion } from 'lucide-react'
import { lazy, Suspense } from 'react'

import { usePublicPage } from '../context/public-page-context'
import { ContribPage } from '../contrib/ContribPage'
import { HomeStageTemplates } from './HomeStageTemplates'

const LazyBlockPageRenderer = lazy(() =>
  import('../blocks/BlockPageRenderer').then((m) => ({ default: m.BlockPageRenderer })),
)
const LazyTsxSandboxFrame = lazy(() =>
  import('../sandbox/TsxSandboxFrame').then((m) => ({ default: m.TsxSandboxFrame })),
)

interface HomePageProps {
  isCustomSlug?: boolean
}

function HomePage({ isCustomSlug = false }: HomePageProps) {
  const { activePageConfig, activeSlug, navigateTo } = usePublicPage()

  if (isCustomSlug && !activePageConfig) {
    return (
      <Empty
        icon={<FileQuestion className="size-5" />}
        title={`未找到页面「${activeSlug ?? ''}」`}
        description="该自定义页面可能已被删除或尚未公开发布。"
        action={
          <Button
            variant="outline"
            onClick={() => navigateTo('')}
          >
            返回主页
          </Button>
        }
      />
    )
  }

  const mode = activePageConfig?.mode ?? 'legacy'

  if (mode === 'block') {
    return (
      <Suspense
        fallback={
          <div className="flex-center py-12">
            <Spin label="加载区块页面..." />
          </div>
        }
      >
        <LazyBlockPageRenderer project={activePageConfig?.block} />
      </Suspense>
    )
  }

  if (mode === 'contrib') return <ContribPage page={activePageConfig?.contrib} />

  if (mode === 'custom') {
    return (
      <Suspense
        fallback={
          <div className="flex-center py-12">
            <Spin label="加载自定义组件..." />
          </div>
        }
      >
        <LazyTsxSandboxFrame
          config={activePageConfig?.custom ?? {}}
          mode="custom"
        />
      </Suspense>
    )
  }

  return <HomeStageTemplates />
}

export default HomePage
