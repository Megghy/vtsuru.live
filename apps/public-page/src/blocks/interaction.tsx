import { Badge, Button } from '@vtsuru/ui'
import { ArrowRight, Compass, ExternalLink, Heart, Link2, ListTree, Sparkles } from 'lucide-react'

import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'
export { ButtonsBlock, SingleButtonBlock } from './button-blocks'
import {
  arrProp,
  asRecord,
  type BlockRendererProps,
  boolProp,
  safeExternalHref,
  strProp,
} from './types'

function openHrefOrRoute(raw: string, navigateTo: (sub?: string) => void) {
  const trimmed = raw.trim()
  if (!trimmed) return
  const external = safeExternalHref(trimmed)
  if (external) {
    window.open(external, '_blank', 'noopener,noreferrer')
    return
  }
  navigateTo(trimmed.replace(/^\/+/, ''))
}

export function LinksBlock({ node }: BlockRendererProps) {
  const { navigateTo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title')
  const items =
    arrProp<Record<string, unknown>>(p, 'items').length > 0
      ? arrProp<Record<string, unknown>>(p, 'items')
      : arrProp<Record<string, unknown>>(p, 'links')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={title ? <div className="text-sm font-semibold">{title}</div> : undefined}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((item, idx) => {
          const label =
            strProp(item, 'label') ||
            strProp(item, 'title') ||
            strProp(item, 'platform') ||
            `链接 ${idx + 1}`
          const subtitle = strProp(item, 'subtitle') || strProp(item, 'description')
          const url = strProp(item, 'url') || strProp(item, 'href')
          return (
            <Button
              key={idx}
              variant="outline"
              onClick={() => openHrefOrRoute(url, navigateTo)}
              className="h-auto w-full min-w-0 justify-between gap-2 px-3 py-2.5 text-left whitespace-normal"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Link2 className="size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">{label}</div>
                  {subtitle && (
                    <div className="truncate text-[11px] font-normal text-muted-foreground">
                      {subtitle}
                    </div>
                  )}
                </div>
              </div>
              <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
            </Button>
          )
        })}
      </div>
    </BlockCard>
  )
}

export function FeatureNavBlock({ node }: BlockRendererProps) {
  const { navItems, navigateTo } = usePublicPage()
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '频道功能入口')
  const featureItems = navItems.filter((item) => item.key !== 'home')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Compass className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {featureItems.map((item) => (
          <Button
            key={item.key}
            variant="outline"
            onClick={() => navigateTo(item.key.startsWith('page:') ? item.key.slice(5) : item.key)}
            className="h-auto w-full min-w-0 justify-between gap-2 px-3 py-2.5 text-left"
          >
            <span className="truncate">{item.label}</span>
            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
          </Button>
        ))}
      </div>
    </BlockCard>
  )
}

export function SectionNavBlock({ node, allBlocks }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '页面目录')
  const anchors = allBlocks
    .filter((b) => b.id !== node.id && (b.anchorId || b.type === 'heading'))
    .map((b) => {
      const bp = asRecord(b.props)
      return {
        id: b.anchorId || b.id,
        label: strProp(bp, 'text') || strProp(bp, 'title') || b.anchorId || b.type,
      }
    })

  const scrollToAnchor = (id: string) => {
    const el = document.getElementById(id)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <ListTree className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        {anchors.map((a) => (
          <Button
            key={a.id}
            variant="outline"
            size="xs"
            onClick={() => scrollToAnchor(a.id)}
          >
            {a.label}
          </Button>
        ))}
      </div>
    </BlockCard>
  )
}

export function SupporterBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '鸣谢与支持')
  const description = strProp(p, 'description')
  const items =
    arrProp<unknown>(p, 'items').length > 0
      ? arrProp<unknown>(p, 'items')
      : arrProp<unknown>(p, 'supporters')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Heart className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
    >
      {description && <p className="m-0 mb-3 text-xs text-muted-foreground">{description}</p>}
      <div className="flex flex-wrap gap-1.5">
        {items.map((item, idx) => {
          const name = typeof item === 'string' ? item : strProp(asRecord(item), 'name')
          const tier = typeof item === 'object' && item ? strProp(asRecord(item), 'tier') : ''
          if (!name) return null
          return (
            <Badge
              key={idx}
              variant="secondary"
              className="gap-1"
            >
              <span>{name}</span>
              {tier && <span className="opacity-70">· {tier}</span>}
            </Badge>
          )
        })}
      </div>
    </BlockCard>
  )
}

export function CommissionBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const title = strProp(p, 'title', '约稿 / 委托价目表')
  const status = strProp(p, 'status', 'open')
  const contact = strProp(p, 'contact')
  const items =
    arrProp<Record<string, unknown>>(p, 'items').length > 0
      ? arrProp<Record<string, unknown>>(p, 'items')
      : arrProp<Record<string, unknown>>(p, 'tiers')

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      header={
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles className="size-4 text-primary" />
          <span>{title}</span>
        </div>
      }
      headerExtra={
        <Badge variant={status === 'closed' ? 'outline' : 'default'}>
          {status === 'closed' ? '暂不接稿' : status === 'waitlist' ? '排单中' : '开放接稿'}
        </Badge>
      }
      footer={
        contact ? (
          <div className="text-xs text-muted-foreground">联系方式：{contact}</div>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="flex flex-col gap-1 rounded-[var(--radius)] border border-border bg-muted/40 p-3"
          >
            <div className="flex-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {strProp(item, 'name') || `档位 ${idx + 1}`}
              </span>
              {strProp(item, 'price') && (
                <span className="text-xs font-bold text-primary tabular-nums">
                  {strProp(item, 'price')}
                </span>
              )}
            </div>
            {strProp(item, 'description') && (
              <p className="m-0 text-xs text-muted-foreground">{strProp(item, 'description')}</p>
            )}
          </div>
        ))}
      </div>
    </BlockCard>
  )
}
