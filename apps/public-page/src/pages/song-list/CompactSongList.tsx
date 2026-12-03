import { SimpleTooltip, cn } from '@vtsuru/ui'
import { Info } from 'lucide-react'

import type { PublicSongItem } from '../../api/types'
import { SongListActions, conditionLabels, type SongListActionProps } from './SongListCard'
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
import { VirtualSongs } from './VirtualSongs'

function CompactSongRow({
  song,
  index,
  status,
  actions,
  facets,
  onFacet,
}: SongFacetProps & {
  song: PublicSongItem
  index: number
  status?: SongStatus
  actions: SongListActionProps
}) {
  const metadata = [song.translateName, song.author.join(' / '), ...(song.language ?? [])]
    .filter(Boolean)
    .join(' · ')
  const conditions = conditionLabels(song).join(' · ')
  return (
    <div
      className={cn(
        'flex h-full min-w-0 items-center gap-1.5 border-b border-border/70 px-1.5 @min-[540px]/compact:gap-2.5 @min-[540px]/compact:px-2.5',
        index % 2 === 1 && 'bg-muted/35',
        status === '演唱中' && 'bg-primary/10',
      )}
    >
      <span
        aria-hidden
        className="hidden min-w-7 text-center tabular-nums text-muted-foreground @min-[420px]/compact:block"
      >
        {index + 1}
      </span>
      <SongArt
        song={song}
        className="size-9"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1">
          {song.isPinned && <SongPin />}
          <span className="truncate font-semibold">{song.name}</span>
        </div>
        <p className="truncate text-muted-foreground">{metadata || '未知原唱'}</p>
        {conditions && (
          <p className="truncate text-muted-foreground @min-[640px]/compact:hidden">{conditions}</p>
        )}
      </div>
      <div className="flex flex-col items-end gap-0.5 @min-[420px]/compact:flex-row @min-[420px]/compact:items-center @min-[420px]/compact:gap-1.5">
        <div className="flex flex-wrap justify-end gap-0.5 empty:hidden">
          <SongStateBadges
            song={song}
            status={status}
          />
        </div>
        <div className="hidden max-w-52 overflow-hidden @min-[640px]/compact:block">
          <SongFacetChips
            song={song}
            facets={facets}
            onFacet={onFacet}
            compact
          />
        </div>
        {song.description && (
          <div className="hidden @min-[640px]/compact:block">
            <SimpleTooltip content={song.description}>
              <Info
                className="size-3.5 text-muted-foreground"
                tabIndex={0}
                aria-label="曲目备注"
              />
            </SimpleTooltip>
          </div>
        )}
        <div className="flex items-center">
          <SongListActions
            song={song}
            {...actions}
            compact
          />
          <SongSourceLink
            song={song}
            iconOnly
          />
        </div>
      </div>
    </div>
  )
}

export function CompactSongList({
  songs,
  fixedHeight,
  getStatus,
  getActions,
  facets,
  onFacet,
}: SongCatalogListProps) {
  return (
    <div className="@container/compact min-w-0">
      <VirtualSongs
        songs={songs}
        label="紧凑列表"
        className={fixedHeight ? 'h-[clamp(18rem,68dvh,52.5rem)]' : 'h-[clamp(24rem,75dvh,60rem)]'}
        rowHeight={62}
        renderSong={(song, index) => (
          <CompactSongRow
            song={song}
            index={index}
            status={getStatus(song)}
            actions={getActions(song)}
            facets={facets}
            onFacet={onFacet}
          />
        )}
      />
    </div>
  )
}
