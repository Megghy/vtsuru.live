import { useQuery } from '@tanstack/react-query'
import { Badge, Button, confirm, Empty, Slider } from '@vtsuru/ui'
import { History, Pause, Play, Plus, RotateCcw, SkipForward, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'

import { SectionCard } from '../components/SectionCard'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import {
  desktopMusicPlayer,
  reportMusicError,
  type DesktopMusicTrack,
  useDesktopMusicPlayer,
} from '../stores/musicPlayerStore'
import { isPlayableLibrarySong, siteMusicLibraryOptions } from '../stores/musicSiteLibrary'

function formatPosition(seconds: number): string {
  const wholeSeconds = Math.floor(seconds)
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`
}

function formatHistoryTime(time: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(time)
}

export function MusicTrackRow({
  track,
  queueId,
  requester,
  pinned,
  action,
}: {
  track: DesktopMusicTrack
  queueId?: string
  requester?: string
  pinned?: boolean
  action?: ReactNode
}) {
  const player = desktopMusicPlayer.getState()
  const play = () => {
    const result = queueId ? player.playFromQueue(queueId) : player.playNow(track)
    void result.catch(reportMusicError)
  }
  return (
    <li className="flex items-center justify-between gap-2 rounded border border-border px-3 py-1.5">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 font-medium">
          <span className="truncate">{track.title}</span>
          {pinned && <Badge variant="secondary">置顶</Badge>}
        </div>
        {(track.artist || requester) && (
          <div className="truncate text-muted-foreground">
            {[track.artist, requester].filter(Boolean).join(' · ')}
          </div>
        )}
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
        {action}
      </div>
    </li>
  )
}

export function MusicPlayerSection() {
  const accountId = useDesktopAuth((state) => state.account?.id)
  const demo = useDesktopAuth((state) => state.isDemoMode)
  const { data: hasIdleSongs } = useQuery({
    ...siteMusicLibraryOptions(accountId),
    enabled: Boolean(accountId && !demo),
    select: (songs) => songs?.some(isPlayableLibrarySong) ?? false,
  })
  const {
    current,
    queue,
    history,
    playing,
    position,
    duration,
    loading,
    seek,
    next,
    toggle,
    append,
    clearHistory,
  } = useDesktopMusicPlayer((state) => state)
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
              disabled={loading || (!current && !queue.length && !hasIdleSongs)}
              onClick={() => void toggle().catch(reportMusicError)}
            >
              {playing ? <Pause /> : <Play />}
              {loading ? '载入中' : playbackLabel}
            </Button>
            <Button
              variant="outline"
              disabled={!queue.length && !hasIdleSongs}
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
                requester={entry.requester}
                pinned={entry.pinned}
              />
            ))}
          </ol>
        ) : (
          <Empty description="可从搜索结果或本地曲库添加曲目" />
        )}
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex items-center gap-1.5 font-medium">
            <History className="size-4" /> 播放历史 ({history.length})
          </div>
          <Button
            variant="ghost"
            disabled={!history.length}
            onClick={async () => {
              if (await confirm({ title: '清空播放历史？', confirmText: '清空' })) {
                await clearHistory().catch(reportMusicError)
              }
            }}
          >
            清空
          </Button>
        </div>
        {history.length ? (
          <ol
            className="flex max-h-60 flex-col gap-1.5 overflow-y-auto"
            aria-label="播放历史"
          >
            {history.map((entry) => {
              const { track } = entry
              return (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded border border-border px-3 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{entry.title}</div>
                    <div className="truncate text-muted-foreground">
                      {entry.status === 'played' ? '已播放' : '已取消'} ·{' '}
                      {formatHistoryTime(entry.time)}
                      {entry.requester && ` · ${entry.requester}`}
                      {entry.artist && ` · ${entry.artist}`}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    disabled={!track}
                    onClick={() => {
                      if (track) void append(track).catch(reportMusicError)
                    }}
                  >
                    <RotateCcw /> 再次加入
                  </Button>
                </li>
              )
            })}
          </ol>
        ) : (
          <Empty description="播放或移除曲目后会显示在这里" />
        )}
      </div>
    </SectionCard>
  )
}
