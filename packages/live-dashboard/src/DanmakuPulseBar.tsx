import { Badge, Button, SimpleTooltip, cn } from '@vtsuru/ui'
import { Activity, AlertTriangle, BookmarkPlus, Flame } from 'lucide-react'

import type { DanmakuPulseResult } from './search'

export function DanmakuPulseBar({
  pulse,
  onApplyKeywordFilter,
  onMarkSpike,
}: {
  pulse: DanmakuPulseResult
  onApplyKeywordFilter: (word: string) => void
  onMarkSpike: (label: string) => void
}) {
  const buckets = pulse.buckets ?? []
  const maxBucket = Math.max(4, pulse.peakBucket ?? 0)
  const w = 96
  const h = 18
  const sparklinePoints = buckets
    .map((val, idx) => {
      const x = (idx / Math.max(1, buckets.length - 1)) * w
      const y = h - Math.round((val / maxBucket) * (h - 2)) - 1
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  const alertSet = new Set(pulse.alertWords ?? [])

  const handleMarkSpike = () => {
    const topWord = pulse.hotWords[0]?.word
    const label = topWord ? `弹幕热词：${topWord}` : `弹幕波峰 (${pulse.ratePerMinute}/分)`
    onMarkSpike(label)
  }

  return (
    <div className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border/80 bg-muted/25 px-2.5 py-1 text-[11px]">
      <SimpleTooltip content="近 3 分钟弹幕速率曲线（每 10 秒统计）">
        <div className="flex shrink-0 items-center gap-1.5">
          <Activity
            className={cn(
              'size-3 shrink-0',
              pulse.isSpike ? 'text-amber-500' : 'text-muted-foreground',
            )}
          />
          {buckets.length > 1 && (
            <svg
              width={w}
              height={h}
              viewBox={`0 0 ${w} ${h}`}
              className="shrink-0 overflow-visible"
            >
              <polyline
                points={sparklinePoints}
                fill="none"
                stroke={pulse.isSpike ? '#f59e0b' : 'currentColor'}
                className={pulse.isSpike ? '' : 'text-primary/80'}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <span
            className={cn(
              'font-medium tabular-nums',
              pulse.isSpike ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground',
            )}
          >
            {pulse.ratePerMinute}/分
          </span>
        </div>
      </SimpleTooltip>

      <div className="scrollbar-thin flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {pulse.hotWords.length > 0 ? (
          pulse.hotWords.map((item) => {
            const isAlert = alertSet.has(item.word)
            return (
              <SimpleTooltip
                key={item.word}
                content={`近 1 分钟出现 ${item.count} 次，点击按热词筛选`}
              >
                <Button
                  variant={isAlert ? 'destructive' : 'secondary'}
                  size="xs"
                  className="max-w-36 shrink-0 gap-1"
                  onClick={() => onApplyKeywordFilter(item.word)}
                >
                  {isAlert ? (
                    <AlertTriangle className="size-2.5 shrink-0" />
                  ) : (
                    <Flame className="size-2.5 shrink-0 text-amber-500" />
                  )}
                  <span className="truncate">{item.word}</span>
                  <Badge
                    variant="outline"
                    size="xs"
                    className="tabular-nums"
                  >
                    ×{item.count}
                  </Badge>
                </Button>
              </SimpleTooltip>
            )
          })
        ) : (
          <span className="truncate text-muted-foreground/75">暂无集中刷屏热词</span>
        )}
      </div>

      {(pulse.isSpike || pulse.hotWords.length > 0) && (
        <SimpleTooltip content="记录当前热词或波峰为高光打点">
          <Button
            size="xs"
            variant={pulse.isSpike ? 'secondary' : 'ghost'}
            className={cn(
              'shrink-0 gap-1',
              pulse.isSpike ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground',
            )}
            onClick={handleMarkSpike}
          >
            <BookmarkPlus className="size-3" />
            <span>{pulse.isSpike ? '波峰打点' : '打点'}</span>
          </Button>
        </SimpleTooltip>
      )}
    </div>
  )
}
