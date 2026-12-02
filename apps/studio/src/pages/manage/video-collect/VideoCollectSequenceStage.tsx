import type { ReponseVideoCollectVideo } from '@vtsuru/api/generated'
import { Button, cn } from '@vtsuru/ui'
import { ArrowLeft, ArrowRight, Play, PlayCircle, RotateCcw, Video } from 'lucide-react'

import { formatVideoDuration, normalizeBiliCoverUrl } from './utils'
import { VideoCollectResultCard } from './VideoCollectResultCard'

interface VideoCollectSequenceStageProps {
  acceptedVideos: ReponseVideoCollectVideo[]
  sequenceVideo?: ReponseVideoCollectVideo
  sequenceIndex: number
  watchedIds: string[]
  watchedCount: number
  watchedDuration: number
  canPushObs: boolean
  onPrev: () => void
  onSkip: () => void
  onOpenCurrent: () => void
  onPlayCurrent: () => void
  onPushToObs: (item: ReponseVideoCollectVideo) => void
  onToggleWatched: (bvid: string) => void
  onSetIndex: (idx: number) => void
  onRestart: () => void
}

export function VideoCollectSequenceStage({
  acceptedVideos,
  sequenceVideo,
  sequenceIndex,
  watchedIds,
  watchedCount,
  watchedDuration,
  canPushObs,
  onPrev,
  onSkip,
  onOpenCurrent,
  onPlayCurrent,
  onPushToObs,
  onToggleWatched,
  onSetIndex,
  onRestart,
}: VideoCollectSequenceStageProps) {
  if (!sequenceVideo) {
    return (
      <div className="text-center py-16 space-y-3">
        <h3 className="text-lg font-bold">本轮征集视频已全部浏览完毕</h3>
        <p className="text-xs text-muted-foreground">
          已累计观看 {watchedCount} 个视频，总观看时长 {formatVideoDuration(watchedDuration)}
        </p>
        <Button
          type="button"
          variant="brand"
          className="mt-2 mx-auto"
          onClick={onRestart}
        >
          <RotateCcw className="size-3.5" />
          从头再看一轮
        </Button>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex-between flex-wrap gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5 font-mono tabular-nums">
          <PlayCircle className="size-3.5 text-primary" />
          <span>当前视频</span>
          <strong className="text-foreground">
            {sequenceIndex + 1} / {acceptedVideos.length}
          </strong>
        </div>
        <span className="text-[11px] hidden sm:inline">左右方向键切换 / 空格键打开播放</span>
      </div>

      <VideoCollectResultCard
        key={`seq-${sequenceVideo.info.bvid}`}
        item={sequenceVideo}
        index={sequenceIndex}
        presentation="plain"
        featured
        revealed
        watched={watchedIds.includes(sequenceVideo.info.bvid ?? '')}
        canPushObs={canPushObs}
        onSelect={onOpenCurrent}
        onPlay={onPlayCurrent}
        onPushToObs={() => onPushToObs(sequenceVideo)}
        onToggleWatched={() => {
          if (sequenceVideo.info.bvid) onToggleWatched(sequenceVideo.info.bvid)
        }}
      />

      <div className="flex-center flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={sequenceIndex === 0}
          onClick={onPrev}
        >
          <ArrowLeft className="size-3.5" />
          上一个
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={onSkip}
        >
          跳过
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onPlayCurrent}
        >
          <Play className="size-3.5" />
          站内播放
        </Button>
        <Button
          type="button"
          variant="brand"
          onClick={onOpenCurrent}
        >
          在 B 站打开并继续
          <ArrowRight className="size-3.5" />
        </Button>
      </div>

      <div className="space-y-2 pt-4 border-t border-border/60">
        <div className="text-xs font-semibold text-muted-foreground">播放列表</div>
        <div className="flex gap-2 overflow-x-auto scrollbar-thin pb-2">
          {acceptedVideos.map((item, idx) => {
            const bvid = item.info.bvid ?? ''
            const cover = normalizeBiliCoverUrl(item.video.cover)
            const isCurrent = idx === sequenceIndex
            const isWatched = watchedIds.includes(bvid)
            return (
              <Button
                key={`strip-${bvid}-${idx}`}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onSetIndex(idx)}
                className={cn(
                  'h-auto p-1.5 pr-2.5 flex items-center gap-2 text-left shrink-0 font-normal',
                  isCurrent && 'border-primary bg-primary/5',
                  isWatched && 'opacity-60',
                )}
              >
                <span className="font-mono tabular-nums text-[11px] text-muted-foreground w-4 text-center">
                  {idx + 1}
                </span>
                {cover ? (
                  <img
                    src={cover}
                    alt={item.video.title}
                    referrerPolicy="no-referrer"
                    className="size-8 rounded object-cover bg-muted shrink-0"
                  />
                ) : (
                  <div className="size-8 rounded bg-muted flex-center shrink-0 text-muted-foreground">
                    <Video className="size-3.5" />
                  </div>
                )}
                <div className="flex flex-col text-xs max-w-32 min-w-0">
                  <span className="truncate font-medium">{item.video.title}</span>
                  <span className="font-mono tabular-nums text-[10px] text-muted-foreground">
                    {formatVideoDuration(item.video.length)}
                  </span>
                </div>
              </Button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
