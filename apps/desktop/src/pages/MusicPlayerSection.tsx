import { Button, Empty, Slider } from '@vtsuru/ui'
import { Pause, Play, Plus, SkipForward, Trash2 } from 'lucide-react'

import { SectionCard } from '../components/SectionCard'
import {
  desktopMusicPlayer,
  reportMusicError,
  type DesktopMusicTrack,
  useDesktopMusicPlayer,
} from '../stores/musicPlayerStore'

function formatPosition(seconds: number): string {
  const wholeSeconds = Math.floor(seconds)
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`
}

export function MusicTrackRow({ track, queueId }: { track: DesktopMusicTrack; queueId?: string }) {
  const player = desktopMusicPlayer.getState()
  const play = () => {
    const result = queueId ? player.playFromQueue(queueId) : player.playNow(track)
    void result.catch(reportMusicError)
  }
  return (
    <li className="flex items-center justify-between gap-2 rounded border border-border px-3 py-1.5">
      <div className="min-w-0">
        <div className="truncate font-medium">{track.title}</div>
        {track.artist && <div className="truncate text-muted-foreground">{track.artist}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          aria-label={`播放 ${track.title}`}
          onClick={play}
        >
          <Play /> 播放
        </Button>
        <Button
          variant="ghost"
          aria-label={`${queueId ? '移出队列' : '加入队列'} ${track.title}`}
          onClick={() =>
            void (queueId ? player.remove(queueId) : player.append(track)).catch(reportMusicError)
          }
        >
          {queueId ? <Trash2 /> : <Plus />}
          {queueId ? '移除' : '加入队列'}
        </Button>
      </div>
    </li>
  )
}

export function MusicPlayerSection() {
  const { current, queue, playing, position, duration, loading, seek, next, toggle } =
    useDesktopMusicPlayer((state) => state)
  const playbackLabel = playing ? '暂停' : '播放'
  return (
    <SectionCard title="音乐播放器">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div
            className="min-w-0"
            aria-live="polite"
          >
            <div className="truncate font-medium">{current?.title ?? '暂无播放曲目'}</div>
            {current?.artist && <div className="text-muted-foreground">{current.artist}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              disabled={loading || (!current && !queue.length)}
              onClick={() => void toggle().catch(reportMusicError)}
            >
              {playing ? <Pause /> : <Play />}
              {loading ? '载入中' : playbackLabel}
            </Button>
            <Button
              variant="outline"
              disabled={!queue.length}
              onClick={() => void next().catch(reportMusicError)}
            >
              <SkipForward /> 下一首
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-3 tabular-nums text-muted-foreground">
          <span>{formatPosition(position)}</span>
          <Slider
            disabled={!duration}
            value={[Math.floor(position)]}
            max={Math.max(1, Math.floor(duration))}
            getAriaLabel={() => '播放进度'}
            onValueChange={(value) => seek(Array.isArray(value) ? (value[0] ?? 0) : value)}
          />
          <span>{formatPosition(duration)}</span>
        </div>
        <div className="font-medium">待播队列 ({queue.length})</div>
        {queue.length ? (
          <ol
            className="flex max-h-60 flex-col gap-1.5 overflow-y-auto"
            aria-label="待播队列"
          >
            {queue.map((entry) => (
              <MusicTrackRow
                key={entry.id}
                track={entry.track}
                queueId={entry.id}
              />
            ))}
          </ol>
        ) : (
          <Empty description="可从搜索结果或本地曲库添加曲目" />
        )}
      </div>
    </SectionCard>
  )
}
