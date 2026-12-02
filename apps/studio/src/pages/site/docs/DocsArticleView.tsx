import './docs-prose.css'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  Badge,
  Button,
  ImageLightbox,
  ScrollArea,
  Separator,
  Spin,
  type LightboxImageItem,
} from '@vtsuru/ui'
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, ListTree } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'

import {
  DocActionBarBlock,
  DocCalloutBlock,
  DocFigureBlock,
  DocObsDemoBlock,
  DocStepsBlock,
} from './DocBlocks'
import { parseDocMarkdown } from './markdown'
import {
  getDocBySlug,
  getDocCategory,
  getPrevNextDocs,
  loadDocRaw,
  resolveDocManageRoute,
} from './registry'

export function DocsArticleView({ slug }: { slug: string }) {
  const navigate = useNavigate()
  const entry = getDocBySlug(slug)
  const category = entry ? getDocCategory(entry.category) : undefined
  const neighbors = getPrevNextDocs(slug)
  const manageTarget = resolveDocManageRoute(entry?.manageRoute)

  const contentRef = useRef<HTMLDivElement | null>(null)
  const [activeHeadingId, setActiveHeadingId] = useState('')
  const [lightboxImages, setLightboxImages] = useState<LightboxImageItem[]>([])
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const docQuery = useQuery({
    queryKey: ['site', 'docs-article', slug],
    queryFn: () => loadDocRaw(slug),
    enabled: Boolean(entry),
    staleTime: Infinity,
  })

  const parsed = useMemo(() => {
    if (!docQuery.data) return null
    return parseDocMarkdown(docQuery.data)
  }, [docQuery.data])

  const headings = useMemo(() => parsed?.headings ?? [], [parsed])
  const effectiveActiveHeadingId = headings.some((h) => h.id === activeHeadingId)
    ? activeHeadingId
    : (headings[0]?.id ?? '')

  useEffect(() => {
    if (entry?.title) {
      document.title = `${entry.title} · 文档 · VTsuru`
    }
  }, [entry?.title])

  useEffect(() => {
    const root = contentRef.current
    if (!root || headings.length === 0 || typeof IntersectionObserver === 'undefined') {
      return
    }

    const nodes = Array.from(root.querySelectorAll('h2[id], h3[id]')) as HTMLElement[]
    if (nodes.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((item) => item.isIntersecting)
        if (visible?.target.id) {
          setActiveHeadingId(visible.target.id)
        }
      },
      { rootMargin: '-88px 0px -68% 0px', threshold: 0.1 },
    )
    for (const node of nodes) {
      observer.observe(node)
    }

    if (window.location.hash) {
      const targetId = decodeURIComponent(window.location.hash.slice(1))
      const targetEl = targetId ? document.getElementById(targetId) : null
      if (targetEl) {
        targetEl.scrollIntoView({ block: 'start' })
      }
    }

    return () => observer.disconnect()
  }, [headings])

  const openPreviewImage = (src: string, alt?: string, caption?: string) => {
    setLightboxImages([{ src, alt, caption }])
    setLightboxIndex(0)
  }

  const handleProseClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null
    if (!target) return
    if (target.tagName === 'IMG' && target.dataset.noPreview !== 'true') {
      const img = target as HTMLImageElement
      if (img.src) {
        openPreviewImage(img.src, img.alt || undefined)
      }
    }
  }

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id)
    if (!el) return
    setActiveHeadingId(id)
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState(null, '', `#${encodeURIComponent(id)}`)
  }

  if (!entry) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-foreground">未找到该文档页面</h1>
        <p className="text-xs text-muted-foreground">对应文档路径不存在或已被移动。</p>
        <Button onClick={() => void navigate({ to: '/docs' })}>返回文档中心</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-[1120px] gap-8 px-4 py-6 sm:px-8 sm:py-8">
      <article className="flex-1 min-w-0 max-w-3xl">
        <nav
          aria-label="面包屑"
          className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
        >
          <Link
            to="/docs"
            className="hover:text-foreground transition-colors no-underline text-muted-foreground"
          >
            文档中心
          </Link>
          <ChevronRight className="size-3.5 opacity-60" />
          <span>{category?.title}</span>
          <ChevronRight className="size-3.5 opacity-60" />
          <span className="font-medium text-foreground">{entry.title}</span>
        </nav>

        <header className="mb-6 space-y-2.5 border-b border-border pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">{category?.title}</Badge>
              {entry.badge ? <Badge variant="secondary">{entry.badge}</Badge> : null}
            </div>

            {manageTarget ? (
              <Button
                variant="outline"
                onClick={() => {
                  if (manageTarget.external) {
                    window.open(manageTarget.to, '_blank', 'noopener,noreferrer')
                  } else {
                    void navigate({ to: manageTarget.to as never })
                  }
                }}
              >
                <span>{entry.manageLabel || '前往配置'}</span>
                <ArrowUpRight className="size-3.5" />
              </Button>
            ) : null}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {entry.title}
          </h1>
          {entry.description ? (
            <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
              {entry.description}
            </p>
          ) : null}
        </header>

        <div
          ref={contentRef}
          className="docs-prose"
          onClick={handleProseClick}
        >
          {docQuery.isPending ? (
            <div className="flex-center py-16">
              <Spin label="正在加载文档正文..." />
            </div>
          ) : docQuery.isError ? (
            <div className="py-12 text-center text-xs text-destructive">
              加载文档失败，请刷新重试。
            </div>
          ) : (
            parsed?.blocks.map((block) => {
              if (block.kind === 'markdown') {
                return (
                  <div
                    key={`${slug}-md-${block.html.slice(0, 48)}`}
                    dangerouslySetInnerHTML={{ __html: block.html }}
                  />
                )
              }
              if (block.kind === 'figure') {
                return (
                  <DocFigureBlock
                    key={`${slug}-fig-${block.src ?? block.title ?? block.caption ?? 'diagram'}`}
                    block={block}
                    onPreviewImage={openPreviewImage}
                  />
                )
              }
              if (block.kind === 'steps') {
                return (
                  <DocStepsBlock
                    key={`${slug}-steps-${block.steps.map((s) => s.title).join('|')}`}
                    block={block}
                  />
                )
              }
              if (block.kind === 'callout') {
                return (
                  <DocCalloutBlock
                    key={`${slug}-callout-${block.type}-${block.title ?? block.html.slice(0, 24)}`}
                    block={block}
                  />
                )
              }
              if (block.kind === 'action-bar') {
                return (
                  <DocActionBarBlock
                    key={`${slug}-action-${block.title}-${block.routeName ?? ''}`}
                    block={block}
                  />
                )
              }
              return (
                <DocObsDemoBlock
                  key={`${slug}-demo-${block.demoKind}`}
                  block={block}
                />
              )
            })
          )}
        </div>

        <Separator className="my-8" />

        <nav
          aria-label="文档翻页"
          className="grid gap-3 sm:grid-cols-2"
        >
          {neighbors.prev ? (
            <Link
              to="/docs/$"
              params={{ _splat: neighbors.prev.slug }}
              className="card-interactive flex flex-col gap-1 p-3.5 text-left no-underline"
            >
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <ArrowLeft className="size-3" />
                上一篇
              </span>
              <span className="text-xs font-semibold text-foreground">{neighbors.prev.title}</span>
            </Link>
          ) : (
            <div />
          )}

          {neighbors.next ? (
            <Link
              to="/docs/$"
              params={{ _splat: neighbors.next.slug }}
              className="card-interactive flex flex-col items-end gap-1 p-3.5 text-right no-underline"
            >
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                下一篇
                <ArrowRight className="size-3" />
              </span>
              <span className="text-xs font-semibold text-foreground">{neighbors.next.title}</span>
            </Link>
          ) : null}
        </nav>
      </article>

      {headings.length > 0 ? (
        <aside className="hidden xl:block w-[210px] shrink-0">
          <div className="sticky top-28">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <ListTree className="size-3.5" />
              <span>本页目录</span>
            </div>
            <ScrollArea className="max-h-[calc(100vh-9rem)]">
              <ul className="space-y-1 border-l border-border pl-3 text-xs">
                {headings.map((item) => (
                  <li
                    key={item.id}
                    className={item.level === 3 ? 'pl-2.5' : ''}
                  >
                    <a
                      href={`#${item.id}`}
                      className={`block truncate py-0.5 no-underline transition-colors duration-150 ${
                        effectiveActiveHeadingId === item.id
                          ? 'font-semibold text-brand'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      onClick={(e) => {
                        e.preventDefault()
                        scrollToHeading(item.id)
                      }}
                    >
                      {item.text}
                    </a>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </div>
        </aside>
      ) : null}

      <ImageLightbox
        images={lightboxImages}
        index={lightboxIndex}
        onOpenChange={setLightboxIndex}
      />
    </div>
  )
}
