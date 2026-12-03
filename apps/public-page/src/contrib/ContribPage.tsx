import type { ContribPageRef } from '@vtsuru/scene-core/user-page'
import { Alert, AlertDescription, AlertTitle, Spin } from '@vtsuru/ui'
import { CircleAlert } from 'lucide-react'
import { type ComponentType, lazy, Suspense } from 'react'

import type { BiliProfile, PublicUserInfo } from '../api/types'
import { usePublicPage } from '../context/public-page-context'

interface ContribPageProps {
  userInfo: PublicUserInfo
  biliInfo: BiliProfile | null
  pageConfig: unknown
}

const pages = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: ComponentType<ContribPageProps> }>('./pages/**/*.tsx'),
  ).map(([path, load]) => [path, lazy(load)]),
)

function getPagePath(ref: ContribPageRef | undefined, userId: number): string | undefined {
  if (!ref?.pageId || !/^[a-zA-Z0-9_-]+$/.test(ref.pageId)) return undefined
  if (ref.scope === 'global') return `./pages/${ref.pageId}.tsx`
  if (ref.streamerId === userId) return `./pages/${userId}/${ref.pageId}.tsx`
  return undefined
}

export function ContribPage({ page }: { page?: ContribPageRef }) {
  const { userInfo, biliInfo } = usePublicPage()
  const path = getPagePath(page, userInfo.id)
  const Component = path ? pages[path] : undefined
  if (!Component) {
    return (
      <Alert
        variant="destructive"
        className="mx-auto max-w-md"
      >
        <CircleAlert />
        <AlertTitle>页面加载失败</AlertTitle>
        <AlertDescription>此社区投稿页面尚未发布或已下架。</AlertDescription>
      </Alert>
    )
  }
  return (
    <Suspense
      fallback={
        <div className="flex-center py-12">
          <Spin label="正在加载页面" />
        </div>
      }
    >
      <Component
        userInfo={userInfo}
        biliInfo={biliInfo}
        pageConfig={page?.config}
      />
    </Suspense>
  )
}
