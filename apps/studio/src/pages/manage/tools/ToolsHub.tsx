import { useNavigate } from '@tanstack/react-router'
import { Button, Empty, PageHeader, Spin, SurfaceCard } from '@vtsuru/ui'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { lazy, Suspense } from 'react'

import { TOOL_CATEGORIES, TOOL_MAP, ToolModeBadge } from './toolShared'

const ToolMediaConvert = lazy(() =>
  import('./ToolMediaConvert').then((m) => ({ default: m.ToolMediaConvert })),
)
const ToolDynamicNineGrid = lazy(() =>
  import('./ToolDynamicNineGrid').then((m) => ({ default: m.ToolDynamicNineGrid })),
)
const ToolImageStitch = lazy(() =>
  import('./ToolImageStitch').then((m) => ({ default: m.ToolImageStitch })),
)
const ToolImageCompress = lazy(() =>
  import('./ToolImageCompress').then((m) => ({ default: m.ToolImageCompress })),
)
const ToolStickerMaker = lazy(() =>
  import('./ToolStickerMaker').then((m) => ({ default: m.ToolStickerMaker })),
)
const ToolRemoveBg = lazy(() => import('./ToolRemoveBg').then((m) => ({ default: m.ToolRemoveBg })))
const ToolCoverMaker = lazy(() =>
  import('./ToolCoverMaker').then((m) => ({ default: m.ToolCoverMaker })),
)
const ToolTextToImage = lazy(() =>
  import('./ToolTextToImage').then((m) => ({ default: m.ToolTextToImage })),
)
const ToolQrcode = lazy(() => import('./ToolQrcode').then((m) => ({ default: m.ToolQrcode })))
const ToolOcr = lazy(() => import('./ToolOcr').then((m) => ({ default: m.ToolOcr })))
const ToolTranslate = lazy(() =>
  import('./ToolTranslate').then((m) => ({ default: m.ToolTranslate })),
)

export function ToolsCatalogView(props: {
  basePath?: '/manage/tools' | '/open-live/tools'
  searchSuffix?: string
}) {
  const { basePath = '/manage/tools', searchSuffix = '' } = props
  const navigate = useNavigate()

  return (
    <div className="space-y-6">
      <PageHeader
        title="实用工具箱"
        description="面向主播日常直播与动态运营的本地音视频、图片处理与文本辅助工具集"
      />

      <div className="space-y-6">
        {TOOL_CATEGORIES.map((category) => (
          <section
            key={category.label}
            className="space-y-3"
          >
            <h2 className="text-sm font-semibold text-foreground">{category.label}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {category.tools.map((tool) => {
                const Icon = tool.icon
                return (
                  <SurfaceCard
                    key={tool.id}
                    className="cursor-pointer transition-colors hover:border-primary/60"
                  >
                    <div
                      onClick={() =>
                        void navigate({
                          to: `${basePath}/${tool.id}${searchSuffix}` as string,
                        })
                      }
                      className="flex flex-col justify-between gap-3 h-full"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div className="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                              <Icon className="size-4" />
                            </div>
                            <span className="text-sm font-semibold text-foreground">
                              {tool.displayName}
                            </span>
                          </div>
                          <ToolModeBadge mode={tool.mode} />
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {tool.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-end text-xs font-medium text-primary">
                        <span>打开工具</span>
                        <ArrowRight className="size-3.5 ml-1" />
                      </div>
                    </div>
                  </SurfaceCard>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

export function ToolDetailView(props: {
  toolId: string
  backPath?: string
  searchSuffix?: string
}) {
  const { toolId, backPath = '/manage/tools', searchSuffix = '' } = props
  const navigate = useNavigate()
  const def = TOOL_MAP.get(toolId)

  const handleBack = () => {
    void navigate({ to: `${backPath}${searchSuffix}` as string })
  }

  const handleSendToTranslate = (text: string) => {
    try {
      sessionStorage.setItem('vtsuru:tools:translate-seed', text)
    } catch {
      // 忽略存储限制
    }
    const base = backPath.replace(/\/+$/, '')
    void navigate({ to: `${base}/translate${searchSuffix}` as string })
  }

  if (!def) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="工具未找到"
          actions={
            <Button
              variant="outline"
              onClick={handleBack}
            >
              <ArrowLeft className="size-3.5" />
              返回工具列表
            </Button>
          }
        />
        <SurfaceCard>
          <Empty description={`未找到标识为「${toolId}」的工具`} />
        </SurfaceCard>
      </div>
    )
  }

  const renderTool = () => {
    switch (def.id) {
      case 'media-convert':
        return <ToolMediaConvert />
      case 'dynamic-nine-grid':
        return <ToolDynamicNineGrid />
      case 'image-stitch':
        return <ToolImageStitch />
      case 'image-compress':
        return <ToolImageCompress />
      case 'sticker-maker':
        return <ToolStickerMaker />
      case 'remove-bg':
        return <ToolRemoveBg />
      case 'cover-maker':
        return <ToolCoverMaker />
      case 'text-to-image':
        return <ToolTextToImage />
      case 'qrcode':
        return <ToolQrcode />
      case 'ocr':
        return <ToolOcr onSendToTranslate={handleSendToTranslate} />
      case 'translate':
        return <ToolTranslate />
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={def.displayName}
        description={def.description}
        actions={
          <div className="flex items-center gap-2">
            <ToolModeBadge mode={def.mode} />
            <Button
              variant="outline"
              onClick={handleBack}
            >
              <ArrowLeft className="size-3.5" />
              返回工具箱
            </Button>
          </div>
        }
      />

      <Suspense
        fallback={
          <div className="py-12 flex items-center justify-center">
            <Spin label={`正在加载${def.displayName}...`} />
          </div>
        }
      >
        {renderTool()}
      </Suspense>
    </div>
  )
}
