import { getDefaultRealtimeBus } from '@vtsuru/api'
import { findActiveLyricIndex, parseLrc, type ParsedLyricLine } from '@vtsuru/danmaku/engines'
import { cn, OverlaySurface } from '@vtsuru/ui/lite'
import { Music } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import {
  asRecord,
  getOverlayToneClasses,
  parseBoolParam,
  parseNumParam,
  parseOverlayStyle,
  parseStrParam,
  readBool,
  readNum,
  readStr,
} from '../lib/obs-params'

export interface LiveRequestLyricPageProps {
  params: URLSearchParams
}

interface PlaybackSnapshot {
  songTitle: string
  artist: string
  lines: ParsedLyricLine[]
  durationMs: number
  baseTimeMs: number
  receivedPerfMs: number
  isPlaying: boolean
}

const EMPTY_PLAYBACK: PlaybackSnapshot = {
  songTitle: '',
  artist: '',
  lines: [],
  durationMs: 0,
  baseTimeMs: 0,
  receivedPerfMs: 0,
  isPlaying: false,
}

function parsePlaybackPayload(raw: unknown, prev: PlaybackSnapshot): PlaybackSnapshot | null {
  const rec = asRecord(raw)
  if (!rec) return null
  const body = asRecord(rec.payload) ?? asRecord(rec.state) ?? rec

  const lrcRaw = readStr(body, ['lrc', 'lyric', 'lyrics'])
  const transRaw = readStr(body, ['tlyric', 'translation', 'translationLrc'])
  const romajiRaw = readStr(body, ['romalrc', 'romaji', 'romajiLrc'])

  const songTitle = readStr(body, ['title', 'songName', 'name'], prev.songTitle)
  const artist = readStr(body, ['artist', 'singer', 'author'], prev.artist)
  const durationMs = readNum(body, ['durationMs', 'duration'], prev.durationMs)
  const rawPos = readNum(body, ['currentTimeMs', 'positionMs', 'currentMs'], Number.NaN)
  const rawPosSec = readNum(body, ['currentTime', 'position'], Number.NaN)
  const baseTimeMs = Number.isFinite(rawPos)
    ? rawPos
    : Number.isFinite(rawPosSec)
      ? rawPosSec * 1000
      : prev.baseTimeMs
  const isPlaying = readBool(body, ['isPlaying', 'playing'], prev.isPlaying)

  const lines = lrcRaw ? parseLrc(lrcRaw, transRaw || null, romajiRaw || null) : prev.lines

  return {
    songTitle,
    artist,
    lines,
    durationMs: durationMs > 0 && durationMs < 1000 ? durationMs * 1000 : durationMs,
    baseTimeMs,
    receivedPerfMs: performance.now(),
    isPlaying,
  }
}

export default function LiveRequestLyricPage({ params }: LiveRequestLyricPageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const styleName = parseOverlayStyle(params.get('style') ?? 'transparent')
  const visibleLines = Math.round(parseNumParam(params, 'lines', 3, 1, 7))
  const showTranslation = parseBoolParam(params, 'showTranslation', true)
  const showRomaji = parseBoolParam(params, 'showRomaji', false)
  const offsetMs = parseNumParam(params, 'offset', 0, -10000, 10000)
  const rawAlign = parseStrParam(params, 'align', 'center')
  const align: 'left' | 'center' | 'right' =
    rawAlign === 'left' || rawAlign === 'right' ? rawAlign : 'center'

  const [playback, setPlayback] = useState<PlaybackSnapshot>(EMPTY_PLAYBACK)
  const [activeIndex, setActiveIndex] = useState(-1)

  const playbackRef = useRef<PlaybackSnapshot>(EMPTY_PLAYBACK)
  const activeIndexRef = useRef(-1)
  const progressBarRef = useRef<HTMLDivElement | null>(null)
  const timeTextRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    const applyState = (raw: unknown) => {
      const next = parsePlaybackPayload(raw, playbackRef.current)
      if (!next) return
      playbackRef.current = next
      setPlayback(next)
    }

    let bc: BroadcastChannel | null = null
    const onBcMessage = (ev: MessageEvent) => {
      applyState(ev.data)
    }
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('vtsuru:playback-sync')
        bc.addEventListener('message', onBcMessage)
      } catch {
        // Ignore isolated frame BroadcastChannel error
      }
    }

    const unsubs: Array<() => void> = []
    if (id) {
      const bus = getDefaultRealtimeBus()
      unsubs.push(
        bus.subscribe(`obs:display:live-request:${id}`, 'PlaybackState', (payload) => {
          applyState(payload)
        }),
      )
      unsubs.push(
        bus.subscribe(`obs:playback:${id}`, 'PlaybackState', (payload) => {
          applyState(payload)
        }),
      )
    }

    return () => {
      bc?.close()
      for (const unsub of unsubs) unsub()
    }
  }, [id])

  useEffect(() => {
    let rafId = 0

    const formatClock = (ms: number) => {
      const totalSec = Math.max(0, Math.floor(ms / 1000))
      const m = Math.floor(totalSec / 60)
      const s = totalSec % 60
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    }

    const tick = () => {
      const snap = playbackRef.current
      const elapsed = snap.isPlaying ? performance.now() - snap.receivedPerfMs : 0
      const currentMs = Math.max(0, snap.baseTimeMs + elapsed + offsetMs)

      if (progressBarRef.current) {
        const ratio = snap.durationMs > 0 ? Math.min(1, currentMs / snap.durationMs) : 0
        progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`
      }
      if (timeTextRef.current) {
        timeTextRef.current.textContent =
          snap.durationMs > 0
            ? `${formatClock(currentMs)} / ${formatClock(snap.durationMs)}`
            : formatClock(currentMs)
      }

      if (snap.lines.length > 0) {
        const nextIdx = findActiveLyricIndex(snap.lines, currentMs)
        if (nextIdx !== activeIndexRef.current) {
          activeIndexRef.current = nextIdx
          setActiveIndex(nextIdx)
        }
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [offsetMs])

  const tone = getOverlayToneClasses(styleName)

  const half = Math.floor(visibleLines / 2)
  const safeActive = Math.max(0, activeIndex)
  const start = Math.max(0, Math.min(playback.lines.length - visibleLines, safeActive - half))
  const windowLines = playback.lines.slice(start, start + visibleLines)

  const alignTextClass =
    align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center'
  const alignHeaderClass =
    align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-between'

  return (
    <div className="flex h-full w-full flex-col justify-center p-3">
      <OverlaySurface
        overlayStyle={styleName}
        padding="md"
        className={cn('flex flex-col gap-2.5 px-4.5 py-3.5', alignTextClass)}
      >
        {(playback.songTitle || playback.durationMs > 0) && (
          <div className={cn('flex items-center gap-2.5 text-xs', alignHeaderClass, tone.muted)}>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Music className={cn('size-3.5 shrink-0', tone.accent)} />
              <span>
                {playback.songTitle || '歌词同步'}
                {playback.artist ? ` · ${playback.artist}` : ''}
              </span>
            </span>
            <span
              ref={timeTextRef}
              className="tabular-nums"
            >
              00:00
            </span>
          </div>
        )}

        <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-400/25">
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left scale-x-0 bg-sky-400 will-change-transform"
          />
        </div>

        {windowLines.length === 0 ? (
          <div className={cn('py-2 text-sm', tone.muted)}>等待播放同步歌词…</div>
        ) : (
          <div className="flex flex-col gap-2">
            {windowLines.map((line, idx) => {
              const realIdx = start + idx
              const isCurrent = realIdx === activeIndex
              return (
                <div
                  key={`${line.timeMs}-${realIdx}`}
                  className={cn(
                    'transition-[opacity,transform] duration-180 ease-out',
                    isCurrent ? 'scale-[1.03] opacity-100' : 'scale-[0.97] opacity-50',
                  )}
                >
                  {showRomaji && line.romaji && (
                    <div className={cn('mb-0.5 text-xs', tone.muted)}>{line.romaji}</div>
                  )}
                  <div
                    className={cn(
                      'leading-snug',
                      isCurrent ? 'text-[22px] font-bold' : cn('text-base font-medium', tone.muted),
                    )}
                  >
                    {line.text}
                  </div>
                  {showTranslation && line.translation && (
                    <div
                      className={cn(
                        'mt-0.5',
                        isCurrent ? cn('text-sm', tone.accent) : cn('text-xs', tone.muted),
                      )}
                    >
                      {line.translation}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </OverlaySurface>
    </div>
  )
}
