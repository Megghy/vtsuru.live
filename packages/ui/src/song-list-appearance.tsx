import { isSafeHttpUrl } from '@vtsuru/shared'
import { ExternalLink, Music } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from './lib/utils'
import { Button } from './primitives/button'

export const songListConfigName = 'Template.SongList.Traditional'

export const songListTemplates = {
  traditional: { name: '列表', grid: 'grid grid-cols-1 gap-px', item: 'rounded-none', cover: '' },
  standard: {
    name: '标准卡片',
    grid: 'grid grid-cols-1 gap-2.5 md:grid-cols-2',
    item: '',
    cover: '',
  },
  card: {
    name: '卡片列表',
    grid: 'grid grid-cols-1 gap-2.5 md:grid-cols-2',
    item: '',
    cover: 'size-9',
  },
  simple: {
    name: '侧栏卡片',
    grid: 'grid grid-cols-1 gap-3 @min-[420px]/song-results:grid-cols-2 @min-[690px]/song-results:grid-cols-3',
    item: 'border-l-2 border-l-primary/50',
    cover: '',
  },
  gallery: {
    name: '封面画廊',
    grid: 'grid grid-cols-2 gap-3 @min-[480px]/gallery:grid-cols-3 @min-[640px]/gallery:grid-cols-4 @min-[940px]/gallery:grid-cols-6',
    item: 'flex-col items-stretch',
    cover: 'aspect-square w-full',
  },
  compact: {
    name: '紧凑列表',
    grid: 'grid grid-cols-1 gap-px',
    item: 'rounded-none py-1',
    cover: '',
  },
  immersive: {
    name: '沉浸播放器',
    grid: 'grid grid-cols-1 gap-2',
    item: 'rounded-sm bg-muted/60',
    cover: 'size-16',
  },
} as const

export type SongListTemplateId = keyof typeof songListTemplates

export function resolveSongListTemplate(id?: string | null): SongListTemplateId {
  switch (id?.toLowerCase()) {
    case 'standard':
      return 'standard'
    case 'card':
    case 'cards':
      return 'card'
    case 'simple':
      return 'simple'
    case 'gallery':
      return 'gallery'
    case 'compact':
    case 'minimal':
      return 'compact'
    case 'immersive':
    case 'broadcast':
      return 'immersive'
    default:
      return 'traditional'
  }
}

export interface SongListAppearance {
  title: string
  description: string
  fixedHeight: boolean
  detailTitle: string
  longDescription: string
  neteaseLink: string
  qqMusicLink: string
  douyinLink: string
  links: { name: string; url: string }[]
  backgroundFile: { path?: string | null; id: number; name?: string | null }[]
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

export function parseSongListAppearance(raw: string | null): SongListAppearance {
  const record = readRecord(raw ? JSON.parse(raw) : null)
  const text = (key: string) => (typeof record[key] === 'string' ? record[key] : '')
  const links = (Array.isArray(record.links) ? record.links : []).map(readRecord)
  const files = (Array.isArray(record.backgroundFile) ? record.backgroundFile : []).map(readRecord)
  return {
    title: text('title') || '我的歌单',
    description: text('description'),
    fixedHeight: record.fixedHeight !== false,
    detailTitle: text('detailTitle'),
    longDescription: text('longDescription'),
    neteaseLink: text('neteaseLink'),
    qqMusicLink: text('qqMusicLink'),
    douyinLink: text('douyinLink'),
    links: links.flatMap(({ name, url }) =>
      typeof name === 'string' && typeof url === 'string' ? [{ name, url }] : [],
    ),
    backgroundFile: files.flatMap(({ id, path, name, ...rest }) =>
      typeof id === 'number' && typeof path === 'string'
        ? [{ ...rest, id, path, name: typeof name === 'string' ? name : null }]
        : [],
    ),
  }
}

export function SongListAppearanceHeader({
  appearance,
  backgroundUrl,
  actions,
  heading = 'h1',
}: {
  appearance: SongListAppearance
  backgroundUrl?: string
  actions?: ReactNode
  heading?: 'h1' | 'h2'
}) {
  const Heading = heading
  const links = [
    { name: '网易云音乐', url: appearance.neteaseLink },
    { name: 'QQ 音乐', url: appearance.qqMusicLink },
    { name: '抖音', url: appearance.douyinLink },
    ...appearance.links,
  ].filter(({ name, url }) => name.trim() && isSafeHttpUrl(url))

  return (
    <header
      className={cn(
        'relative isolate flex min-w-0 flex-col gap-2',
        backgroundUrl && 'overflow-hidden rounded-lg border border-border bg-card p-4',
      )}
    >
      {backgroundUrl && (
        <img
          src={backgroundUrl}
          alt=""
          className="pointer-events-none absolute inset-0 -z-10 size-full object-cover opacity-15"
        />
      )}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <Heading className="flex min-w-0 items-center gap-2 text-lg font-bold [overflow-wrap:anywhere]">
          <Music className="size-5 shrink-0 text-primary" />
          {appearance.title}
        </Heading>
        {actions}
      </div>
      {appearance.description && (
        <p className="whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
          {appearance.description}
        </p>
      )}
      {(appearance.detailTitle || appearance.longDescription || links.length > 0) && (
        <div className="space-y-1.5">
          {appearance.detailTitle && <p className="font-semibold">{appearance.detailTitle}</p>}
          {appearance.longDescription && (
            <p className="whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">
              {appearance.longDescription}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {links.map(({ name, url }, index) => (
              <Button
                key={`${name}-${url}-${index}`}
                variant="outline"
                render={
                  <a
                    href={url.trim()}
                    target="_blank"
                    rel="noreferrer"
                  />
                }
              >
                <ExternalLink />
                {name}
              </Button>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}
