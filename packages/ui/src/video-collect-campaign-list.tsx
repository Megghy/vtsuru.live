import {
  getVideoCollectLifecycleLabel,
  getVideoCollectLifecycleState,
  getVideoCollectLifecycleTone,
  videoCollectTimestamp,
} from '@vtsuru/shared'
import { Calendar, Clock, ExternalLink, ListVideo } from 'lucide-react'
import { useEffect, useState } from 'react'

import { buttonVariants } from './primitives/button'
import { StatusBadge } from './status-badge'
import { SurfaceCard } from './surface-card'

interface VideoCollectCampaign {
  id: string
  shortId: string
  name: string
  description: string
  createAt: number
  startAt: number
  endAt: number
  videoCount: number
  maxVideoCount: number
  isFinish: boolean
}

const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })

function CampaignTime({ time }: { time: number }) {
  const date = new Date(videoCollectTimestamp(time))
  return <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>
}

function formatCountdown(target: number, now: number): string {
  const remaining = Math.max(0, Math.ceil((videoCollectTimestamp(target) - now) / 1000))
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(Math.floor(remaining / 3600))}时 ${pad(Math.floor((remaining % 3600) / 60))}分 ${pad(remaining % 60)}秒`
}

function CampaignCard({ item, now }: { item: VideoCollectCampaign; now: number }) {
  const state = getVideoCollectLifecycleState(item, now)
  const upcoming = state === 'upcoming'
  const href = `/video-collect/${encodeURIComponent(item.shortId || item.id)}`
  return (
    <SurfaceCard className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StatusBadge tone={getVideoCollectLifecycleTone(state)}>
            {getVideoCollectLifecycleLabel(state)}
          </StatusBadge>
          <h3 className="min-w-0 wrap-anywhere text-sm font-semibold text-foreground">
            {item.name}
          </h3>
        </div>
        <a
          className={buttonVariants({ variant: 'outline' })}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`打开视频征集：${item.name}`}
        >
          查看征集 <ExternalLink />
        </a>
      </div>
      {item.description && (
        <p className="wrap-anywhere whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
          {item.description}
        </p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Calendar className="size-3.5" />
          创建于 <CampaignTime time={item.createAt} />
        </span>
        {upcoming && (
          <span>
            开放于 <CampaignTime time={item.startAt} />
          </span>
        )}
        <span>
          截止于 <CampaignTime time={item.endAt} />
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2 text-xs text-muted-foreground tabular-nums">
        <span className="inline-flex items-center gap-1">
          <ListVideo className="size-3.5" />
          已占用名额 {item.videoCount} / {item.maxVideoCount}
        </span>
        {state !== 'finished' && (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" />
            {upcoming ? '开放倒计时' : '剩余'}{' '}
            {formatCountdown(upcoming ? item.startAt : item.endAt, now)}
          </span>
        )}
      </div>
    </SurfaceCard>
  )
}

export function VideoCollectCampaignList({ items }: { items: readonly VideoCollectCampaign[] }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <CampaignCard
          key={item.id}
          item={item}
          now={now}
        />
      ))}
    </div>
  )
}
