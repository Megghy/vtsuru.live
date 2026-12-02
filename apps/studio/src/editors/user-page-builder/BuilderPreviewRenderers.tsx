import { USER_FEATURE_DEFINITIONS, type BlockNode } from '@vtsuru/scene-core/user-page'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Input,
  Progress,
  QrCodeCanvas,
  Separator,
  StatMetric,
  Textarea,
} from '@vtsuru/ui'
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Compass,
  Disc3,
  ExternalLink,
  Gift,
  Heart,
  Image as ImageIcon,
  Info,
  Link2,
  ListTree,
  MessageSquarePlus,
  Music,
  Music2,
  PlayCircle,
  Quote as QuoteIcon,
  Radio,
  Share2,
  Sparkles,
  Trophy,
  Tv,
  User,
  Users,
  Video,
  Volume2,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { BLOCK_CATALOG_MAP, SOCIAL_PLATFORM_LABEL_MAP } from './blockCatalog'
import { getLayoutChildrenReadonly } from './blockTree'
import { resolveBuilderFileUrl, resolveFileModelUrl } from './fileResources'
import { TsxSandboxPreview } from './TsxSandboxPreview'

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

function asNum(v: unknown, fallback: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback
}

function asArr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : []
}

function keyedPreview<T>(
  items: T[],
  getBase: (item: T) => string,
  fallbackPrefix: string,
): Array<{ item: T; key: string; pos: number }> {
  const seen = new Map<string, number>()
  return items.map((item, pos) => {
    const raw = getBase(item).trim() || `${fallbackPrefix}-${pos}`
    const n = (seen.get(raw) ?? 0) + 1
    seen.set(raw, n)
    return { item, key: n === 1 ? raw : `${raw}-${n}`, pos }
  })
}

function resolveImg(raw: unknown): string {
  if (typeof raw === 'string') return resolveBuilderFileUrl(raw)
  if (raw && typeof raw === 'object' && 'path' in raw) {
    return resolveFileModelUrl(raw as { path?: string })
  }
  return ''
}

function PreviewCard({
  framed = true,
  backgrounded = true,
  borderTitle,
  header,
  headerExtra,
  children,
}: {
  framed?: boolean
  backgrounded?: boolean
  borderTitle?: string
  header?: ReactNode
  headerExtra?: ReactNode
  children: ReactNode
}) {
  const showBorderTitle = framed && Boolean(borderTitle?.trim())
  return (
    <div
      data-site-surface={framed && backgrounded ? 'card' : undefined}
      className={[
        'relative flex min-w-0 flex-col rounded-[var(--radius)] border border-border',
        backgrounded
          ? 'bg-card text-card-foreground shadow-[var(--ui-shadow,none)]'
          : 'bg-transparent text-foreground shadow-none',
        framed ? '' : 'border-0 shadow-none',
        showBorderTitle ? 'overflow-visible' : 'overflow-hidden',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {showBorderTitle ? (
        <div className="pointer-events-none absolute top-0 left-4 z-10 -translate-y-1/2">
          <span className="rounded bg-card px-2 text-xs font-semibold text-foreground">
            {borderTitle}
          </span>
        </div>
      ) : null}
      {header || headerExtra ? (
        <div className="flex-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0 flex-1">{header}</div>
          {headerExtra ? <div className="shrink-0">{headerExtra}</div> : null}
        </div>
      ) : null}
      <div className="p-4 min-w-0">{children}</div>
    </div>
  )
}

export function BlockPreviewContent({
  block,
  allBlocks,
  themeVars,
  isDark,
  selectedBlockId,
  onSelectBlock,
}: {
  block: BlockNode
  allBlocks: BlockNode[]
  themeVars: Record<string, string>
  isDark: boolean
  selectedBlockId: string | null
  onSelectBlock: (id: string) => void
}) {
  const p = block.props
  const framed = asBool(p.framed, true)
  const backgrounded = asBool(p.backgrounded, true)

  switch (block.type) {
    case 'layout': {
      const children = getLayoutChildrenReadonly(block) ?? []
      const direction = asStr(p.direction || p.layout, 'grid')
      const columns = Math.min(4, Math.max(1, asNum(p.columns, 2)))
      const gap = Math.min(48, Math.max(4, asNum(p.gap, 16)))
      const colClass =
        direction === 'row'
          ? `flex flex-col sm:flex-row ${asBool(p.wrap, true) ? 'flex-wrap' : ''}`
          : direction === 'column'
            ? 'flex flex-col'
            : columns === 1
              ? 'grid grid-cols-1'
              : columns === 2
                ? 'grid grid-cols-1 md:grid-cols-2'
                : columns === 3
                  ? 'grid grid-cols-1 md:grid-cols-3'
                  : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'

      const gridBody =
        children.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
            空布局容器（{direction} · {columns} 列），可从左侧拖拽区块放入
          </div>
        ) : (
          <div
            className={`min-w-0 ${colClass}`}
            style={{ gap: `${gap}px` }}
          >
            {children.map((child) => {
              const childSelected = selectedBlockId === child.id
              const spanStyle =
                direction === 'grid' && (child.colSpan || child.rowSpan)
                  ? {
                      gridColumn: child.colSpan
                        ? `span ${Math.min(columns, child.colSpan)}`
                        : undefined,
                      gridRow: child.rowSpan ? `span ${child.rowSpan}` : undefined,
                    }
                  : undefined
              return (
                <div
                  key={child.id}
                  style={spanStyle}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectBlock(child.id)
                  }}
                  className={`relative min-w-0 rounded-[var(--radius)] cursor-pointer transition-all ${
                    child.hidden ? 'opacity-40' : ''
                  } ${
                    childSelected
                      ? 'ring-2 ring-[var(--brand)] ring-offset-1 ring-offset-transparent'
                      : 'hover:ring-1 hover:ring-[var(--brand)]/60'
                  }`}
                >
                  {childSelected ? (
                    <span className="pointer-events-none absolute -top-2 right-2 z-10 rounded-full bg-[var(--brand)] px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
                      {child.name?.trim() || BLOCK_CATALOG_MAP[child.type]?.label || child.type}
                    </span>
                  ) : null}
                  <BlockPreviewContent
                    block={child}
                    allBlocks={allBlocks}
                    themeVars={themeVars}
                    isDark={isDark}
                    selectedBlockId={selectedBlockId}
                    onSelectBlock={onSelectBlock}
                  />
                </div>
              )
            })}
          </div>
        )

      if (!asBool(p.framed, false) && !asBool(p.backgrounded, false) && !asStr(p.borderTitle)) {
        return gridBody
      }
      return (
        <PreviewCard
          framed={asBool(p.framed, false)}
          backgrounded={asBool(p.backgrounded, false)}
          borderTitle={asStr(p.borderTitle)}
        >
          {gridBody}
        </PreviewCard>
      )
    }

    case 'profile': {
      const displayName = asStr(p.displayName) || asStr(p.name, 'VTsuru 主播')
      const avatarUrl = resolveImg(p.avatarFile ?? p.avatarUrl)
      const bannerUrl = resolveImg(p.bannerFile ?? p.bannerUrl)
      const centered = asStr(p.align, 'left') === 'center'
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
        >
          {bannerUrl ? (
            <div className="-mx-4 -mt-4 mb-4 aspect-[3.6/1] overflow-hidden border-b border-border bg-muted">
              <img
                src={bannerUrl}
                alt={displayName}
                className="size-full object-cover"
              />
            </div>
          ) : null}
          <div
            className={`flex min-w-0 gap-4 ${
              centered
                ? 'flex-col items-center text-center'
                : 'flex-col items-start sm:flex-row sm:items-center'
            }`}
          >
            <Avatar className="size-16 shrink-0 border-2 border-primary/30">
              {avatarUrl ? (
                <AvatarImage
                  src={avatarUrl}
                  alt={displayName}
                />
              ) : null}
              <AvatarFallback className="text-base font-bold">
                {displayName.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1">
              <div
                className={`flex flex-wrap items-center gap-2 ${centered ? 'justify-center' : ''}`}
              >
                <h2 className="text-lg font-bold text-foreground m-0">{displayName}</h2>
                {p.showLiveBadge !== false ? (
                  <Badge className="bg-primary text-primary-foreground gap-1">
                    <Radio className="size-3" />
                    直播档案
                  </Badge>
                ) : null}
              </div>
              {asStr(p.subtitle) ? (
                <p className="text-xs font-medium text-primary m-0">{asStr(p.subtitle)}</p>
              ) : null}
              {asStr(p.bio) ? (
                <p className="text-xs text-muted-foreground leading-relaxed m-0">{asStr(p.bio)}</p>
              ) : null}
            </div>
          </div>
        </PreviewCard>
      )
    }

    case 'heading': {
      const align = asStr(p.align, 'left')
      const level = asNum(p.level, 2)
      return (
        <div
          className={`space-y-1 py-1 ${
            align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left'
          }`}
        >
          <h3
            className={`m-0 text-foreground ${
              level <= 1
                ? 'text-xl font-bold'
                : level === 2
                  ? 'text-base font-bold'
                  : 'text-sm font-semibold'
            }`}
          >
            {asStr(p.text, '分组标题')}
          </h3>
          {asStr(p.subtitle || p.subtext) ? (
            <p className="text-xs text-muted-foreground m-0">{asStr(p.subtitle || p.subtext)}</p>
          ) : null}
        </div>
      )
    }

    case 'text': {
      const align = asStr(p.align, 'left')
      return (
        <PreviewCard
          framed={asBool(p.framed, false)}
          backgrounded={asBool(p.backgrounded, false)}
        >
          <p
            className={`m-0 whitespace-pre-wrap text-xs leading-relaxed text-foreground ${
              align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left'
            }`}
          >
            {asStr(p.content) || asStr(p.text, '纯文本段落内容')}
          </p>
        </PreviewCard>
      )
    }

    case 'richText':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
        >
          <div
            className="text-xs leading-relaxed text-foreground prose prose-sm max-w-none [&_a]:text-primary [&_a]:underline"
            dangerouslySetInnerHTML={{ __html: asStr(p.html || p.content, '<p>富文本区块</p>') }}
          />
        </PreviewCard>
      )

    case 'customHtml':
      return (
        <TsxSandboxPreview
          config={p}
          themeVars={themeVars}
          isDark={isDark}
          mode="block"
        />
      )

    case 'alert': {
      const variant = asStr(p.variant || p.tone || p.type, 'info')
      const icon =
        variant === 'error' ? (
          <AlertCircle className="size-4 text-destructive shrink-0" />
        ) : variant === 'warning' ? (
          <AlertTriangle className="size-4 text-amber-500 shrink-0" />
        ) : variant === 'success' ? (
          <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
        ) : (
          <Info className="size-4 text-primary shrink-0" />
        )
      return (
        <div className="rounded-[var(--radius)] border border-primary/40 bg-primary/10 p-3.5 flex items-start gap-2.5">
          {p.showIcon !== false ? icon : null}
          <div className="min-w-0 space-y-0.5">
            {asStr(p.title) ? (
              <div className="text-xs font-semibold text-foreground">{asStr(p.title)}</div>
            ) : null}
            <div className="text-xs text-muted-foreground">{asStr(p.content) || asStr(p.text)}</div>
          </div>
        </div>
      )
    }

    case 'cardList': {
      const items = asArr<Record<string, unknown>>(p.items)
      const cols = Math.min(4, Math.max(1, asNum(p.columns, 2)))
      const colCls =
        asStr(p.layout, 'grid') === 'list'
          ? 'grid-cols-1'
          : cols === 1
            ? 'grid-cols-1'
            : cols === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-3'
      return (
        <PreviewCard
          framed={asBool(p.framed, false)}
          backgrounded={asBool(p.backgrounded, false)}
          header={
            asStr(p.title) ? (
              <div className="text-xs font-semibold">{asStr(p.title)}</div>
            ) : undefined
          }
        >
          <div className={`grid gap-2.5 ${colCls}`}>
            {items.map((item, idx) => {
              const cover = resolveImg(item.coverFile ?? item.imageFile ?? item.coverUrl)
              return (
                <div
                  key={asStr(item.id, `crd-${idx}`)}
                  className="rounded-[var(--radius)] border border-border bg-muted/40 overflow-hidden flex flex-col"
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={asStr(item.title)}
                      className="aspect-video w-full object-cover"
                    />
                  ) : null}
                  <div className="p-3 space-y-1">
                    <div className="flex-between gap-2">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {asStr(item.title, `卡片 ${idx + 1}`)}
                      </span>
                      {asStr(item.badge) ? (
                        <Badge variant="secondary">{asStr(item.badge)}</Badge>
                      ) : null}
                    </div>
                    {asStr(item.subtitle) ? (
                      <div className="text-[11px] text-muted-foreground">
                        {asStr(item.subtitle)}
                      </div>
                    ) : null}
                    {asStr(item.description || item.body) ? (
                      <p className="text-xs text-muted-foreground m-0 line-clamp-2">
                        {asStr(item.description || item.body)}
                      </p>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </PreviewCard>
      )
    }

    case 'tags': {
      const items = asArr<unknown>(p.items)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            asStr(p.title) ? (
              <div className="text-xs font-semibold">{asStr(p.title)}</div>
            ) : undefined
          }
        >
          <div className="flex flex-wrap gap-1.5">
            {keyedPreview(
              items,
              (tag) =>
                typeof tag === 'string' ? tag : asStr((tag as Record<string, unknown>)?.text),
              'tag',
            ).map(({ item: tag, key }) => {
              const txt =
                typeof tag === 'string' ? tag : asStr((tag as Record<string, unknown>)?.text)
              if (!txt) return null
              return (
                <Badge
                  key={key}
                  variant="secondary"
                >
                  {txt}
                </Badge>
              )
            })}
          </div>
        </PreviewCard>
      )
    }

    case 'milestone': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={<div className="text-xs font-semibold">{asStr(p.title, '频道里程碑')}</div>}
        >
          <ol className="relative m-0 space-y-3 border-l border-border pl-4">
            {keyedPreview(items, (item) => `${asStr(item.date)}-${asStr(item.title)}`, 'ms').map(
              ({ item, key, pos: idx }) => (
                <li
                  key={key}
                  className="relative list-none"
                >
                  <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-primary bg-card" />
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {asStr(item.title, `节点 ${idx + 1}`)}
                    </span>
                    {asStr(item.date) ? (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {asStr(item.date)}
                      </span>
                    ) : null}
                  </div>
                  {asStr(item.description) ? (
                    <p className="m-0 mt-0.5 text-xs text-muted-foreground">
                      {asStr(item.description)}
                    </p>
                  ) : null}
                </li>
              ),
            )}
          </ol>
        </PreviewCard>
      )
    }

    case 'faq': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={<div className="text-xs font-semibold">{asStr(p.title, '常见问题')}</div>}
        >
          <Accordion className="w-full">
            {keyedPreview(items, (item) => asStr(item.q || item.question), 'faq').map(
              ({ item, key, pos: idx }) => (
                <AccordionItem
                  key={key}
                  value={key}
                >
                  <AccordionTrigger className="text-xs font-medium">
                    {asStr(item.q || item.question, `问题 ${idx + 1}`)}
                  </AccordionTrigger>
                  <AccordionContent className="text-xs text-muted-foreground">
                    {asStr(item.a || item.answer)}
                  </AccordionContent>
                </AccordionItem>
              ),
            )}
          </Accordion>
        </PreviewCard>
      )
    }

    case 'quote':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
        >
          <blockquote className="m-0 flex gap-2.5 border-l-2 border-primary pl-3">
            <QuoteIcon className="size-4 shrink-0 text-primary/70 mt-0.5" />
            <div className="space-y-1">
              <p className="m-0 text-xs italic text-foreground">{asStr(p.text || p.content)}</p>
              {asStr(p.author) ? (
                <footer className="text-[11px] text-muted-foreground">— {asStr(p.author)}</footer>
              ) : null}
            </div>
          </blockquote>
        </PreviewCard>
      )

    case 'marquee': {
      const items = asArr<unknown>(p.items).map((it) =>
        typeof it === 'string' ? it : asStr((it as Record<string, unknown>)?.text),
      )
      const list = items.length > 0 ? items : [asStr(p.text, '欢迎来到个人主页')]
      return (
        <div className="flex items-center gap-2 overflow-x-auto rounded-[var(--radius)] border border-border bg-card px-3 py-2 text-xs text-foreground">
          <Sparkles className="size-3.5 shrink-0 text-primary" />
          <div className="flex items-center gap-4 shrink-0">
            {keyedPreview(list, (txt) => txt, 'marq').map(({ item: txt, key }) => (
              <span
                key={key}
                className="whitespace-nowrap"
              >
                {txt}
              </span>
            ))}
          </div>
        </div>
      )
    }

    case 'countdown':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <CalendarClock className="size-3.5 text-primary" />
              <span>{asStr(p.title, '倒计时')}</span>
            </div>
          }
        >
          <div className="grid grid-cols-4 gap-2">
            {[
              { k: '天', v: '12' },
              { k: '时', v: '08' },
              { k: '分', v: '45' },
              { k: '秒', v: '30' },
            ].map((cell) => (
              <div
                key={cell.k}
                className="rounded-md border border-border bg-muted/50 py-2 text-center"
              >
                <div className="text-base font-bold text-foreground tabular-nums">{cell.v}</div>
                <div className="text-[10px] text-muted-foreground">{cell.k}</div>
              </div>
            ))}
          </div>
        </PreviewCard>
      )

    case 'ocProfile': {
      const imgUrl = resolveImg(p.imageFile ?? p.image)
      const specs = asArr<Record<string, unknown>>(
        Array.isArray(p.attributes) ? p.attributes : p.specs,
      )
      const palette = asArr<Record<string, unknown>>(p.palette)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="w-full sm:w-36 shrink-0 overflow-hidden rounded-lg border border-border bg-muted flex-center min-h-36">
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={asStr(p.name)}
                  className="size-full max-h-48 object-cover"
                />
              ) : (
                <User className="size-8 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="text-sm font-bold text-foreground">
                  {asStr(p.name || p.characterName, '角色档案')}
                </div>
                {asStr(p.subtitle) ? (
                  <div className="text-[11px] text-muted-foreground">{asStr(p.subtitle)}</div>
                ) : null}
              </div>
              {asStr(p.description || p.bio) ? (
                <p className="text-xs text-foreground/90 m-0">{asStr(p.description || p.bio)}</p>
              ) : null}
              {palette.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {keyedPreview(palette, (c) => `${asStr(c.name)}-${asStr(c.hex)}`, 'pal').map(
                    ({ item: c, key }) => (
                      <Badge
                        key={key}
                        variant="outline"
                        className="gap-1.5 text-[10px]"
                      >
                        <span
                          className="size-2.5 rounded-full border border-border"
                          style={{ backgroundColor: asStr(c.hex, '#38bdf8') }}
                        />
                        <span>{asStr(c.name, asStr(c.hex))}</span>
                      </Badge>
                    ),
                  )}
                </div>
              ) : null}
              {specs.length > 0 ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {keyedPreview(specs, (sp) => `${asStr(sp.label)}-${asStr(sp.value)}`, 'sp').map(
                    ({ item: sp, key }) => (
                      <div
                        key={key}
                        className="rounded border border-border bg-muted/40 px-2 py-1"
                      >
                        <div className="text-[10px] text-muted-foreground">{asStr(sp.label)}</div>
                        <div className="text-xs font-medium text-foreground truncate">
                          {asStr(sp.value)}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </PreviewCard>
      )
    }

    case 'image': {
      const src = resolveImg(p.imageFile ?? p.url)
      return (
        <PreviewCard
          framed={asBool(p.framed, false)}
          backgrounded={asBool(p.backgrounded, false)}
        >
          {src ? (
            <img
              src={src}
              alt={asStr(p.caption || p.alt)}
              className="w-full max-h-72 rounded-[var(--radius)] object-cover"
            />
          ) : (
            <div className="h-32 rounded-[var(--radius)] bg-muted/40 flex-center flex-col gap-1 text-muted-foreground">
              <ImageIcon className="size-6 opacity-70" />
              <span className="text-xs">图片区块（在右侧上传或填写图片 URL）</span>
            </div>
          )}
          {asStr(p.caption) ? (
            <div className="pt-2 text-center text-[11px] text-muted-foreground">
              {asStr(p.caption)}
            </div>
          ) : null}
        </PreviewCard>
      )
    }

    case 'imageGallery': {
      const images = asArr<Record<string, unknown>>(Array.isArray(p.images) ? p.images : p.items)
      const cols = Math.min(4, Math.max(1, asNum(p.columns, 3)))
      const colCls = cols === 1 ? 'grid-cols-1' : cols === 2 ? 'grid-cols-2' : 'grid-cols-3'
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            asStr(p.title) ? (
              <div className="text-xs font-semibold">{asStr(p.title)}</div>
            ) : undefined
          }
        >
          {images.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              画廊暂无图片（在右侧添加图片）
            </div>
          ) : (
            <div className={`grid gap-2 ${colCls}`}>
              {keyedPreview(
                images,
                (item) => resolveImg(item.imageFile ?? item.url) || asStr(item.caption),
                'gal',
              ).map(({ item, key }) => {
                const src = resolveImg(item.imageFile ?? item.url)
                return (
                  <div
                    key={key}
                    className="aspect-square rounded-[var(--radius)] border border-border bg-muted overflow-hidden flex-center"
                  >
                    {src ? (
                      <img
                        src={src}
                        alt={asStr(item.caption)}
                        className="size-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="size-5 text-muted-foreground" />
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </PreviewCard>
      )
    }

    case 'qrcode':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
        >
          <div className="flex-col-center gap-2 text-center">
            {asStr(p.title) ? (
              <div className="text-xs font-semibold text-foreground">{asStr(p.title)}</div>
            ) : null}
            <QrCodeCanvas
              value={asStr(p.value || p.content, 'https://vtsuru.live')}
              size={Math.min(180, Math.max(96, asNum(p.size, 140)))}
              alt={asStr(p.title, '二维码')}
            />
            {asStr(p.description) ? (
              <p className="text-[11px] text-muted-foreground m-0">{asStr(p.description)}</p>
            ) : null}
          </div>
        </PreviewCard>
      )

    case 'embed':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={<div className="text-xs font-semibold">{asStr(p.title, '外部网页嵌入')}</div>}
        >
          <div className="rounded-md border border-dashed border-border bg-muted/40 p-4 text-center text-xs text-muted-foreground">
            {asStr(p.url) ? `安全嵌入源：${asStr(p.url)}` : '未设置嵌入 URL'}
          </div>
        </PreviewCard>
      )

    case 'musicPlayer':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
        >
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-md border border-border bg-muted flex-center shrink-0">
              <Music2 className="size-5 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-foreground truncate">
                {asStr(p.title, '精选翻唱试听')}
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {asStr(p.artist, 'VTsuru 主播')}
              </div>
            </div>
            <Badge variant="secondary">试听</Badge>
          </div>
        </PreviewCard>
      )

    case 'voiceBoard': {
      const items = asArr<Record<string, unknown>>(Array.isArray(p.items) ? p.items : p.voices)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Volume2 className="size-3.5 text-primary" />
              <span>{asStr(p.title, '语音按钮板')}</span>
            </div>
          }
        >
          <div className="flex flex-wrap gap-2">
            {keyedPreview(items, (item) => asStr(item.label), 'vb').map(
              ({ item, key, pos: idx }) => (
                <Button
                  key={key}
                  variant="outline"
                  size="xs"
                >
                  <Volume2 className="size-3" />
                  <span>{asStr(item.label, `语音 ${idx + 1}`)}</span>
                </Button>
              ),
            )}
          </div>
        </PreviewCard>
      )
    }

    case 'biliInfo':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Tv className="size-3.5 text-primary" />
              <span>{asStr(p.title, 'B 站频道概览')}</span>
            </div>
          }
        >
          <div className="grid grid-cols-3 gap-2">
            <StatMetric
              label="粉丝数"
              value="12.8万"
            />
            <StatMetric
              label="投稿数"
              value="146"
            />
            <StatMetric
              label="获赞数"
              value="86.2万"
            />
          </div>
        </PreviewCard>
      )

    case 'biliVideos':
    case 'videoList':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <PlayCircle className="size-3.5 text-primary" />
              <span>
                {asStr(p.title, block.type === 'biliVideos' ? 'B 站最新投稿' : '精选视频清单')}
              </span>
            </div>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {['【歌回切片】夜に駆ける翻唱', '【杂谈回】周年纪念回顾'].map((title) => (
              <div
                key={title}
                className="rounded-md border border-border bg-muted/40 p-2.5 space-y-1"
              >
                <div className="text-xs font-medium text-foreground truncate">{title}</div>
                <div className="text-[10px] text-muted-foreground">Bilibili 投稿预览</div>
              </div>
            ))}
          </div>
        </PreviewCard>
      )

    case 'biliDynamics':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={<div className="text-xs font-semibold">{asStr(p.title, 'B 站最新动态')}</div>}
        >
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-foreground">
            今晚 20:00 准时开播，欢迎来点歌聊天！
          </div>
        </PreviewCard>
      )

    case 'liveStatus':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Radio className="size-3.5 text-primary" />
              <span>{asStr(p.title, '实时开播状态')}</span>
            </div>
          }
          headerExtra={<Badge variant="default">直播中</Badge>}
        >
          <div className="text-xs text-muted-foreground">直播标题与房间号实时同步</div>
        </PreviewCard>
      )

    case 'streamSchedule':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Calendar className="size-3.5 text-primary" />
              <span>{asStr(p.title, '本周直播日程')}</span>
            </div>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { day: '周三 20:00', name: '独立游戏实况' },
              { day: '周五 20:00', name: '周五歌回专场' },
              { day: '周日 21:00', name: '棉花糖杂谈回' },
            ].map((item) => (
              <div
                key={item.day}
                className="rounded-md border border-border/70 bg-muted/50 p-2 space-y-0.5"
              >
                <div className="text-[11px] font-mono text-primary">{item.day}</div>
                <div className="text-xs font-medium text-foreground">{item.name}</div>
              </div>
            ))}
          </div>
        </PreviewCard>
      )

    case 'songList':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Music className="size-3.5 text-primary" />
              <span>{asStr(p.title, '精选歌单')}</span>
            </div>
          }
          headerExtra={<Badge variant="secondary">支持点歌</Badge>}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {['夜に駆ける - YOASOBI', '群青 - YOASOBI', '稻香 - 周杰伦', 'Lemon - 米津玄师'].map(
              (song) => (
                <div
                  key={song}
                  className="rounded-md border border-border/70 bg-muted/50 px-2.5 py-1.5 text-xs text-foreground truncate"
                >
                  {song}
                </div>
              ),
            )}
          </div>
        </PreviewCard>
      )

    case 'nowPlaying':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Disc3 className="size-3.5 text-primary" />
              <span>{asStr(p.title, '当前点歌队列')}</span>
            </div>
          }
          headerExtra={<Badge variant="secondary">3 首待唱</Badge>}
        >
          <div className="rounded-md border border-primary/40 bg-primary/10 p-2.5 text-xs">
            <span className="text-primary font-medium">正在演唱：</span>
            <span className="font-semibold text-foreground">夜に駆ける</span>
          </div>
        </PreviewCard>
      )

    case 'checkInRanking':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Trophy className="size-3.5 text-primary" />
              <span>{asStr(p.title, '签到排行')}</span>
            </div>
          }
        >
          <div className="space-y-1.5">
            {['#1 星光观众 · 连签 42 天', '#2 阿茶 · 连签 28 天'].map((row) => (
              <div
                key={row}
                className="rounded border border-border/70 bg-muted/40 px-2.5 py-1 text-xs text-foreground"
              >
                {row}
              </div>
            ))}
          </div>
        </PreviewCard>
      )

    case 'featuredGoods':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Gift className="size-3.5 text-primary" />
              <span>{asStr(p.title, '推荐积分商品')}</span>
            </div>
          }
        >
          <div className="grid grid-cols-2 gap-2">
            {[
              { name: '限定语音包', price: '300 积分' },
              { name: '亲签明信片', price: '1200 积分' },
            ].map((g) => (
              <div
                key={g.name}
                className="rounded border border-border bg-muted/40 p-2.5 flex-between gap-2 text-xs"
              >
                <span className="font-medium text-foreground truncate">{g.name}</span>
                <Badge variant="secondary">{g.price}</Badge>
              </div>
            ))}
          </div>
        </PreviewCard>
      )

    case 'videoCollect':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Video className="size-3.5 text-primary" />
              <span>{asStr(p.title, '进行中的视频征集')}</span>
            </div>
          }
        >
          <div className="rounded border border-border bg-muted/40 p-2.5 flex-between text-xs">
            <span>歌回二创切片征集</span>
            <Badge variant="secondary">已收 12/30</Badge>
          </div>
        </PreviewCard>
      )

    case 'danmakuVote':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <BarChart3 className="size-3.5 text-primary" />
              <span>{asStr(p.title, '弹幕实时投票')}</span>
            </div>
          }
        >
          <div className="space-y-2 text-xs">
            <div className="space-y-1">
              <div className="flex-between">
                <span>今晚加唱日语歌</span>
                <span className="tabular-nums text-muted-foreground">68%</span>
              </div>
              <Progress value={68} />
            </div>
          </div>
        </PreviewCard>
      )

    case 'queueStatus':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Users className="size-3.5 text-primary" />
              <span>{asStr(p.title, '实时排队状态')}</span>
            </div>
          }
        >
          <div className="text-xs text-muted-foreground">当前排队 3 人 · 点击查看候场列表</div>
        </PreviewCard>
      )

    case 'links': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            asStr(p.title) ? (
              <div className="text-xs font-semibold">{asStr(p.title)}</div>
            ) : undefined
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {keyedPreview(items, (item) => `${asStr(item.label)}-${asStr(item.url)}`, 'lnk').map(
              ({ item, key, pos: idx }) => (
                <div
                  key={key}
                  className="flex-between gap-2 rounded-[var(--radius)] border border-border bg-secondary/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Link2 className="size-3.5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-foreground truncate">
                        {asStr(item.label, `链接 ${idx + 1}`)}
                      </div>
                      {asStr(item.description) ? (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {asStr(item.description)}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                </div>
              ),
            )}
          </div>
        </PreviewCard>
      )
    }

    case 'socialLinks': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            asStr(p.title) ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Share2 className="size-3.5 text-primary" />
                <span>{asStr(p.title)}</span>
              </div>
            ) : undefined
          }
        >
          <div className="flex flex-wrap gap-2">
            {keyedPreview(
              items,
              (item) => `${asStr(item.platform)}-${asStr(item.url || item.label)}`,
              'soc',
            ).map(({ item, key }) => (
              <Badge
                key={key}
                variant="outline"
                className="gap-1.5 py-1 px-2.5"
              >
                <span>
                  {asStr(item.label) ||
                    SOCIAL_PLATFORM_LABEL_MAP[asStr(item.platform)] ||
                    asStr(item.platform, '平台')}
                </span>
              </Badge>
            ))}
          </div>
        </PreviewCard>
      )
    }

    case 'button':
      return (
        <div
          className={`flex py-1 ${
            asStr(p.align) === 'center'
              ? 'justify-center'
              : asStr(p.align) === 'right'
                ? 'justify-end'
                : 'justify-start'
          }`}
        >
          <Button
            variant={
              p.variant === 'outline' || p.variant === 'secondary' || p.variant === 'ghost'
                ? p.variant
                : 'default'
            }
            className={asBool(p.fullWidth, false) ? 'w-full' : undefined}
          >
            {asStr(p.label, '操作按钮')}
          </Button>
        </div>
      )

    case 'buttons': {
      const items = asArr<Record<string, unknown>>(Array.isArray(p.items) ? p.items : p.buttons)
      return (
        <div
          className={`flex flex-wrap ${
            asStr(p.direction) === 'vertical' ? 'flex-col' : 'flex-row'
          } ${
            asStr(p.align) === 'center'
              ? 'justify-center'
              : asStr(p.align) === 'right'
                ? 'justify-end'
                : 'justify-start'
          }`}
          style={{ gap: `${asNum(p.gap, 8)}px` }}
        >
          {keyedPreview(items, (item) => asStr(item.label), 'btn').map(
            ({ item, key, pos: idx }) => (
              <Button
                key={key}
                variant={idx === 0 ? 'default' : 'outline'}
                className={asBool(p.fullWidth, false) ? 'w-full' : undefined}
              >
                {asStr(item.label, `按钮 ${idx + 1}`)}
              </Button>
            ),
          )}
        </div>
      )
    }

    case 'featureNav':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Compass className="size-3.5 text-primary" />
              <span>{asStr(p.title, '频道功能导航')}</span>
            </div>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {USER_FEATURE_DEFINITIONS.filter((f) => f.showInDefaultNav).map((feat) => (
              <div
                key={feat.key}
                className="rounded-[var(--radius)] border border-border bg-secondary px-3 py-2 text-center text-xs font-medium text-secondary-foreground"
              >
                {feat.label}
              </div>
            ))}
          </div>
        </PreviewCard>
      )

    case 'sectionNav': {
      const headings = allBlocks
        .filter((b) => b.id !== block.id && (b.anchorId || b.type === 'heading'))
        .map((b) => asStr(b.props.text || b.props.title || b.anchorId || b.type))
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <ListTree className="size-3.5 text-primary" />
              <span>{asStr(p.title, '页面目录')}</span>
            </div>
          }
        >
          <div className="flex flex-wrap gap-1.5">
            {keyedPreview(
              headings.length > 0 ? headings : ['个人介绍', '频道日程'],
              (label) => label,
              'sec',
            ).map(({ item: label, key, pos: idx }) => (
              <Badge
                key={key}
                variant="outline"
              >
                {asBool(p.showNumbers, false) ? `${idx + 1}. ` : ''}
                {label}
              </Badge>
            ))}
          </div>
        </PreviewCard>
      )
    }

    case 'feedback':
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <MessageSquarePlus className="size-3.5 text-primary" />
              <span>{asStr(p.title, '快速留言 / 提问')}</span>
            </div>
          }
        >
          <div className="space-y-2 pointer-events-none">
            <Input placeholder="昵称（可选）" />
            <Textarea
              rows={2}
              placeholder={asStr(p.placeholder, '写下想说的话或建议...')}
            />
            <Button variant="default">{asStr(p.buttonText, '提交留言')}</Button>
          </div>
        </PreviewCard>
      )

    case 'supporter': {
      const items = asArr<Record<string, unknown>>(p.items)
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Heart className="size-3.5 text-primary" />
              <span>{asStr(p.title, '鸣谢与支持')}</span>
            </div>
          }
        >
          <div className="flex flex-wrap gap-1.5">
            {keyedPreview(items, (item) => asStr(item.name || item.label), 'sup').map(
              ({ item, key, pos: idx }) => (
                <Badge
                  key={key}
                  variant="secondary"
                >
                  {asStr(item.name || item.label, `支持者 ${idx + 1}`)}
                  {asStr(item.tier) ? ` · ${asStr(item.tier)}` : ''}
                </Badge>
              ),
            )}
          </div>
        </PreviewCard>
      )
    }

    case 'commission': {
      const items = asArr<Record<string, unknown>>(p.items)
      const status = asStr(p.status, 'open')
      return (
        <PreviewCard
          framed={framed}
          backgrounded={backgrounded}
          header={
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="size-3.5 text-primary" />
              <span>{asStr(p.title, '约稿 / 委托价目表')}</span>
            </div>
          }
          headerExtra={
            <Badge variant={status === 'closed' ? 'outline' : 'default'}>
              {status === 'closed' ? '暂不接稿' : status === 'waitlist' ? '排单中' : '开放接稿'}
            </Badge>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {keyedPreview(items, (item) => asStr(item.name), 'com').map(
              ({ item, key, pos: idx }) => (
                <div
                  key={key}
                  className="rounded-md border border-border bg-muted/40 p-2.5 space-y-1"
                >
                  <div className="flex-between text-xs font-semibold">
                    <span>{asStr(item.name, `档位 ${idx + 1}`)}</span>
                    <span className="text-primary">{asStr(item.price)}</span>
                  </div>
                  {asStr(item.description) ? (
                    <p className="text-[11px] text-muted-foreground m-0">
                      {asStr(item.description)}
                    </p>
                  ) : null}
                </div>
              ),
            )}
          </div>
        </PreviewCard>
      )
    }

    case 'divider':
      return (
        <div
          className="flex items-center gap-3"
          style={{
            marginTop: `${asNum(p.marginTop, 8)}px`,
            marginBottom: `${asNum(p.marginBottom, 8)}px`,
          }}
        >
          <Separator className="flex-1" />
          {asStr(p.label || p.text) ? (
            <>
              <span className="text-[11px] text-muted-foreground">{asStr(p.label || p.text)}</span>
              <Separator className="flex-1" />
            </>
          ) : null}
        </div>
      )

    case 'spacer':
      return (
        <div
          className="border border-dashed border-border/60 rounded-md flex-center text-[10px] text-muted-foreground"
          style={{ height: `${asNum(p.height, 32)}px` }}
        >
          留白 {asNum(p.height, 32)}px
        </div>
      )

    case 'footer':
      return (
        <div className="border-t border-border pt-4 text-center text-[11px] text-muted-foreground space-y-0.5">
          <div>{asStr(p.text, 'Powered by VTsuru')}</div>
          {asStr(p.subtext) ? <div className="opacity-80">{asStr(p.subtext)}</div> : null}
        </div>
      )
  }
}
