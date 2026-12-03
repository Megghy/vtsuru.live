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

interface ArtistFilterProps {
  selectedArtist: string | null
  onArtist?: (artist: string) => void
}

type CardTemplate = 'card' | 'simple'

interface CatalogCardProps extends SongFacetProps, ArtistFilterProps {
  song: PublicSongItem
  status?: SongStatus
  actions: SongListActionProps
  nowMs: number
  templateId: CardTemplate
}

const recentSongWindowMs = 14 * 24 * 60 * 60 * 1000

function CardArtists({
  artists,
  selectedArtist,
  onArtist,
}: ArtistFilterProps & { artists: string[] }) {
  if (!onArtist)
    return <p className="text-muted-foreground [overflow-wrap:anywhere]">{artists.join(' / ')}</p>
  return (
    <div className="flex min-w-0 flex-wrap gap-x-2">
      {artists.map((artist) => (
        <Button
          key={artist}
          variant="link"
          aria-pressed={selectedArtist === artist}
          className="h-auto min-w-0 max-w-full whitespace-normal p-0 text-start [overflow-wrap:anywhere]"
          onClick={() => onArtist(artist)}
        >
          {artist}
        </Button>
      ))}
    </div>
  )
}

function CatalogCard({
  song,
  status,
  actions,
  nowMs,
  templateId,
  facets,
  onFacet,
  selectedArtist,
  onArtist,
}: CatalogCardProps) {
  const { cover, item } = songListTemplates[templateId]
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
        className={cn(
          'flex h-full flex-col gap-2',
          item,
          status === '演唱中' && 'border-primary/60',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-[1_1_12rem] items-start gap-2">
            {cover && (
              <SongArt
                song={song}
                className={cover}
              />
            )}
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
              <CardArtists
                artists={song.author}
                selectedArtist={selectedArtist}
                onArtist={onArtist}
              />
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
  templateId,
  selectedArtist,
  onArtist,
}: SongCatalogListProps & ArtistFilterProps & { nowMs: number; templateId: CardTemplate }) {
  const template = songListTemplates[templateId]
  return (
    <section
      aria-label={template.name}
      className="@container/song-results min-w-0"
    >
      <ProgressiveSongs
        songs={songs}
        className={template.grid}
        fixedHeight={fixedHeight}
        renderSong={(song) => (
          <CatalogCard
            song={song}
            status={getStatus(song)}
            actions={getActions(song)}
            nowMs={nowMs}
            templateId={templateId}
            selectedArtist={selectedArtist}
            onArtist={onArtist}
            facets={facets}
            onFacet={onFacet}
          />
        )}
      />
    </section>
  )
}
