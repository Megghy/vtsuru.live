import { fetchObsSongList } from '@vtsuru/api'
import {
  DEMO_PICKER_SONGS,
  filterPickerSongs,
  isSafeHttpUrl,
  readSongDraw,
  type PickerSongItem,
  type SongDrawRecord,
} from '@vtsuru/shared'
import { Badge, cn, OverlaySurface } from '@vtsuru/ui/lite'
import { Music2 } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { readBool, readNum, readStr } from '../lib/obs-params'
import { playWebAudioChime } from './web-audio-chime'
import {
  getWidgetThemeSurfaceClass,
  parseWidgetTheme,
  useWidgetGoogleFont,
  type ObsWidgetRenderProps,
} from './widget-types'

export function SongPickerWidget({
  config,
  runtime,
  userId,
  mock,
  subscribeAction,
}: ObsWidgetRenderProps) {
  const title = readStr(config, ['title'], '歌单曲库')
  const mode = readStr(config, ['mode'], 'marquee')
  const accent = readStr(config, ['accentColor'], '#38bdf8')
  const theme = parseWidgetTheme(config.theme)
  const font = useWidgetGoogleFont(readStr(config, ['fontFamily'], ''))
  const [remoteSongs, setRemoteSongs] = useState<PickerSongItem[]>([])
  const { rollingSong, revealed } = useSongReveal(runtime.lastDraw, subscribeAction)
  const useDemoSongs = mock || readBool(config, ['useDemoSongs'], false)
  const filter = {
    selectedLanguage: readStr(config, ['selectedLanguage'], ''),
    selectedTag: readStr(config, ['selectedTag'], ''),
    skipDisabled: readBool(config, ['skipDisabled'], true),
  }
  const source = useDemoSongs ? DEMO_PICKER_SONGS : remoteSongs
  const songs = filterPickerSongs(source, filter).slice(0, 120)

  useEffect(() => {
    if (useDemoSongs || !userId || Number(userId) <= 0) return
    const controller = new AbortController()
    void fetchObsSongList(userId, controller.signal)
      .then(setRemoteSongs)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.error('Failed to load OBS song list', error)
      })
    return () => controller.abort()
  }, [userId, useDemoSongs])

  return (
    <div
      className={cn(
        'w-full max-w-[540px] overflow-hidden rounded-2xl border p-4 text-slate-50',
        getWidgetThemeSurfaceClass(theme),
      )}
      style={font ? { fontFamily: font } : undefined}
    >
      <header className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <span className="truncate text-sm font-bold">{title}</span>
        </div>
        <Badge
          variant="secondary"
          className="shrink-0 border-white/15 bg-white/10 text-slate-200"
        >
          {mode === 'gacha' ? '盲抽揭晓' : '滚动曲库'}
        </Badge>
      </header>
      {mode === 'marquee' ? (
        songs.length ? (
          <div className="space-y-2">
            {(filter.selectedLanguage || filter.selectedTag) && (
              <div className="text-[10px] text-slate-400">
                {[filter.selectedLanguage, filter.selectedTag && `#${filter.selectedTag}`]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
            <div className="overflow-hidden">
              <div
                className={cn('flex w-max gap-2', songs.length > 5 && 'obs-song-marquee')}
                style={{
                  animationDuration: `${Math.max(12, (songs.length * 2.4) / Math.min(3, Math.max(0.5, readNum(config, ['scrollSpeed'], 1))))}s`,
                }}
              >
                {songs.map((song) => (
                  <SongTile
                    key={song.key}
                    song={song}
                    accent={accent}
                  />
                ))}
                {songs.length > 5 &&
                  songs.map((song) => (
                    <SongTile
                      key={`repeat:${song.key}`}
                      song={song}
                      accent={accent}
                    />
                  ))}
              </div>
            </div>
            <p className="text-right text-[10px] text-slate-400">{songs.length} 首曲目</p>
          </div>
        ) : (
          <div className="py-5 text-center text-xs text-slate-400">
            {useDemoSongs ? '演示曲库为空' : '歌单尚未加载或没有符合筛选条件的歌曲'}
          </div>
        )
      ) : rollingSong ? (
        <div
          className="flex min-h-36 flex-col items-center justify-center gap-2 text-center"
          aria-live="polite"
        >
          <span className="text-[10px] uppercase tracking-[.24em] text-slate-400">正在抽取</span>
          <strong
            className="animate-pulse text-xl"
            style={{ color: accent }}
          >
            {rollingSong.name}
          </strong>
          <span className="text-xs text-slate-400">{rollingSong.author.join(' / ')}</span>
        </div>
      ) : revealed ? (
        <div className="flex min-h-36 items-center gap-4">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/5">
            {revealed.song.cover && isSafeHttpUrl(revealed.song.cover) ? (
              <img
                className="size-full object-cover"
                src={revealed.song.cover}
                alt=""
              />
            ) : (
              <Music2
                className="size-8"
                style={{ color: accent }}
              />
            )}
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-[.22em] text-amber-200">抽中曲目</span>
            <h2 className="mt-1 truncate text-xl font-bold">{revealed.song.name}</h2>
            <p className="mt-1 truncate text-xs text-slate-400">
              {revealed.song.author.join(' / ')}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {[...revealed.song.language, ...revealed.song.tags].slice(0, 4).map((tag) => (
                <Badge
                  key={tag}
                  variant="secondary"
                  className="border-white/10 bg-white/5 text-[9px]"
                >
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
          <OverlaySurface
            overlayStyle="classic"
            padding="none"
            className="ml-auto self-start rounded-full border-amber-400/50 px-2 py-1 text-[10px] font-bold text-amber-200"
          >
            揭晓
          </OverlaySurface>
        </div>
      ) : (
        <div className="flex min-h-36 flex-col items-center justify-center gap-2 text-xs text-slate-400">
          <Music2
            className="size-8"
            style={{ color: accent }}
          />
          <span>等待抽取下一首演唱曲目</span>
        </div>
      )}
      {mode === 'gacha' && (
        <footer className="mt-3 border-t border-white/10 pt-2 text-[10px] text-slate-400">
          {songs.length} 首可抽取{filter.selectedLanguage ? ` · ${filter.selectedLanguage}` : ''}
          {filter.selectedTag ? ` · #${filter.selectedTag}` : ''} · 最近避重{' '}
          {readNum(config, ['avoidRecentCount'], 5)} 首
        </footer>
      )}
    </div>
  )
}

function useSongReveal(
  snapshot: unknown,
  subscribeAction: ObsWidgetRenderProps['subscribeAction'],
) {
  const [rollingSong, setRollingSong] = useState<PickerSongItem | null>(null)
  const [revealed, setRevealed] = useState<SongDrawRecord | null>(null)
  const latest = useRef<SongDrawRecord | null>(null)
  const timer = useRef(0)
  const apply = useEffectEvent((value: unknown) => {
    if (value === null) {
      window.clearTimeout(timer.current)
      setRollingSong(null)
      setRevealed(null)
      return
    }
    const draw = readSongDraw(value)
    if (
      !draw ||
      draw.drawId === latest.current?.drawId ||
      draw.drawnAt < (latest.current?.drawnAt ?? 0)
    )
      return
    latest.current = draw
    window.clearTimeout(timer.current)
    const elapsed = Date.now() - draw.drawnAt
    if (elapsed >= 1800) {
      setRollingSong(null)
      setRevealed(draw)
      return
    }
    const candidates = draw.candidates.length ? draw.candidates : [draw.song]
    let step = Math.floor(Math.max(0, elapsed) / 130)
    setRevealed(null)
    const tick = () => {
      if (step < 14) {
        setRollingSong(candidates[step % candidates.length]!)
        step++
        timer.current = window.setTimeout(tick, Math.round(55 + (step / 14) ** 2 * 150))
      } else {
        setRollingSong(null)
        setRevealed(draw)
        playWebAudioChime(38, 780)
      }
    }
    tick()
  })

  useEffect(() => {
    const frame = requestAnimationFrame(() => apply(snapshot))
    return () => cancelAnimationFrame(frame)
  }, [snapshot])
  useEffect(
    () =>
      subscribeAction?.((action) => {
        if (action.type === 'DRAW_SONG') apply(action)
        if (action.type === 'CLEAR_DRAW') apply(null)
      }),
    [subscribeAction],
  )
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      latest.current = null
    },
    [],
  )
  return { rollingSong, revealed }
}

function SongTile({ song, accent }: { song: PickerSongItem; accent: string }) {
  return (
    <div className="flex min-w-36 max-w-52 items-center gap-2 rounded-xl border border-white/10 bg-white/[.035] px-2.5 py-2">
      <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-white/5">
        {song.cover && isSafeHttpUrl(song.cover) ? (
          <img
            className="size-full object-cover"
            src={song.cover}
            alt=""
          />
        ) : (
          <Music2
            className="size-4"
            style={{ color: accent }}
          />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold">{song.name}</span>
        <span className="block truncate text-[10px] text-slate-400">{song.author.join(' / ')}</span>
      </span>
    </div>
  )
}
