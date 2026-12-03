import { Badge, Button, SurfaceCard, cn, songListTemplates } from '@vtsuru/ui'

import type { PublicSongItem } from '../../api/types'
import { ProgressiveSongs } from './ProgressiveSongs'
import { SongListActions, type SongListActionProps } from './SongListCard'
import {
  SongArt,
  SongFacetChips,
  SongPin,
  SongSourceLink,
  SongStateBadges,
  type SongCatalogListProps,
  type SongFacetProps,
  type SongStatus,
} from './SongTemplateDetails'

interface CatalogCardProps extends SongFacetProps {
  song: PublicSongItem
  status?: SongStatus
  actions: SongListActionProps
  nowMs: number
}

const recentSongWindowMs = 14 * 24 * 60 * 60 * 1000

function CatalogCard({ song, status, actions, nowMs, facets, onFacet }: CatalogCardProps) {
  const timestamp = song.createTime ?? 0
  const addedMs = timestamp < 1e12 ? timestamp * 1000 : timestamp
  const isRecent = addedMs > 0 && nowMs - addedMs <= recentSongWindowMs && addedMs <= nowMs + 60_000
  return (
    <article
      aria-label={song.name}
      className="min-w-0"
    >
      <SurfaceCard
        padding="sm"
        interactive
        className={cn('flex h-full flex-col gap-2', status === '演唱中' && 'border-primary/60')}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-[1_1_12rem] items-start gap-2">
            <SongArt
              song={song}
              className={songListTemplates.card.cover}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {song.isPinned && <SongPin />}
                <h2 className="min-w-0">
                  <Button
                    variant="link"
                    disabled={Boolean(song.isDisabled)}
                    onClick={actions.onRequest}
                    className="h-auto min-w-0 max-w-full whitespace-normal p-0 text-start text-sm font-semibold [overflow-wrap:anywhere]"
                  >
                    {song.name}
                  </Button>
                </h2>
                {isRecent && <Badge variant="secondary">新曲</Badge>}
                <SongStateBadges
                  song={song}
                  status={status}
                />
              </div>
              {song.translateName && (
                <p className="text-muted-foreground [overflow-wrap:anywhere]">
                  {song.translateName}
                </p>
              )}
              <p className="text-muted-foreground [overflow-wrap:anywhere]">
                {song.author.join(' / ')}
              </p>
            </div>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-1">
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
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 empty:hidden">
          <SongFacetChips
            song={song}
            facets={facets}
            onFacet={onFacet}
            compact
          />
          {song.description && (
            <p className="line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]">
              {song.description}
            </p>
          )}
        </div>
      </SurfaceCard>
    </article>
  )
}

export function CardSongList({
  songs,
  fixedHeight,
  getActions,
  getStatus,
  facets,
  onFacet,
  nowMs,
}: SongCatalogListProps & { nowMs: number }) {
  return (
    <section
      aria-label="卡片列表"
      className="min-w-0"
    >
      <ProgressiveSongs
        songs={songs}
        className={songListTemplates.card.grid}
        fixedHeight={fixedHeight}
        renderSong={(song) => (
          <CatalogCard
            song={song}
            status={getStatus(song)}
            actions={getActions(song)}
            nowMs={nowMs}
            facets={facets}
            onFacet={onFacet}
          />
        )}
      />
    </section>
  )
}
