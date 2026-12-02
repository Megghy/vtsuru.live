import { useNavigate } from '@tanstack/react-router'
import { Badge, Button } from '@vtsuru/ui'
import { BookOpen, ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { DOC_GROUPS } from './registry'
import type { DocCategoryId } from './types'

interface DocsSidebarNavProps {
  activeSlug: string
  onNavigate?: () => void
}

export function DocsSidebarNav({ activeSlug, onNavigate }: DocsSidebarNavProps) {
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState<Partial<Record<DocCategoryId, boolean>>>({})

  const toggleGroup = (id: DocCategoryId) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const goIndex = () => {
    onNavigate?.()
    void navigate({ to: '/docs' })
  }

  const goArticle = (slug: string) => {
    onNavigate?.()
    void navigate({ to: '/docs/$', params: { _splat: slug } })
  }

  return (
    <nav
      aria-label="文档目录"
      className="space-y-4 px-3 py-4"
    >
      <Button
        variant={!activeSlug ? 'secondary' : 'ghost'}
        className={`w-full justify-start gap-2 font-semibold ${
          !activeSlug ? 'bg-brand-soft text-brand hover:bg-brand-soft' : ''
        }`}
        onClick={goIndex}
      >
        <BookOpen className="size-3.5 shrink-0" />
        <span>文档中心总览</span>
      </Button>

      {DOC_GROUPS.map((group) => {
        const isCollapsed = Boolean(collapsed[group.id])
        return (
          <div
            key={group.id}
            className="space-y-1"
          >
            <Button
              variant="ghost"
              size="xs"
              className="w-full justify-between px-2 text-[11px] font-semibold tracking-wider text-muted-foreground hover:text-foreground"
              onClick={() => toggleGroup(group.id)}
            >
              <span>{group.title}</span>
              {isCollapsed ? (
                <ChevronRight className="size-3.5 opacity-70" />
              ) : (
                <ChevronDown className="size-3.5 opacity-70" />
              )}
            </Button>

            {!isCollapsed ? (
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = activeSlug === item.slug
                  return (
                    <Button
                      key={item.slug}
                      variant="ghost"
                      className={`w-full justify-between gap-2 px-2.5 text-left font-normal ${
                        isActive
                          ? 'bg-brand-soft text-brand font-semibold hover:bg-brand-soft hover:text-brand'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      onClick={() => goArticle(item.slug)}
                    >
                      <span className="truncate">{item.title}</span>
                      {item.badge ? (
                        <Badge
                          variant={isActive ? 'brand' : 'secondary'}
                          size="xs"
                        >
                          {item.badge}
                        </Badge>
                      ) : null}
                    </Button>
                  )
                })}
              </div>
            ) : null}
          </div>
        )
      })}
    </nav>
  )
}
