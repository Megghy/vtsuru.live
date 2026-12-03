import { Badge, Button, buttonVariants, cn } from '@vtsuru/ui'
import { ExternalLink, Music, Pin } from 'lucide-react'

import { resolveFileUrl } from '../../api/public-queries'
import type { PublicSongItem } from '../../api/types'
import { conditionLabels, type SongListActionProps } from './SongListCard'
import { songExternalUrl } from './songPreview'

export type SongStatus = '演唱中' | '排队中'
type SongFacet = 'language' | 'tag'

export interface SongFacetProps {
  facets: Record<SongFacet, string>
  onFacet: (facet: SongFacet, value: string) => void
}

export interface SongCatalogListProps extends SongFacetProps {
  songs: PublicSongItem[]
  fixedHeight: boolean
  getActions: (song: PublicSongItem) => SongListActionProps
  getStatus: (song: PublicSongItem) => SongStatus | undefined
}

export function SongStateBadges({ song, status }: { song: PublicSongItem; status?: SongStatus }) {
  return (
    <>
      {status && <Badge variant={status === '演唱中' ? 'default' : 'outline'}>{status}</Badge>}
      {song.isDisabled && <Badge variant="secondary">暂不接歌</Badge>}
    </>
  )
}

export function SongFacetChips({
  song,
  facets,
  onFacet,
  compact,
}: SongFacetProps & { song: PublicSongItem; compact?: boolean }) {
  const facetGroups = [
    ['language', song.language ?? []],
    ['tag', song.tags],
  ] as const
  const conditions = conditionLabels(song)
  if (conditions.length === 0 && facetGroups.every(([, values]) => values.length === 0)) return null
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {facetGroups.flatMap(([facet, values]) => {
        const shown = compact ? values.slice(0, facet === 'language' ? 1 : 2) : values
        return shown.map((value) => (
          <Button
            key={`${facet}:${value}`}
            variant={facets[facet] === value ? 'secondary' : 'outline'}
            size="xs"
            className="max-w-full"
            aria-pressed={facets[facet] === value}
            onClick={() => onFacet(facet, value)}
          >
            <span className="truncate">{value}</span>
          </Button>
        ))
      })}
      {conditions.map((label) => (
        <Badge
          key={label}
          variant="secondary"
        >
          {label}
        </Badge>
      ))}
    </div>
  )
}

export function SongSourceLink({ song, iconOnly }: { song: PublicSongItem; iconOnly?: boolean }) {
  const url = songExternalUrl(song)
  if (!url) return null
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={iconOnly ? `打开歌曲链接：${song.name}` : undefined}
      className={buttonVariants({
        variant: iconOnly ? 'ghost' : 'outline',
        size: iconOnly ? 'icon-xs' : 'xs',
      })}
    >
      <ExternalLink />
      {!iconOnly && '打开歌曲链接'}
    </a>
  )
}

export function SongArt({ song, className }: { song: PublicSongItem; className?: string }) {
  return (
    <div
      className={cn(
        'flex-center shrink-0 overflow-hidden rounded-md bg-muted text-muted-foreground',
        className,
      )}
    >
      {song.cover ? (
        <img
          src={resolveFileUrl(song.cover)}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <Music
          className="size-4"
          aria-hidden
        />
      )}
    </div>
  )
}

export function SongPin() {
  return (
    <Pin
      className="size-3 shrink-0 text-primary"
      aria-label="置顶"
    />
  )
}
