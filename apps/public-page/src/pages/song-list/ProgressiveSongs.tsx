import { Button, cn } from '@vtsuru/ui'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'

import type { PublicSongItem } from '../../api/types'

const pageSize = 24

interface ProgressiveSongsProps {
  songs: PublicSongItem[]
  className: string
  fixedHeight: boolean
  renderSong: (song: PublicSongItem) => ReactNode
}

export function ProgressiveSongs({
  songs,
  className,
  fixedHeight,
  renderSong,
}: ProgressiveSongsProps) {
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

  return (
    <div
      ref={viewport}
      className={cn(
        className,
        fixedHeight && 'max-h-[min(68dvh,44rem)] overflow-y-auto scrollbar-thin',
      )}
    >
      {songs.slice(0, limit).map((song) => (
        <Fragment key={song.key}>{renderSong(song)}</Fragment>
      ))}
      {hasMore && (
        <div
          ref={sentinel}
          className="col-span-full flex-center py-2"
        >
          <Button
            variant="outline"
            onClick={() => setLimit(nextLimit)}
          >
            加载更多 ({limit} / {songs.length})
          </Button>
        </div>
      )}
    </div>
  )
}
