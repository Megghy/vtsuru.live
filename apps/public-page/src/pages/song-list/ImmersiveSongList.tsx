import { useVirtualizer } from '@tanstack/react-virtual'
import { Badge, Button, ZoomableImage, buttonVariants, cn } from '@vtsuru/ui'
import { ExternalLink, Music, Pin } from 'lucide-react'
import { useRef, useState } from 'react'

import { resolveFileUrl } from '../../api/public-queries'
import type { PublicSongItem } from '../../api/types'
import { SongListActions, conditionLabels, type SongListActionProps } from './SongListCard'
import { songExternalUrl } from './songPreview'

type SongStatus = '演唱中' | '排队中'
type SongFacet = 'language' | 'tag'

interface ImmersiveSongListProps {
  songs: PublicSongItem[]
  firstSong: PublicSongItem
  getActions: (song: PublicSongItem) => SongListActionProps
  getStatus: (song: PublicSongItem) => SongStatus | undefined
  facets: Record<SongFacet, string>
  onFacet: (facet: SongFacet, value: string) => void
}

function SongStatusBadges({ song, status }: { song: PublicSongItem; status?: SongStatus }) {
  return (
    <>
      {status && <Badge variant={status === '演唱中' ? 'default' : 'outline'}>{status}</Badge>}
      {song.isDisabled && <Badge variant="secondary">暂不接歌</Badge>}
    </>
  )
}

function SongStage({
  song,
  status,
  actions,
  facets,
  onFacet,
}: Pick<ImmersiveSongListProps, 'facets' | 'onFacet'> & {
  song: PublicSongItem
  status?: SongStatus
  actions: SongListActionProps
}) {
  const url = songExternalUrl(song)
  const facetGroups = [
    ['language', song.language ?? []],
    ['tag', song.tags],
  ] as const
  return (
    <section
      className="min-w-0 space-y-3"
      aria-label="所选歌曲"
    >
      <div className="flex-center mx-auto aspect-square w-full max-w-64 overflow-hidden rounded-lg bg-muted @min-[680px]/immersive:max-w-none">
        {song.cover ? (
          <ZoomableImage
            src={resolveFileUrl(song.cover)}
            alt={`${song.name}封面`}
            className="size-full cursor-zoom-in"
          />
        ) : (
          <Music
            className="size-12 text-muted-foreground"
            aria-hidden
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {song.isPinned && (
          <Pin
            className="size-3.5 shrink-0 text-primary"
            aria-label="置顶"
          />
        )}
        <h2 className="text-lg font-bold [overflow-wrap:anywhere]">{song.name}</h2>
        <SongStatusBadges
          song={song}
          status={status}
        />
      </div>
      <div className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {song.translateName && <p>{song.translateName}</p>}
        <p>{song.author.join(' / ') || '未知原唱'}</p>
      </div>
      {song.description && (
        <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{song.description}</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
        {facetGroups.flatMap(([facet, values]) =>
          values.map((value) => (
            <Button
              key={`${facet}:${value}`}
              variant={facets[facet] === value ? 'secondary' : 'outline'}
              size="xs"
              aria-pressed={facets[facet] === value}
              onClick={() => onFacet(facet, value)}
            >
              {value}
            </Button>
          )),
        )}
        {conditionLabels(song).map((label) => (
          <Badge
            key={label}
            variant="secondary"
          >
            {label}
          </Badge>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SongListActions
          song={song}
          {...actions}
        />
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'outline', size: 'xs' })}
          >
            <ExternalLink />
            打开歌曲链接
          </a>
        )}
      </div>
    </section>
  )
}

function SongLibraryRow({
  song,
  status,
  selected,
  onSelect,
}: {
  song: PublicSongItem
  status?: SongStatus
  selected: boolean
  onSelect: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-current={selected || undefined}
      onClick={onSelect}
      className={cn(
        'size-full justify-start gap-2.5 px-2 text-start',
        selected && 'bg-muted',
        status === '演唱中' && 'border-s-primary',
      )}
    >
      <span className="flex-center size-9 shrink-0 overflow-hidden rounded-sm bg-muted text-muted-foreground">
        {song.cover ? (
          <img
            src={resolveFileUrl(song.cover)}
            className="size-full object-cover"
            alt=""
            loading="lazy"
          />
        ) : (
          <Music
            className="size-4"
            aria-hidden
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          {song.isPinned && (
            <Pin
              className="size-3 text-primary"
              aria-label="置顶"
            />
          )}
          <span className="truncate text-sm font-semibold">{song.name}</span>
        </span>
        <span className="truncate text-muted-foreground">{song.author.join(' / ')}</span>
      </span>
      <SongStatusBadges
        song={song}
        status={status}
      />
    </Button>
  )
}

function SongLibrary({
  songs,
  selectedKey,
  getStatus,
  onSelect,
}: Pick<ImmersiveSongListProps, 'songs' | 'getStatus'> & {
  selectedKey: string
  onSelect: (key: string) => void
}) {
  'use no memo'
  const scrollRef = useRef<HTMLDivElement>(null)

  // oxlint-disable-next-line react-hooks/incompatible-library react/incompatible-library
  const library = useVirtualizer({
    count: songs.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => songs[index]?.key ?? index,
    estimateSize: () => 58,
    overscan: 10,
  })

  return (
    <section
      className="min-w-0 space-y-2"
      aria-labelledby="immersive-library-heading"
    >
      <div className="flex-between gap-2">
        <h2
          id="immersive-library-heading"
          className="font-semibold"
        >
          选择一首歌
        </h2>
        <span className="text-sm tabular-nums text-muted-foreground">{songs.length} 首</span>
      </div>
      <div
        ref={scrollRef}
        role="region"
        aria-label="曲库"
        tabIndex={0}
        className="h-[clamp(18rem,62dvh,47.5rem)] overflow-y-auto scrollbar-thin rounded-lg border border-border bg-card p-1.5"
      >
        <ul
          className="relative"
          style={{ height: library.getTotalSize() }}
        >
          {library.getVirtualItems().map((row) => {
            const song = songs[row.index]
            if (!song) return null
            return (
              <li
                key={row.key}
                aria-posinset={row.index + 1}
                aria-setsize={songs.length}
                className="absolute inset-x-0 top-0"
                style={{ height: row.size, transform: `translateY(${row.start}px)` }}
              >
                <SongLibraryRow
                  song={song}
                  status={getStatus(song)}
                  selected={selectedKey === song.key}
                  onSelect={() => onSelect(song.key)}
                />
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export function ImmersiveSongList({
  songs,
  firstSong,
  getActions,
  getStatus,
  facets,
  onFacet,
}: ImmersiveSongListProps) {
  const [selectedKey, setSelectedKey] = useState(firstSong.key)
  const selected = songs.find((song) => song.key === selectedKey) ?? firstSong
  if (selected.key !== selectedKey) setSelectedKey(selected.key)

  return (
    <div className="@container/immersive min-w-0">
      <div className="grid min-w-0 gap-4 @min-[680px]/immersive:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <SongStage
          key={selected.key}
          song={selected}
          status={getStatus(selected)}
          actions={getActions(selected)}
          facets={facets}
          onFacet={onFacet}
        />
        <SongLibrary
          songs={songs}
          selectedKey={selected.key}
          getStatus={getStatus}
          onSelect={setSelectedKey}
        />
      </div>
    </div>
  )
}
