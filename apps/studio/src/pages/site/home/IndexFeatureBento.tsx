import { useNavigate } from '@tanstack/react-router'
import { Button, Tabs, TabsList, TabsTrigger } from '@vtsuru/ui'
import { ArrowUpRight } from 'lucide-react'
import { useMemo, useState, type PointerEvent } from 'react'

import {
  FEATURE_CATEGORY_TABS,
  FEATURE_GROUPS,
  INDEX_FEATURES,
  type FeatureCategory,
  type FeatureGroupMeta,
  type IndexFeatureItem,
} from './indexData'

interface IndexFeatureBentoProps {
  isReduced: boolean
}

const GROUP_DOT_MAP: Record<FeatureGroupMeta['accent'], string> = {
  brand: 'bg-brand',
  sakura: 'bg-pink-500',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
}

const ACCENT_ICON_MAP: Record<IndexFeatureItem['accent'], string> = {
  brand: 'text-brand bg-brand-soft ring-brand/20',
  sakura: 'text-pink-500 bg-pink-500/12 ring-pink-500/20',
  amber: 'text-amber-600 dark:text-amber-400 bg-amber-500/12 ring-amber-500/20',
  emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 ring-emerald-500/20',
}

const ACCENT_TAG_MAP: Record<IndexFeatureItem['accent'], string> = {
  brand: 'bg-brand-soft text-brand',
  sakura: 'bg-pink-500/12 text-pink-600 dark:text-pink-400',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
  emerald: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
}

export function IndexFeatureBento({ isReduced }: IndexFeatureBentoProps) {
  const navigate = useNavigate()
  const [activeCategory, setActiveCategory] = useState<FeatureCategory>('all')

  const visibleGroups = useMemo(() => {
    const groups =
      activeCategory === 'all'
        ? FEATURE_GROUPS
        : FEATURE_GROUPS.filter((g) => g.key === activeCategory)

    return groups.map((group) => ({
      ...group,
      items: INDEX_FEATURES.filter((item) => item.category === group.key),
    }))
  }, [activeCategory])

  const handleCardPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (isReduced || event.pointerType !== 'mouse') return
    const target = event.currentTarget
    const rect = target.getBoundingClientRect()
    target.style.setProperty('--mx', `${(event.clientX - rect.left).toFixed(1)}px`)
    target.style.setProperty('--my', `${(event.clientY - rect.top).toFixed(1)}px`)
  }

  return (
    <section
      id="features"
      className="py-16 sm:py-24"
    >
      <div className="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-2xl min-w-0">
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              全站功能一览
            </h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              按实际直播与主页场景分类整理，点击任意功能卡片直达对应配置页面。
            </p>
          </div>

          <Tabs
            value={activeCategory}
            onValueChange={(val) => {
              if (
                val === 'all' ||
                val === 'live' ||
                val === 'page' ||
                val === 'data' ||
                val === 'efficiency'
              ) {
                setActiveCategory(val)
              }
            }}
          >
            <TabsList className="max-w-full overflow-x-auto no-scrollbar">
              {FEATURE_CATEGORY_TABS.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="mt-10 space-y-10">
          {visibleGroups.map((group) => (
            <div key={group.key}>
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-border/80 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <span className={`size-2 rounded-full shrink-0 ${GROUP_DOT_MAP[group.accent]}`} />
                  <h3 className="text-sm font-bold text-foreground sm:text-base">{group.title}</h3>
                  <span className="rounded-full bg-muted/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                    {group.items.length} 项
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{group.subtitle}</p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <Button
                      key={item.id}
                      variant="ghost"
                      className="group relative flex h-full w-full flex-col items-stretch justify-start overflow-hidden rounded-xl border border-border/90 bg-card/92 p-4 sm:p-5 text-left whitespace-normal backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/50 hover:bg-card hover:shadow-[var(--shadow-2)]"
                      onPointerMove={handleCardPointerMove}
                      onClick={() => void navigate({ to: item.to })}
                    >
                      {!isReduced ? (
                        <span
                          className="home-bento-spotlight pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      ) : null}

                      <div className="relative z-10 flex items-start justify-between gap-3 w-full">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex-center size-9 shrink-0 rounded-lg ring-1 transition-transform duration-200 group-hover:scale-105 ${ACCENT_ICON_MAP[item.accent]}`}
                          >
                            <Icon className="size-4" />
                          </span>

                          <div className="flex min-w-0 items-center gap-2">
                            <h4 className="truncate text-sm font-bold text-foreground">
                              {item.name}
                            </h4>
                            {item.tag ? (
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${ACCENT_TAG_MAP[item.accent]}`}
                              >
                                {item.tag}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground/60 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                      </div>

                      <p className="relative z-10 mt-3 text-xs font-normal leading-relaxed text-muted-foreground sm:text-[13px]">
                        {item.desc}
                      </p>
                    </Button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
