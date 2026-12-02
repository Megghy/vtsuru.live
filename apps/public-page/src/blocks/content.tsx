import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Spin,
} from '@vtsuru/ui'
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Info,
  Quote as QuoteIcon,
  Sparkles,
  User,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'

import { SafeHtml } from '../components/SafeHtml'
import { BlockCard, ShowcaseItemCard } from './BlockCard'
import {
  arrProp,
  asRecord,
  type BlockRendererProps,
  boolProp,
  numProp,
  resolveBlockImage,
  strProp,
} from './types'

const LazyTsxSandboxFrame = lazy(() =>
  import('../sandbox/TsxSandboxFrame').then((m) => ({ default: m.TsxSandboxFrame })),
)

export function RichTextBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const html = strProp(p, 'html') || strProp(p, 'content')
  if (!html.trim()) return null

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
    >
      <SafeHtml
        html={html}
        className="prose prose-sm max-w-none break-words text-foreground [&_a]:text-primary [&_a]:underline [&_img]:max-w-full [&_img]:rounded-md"
      />
    </BlockCard>
  )
}

export function CustomHtmlBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  return (
    <Suspense
      fallback={
        <div className="flex-center py-8">
          <Spin label="加载自定义组件..." />
        </div>
      }
    >
      <LazyTsxSandboxFrame
        config={p}
        mode="block"
      />
    </Suspense>
  )
}

export function AlertBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title')
  const content = strProp(p, 'content') || strProp(p, 'description') || strProp(p, 'message')
  const variant = strProp(p, 'variant', 'info')

  const icon =
    variant === 'error' || variant === 'destructive' ? (
      <AlertCircle className="size-4" />
    ) : variant === 'warning' ? (
      <AlertTriangle className="size-4" />
    ) : variant === 'success' ? (
      <CheckCircle2 className="size-4" />
    ) : (
      <Info className="size-4" />
    )

  return (
    <Alert variant={variant === 'error' || variant === 'destructive' ? 'destructive' : 'default'}>
      {icon}
      {title && <AlertTitle>{title}</AlertTitle>}
      {content && <AlertDescription>{content}</AlertDescription>}
    </Alert>
  )
}

export function CardListBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title')
  const columns = Math.min(4, Math.max(1, numProp(p, 'columns', 3)))
  const items = arrProp<Record<string, unknown>>(p, 'items')
  const colClass =
    columns === 1
      ? 'grid-cols-1'
      : columns === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : columns === 3
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'

  return (
    <BlockCard
      framed={boolProp(p, 'framed', false)}
      backgrounded={boolProp(p, 'backgrounded', false)}
      header={title ? <div className="text-sm font-semibold">{title}</div> : undefined}
    >
      <div className={`grid min-w-0 gap-3 ${colClass}`}>
        {items.map((item, idx) => (
          <ShowcaseItemCard
            key={String(item.id ?? idx)}
            title={strProp(item, 'title') || `项目 ${idx + 1}`}
            subtitle={strProp(item, 'subtitle')}
            description={strProp(item, 'description') || strProp(item, 'content')}
            coverUrl={resolveBlockImage(item.coverFile ?? item.image ?? item.coverUrl)}
            badge={strProp(item, 'badge') || strProp(item, 'tag')}
            href={strProp(item, 'url') || strProp(item, 'href')}
          />
        ))}
      </div>
    </BlockCard>
  )
}

export function TagsBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title')
  const rawItems =
    arrProp<unknown>(p, 'items').length > 0
      ? arrProp<unknown>(p, 'items')
      : arrProp<unknown>(p, 'tags')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={title ? <div className="text-sm font-semibold">{title}</div> : undefined}
    >
      <div className="flex flex-wrap gap-1.5">
        {rawItems.map((item, idx) => {
          const text =
            typeof item === 'string'
              ? item
              : strProp(asRecord(item), 'label') || strProp(asRecord(item), 'text')
          if (!text) return null
          return (
            <Badge
              key={`${text}-${idx}`}
              variant="secondary"
            >
              {text}
            </Badge>
          )
        })}
      </div>
    </BlockCard>
  )
}

export function MilestoneBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '历程与里程碑')
  const items = arrProp<Record<string, unknown>>(p, 'items')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={<div className="text-sm font-semibold">{title}</div>}
    >
      <ol className="relative m-0 space-y-4 border-l border-border pl-4">
        {items.map((item, idx) => (
          <li
            key={idx}
            className="relative list-none"
          >
            <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-primary bg-card" />
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-xs font-semibold text-foreground">
                {strProp(item, 'title')}
              </span>
              {strProp(item, 'date') && (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {strProp(item, 'date')}
                </span>
              )}
            </div>
            {strProp(item, 'description') && (
              <p className="m-0 mt-1 text-xs text-muted-foreground">
                {strProp(item, 'description')}
              </p>
            )}
          </li>
        ))}
      </ol>
    </BlockCard>
  )
}

export function FaqBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '常见问题')
  const items = arrProp<Record<string, unknown>>(p, 'items')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={<div className="text-sm font-semibold">{title}</div>}
    >
      <Accordion className="w-full">
        {items.map((item, idx) => (
          <AccordionItem
            key={idx}
            value={`faq-${idx}`}
          >
            <AccordionTrigger className="text-xs font-medium">
              {strProp(item, 'question') || strProp(item, 'q') || `问题 ${idx + 1}`}
            </AccordionTrigger>
            <AccordionContent className="text-xs text-muted-foreground">
              {strProp(item, 'answer') || strProp(item, 'a')}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </BlockCard>
  )
}

export function QuoteBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const content = strProp(p, 'content') || strProp(p, 'text')
  const author = strProp(p, 'author') || strProp(p, 'source')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
    >
      <blockquote className="m-0 flex gap-3 border-l-2 border-primary pl-3">
        <QuoteIcon className="mt-0.5 size-4 shrink-0 text-primary/70" />
        <div className="min-w-0 space-y-1.5">
          <p className="m-0 text-sm italic text-foreground">{content}</p>
          {author && <footer className="text-xs text-muted-foreground">— {author}</footer>}
        </div>
      </blockquote>
    </BlockCard>
  )
}

export function MarqueeBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const rawItems = arrProp<unknown>(p, 'items')
  const fallbackText = strProp(p, 'text') || strProp(p, 'content')
  const texts =
    rawItems.length > 0
      ? rawItems
          .map((it) => (typeof it === 'string' ? it : strProp(asRecord(it), 'text')))
          .filter(Boolean)
      : fallbackText
        ? [fallbackText]
        : []

  if (texts.length === 0) return null

  return (
    <div
      data-site-surface="bar"
      className="flex min-w-0 items-center gap-2 overflow-x-auto rounded-[var(--radius)] border border-border bg-card px-3 py-2 text-xs text-foreground no-scrollbar"
    >
      <Sparkles className="size-3.5 shrink-0 text-primary" />
      <div className="flex shrink-0 items-center gap-4">
        {texts.map((text, idx) => (
          <span
            key={idx}
            className="whitespace-nowrap"
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}

export function CountdownBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '倒计时')
  const targetRaw = p.targetTime ?? p.targetDate ?? p.deadline
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [fallbackTargetMs] = useState(() => Date.now() + 86_400_000)

  const targetMs =
    typeof targetRaw === 'number'
      ? targetRaw < 1e12
        ? targetRaw * 1000
        : targetRaw
      : typeof targetRaw === 'string'
        ? Date.parse(targetRaw)
        : fallbackTargetMs

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const diff = Math.max(0, Math.floor((targetMs - nowMs) / 1000))
  const days = Math.floor(diff / 86400)
  const hours = Math.floor((diff % 86400) / 3600)
  const minutes = Math.floor((diff % 3600) / 60)
  const seconds = diff % 60

  const cells = [
    { label: '天', val: days },
    { label: '时', val: hours },
    { label: '分', val: minutes },
    { label: '秒', val: seconds },
  ]

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <CalendarClock className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
    >
      {diff === 0 ? (
        <div className="py-2 text-center text-sm font-semibold text-primary">
          {strProp(p, 'completedText', '目标时间已到达')}
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {cells.map((cell) => (
            <div
              key={cell.label}
              className="flex-col-center rounded-md border border-border bg-muted/50 py-2.5"
            >
              <span className="text-lg font-bold text-foreground tabular-nums">
                {String(cell.val).padStart(2, '0')}
              </span>
              <span className="text-[11px] text-muted-foreground">{cell.label}</span>
            </div>
          ))}
        </div>
      )}
    </BlockCard>
  )
}

export function OcProfileBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const name = strProp(p, 'name', '角色档案')
  const subtitle = strProp(p, 'subtitle') || strProp(p, 'title')
  const description = strProp(p, 'description') || strProp(p, 'bio')
  const imageUrl = resolveBlockImage(p.imageFile ?? p.image ?? p.avatarUrl)
  const traits =
    arrProp<Record<string, unknown>>(p, 'attributes').length > 0
      ? arrProp<Record<string, unknown>>(p, 'attributes')
      : arrProp<Record<string, unknown>>(p, 'traits')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="w-full shrink-0 overflow-hidden rounded-lg border border-border bg-muted sm:w-44">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={name}
              className="h-full max-h-64 w-full object-cover"
            />
          ) : (
            <div className="flex-center h-44 text-muted-foreground">
              <User className="size-8" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <h3 className="m-0 text-base font-bold text-foreground">{name}</h3>
            {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
          </div>
          {description && (
            <p className="m-0 text-xs leading-relaxed text-foreground/90">{description}</p>
          )}
          {traits.length > 0 && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {traits.map((trait, idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5"
                >
                  <div className="text-[10px] text-muted-foreground">
                    {strProp(trait, 'label') || strProp(trait, 'key')}
                  </div>
                  <div className="truncate text-xs font-medium text-foreground">
                    {strProp(trait, 'value')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </BlockCard>
  )
}
