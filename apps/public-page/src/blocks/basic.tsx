import { Avatar, AvatarFallback, AvatarImage, Badge, Separator } from '@vtsuru/ui'
import { Radio } from 'lucide-react'

import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'
import {
  asRecord,
  type BlockRendererProps,
  boolProp,
  numProp,
  resolveBlockImage,
  strProp,
} from './types'

export function ProfileBlock({ node }: BlockRendererProps) {
  const { userInfo, biliInfo } = usePublicPage()
  const p = asRecord(node.props)
  const displayName =
    strProp(p, 'displayName') ||
    strProp(p, 'name') ||
    userInfo.streamerInfo?.name ||
    biliInfo?.name ||
    userInfo.name
  const subtitle = strProp(p, 'subtitle') || strProp(p, 'tagline') || `@${userInfo.name}`
  const bio =
    strProp(p, 'bio') || strProp(p, 'description') || biliInfo?.sign || userInfo.description || ''
  const avatarUrl =
    resolveBlockImage(p.avatarFile ?? p.avatar ?? p.avatarUrl) ||
    userInfo.streamerInfo?.faceUrl ||
    userInfo.faceUrl ||
    biliInfo?.face ||
    ''
  const bannerUrl = resolveBlockImage(p.bannerFile ?? p.banner ?? p.bannerUrl)
  const align = strProp(p, 'align', 'left')
  const showLiveBadge =
    boolProp(p, 'showLiveBadge', true) && userInfo.streamerInfo?.isStreaming === true

  const centered = align === 'center'

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
    >
      {bannerUrl && (
        <div className="-mx-4 -mt-4 mb-4 aspect-[3.6/1] overflow-hidden border-b border-border bg-muted">
          <img
            src={bannerUrl}
            alt={displayName}
            className="h-full w-full object-cover"
          />
        </div>
      )}
      <div
        className={`flex min-w-0 gap-4 ${
          centered
            ? 'flex-col items-center text-center'
            : 'flex-col items-start sm:flex-row sm:items-center'
        }`}
      >
        <Avatar className="size-16 shrink-0 border-2 border-primary/30">
          {avatarUrl && (
            <AvatarImage
              src={avatarUrl}
              alt={displayName}
            />
          )}
          <AvatarFallback className="text-lg font-semibold">
            {displayName.slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-1">
          <div className={`flex flex-wrap items-center gap-2 ${centered ? 'justify-center' : ''}`}>
            <h2 className="m-0 text-lg font-bold text-foreground">{displayName}</h2>
            {showLiveBadge && (
              <Badge
                variant="default"
                className="gap-1"
              >
                <Radio className="size-3" />
                <span>直播中</span>
              </Badge>
            )}
          </div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
          {bio && <p className="m-0 pt-1 text-xs leading-relaxed text-foreground/90">{bio}</p>}
        </div>
      </div>
    </BlockCard>
  )
}

export function HeadingBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const text = strProp(p, 'text') || strProp(p, 'title') || '标题'
  const subtitle = strProp(p, 'subtitle')
  const level = numProp(p, 'level', 2)
  const align = strProp(p, 'align', 'left')
  const alignClass =
    align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left'
  const sizeClass =
    level <= 1
      ? 'text-2xl font-bold'
      : level === 2
        ? 'text-lg font-bold'
        : 'text-base font-semibold'

  return (
    <div className={`min-w-0 space-y-1 py-1 ${alignClass}`}>
      <h2 className={`m-0 text-foreground ${sizeClass}`}>{text}</h2>
      {subtitle && <p className="m-0 text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  )
}

export function TextBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const content = strProp(p, 'content') || strProp(p, 'text')
  const align = strProp(p, 'align', 'left')
  const alignClass =
    align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left'
  const framed = boolProp(p, 'framed', false)
  const backgrounded = boolProp(p, 'backgrounded', false)

  if (!content) return null

  return (
    <BlockCard
      framed={framed}
      backgrounded={backgrounded}
    >
      <p
        className={`m-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground ${alignClass}`}
      >
        {content}
      </p>
    </BlockCard>
  )
}

export function DividerBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const label = strProp(p, 'label') || strProp(p, 'text')

  if (!label) {
    return (
      <div className="py-2">
        <Separator />
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 py-2">
      <Separator className="flex-1" />
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <Separator className="flex-1" />
    </div>
  )
}

export function SpacerBlock({ node }: BlockRendererProps) {
  const p = asRecord(node.props)
  const height = Math.min(240, Math.max(4, numProp(p, 'height', 24)))
  return (
    <div
      aria-hidden="true"
      style={{ height: `${height}px` }}
    />
  )
}

const CURRENT_YEAR = new Date().getFullYear()

export function FooterBlock({ node }: BlockRendererProps) {
  const { userInfo } = usePublicPage()
  const p = asRecord(node.props)
  const text = strProp(p, 'text') || `© ${CURRENT_YEAR} ${userInfo.name} · Powered by VTsuru`
  const subtext = strProp(p, 'subtext')

  return (
    <footer className="border-t border-border/70 py-4 text-center text-xs text-muted-foreground">
      <div>{text}</div>
      {subtext && <div className="mt-1 text-[11px] opacity-80">{subtext}</div>}
    </footer>
  )
}
