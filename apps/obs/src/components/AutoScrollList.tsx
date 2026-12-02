import { cn } from '@vtsuru/ui/lite'
import { useEffect, useRef, type ReactNode } from 'react'

import { useObsStudio } from '../obs-layout'

export interface AutoScrollListProps {
  /** Base speed multiplier (1 = 28px/s; 0 disables auto scroll) */
  speed?: number
  /** Item count used to re-evaluate overflow when content changes */
  itemCount: number
  gap?: number
  className?: string
  children: ReactNode
}

function getGapClass(gap: number): string {
  if (gap <= 4) return 'gap-1'
  if (gap <= 6) return 'gap-1.5'
  if (gap <= 8) return 'gap-2'
  if (gap <= 10) return 'gap-2.5'
  return 'gap-3'
}

/**
 * 平滑无缝循环滚动容器：使用 rAF + translate3d(0, -offset, 0) 驱动，内容未溢出时自动静止。
 */
export function AutoScrollList({
  speed = 1,
  itemCount: _itemCount,
  gap = 8,
  className,
  children,
}: AutoScrollListProps) {
  const { visible, active } = useObsStudio()
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const primaryRef = useRef<HTMLDivElement | null>(null)
  const cloneRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const viewport = viewportRef.current
    const track = trackRef.current
    const primary = primaryRef.current
    const clone = cloneRef.current
    if (!viewport || !track || !primary || !clone) return

    let offset = 0
    let rafId = 0
    let lastTs = 0
    const pxPerSec = Math.max(0, speed) * 28

    const reset = () => {
      offset = 0
      track.style.transform = 'translate3d(0, 0, 0)'
    }

    const tick = (ts: number) => {
      if (!lastTs) lastTs = ts
      const dt = Math.min(0.1, (ts - lastTs) / 1000)
      lastTs = ts

      const viewportH = viewport.clientHeight
      const contentH = primary.scrollHeight
      const shouldScroll = pxPerSec > 0 && visible && active && contentH > viewportH + 4

      clone.style.display = shouldScroll ? 'flex' : 'none'

      if (shouldScroll) {
        const cycle = contentH + gap
        offset = (offset + pxPerSec * dt) % cycle
        track.style.transform = `translate3d(0, ${-offset}px, 0)`
      } else if (offset !== 0) {
        reset()
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      reset()
    }
  }, [active, gap, speed, visible])

  const gapClass = getGapClass(gap)

  return (
    <div
      ref={viewportRef}
      className={cn('relative flex-1 min-h-0 overflow-hidden', className)}
    >
      <div
        ref={trackRef}
        className={cn('flex flex-col will-change-transform', gapClass)}
      >
        <div
          ref={primaryRef}
          className={cn('flex flex-col', gapClass)}
        >
          {children}
        </div>
        <div
          ref={cloneRef}
          aria-hidden="true"
          className={cn('hidden flex-col', gapClass)}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
