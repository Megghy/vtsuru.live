import { Link, useNavigate } from '@tanstack/react-router'
import { Badge, Button, SurfaceCard } from '@vtsuru/ui'
import {
  ArrowRight,
  BookOpen,
  Compass,
  Cpu,
  Layers,
  LayoutGrid,
  Radio,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { DOC_GROUPS } from './registry'
import type { DocCategoryId } from './types'

const CATEGORY_ICONS: Record<DocCategoryId, LucideIcon> = {
  'getting-started': Sparkles,
  obs: Layers,
  live: Radio,
  client: Cpu,
  page: LayoutGrid,
  ops: TrendingUp,
}

export function DocsIndexView({ onOpenSearch }: { onOpenSearch: () => void }) {
  const navigate = useNavigate()

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10 space-y-8">
      <SurfaceCard
        padding="lg"
        className="rounded-xl p-6 sm:p-8"
      >
        <Badge variant="brand">
          <BookOpen className="size-3.5" />
          VTsuru 使用文档
        </Badge>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          从首次开播配置到直播间与个人主页搭建
        </h1>
        <p className="mt-2 max-w-2xl text-xs sm:text-sm leading-relaxed text-muted-foreground">
          按功能模块整理的操作说明与参数参考。重点模块配有实机截图、架构示意图与交互演示，也可通过
          `/` 键随时检索全文内容。
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <Button
            variant="brand"
            onClick={() =>
              void navigate({ to: '/docs/$', params: { _splat: 'getting-started/quick-start' } })
            }
          >
            <span>5 分钟快速上手</span>
            <ArrowRight className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            onClick={onOpenSearch}
          >
            <Search className="size-3.5" />
            <span>搜索功能说明</span>
          </Button>
          <Button
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => void navigate({ to: '/manage' })}
          >
            <Compass className="size-3.5" />
            <span>前往工作台</span>
          </Button>
        </div>
      </SurfaceCard>

      <section className="space-y-6">
        {DOC_GROUPS.map((group) => {
          const Icon = CATEGORY_ICONS[group.id]
          return (
            <div
              key={group.id}
              className="space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex-center size-7 rounded-md bg-brand-soft text-brand shrink-0">
                  <Icon className="size-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">{group.title}</h2>
                  <p className="text-[11px] text-muted-foreground">{group.description}</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {group.items.map((doc) => (
                  <Link
                    key={doc.slug}
                    to="/docs/$"
                    params={{ _splat: doc.slug }}
                    className="card-interactive group flex flex-col justify-between p-4 no-underline"
                  >
                    <div>
                      <div className="flex-between gap-2">
                        <span className="text-sm font-semibold text-foreground group-hover:text-brand transition-colors">
                          {doc.title}
                        </span>
                        {doc.badge ? (
                          <Badge
                            variant="brand"
                            size="xs"
                          >
                            {doc.badge}
                          </Badge>
                        ) : null}
                      </div>
                      {doc.description ? (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          {doc.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-brand">
                      <span>阅读说明</span>
                      <ArrowRight className="size-3 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}
