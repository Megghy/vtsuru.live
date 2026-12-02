import type { ReponseVideoCollectVideo } from '@vtsuru/api/generated'
import { Button, cn, SimpleTooltip } from '@vtsuru/ui'
import { ArrowRight, CheckCircle2, History, Play, Shuffle, Sparkles, Video } from 'lucide-react'

import { normalizeBiliCoverUrl } from './utils'
import { VideoCollectResultCard } from './VideoCollectResultCard'

interface VideoCollectDrawStageProps {
  acceptedVideos: ReponseVideoCollectVideo[]
  drawnIds: string[]
  drawnHistory: ReponseVideoCollectVideo[]
  drawnVideo?: ReponseVideoCollectVideo
  drawDisplayVideo?: ReponseVideoCollectVideo
  isDrawing: boolean
  watchedIds: string[]
  canPushObs: boolean
  onDraw: () => void
  onSelectVideo: (item: ReponseVideoCollectVideo) => void
  onPlayVideo: (item: ReponseVideoCollectVideo) => void
  onPushToObs: (item: ReponseVideoCollectVideo) => void
  onToggleWatched: (bvid: string) => void
  onSelectHistory: (item: ReponseVideoCollectVideo) => void
}

export function VideoCollectDrawStage({
  acceptedVideos,
  drawnIds,
  drawnHistory,
  drawnVideo,
  drawDisplayVideo,
  isDrawing,
  watchedIds,
  canPushObs,
  onDraw,
  onSelectVideo,
  onPlayVideo,
  onPushToObs,
  onToggleWatched,
  onSelectHistory,
}: VideoCollectDrawStageProps) {
  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex-between flex-wrap gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5 font-mono tabular-nums">
          <Shuffle className="size-3.5" />
          <span>本轮已抽取</span>
          <strong className="text-foreground">
            {drawnIds.length} / {acceptedVideos.length}
          </strong>
        </div>
        <span className="text-[11px] hidden sm:inline">按空格键快捷抽取</span>
      </div>

      <div className={cn('transition-opacity', isDrawing && 'opacity-80 scale-[0.99]')}>
        {drawDisplayVideo ? (
          <VideoCollectResultCard
            key={`draw-${drawDisplayVideo.info.bvid}`}
            item={drawDisplayVideo}
            index={Math.max(0, acceptedVideos.indexOf(drawDisplayVideo))}
            presentation="plain"
            featured
            revealed
            watched={watchedIds.includes(drawDisplayVideo.info.bvid ?? '')}
            canPushObs={canPushObs && Boolean(drawnVideo)}
            onSelect={() => {
              if (drawnVideo) onSelectVideo(drawnVideo)
            }}
            onPlay={() => {
              if (drawnVideo) onPlayVideo(drawnVideo)
            }}
            onPushToObs={() => {
              if (drawnVideo) onPushToObs(drawnVideo)
            }}
            onToggleWatched={() => {
              if (drawnVideo?.info.bvid) onToggleWatched(drawnVideo.info.bvid)
            }}
          />
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={onDraw}
            className="w-full h-auto aspect-video rounded-xl border-2 border-dashed border-border/80 hover:border-primary/50 bg-muted/20 hover:bg-muted/40 flex-col-center gap-2 text-muted-foreground hover:text-foreground p-6"
          >
            <div className="size-12 rounded-full bg-primary/10 text-primary flex-center">
              <Sparkles className="size-6" />
            </div>
            <strong className="text-sm text-foreground">点击开始随机抽取</strong>
            <span className="text-xs text-muted-foreground">或按键盘空格键</span>
          </Button>
        )}
      </div>

      <div className="flex-center flex-wrap gap-2.5 pt-1">
        {drawnVideo ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => onPlayVideo(drawnVideo)}
            >
              <Play className="size-3.5" />
              站内播放
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onSelectVideo(drawnVideo)}
            >
              在 B 站打开
              <ArrowRight className="size-3.5" />
            </Button>
          </>
        ) : null}
        <Button
          type="button"
          size="lg"
          variant="brand"
          disabled={isDrawing}
          className="px-7"
          onClick={onDraw}
        >
          <Sparkles className="size-4" />
          {drawnVideo ? '继续抽取下一个' : '开始抽取'}
        </Button>
      </div>

      {drawnHistory.length > 0 ? (
        <div className="space-y-2 pt-4 border-t border-border/60">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
            <History className="size-3.5" />
            <span>抽取历史 ({drawnHistory.length})</span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto scrollbar-thin pb-2">
            {drawnHistory.map((histItem) => {
              const bvid = histItem.info.bvid ?? ''
              const cover = normalizeBiliCoverUrl(histItem.video.cover)
              const isWatched = watchedIds.includes(bvid)
              const isActive = drawnVideo?.info.bvid === bvid
              return (
                <div
                  key={`hist-${bvid}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectHistory(histItem)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectHistory(histItem)
                    }
                  }}
                  className={cn(
                    'flex items-center gap-2 p-1.5 pr-2 rounded-lg border border-border/80 bg-card hover:border-primary/50 cursor-pointer shrink-0 transition-colors',
                    isActive && 'border-primary bg-primary/5',
                  )}
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={histItem.video.title}
                      referrerPolicy="no-referrer"
                      className="size-9 rounded object-cover bg-muted shrink-0"
                    />
                  ) : (
                    <div className="size-9 rounded bg-muted flex-center shrink-0 text-muted-foreground">
                      <Video className="size-4" />
                    </div>
                  )}
                  <div className="flex flex-col text-xs max-w-36 min-w-0">
                    <span className="font-medium truncate">{histItem.video.title}</span>
                    <span className="text-[11px] text-muted-foreground truncate">
                      {histItem.info.senders[0]?.sender || histItem.video.ownerName}
                    </span>
                  </div>
                  <SimpleTooltip content={isWatched ? '标为未看' : '标为已看'}>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      className="shrink-0"
                      aria-label={isWatched ? '标为未看' : '标为已看'}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (bvid) onToggleWatched(bvid)
                      }}
                    >
                      <CheckCircle2
                        className={cn(
                          'size-3.5',
                          isWatched ? 'text-primary' : 'text-muted-foreground opacity-50',
                        )}
                      />
                    </Button>
                  </SimpleTooltip>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
