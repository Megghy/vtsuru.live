import { Avatar, AvatarFallback, AvatarImage, Badge, cn, Separator } from '@vtsuru/ui'
import { Radio } from 'lucide-react'

import { usePublicPage } from '../context/public-page-context'
import { BlockCard } from './BlockCard'

import './button-appearance.css'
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
  const displayName = strProp(p, 'displayName') || strProp(p, 'name') || userInfo.name
  const bio =
    strProp(p, 'bio') || strProp(p, 'description') || biliInfo?.sign || userInfo.description
  const subtitle = strProp(p, 'subtitle') || strProp(p, 'tagline')
  const avatarUrl =
    resolveBlockImage(p.avatarFile ?? p.avatar ?? p.avatarUrl) ||
    userInfo.streamerInfo?.faceUrl ||
    userInfo.faceUrl ||
    biliInfo?.face
  const bannerUrl = resolveBlockImage(p.bannerFile ?? p.banner ?? p.bannerUrl)
  const centered = strProp(p, 'align', 'center') !== 'left'
  const showLiveBadge =
    boolProp(p, 'showLiveBadge', false) && userInfo.streamerInfo?.isStreaming === true

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
      contentClassName="p-0"
    >
      {bannerUrl && (
        <img
          src={bannerUrl}
          alt=""
          className="aspect-[3.6/1] w-full object-cover"
        />
      )}
      <div
        className={cn(
          'flex min-w-0 flex-col gap-6 px-4 py-8',
          centered ? 'items-center text-center' : 'items-start sm:flex-row sm:items-center',
        )}
      >
        {avatarUrl && (
          <Avatar className="size-28 shrink-0 rounded-full border-4 border-muted shadow-[var(--vtsuru-page-shadow)]">
            <AvatarImage
              src={avatarUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
            />
            <AvatarFallback className="text-xl font-bold">{displayName.slice(0, 1)}</AvatarFallback>
          </Avatar>
        )}
        <div className="min-w-0 space-y-3">
          <div className={cn('flex flex-wrap items-center gap-2', centered && 'justify-center')}>
            <h1 className="m-0 text-[32px] leading-tight font-extrabold break-words text-foreground">
              {displayName}
            </h1>
            {showLiveBadge && (
              <Badge>
                <Radio className="size-3" />
                直播中
              </Badge>
            )}
          </div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
          {bio && (
            <p className="m-0 max-w-[500px] text-[15px] leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
              {bio}
            </p>
          )}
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
  const align = strProp(p, 'align')
  const Heading = level === 1 ? 'h1' : level === 3 ? 'h3' : 'h2'

  return (
    <BlockCard
      framed={boolProp(p, 'framed', true)}
      backgrounded={boolProp(p, 'backgrounded', true)}
    >
      <div
        className={cn(
          'heading-accent min-w-0 border-s-4 border-primary/35 ps-2.5',
          align === 'center' && 'text-center',
          align === 'right' && 'text-right',
        )}
      >
        <Heading
          data-user-page-section="true"
          className={cn(
            'm-0 leading-tight font-bold break-words text-foreground',
            Heading === 'h1' ? 'text-[28px]' : Heading === 'h2' ? 'text-[22px]' : 'text-lg',
            strProp(p, 'textEffect') === 'rainbow' && 'vtsuru-text-fx vtsuru-text-fx--rainbow',
          )}
        >
          {text}
        </Heading>
        {subtitle && <p className="m-0 pt-1 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
    </BlockCard>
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
