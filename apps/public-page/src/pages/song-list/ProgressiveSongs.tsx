import { Button, cn } from '@vtsuru/ui'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'

import type { PublicSongItem } from '../../api/types'

interface ProgressiveSongsProps {
  songs: PublicSongItem[]
  className: string
  fixedHeight: boolean
  renderSong: (song: PublicSongItem) => ReactNode
}

export function useProgressiveSongs(songs: PublicSongItem[], fixedHeight: boolean, pageSize = 24) {
  const [limit, setLimit] = useState(pageSize)
  const viewport = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const hasMore = limit < songs.length
  const nextLimit = limit + pageSize

  useEffect(() => {
    if (!hasMore || !sentinel.current) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect()
          setLimit(nextLimit)
        }
      },
      { root: fixedHeight ? viewport.current : null, rootMargin: '120px 0px' },
    )
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [fixedHeight, hasMore, nextLimit])

  return {
    visible: songs.slice(0, limit),
    limit,
    total: songs.length,
    hasMore,
    viewport,
    sentinel,
    loadMore: () => setLimit(nextLimit),
  }
}

export function LoadMoreSongs({
  pages,
  className,
}: {
  pages: ReturnType<typeof useProgressiveSongs>
  className?: string
}) {
  if (!pages.hasMore) return null
  return (
    <div
      ref={pages.sentinel}
      className={cn('flex-center py-2', className)}
    >
      <Button
        variant="outline"
        onClick={pages.loadMore}
      >
        加载更多 ({pages.limit} / {pages.total})
      </Button>
    </div>
  )
}

export function ProgressiveSongs({
  songs,
  className,
  fixedHeight,
  renderSong,
}: ProgressiveSongsProps) {
  const pages = useProgressiveSongs(songs, fixedHeight)
  return (
    <div
      ref={pages.viewport}
      className={cn(
        className,
        fixedHeight && 'max-h-[min(68dvh,44rem)] overflow-y-auto scrollbar-thin',
      )}
    >
      {pages.visible.map((song) => (
        <Fragment key={song.key}>{renderSong(song)}</Fragment>
      ))}
      <LoadMoreSongs
        pages={pages}
        className="col-span-full"
      />
    </div>
  )
}
