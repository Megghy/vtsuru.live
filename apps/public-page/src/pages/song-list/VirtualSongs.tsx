import { useVirtualizer } from '@tanstack/react-virtual'
import { cn } from '@vtsuru/ui'
import { useRef, type ReactNode } from 'react'

import type { PublicSongItem } from '../../api/types'

interface VirtualSongsProps {
  songs: PublicSongItem[]
  label: string
  className: string
  rowHeight: number
  renderSong: (song: PublicSongItem, index: number) => ReactNode
}

export function VirtualSongs({
  songs,
  label,
  className,
  rowHeight,
  renderSong,
}: VirtualSongsProps) {
  'use no memo'
  const scrollRef = useRef<HTMLDivElement>(null)

  // oxlint-disable-next-line react-hooks/incompatible-library react/incompatible-library
  const virtualizer = useVirtualizer({
    count: songs.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => songs[index]?.key ?? index,
    estimateSize: () => rowHeight,
    overscan: 10,
  })

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        'overflow-y-auto scrollbar-thin rounded-lg border border-border bg-card',
        className,
      )}
    >
      <ul
        className="relative"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((row) => {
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
              {renderSong(song, row.index)}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
