import type { ResponseVideoCollectModel } from '@vtsuru/api/generated'
import {
  getVideoCollectLifecycleLabel,
  getVideoCollectLifecycleState,
  getVideoCollectLifecycleTone,
} from '@vtsuru/shared'
import {
  Button,
  cn,
  Progress,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  SurfaceCard,
} from '@vtsuru/ui'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Radio,
  Sparkles,
  Trophy,
  User,
  Video,
} from 'lucide-react'

import { formatVideoDuration } from './utils'

interface VideoCollectListHeaderProps {
  table: ResponseVideoCollectModel
  acceptedCount: number
  totalDuration: number
  watchedCount: number
  progressPercentage: number
  isAllWatched: boolean
  isOwner: boolean
  autoSyncObs: boolean
  onToggleObsSync: () => void
  onOpenManageDetail: () => void
  onOpenSubmitPage: () => void
}

export function VideoCollectListHeader({
  table,
  acceptedCount,
  totalDuration,
  watchedCount,
  progressPercentage,
  isAllWatched,
  isOwner,
  autoSyncObs,
  onToggleObsSync,
  onOpenManageDetail,
  onOpenSubmitPage,
}: VideoCollectListHeaderProps) {
  const lifecycle = getVideoCollectLifecycleState(table)
  const isCollecting = lifecycle === 'active'
  const lifecycleLabel = getVideoCollectLifecycleLabel(lifecycle)
  const lifecycleTone = getVideoCollectLifecycleTone(lifecycle)

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <User className="size-3.5" />
            <span>{table.owner.name} 的视频征集</span>
          </div>
          <div className="flex items-center flex-wrap gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight min-w-0 break-words">{table.name}</h1>
            <StatusBadge tone={lifecycleTone}>{lifecycleLabel}</StatusBadge>
          </div>
          {table.description ? (
            <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl break-words">
              {table.description}
            </p>
          ) : null}
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {isOwner ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={onOpenManageDetail}
              >
                <ArrowLeft className="size-3.5" />
                审核后台
              </Button>
              <SimpleTooltip content="开启后，切播、播放或抽中视频时自动同步到 OBS 视频征集角标">
                <Button
                  type="button"
                  variant={autoSyncObs ? 'default' : 'outline'}
                  onClick={onToggleObsSync}
                >
                  <Radio className="size-3.5" />
                  {autoSyncObs ? 'OBS 联动已开启' : 'OBS 角标联动'}
                </Button>
              </SimpleTooltip>
            </>
          ) : null}

          {isCollecting ? (
            <Button
              type="button"
              variant="brand"
              onClick={onOpenSubmitPage}
            >
              推荐视频
              <ArrowRight className="size-3.5" />
            </Button>
          ) : null}
        </div>
      </header>

      <section
        className="my-6 grid grid-cols-2 lg:grid-cols-4 gap-3"
        aria-label="征集统计与观看进度"
      >
        <StatMetric
          label="通过视频"
          value={acceptedCount}
          icon={<Video className="size-4 text-primary" />}
        />
        <StatMetric
          label="总时长"
          value={formatVideoDuration(totalDuration)}
          icon={<Clock className="size-4 text-sky-500" />}
        />
        <StatMetric
          label="已观看"
          value={`${watchedCount} / ${acceptedCount}`}
          icon={<CheckCircle2 className="size-4 text-emerald-500" />}
        />
        <SurfaceCard
          padding="sm"
          className={cn(
            'flex flex-col justify-between gap-2',
            isAllWatched && 'border-emerald-500/50 bg-emerald-500/5',
          )}
        >
          <div className="flex-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-medium min-w-0">
              {isAllWatched ? (
                <Trophy className="size-4 text-primary shrink-0" />
              ) : (
                <Sparkles className="size-4 text-primary shrink-0" />
              )}
              <span className="truncate">观看进度</span>
            </div>
            <strong className="font-mono tabular-nums font-bold">{progressPercentage}%</strong>
          </div>
          <Progress value={progressPercentage} />
        </SurfaceCard>
      </section>
    </>
  )
}
