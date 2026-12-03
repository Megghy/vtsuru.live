import {
  Badge,
  Button,
  cn,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { ArrowDown, ArrowUp, Pin } from 'lucide-react'

import type { PublicSongItem } from '../../api/types'
import { LoadMoreSongs, useProgressiveSongs } from './ProgressiveSongs'
import { SongListActions, conditionLabels, type SongListActionProps } from './SongListCard'
import type { SongSort } from './songSort'

const columns = [
  ['name', '歌名'],
  ['author', '歌手'],
  ['language', '语言'],
  ['tags', '标签'],
  ['options', '点歌条件'],
  ['description', '备注'],
] as const

type SortKey = (typeof columns)[number][0]
const cell =
  'block min-w-0 max-w-full whitespace-normal py-0.5 empty:hidden @min-[840px]/song-table:table-cell @min-[840px]/song-table:empty:table-cell @min-[840px]/song-table:px-3 @min-[840px]/song-table:py-2'

function SongLabels({ items }: { items?: string[] | null }) {
  if (!items?.length) return null
  return (
    <span className="flex flex-wrap items-center gap-1">
      {items.map((item) => (
        <Badge
          key={item}
          variant="secondary"
        >
          {item}
        </Badge>
      ))}
    </span>
  )
}

function SongTableRow({
  song,
  actions,
  status,
  selectedArtist,
  onArtist,
}: {
  song: PublicSongItem
  actions: SongListActionProps
  status?: '演唱中' | '排队中'
  selectedArtist: string | null
  onArtist: (artist: string) => void
}) {
  return (
    <TableRow
      role="row"
      className={cn(
        'flex flex-wrap items-center gap-x-1.5 px-2.5 py-2 @min-[840px]/song-table:table-row @min-[840px]/song-table:p-0',
        status === '演唱中' && 'bg-primary/10',
      )}
    >
      <TableCell
        role="cell"
        className={cn(cell, 'basis-full')}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {song.isPinned && (
            <Pin
              aria-label="置顶"
              className="size-3 shrink-0 text-primary"
            />
          )}
          <Button
            variant="link"
            className="h-auto min-w-0 whitespace-normal break-all p-0 text-left font-semibold"
            disabled={Boolean(song.isDisabled)}
            onClick={actions.onRequest}
          >
            {song.name}
          </Button>
          {status && <Badge variant={status === '演唱中' ? 'default' : 'outline'}>{status}</Badge>}
          {song.isDisabled && <Badge variant="secondary">暂不接歌</Badge>}
        </div>
        {song.translateName && (
          <div className="text-muted-foreground break-words">{song.translateName}</div>
        )}
      </TableCell>
      <TableCell
        role="cell"
        className={cn(cell, 'basis-full')}
      >
        <div className="flex flex-wrap gap-x-2 gap-y-1">
          {song.author.map((artist) => (
            <Button
              key={artist}
              variant="link"
              className="h-auto min-w-0 whitespace-normal break-all p-0 text-left"
              aria-pressed={selectedArtist === artist}
              onClick={() => onArtist(artist)}
            >
              {artist}
            </Button>
          ))}
        </div>
      </TableCell>
      <TableCell
        role="cell"
        className={cell}
      >
        <SongLabels items={song.language} />
      </TableCell>
      <TableCell
        role="cell"
        className={cell}
      >
        <SongLabels items={song.tags} />
      </TableCell>
      <TableCell
        role="cell"
        className={cell}
      >
        <SongLabels items={conditionLabels(song)} />
      </TableCell>
      <TableCell
        role="cell"
        className={cn(cell, 'basis-full text-muted-foreground [overflow-wrap:anywhere]')}
      >
        {song.proficiency && <Badge variant="outline">{song.proficiency}</Badge>}
        {song.description}
      </TableCell>
      <TableCell
        role="cell"
        className={cn(cell, 'basis-full')}
      >
        <SongListActions
          song={song}
          {...actions}
        />
      </TableCell>
    </TableRow>
  )
}

export function TraditionalSongList({
  songs,
  fixedHeight,
  getActions,
  getStatus,
  selectedArtist,
  onArtist,
  sort,
  onSort,
}: {
  songs: PublicSongItem[]
  fixedHeight: boolean
  getActions: (song: PublicSongItem) => SongListActionProps
  getStatus: (song: PublicSongItem) => '演唱中' | '排队中' | undefined
  selectedArtist: string | null
  onArtist: (artist: string) => void
  sort: SongSort
  onSort: (key: SortKey) => void
}) {
  const pages = useProgressiveSongs(songs, fixedHeight, 48)
  return (
    <div
      className={cn(
        '@container/song-table overflow-hidden rounded-lg border border-border bg-card',
        fixedHeight &&
          '[&>[data-slot=table-container]]:max-h-[min(68dvh,44rem)] [&>[data-slot=table-container]]:scrollbar-thin',
      )}
    >
      <Table
        containerRef={pages.viewport}
        role="table"
        aria-label="歌曲列表"
        className="block @min-[840px]/song-table:table @min-[840px]/song-table:table-fixed"
      >
        <TableHeader
          role="rowgroup"
          className="sticky top-0 z-10 hidden bg-card @min-[840px]/song-table:table-header-group"
        >
          <TableRow role="row">
            {columns.map(([key, label]) => (
              <TableHead
                key={key}
                scope="col"
                aria-sort={
                  sort.key === key
                    ? sort.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className={key === 'name' ? 'w-[22%]' : undefined}
              >
                <Button
                  variant="ghost"
                  aria-label={`按${label}排序`}
                  onClick={() => onSort(key)}
                >
                  {label}
                  {sort.key === key && (sort.direction === 'asc' ? <ArrowUp /> : <ArrowDown />)}
                </Button>
              </TableHead>
            ))}
            <TableHead
              scope="col"
              className="w-42"
            >
              操作
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody
          role="rowgroup"
          className="block @min-[840px]/song-table:table-row-group"
        >
          {pages.visible.map((song) => (
            <SongTableRow
              key={song.key}
              song={song}
              actions={getActions(song)}
              status={getStatus(song)}
              selectedArtist={selectedArtist}
              onArtist={onArtist}
            />
          ))}
        </TableBody>
        {pages.hasMore && (
          <TableFooter className="block @min-[840px]/song-table:table-footer-group">
            <TableRow className="block @min-[840px]/song-table:table-row">
              <TableCell
                colSpan={columns.length + 1}
                className="block @min-[840px]/song-table:table-cell"
              >
                <LoadMoreSongs pages={pages} />
              </TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  )
}
