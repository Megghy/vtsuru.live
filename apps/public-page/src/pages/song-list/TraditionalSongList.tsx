import {
  Badge,
  Button,
  cn,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@vtsuru/ui'
import { ArrowDown, ArrowUp, Pin } from 'lucide-react'
import { useState } from 'react'

import type { PublicSongItem } from '../../api/types'
import { SongListActions, type SongListActionProps } from './SongListCard'

const columns = [
  ['name', '歌名'],
  ['author', '歌手'],
  ['language', '语言'],
  ['tags', '标签'],
  ['options', '点歌条件'],
  ['description', '备注'],
] as const

type SortKey = (typeof columns)[number][0]
type Sort = { key: SortKey; direction: 'ascending' | 'descending' }
const collator = new Intl.Collator('zh-CN', { numeric: true })
const cell =
  'block min-w-0 max-w-full whitespace-normal py-0.5 empty:hidden @min-[840px]/song-table:table-cell @min-[840px]/song-table:empty:table-cell @min-[840px]/song-table:px-3 @min-[840px]/song-table:py-2'

function conditionLabels(song: PublicSongItem) {
  const options = song.options
  return [
    options?.needJianzhang ? '舰长' : null,
    options?.needTidu ? '提督' : null,
    options?.needZongdu ? '总督' : null,
    options?.fanMedalMinLevel ? `粉丝牌 Lv${options.fanMedalMinLevel}` : null,
    options?.scMinPrice ? `SC ¥${options.scMinPrice}` : null,
  ].filter((label): label is string => label !== null)
}

function sortValue(song: PublicSongItem, key: SortKey): string {
  if (key === 'options') return conditionLabels(song).join(' ')
  const value = song[key]
  return Array.isArray(value) ? value.join(' ') : (value ?? '')
}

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
}: {
  songs: PublicSongItem[]
  fixedHeight: boolean
  getActions: (song: PublicSongItem) => SongListActionProps
  getStatus: (song: PublicSongItem) => '演唱中' | '排队中' | undefined
  selectedArtist: string | null
  onArtist: (artist: string) => void
}) {
  const [sort, setSort] = useState<Sort | null>(null)
  const toggleSort = (key: SortKey) =>
    setSort({
      key,
      direction: sort?.key === key && sort.direction === 'ascending' ? 'descending' : 'ascending',
    })
  const sorted = songs.toSorted((left, right) => {
    if (!sort) return Number(Boolean(right.isPinned)) - Number(Boolean(left.isPinned))
    const delta = collator.compare(sortValue(left, sort.key), sortValue(right, sort.key))
    return (
      (sort.direction === 'ascending' ? delta : -delta) || collator.compare(left.name, right.name)
    )
  })
  return (
    <div
      className={cn(
        '@container/song-table overflow-hidden rounded-lg border border-border bg-card',
        fixedHeight &&
          '[&>[data-slot=table-container]]:max-h-[min(68dvh,44rem)] [&>[data-slot=table-container]]:scrollbar-thin',
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border p-2 @min-[840px]/song-table:hidden">
        <Select
          value={sort?.key ?? 'default'}
          onValueChange={(value) =>
            value === 'default' ? setSort(null) : value && toggleSort(value as SortKey)
          }
        >
          <SelectTrigger aria-label="歌曲排序">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">默认排序</SelectItem>
            {columns.map(([key, label]) => (
              <SelectItem
                key={key}
                value={key}
              >
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {sort && (
          <Button
            variant="ghost"
            aria-label={sort.direction === 'ascending' ? '改为降序' : '改为升序'}
            onClick={() => toggleSort(sort.key)}
          >
            {sort.direction === 'ascending' ? <ArrowUp /> : <ArrowDown />}
          </Button>
        )}
      </div>
      <Table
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
                aria-sort={sort?.key === key ? sort.direction : undefined}
                className={key === 'name' ? 'w-[22%]' : undefined}
              >
                <Button
                  variant="ghost"
                  aria-label={`按${label}排序`}
                  onClick={() => toggleSort(key)}
                >
                  {label}
                  {sort?.key === key &&
                    (sort.direction === 'ascending' ? <ArrowUp /> : <ArrowDown />)}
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
          {sorted.map((song) => (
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
      </Table>
    </div>
  )
}
