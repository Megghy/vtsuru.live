import { useQuery } from '@tanstack/react-query'
import { SongPlatform } from '@vtsuru/api/generated'
import { getApiSongListGetNeteaseLyric } from '@vtsuru/api/generated/song-list'
import { findActiveLyricIndex, parseLrc } from '@vtsuru/shared'
import { Button, Slider, SurfaceCard } from '@vtsuru/ui'
import { ChevronDown, ChevronUp, Disc3, Pause, Play, Volume2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { PublicSongItem } from '../../api/types'

function audioTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

function isPlaybackInterrupted(reason: unknown): boolean {
  return reason instanceof DOMException && reason.name === 'AbortError'
}

function usePreviewAudio(url: string) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(100)
  const [error, setError] = useState('')

  useEffect(() => {
    const element = audio.current!
    let active = true
    const updateTime = () => setSeconds(element.currentTime)
    const updateDuration = () =>
      setDuration(Number.isFinite(element.duration) ? element.duration : 0)
    const updatePlaying = () => setPlaying(!element.paused && !element.ended)
    const onError = () => setError('音频加载失败，请检查音频链接')
    element.addEventListener('timeupdate', updateTime)
    element.addEventListener('durationchange', updateDuration)
    element.addEventListener('play', updatePlaying)
    element.addEventListener('pause', updatePlaying)
    element.addEventListener('ended', updatePlaying)
    element.addEventListener('error', onError)
    element.src = url
    void element.play().catch((reason: unknown) => {
      if (!active || isPlaybackInterrupted(reason)) return
      if (!(reason instanceof DOMException && reason.name === 'NotAllowedError')) onError()
    })
    return () => {
      active = false
      element.removeEventListener('timeupdate', updateTime)
      element.removeEventListener('durationchange', updateDuration)
      element.removeEventListener('play', updatePlaying)
      element.removeEventListener('pause', updatePlaying)
      element.removeEventListener('ended', updatePlaying)
      element.removeEventListener('error', onError)
      element.pause()
      element.removeAttribute('src')
      element.load()
    }
  }, [url])

  async function togglePlayback(): Promise<void> {
    const element = audio.current!
    if (!element.paused) {
      element.pause()
      return
    }
    try {
      await element.play()
    } catch (reason) {
      if (!isPlaybackInterrupted(reason)) setError('无法播放此音频')
    }
  }

  function seek(time: number | readonly number[]): void {
    const next = typeof time === 'number' ? time : time[0]
    if (next !== undefined) audio.current!.currentTime = next
  }

  function changeVolume(value: number | readonly number[]): void {
    const next = typeof value === 'number' ? value : value[0]
    if (next === undefined) return
    audio.current!.volume = next / 100
    setVolume(next)
  }

  return { audio, playing, seconds, duration, error, togglePlayback, seek, volume, changeVolume }
}

function PreviewLyrics({ songId, seconds }: { songId: number; seconds: number }) {
  const lyrics = useQuery({
    queryKey: ['public-page', 'song-preview-lyrics', songId],
    staleTime: 600_000,
    queryFn: async ({ signal }) => {
      const result = await getApiSongListGetNeteaseLyric({ id: songId }, { signal })
      return result.code === 200 ? parseLrc(result.data?.lyric, result.data?.tlyric) : []
    },
  }).data
  if (!lyrics?.length) return null
  const line = lyrics[findActiveLyricIndex(lyrics, seconds * 1000)]
  return (
    <div className="min-w-0 space-y-1 text-center text-sm text-muted-foreground">
      <p className="wrap-break-word text-foreground">{line?.text ?? '♪'}</p>
      {line?.translation && <p className="wrap-break-word">{line.translation}</p>}
    </div>
  )
}

interface SongFloatingPlayerProps {
  song: PublicSongItem
  url: string
  minimized: boolean
  onMinimize: () => void
  onClose: () => void
}

export function SongFloatingPlayer({
  song,
  url,
  minimized,
  onMinimize,
  onClose,
}: SongFloatingPlayerProps) {
  const { audio, playing, seconds, duration, error, togglePlayback, seek, volume, changeVolume } =
    usePreviewAudio(url)
  return (
    <section
      aria-label="歌单试听播放器"
      data-site-sticky="bottom"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-30 mx-auto max-w-lg"
    >
      <SurfaceCard
        padding="sm"
        className="pointer-events-auto space-y-2 border-border bg-card shadow-lg"
      >
        <div className="flex items-center gap-2">
          <Disc3
            className="size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{song.name}</p>
            {song.author.length > 0 && (
              <p className="truncate text-xs text-muted-foreground">{song.author.join(' / ')}</p>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={playing ? '暂停试听' : '播放试听'}
            disabled={Boolean(error)}
            onClick={() => void togglePlayback()}
          >
            {playing ? <Pause /> : <Play />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={minimized ? '展开播放器' : '收起播放器'}
            onClick={onMinimize}
          >
            {minimized ? <ChevronUp /> : <ChevronDown />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="关闭试听"
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
        <audio
          ref={audio}
          preload="metadata"
        />
        {error && (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            {error}
          </p>
        )}
        <div
          hidden={minimized || Boolean(error)}
          className="space-y-2"
        >
          <div className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
            <span>{audioTime(seconds)}</span>
            <Slider
              min={0}
              max={duration || 1}
              step={0.1}
              value={[Math.min(seconds, duration)]}
              disabled={!duration}
              getAriaLabel={() => '试听进度'}
              onValueChange={seek}
            />
            <span>{audioTime(duration)}</span>
          </div>
          <div className="flex w-28 items-center gap-2 text-muted-foreground">
            <Volume2
              className="size-3.5 shrink-0"
              aria-hidden="true"
            />
            <Slider
              value={[volume]}
              getAriaLabel={() => '试听音量'}
              onValueChange={changeVolume}
            />
          </div>
          {song.from === SongPlatform.Netease && song.id > 0 && (
            <PreviewLyrics
              songId={song.id}
              seconds={seconds}
            />
          )}
        </div>
      </SurfaceCard>
    </section>
  )
}
