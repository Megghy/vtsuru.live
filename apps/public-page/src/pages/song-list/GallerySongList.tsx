import { SurfaceCard, cn, songListTemplates } from '@vtsuru/ui'

import type { PublicSongItem } from '../../api/types'
import { ProgressiveSongs } from './ProgressiveSongs'
import { SongListActions, type SongListActionProps } from './SongListCard'
import {
  SongArt,
  SongFacetChips,
  SongPin,
  SongSourceLink,
  SongStateBadges,
  type SongFacetProps,
  type SongStatus,
} from './SongTemplateDetails'

interface GallerySongListProps extends SongFacetProps {
  songs: PublicSongItem[]
  fixedHeight: boolean
  getActions: (song: PublicSongItem) => SongListActionProps
  getStatus: (song: PublicSongItem) => SongStatus | undefined
}

function GallerySong({
  song,
  actions,
  status,
  facets,
  onFacet,
}: SongFacetProps & {
  song: PublicSongItem
  actions: SongListActionProps
  status?: SongStatus
}) {
  return (
    <article
      aria-label={song.name}
      className="min-w-0"
    >
      <SurfaceCard
        padding="sm"
        className={cn(
          'flex h-full min-w-0 flex-col gap-2',
          status === '演唱中' && 'border-primary/60',
        )}
      >
        <div className="group/cover relative min-w-0">
          <SongArt
            song={song}
            className="aspect-square w-full [&_svg]:size-6"
          />
          <div className="absolute inset-x-1 top-1 flex flex-wrap justify-end gap-1">
            <SongStateBadges
              song={song}
              status={status}
            />
          </div>
          <div
            role="group"
            aria-label="曲目操作"
            className={cn(
              'flex flex-wrap items-center gap-1 py-1',
              'md:pointer-fine:pointer-events-none md:pointer-fine:absolute md:pointer-fine:inset-0 md:pointer-fine:justify-center md:pointer-fine:content-center md:pointer-fine:rounded-md md:pointer-fine:bg-background/90 md:pointer-fine:opacity-0 md:pointer-fine:transition-opacity',
              'group-hover/cover:pointer-events-auto group-hover/cover:opacity-100 group-focus-within/cover:pointer-events-auto group-focus-within/cover:opacity-100',
            )}
          >
            <SongListActions
              song={song}
              {...actions}
            />
            <SongSourceLink
              song={song}
              iconOnly
            />
          </div>
        </div>
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-1 text-sm font-semibold [overflow-wrap:anywhere]">
            {song.isPinned && <SongPin />}
            <span>{song.name}</span>
          </h2>
          <p className="text-muted-foreground [overflow-wrap:anywhere]">
            {song.author.join(' / ')}
          </p>
          {song.translateName && (
            <p className="text-muted-foreground [overflow-wrap:anywhere]">{song.translateName}</p>
          )}
          {song.description && (
            <p className="line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]">
              {song.description}
            </p>
          )}
          <SongFacetChips
            song={song}
            facets={facets}
            onFacet={onFacet}
            compact
          />
        </div>
      </SurfaceCard>
    </article>
  )
}

export function GallerySongList({
  songs,
  fixedHeight,
  getActions,
  getStatus,
  facets,
  onFacet,
}: GallerySongListProps) {
  return (
    <section
      aria-label="封面画廊"
      className="@container/gallery min-w-0"
    >
      <ProgressiveSongs
        songs={songs}
        className={songListTemplates.gallery.grid}
        fixedHeight={fixedHeight}
        renderSong={(song) => (
          <GallerySong
            song={song}
            actions={getActions(song)}
            status={getStatus(song)}
            facets={facets}
            onFacet={onFacet}
          />
        )}
      />
    </section>
  )
}
