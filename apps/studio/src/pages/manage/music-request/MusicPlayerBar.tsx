import { Button, Slider, SurfaceCard } from '@vtsuru/ui'
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react'

import {
  formatAudioTime,
  getPlatformLabel,
  type RepeatMode,
  type SongModel,
  type WaitingMusicItem,
} from './types'

export function MusicPlayerBar({
  activeSong,
  currentWaiting,
  isPlayingOrderMusic,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  repeat,
  shuffle,
  onTogglePlayPause,
  onPrevious,
  onNext,
  onCycleRepeat,
  onToggleShuffle,
  onToggleMute,
  onVolumeChange,
  onSeekPct,
}: {
  activeSong: SongModel | null
  currentWaiting: WaitingMusicItem | null
  isPlayingOrderMusic: boolean
  isPlaying: boolean
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  repeat: RepeatMode
  shuffle: boolean
  onTogglePlayPause: () => void
  onPrevious: () => void
  onNext: () => void
  onCycleRepeat: () => void
  onToggleShuffle: () => void
  onToggleMute: () => void
  onVolumeChange: (nextVolume: number) => void
  onSeekPct: (pct: number) => void
}) {
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
  const repeatLabel =
    repeat === 'repeat-one' ? '单曲循环' : repeat === 'repeat-all' ? '列表循环' : '播完停止'

  return (
    <SurfaceCard
      padding="md"
      className="space-y-2.5"
    >
      <div className="flex-between flex-wrap gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>{isPlayingOrderMusic ? '观众点歌插播' : '曲库播放器'}</span>
            {activeSong ? (
              <span>
                · {getPlatformLabel(activeSong.from)}
                {currentWaiting ? ` · 点歌人：${currentWaiting.from.name}` : ''}
              </span>
            ) : null}
          </div>
          <div className="text-sm font-semibold text-foreground truncate">
            {activeSong
              ? `${activeSong.name}${activeSong.author.length > 0 ? ` - ${activeSong.author.join(' / ')}` : ''}`
              : '当前未在播放，点击播放按钮开始'}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="上一首"
            onClick={onPrevious}
          >
            <SkipBack className="size-3.5" />
          </Button>
          <Button
            variant="brand"
            onClick={onTogglePlayPause}
          >
            {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {isPlaying ? '暂停' : '播放'}
          </Button>
          <Button
            variant="outline"
            onClick={onNext}
          >
            <SkipForward className="size-3.5" />
            切歌
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={repeatLabel}
            onClick={onCycleRepeat}
          >
            {repeat === 'repeat-one' ? (
              <Repeat1 className="size-3.5 text-brand" />
            ) : (
              <Repeat
                className={`size-3.5 ${repeat === 'repeat-all' ? 'text-brand' : 'text-muted-foreground'}`}
              />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="随机播放"
            onClick={onToggleShuffle}
          >
            <Shuffle className={`size-3.5 ${shuffle ? 'text-brand' : 'text-muted-foreground'}`} />
          </Button>
          <div className="flex items-center gap-1.5 pl-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={muted ? '取消静音' : '静音'}
              onClick={onToggleMute}
            >
              {muted || volume === 0 ? (
                <VolumeX className="size-3.5 text-muted-foreground" />
              ) : (
                <Volume2 className="size-3.5" />
              )}
            </Button>
            <div className="w-24">
              <Slider
                min={0}
                max={100}
                value={muted ? 0 : Math.round(volume * 100)}
                onValueChange={(val) => {
                  const pct = Array.isArray(val) ? (val[0] ?? 50) : val
                  onVolumeChange(pct / 100)
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground tabular-nums">
        <span className="w-10 text-right">{formatAudioTime(currentTime)}</span>
        <div className="flex-1">
          <Slider
            min={0}
            max={100}
            value={Math.round(progressPct)}
            disabled={!activeSong || duration <= 0}
            onValueChange={(val) => {
              const pct = Array.isArray(val) ? (val[0] ?? 0) : val
              onSeekPct(pct)
            }}
          />
        </div>
        <span className="w-10">{formatAudioTime(duration)}</span>
      </div>
    </SurfaceCard>
  )
}
