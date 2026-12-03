import { useQuery } from '@tanstack/react-query'
import { SongPlatform, type ResponseSongModel } from '@vtsuru/api/generated'
import { findActiveLyricIndex } from '@vtsuru/shared'
import {
  Badge,
  Button,
  Empty,
  FormField,
  Input,
  NumberField,
  ScrollArea,
  SettingRow,
  Slider,
  Spin,
  SurfaceCard,
} from '@vtsuru/ui'
import { AudioLines, FolderOpen, Pause, Play, RotateCcw, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ComponentProps } from 'react'

import type { LiveRequestItem } from '../types'
import { BilibiliAccompanimentParts } from './BilibiliAccompanimentParts'
import {
  DesktopAccompanimentDirectories,
  useDesktopAccompaniments,
} from './DesktopAccompanimentDirectories'
import { KaraokeAudioSettings } from './KaraokeAudioSettings'
import { KaraokeSongSave } from './KaraokeSongSave'
import {
  boundAccompaniment,
  platformLabels,
  searchAccompaniments,
  type Accompaniment,
} from './requests'
import { useKaraokePlayback } from './useKaraokePlayback'

type Player = ReturnType<typeof useKaraokePlayback>

function formatTime(seconds: number) {
  const time = Math.max(0, Math.floor(seconds))
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`
}

function AccompanimentList({
  request,
  player,
  isDemoMode,
}: {
  request: LiveRequestItem
  player: Player
  isDemoMode: boolean
}) {
  const [keyword, setKeyword] = useState(request.songName)
  const [search, setSearch] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const desktop = useDesktopAccompaniments()
  const searchId = useId()
  const searchQuery = useQuery({
    queryKey: ['karaoke', 'accompaniments', request.song?.author, search, isDemoMode],
    queryFn: ({ signal }) =>
      isDemoMode ? [] : searchAccompaniments(search, request.song?.author.join(' '), signal),
    enabled: Boolean(search),
    staleTime: 60_000,
  })
  const linked = boundAccompaniment(request.song)
  const candidates = [
    ...(linked ? [linked] : []),
    ...desktop.match(keyword),
    ...(searchQuery.data ?? []),
  ]
  return (
    <div className="min-w-0 space-y-3">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setSearch(keyword.trim())
        }}
      >
        <FormField
          label="伴奏搜索"
          htmlFor={searchId}
        >
          <div className="flex flex-wrap gap-2">
            <Input
              id={searchId}
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              className="min-w-0 flex-1 basis-32"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={!keyword.trim()}
            >
              <Search /> 搜索
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => file.current?.click()}
              disabled={player.loading}
            >
              <FolderOpen /> 本地伴奏
            </Button>
          </div>
        </FormField>
      </form>
      <DesktopAccompanimentDirectories desktop={desktop} />
      <Input
        type="file"
        ref={file}
        hidden
        accept="audio/*,.flac,.m4a,.ogg,.opus,.wav"
        aria-label="选择本地伴奏"
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0]
          if (selected) player.playFile(selected)
          event.currentTarget.value = ''
        }}
      />
      {searchQuery.isFetching && <Spin />}
      {searchQuery.isError && (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          伴奏搜索失败，请重试。
        </p>
      )}
      {searchQuery.isSuccess && !candidates.length && <Empty title="未找到伴奏" />}
      <ScrollArea className="[&>[data-slot=scroll-area-viewport]]:max-h-60">
        <div className="space-y-1.5">
          {candidates.map((candidate) => (
            <Candidate
              key={candidate.key}
              candidate={candidate}
              player={player}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}

function Candidate({ candidate, player }: { candidate: Accompaniment; player: Player }) {
  const bvid =
    candidate.platform === SongPlatform.Bilibili ? candidate.sourceId?.split(':')[0] : undefined
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{candidate.name}</div>
          {candidate.artist && (
            <div className="truncate text-muted-foreground">{candidate.artist}</div>
          )}
        </div>
        <Badge variant="outline">{platformLabels[candidate.platform]}</Badge>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`播放 ${candidate.name}`}
          onClick={() => void player.play(candidate)}
          disabled={player.loading}
        >
          <Play />
        </Button>
      </div>
      {bvid && (
        <BilibiliAccompanimentParts
          candidate={candidate}
          bvid={bvid}
          disabled={player.loading}
          onPlay={(source) => void player.play(source)}
        />
      )}
    </div>
  )
}

function LyricTimeline({ player }: { player: Player }) {
  const active = useRef<HTMLDivElement>(null)
  const index = findActiveLyricIndex(player.lines, player.clock.position * 1000 + player.offset)
  useEffect(() => {
    if (index < 0) return
    const row = active.current
    const viewport = row?.closest('[data-slot="scroll-area-viewport"]')
    if (row && viewport) {
      const bounds = viewport.getBoundingClientRect()
      const line = row.getBoundingClientRect()
      if (line.top < bounds.top) viewport.scrollTop += line.top - bounds.top
      if (line.bottom > bounds.bottom) viewport.scrollTop += line.bottom - bounds.bottom
    }
  }, [index])
  const id = useId()
  return (
    <div className="min-w-0 space-y-2.5">
      <FormField
        label="歌词偏移（毫秒）"
        htmlFor={id}
      >
        <NumberField
          id={id}
          value={player.offset}
          min={-60000}
          max={60000}
          step={100}
          className="w-32"
          onValueChange={(value) => {
            if (value !== null && Math.abs(value) <= 60000) player.setLyricOffset(value)
          }}
        />
      </FormField>
      <ScrollArea className="h-48 rounded-md border border-border bg-muted/25">
        {player.lyricsQuery.isPending && <Spin className="m-4" />}
        {player.lyricsQuery.isError && (
          <Empty
            title="歌词加载失败"
            action={
              <Button
                variant="outline"
                onClick={() => void player.lyricsQuery.refetch()}
              >
                重试
              </Button>
            }
          />
        )}
        {player.lyricsQuery.isSuccess && !player.lines.length && (
          <Empty title="没有可用的同步歌词" />
        )}
        {player.lines.map((line, i) => (
          <div
            key={line.timeMs}
            ref={i === index ? active : undefined}
          >
            <Button
              variant={i === index ? 'secondary' : 'ghost'}
              aria-current={i === index ? 'true' : undefined}
              className="h-auto min-h-control-sm w-full justify-start whitespace-normal py-1.5 text-left"
              onClick={() => player.seek((line.timeMs - player.offset) / 1000)}
            >
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {formatTime(line.timeMs / 1000)}
              </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {line.text}
                {line.translation && (
                  <span className="block text-muted-foreground">{line.translation}</span>
                )}
              </span>
            </Button>
          </div>
        ))}
      </ScrollArea>
    </div>
  )
}

function Transport({ player }: { player: Player }) {
  const { position, duration, playing } = player.clock
  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/25 p-3">
      <div className="flex items-center gap-2">
        <Button
          variant="brand"
          size="icon-sm"
          aria-label={playing ? '暂停伴奏' : '继续播放伴奏'}
          disabled={!player.source}
          onClick={() => void player.toggle()}
        >
          {playing ? <Pause /> : <Play />}
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="从头定位"
          disabled={!player.source}
          onClick={() => player.seek(0)}
        >
          <RotateCcw />
        </Button>
        <span className="min-w-0 flex-1 truncate font-medium">
          {player.source?.name ?? '未选择伴奏'}
        </span>
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {formatTime(position)} / {formatTime(duration)}
        </span>
      </div>
      <Slider
        value={[position]}
        min={0}
        max={duration || 1}
        step={0.1}
        disabled={!duration}
        getAriaLabel={() => '伴奏进度'}
        onValueChange={(values) => {
          const value = typeof values === 'number' ? values : values[0]
          if (value !== undefined) player.seek(value)
        }}
      />
      <SettingRow
        title="伴奏音量"
        variant="none"
      >
        <Slider
          className="min-w-24"
          value={[Math.round(player.volume * 100)]}
          getAriaLabel={() => '伴奏音量'}
          onValueChange={(values) => {
            const value = typeof values === 'number' ? values : values[0]
            if (value !== undefined) player.changeVolume(value / 100)
          }}
        />
      </SettingRow>
    </div>
  )
}

export function KaraokeWorkbench({
  request,
  userId,
  isDemoMode,
  onSaved,
}: {
  request: LiveRequestItem
  userId: number
  isDemoMode: boolean
  onSaved: (song: ResponseSongModel) => void
}) {
  const player = useKaraokePlayback(request, userId, isDemoMode)
  function publish(element: HTMLAudioElement) {
    player.updateClock(element)
    player.sync(undefined, undefined, element)
  }
  const mediaEvents: ComponentProps<'audio'> = {
    onTimeUpdate: (event) => player.updateClock(event.currentTarget),
    onWaiting: (event) => player.sync(undefined, false, event.currentTarget),
    onLoadedMetadata: (event) => publish(event.currentTarget),
    onPlaying: (event) => publish(event.currentTarget),
    onPause: (event) => publish(event.currentTarget),
    onSeeked: (event) => publish(event.currentTarget),
    onEnded: (event) => publish(event.currentTarget),
  }
  return (
    <SurfaceCard
      padding="md"
      className="min-w-0 space-y-3"
    >
      <div className="flex-between flex-wrap gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <AudioLines className="size-4 text-brand" /> 伴奏演唱台
        </h2>
        <KaraokeSongSave
          request={request}
          source={player.source}
          offset={player.offset}
          pitch={player.pitch}
          lyricSource={player.lyricsQuery.data?.source}
          userId={userId}
          isDemoMode={isDemoMode}
          onSaved={onSaved}
        />
      </div>
      <audio
        ref={player.directAudio}
        {...mediaEvents}
      />
      <audio
        ref={player.processedAudio}
        crossOrigin="anonymous"
        {...mediaEvents}
      />
      <Transport player={player} />
      <KaraokeAudioSettings player={player} />
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
        <AccompanimentList
          request={request}
          player={player}
          isDemoMode={isDemoMode}
        />
        <LyricTimeline player={player} />
      </div>
    </SurfaceCard>
  )
}
