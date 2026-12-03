import { getDefaultRealtimeBus, unwrapOk } from '@vtsuru/api'
import { SongPlatform } from '@vtsuru/api/generated'
import {
  getApiLiveRequestGetActiveAndSettings,
  getApiLiveRequestPlaybackState,
} from '@vtsuru/api/generated/live-request'
import { getApiMusicLyric } from '@vtsuru/api/generated/music'
import { findActiveLyricIndex, parseLrc, type ParsedLyricLine } from '@vtsuru/shared'
import { cn, OverlaySurface } from '@vtsuru/ui/lite'
import { Music } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ObsMissingParam } from '../components/ObsMissingParam'
import {
  asRecord,
  getOverlayToneClasses,
  parseBoolParam,
  parseNumParam,
  parseOverlayStyle,
  parseStrParam,
  readArray,
  readBool,
  readNum,
  readStr,
  unwrapApiPayload,
} from '../lib/obs-params'

export interface LiveRequestLyricPageProps {
  params: URLSearchParams
  embedded?: boolean
}

interface SingingSongSnapshot {
  id: string
  songName: string
  artist: string
  requester: string
  lyricSource?: string
  lyricSourceId?: string
  songId?: number
  lyricOffsetMs: number
  startSingAtMs: number
}

interface PlaybackSnapshot {
  source: string
  requestId?: string
  songTitle: string
  artist: string
  lines: ParsedLyricLine[]
  durationMs: number
  baseTimeMs: number
  lyricOffsetMs: number
  receivedPerfMs: number
  isPlaying: boolean
}

const EMPTY_PLAYBACK: PlaybackSnapshot = {
  source: '',
  songTitle: '',
  artist: '',
  lines: [],
  durationMs: 0,
  baseTimeMs: 0,
  lyricOffsetMs: 0,
  receivedPerfMs: 0,
  isPlaying: false,
}

function normalizeEpochMs(ts: number): number {
  if (!Number.isFinite(ts) || ts <= 0) return 0
  return ts > 1_000_000_000_000 ? ts : ts * 1000
}

function parseActiveRequestState(raw: unknown): {
  singing: SingingSongSnapshot | null
  nextSongName: string
  hideWhenEmpty: boolean
} {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  if (!rec) return { singing: null, nextSongName: '', hideWhenEmpty: false }

  const settings = asRecord(rec.settings) ?? asRecord(rec.setting)
  const hideWhenEmpty = readBool(settings, ['hideWhenEmpty'], false)

  const list = readArray(rec, ['active', 'songs', 'items', 'list', 'requests'])
  let singingEntry: Record<string, unknown> | null = asRecord(rec.singing)
  let nextSongName = ''

  for (const item of list) {
    const r = asRecord(item)
    if (!r) continue
    const status = readStr(r, ['status', 'state']).toLowerCase()
    const isSinging =
      status === 'singing' ||
      status === 'playing' ||
      status === '1' ||
      readBool(r, ['isSinging', 'singing'], false)
    if (isSinging && !singingEntry) {
      singingEntry = r
    } else if (!nextSongName) {
      nextSongName = readStr(r, ['songName', 'name', 'title'])
    }
  }

  if (!singingEntry) {
    return { singing: null, nextSongName, hideWhenEmpty }
  }

  const songObj = asRecord(singingEntry.song)
  const userObj = asRecord(singingEntry.user)
  const authors = readArray(songObj, ['author', 'authors'])
    .map((a) => (typeof a === 'string' ? a : ''))
    .filter(Boolean)

  return {
    singing: {
      id: readStr(singingEntry, ['id', 'requestId'], ''),
      songName: readStr(singingEntry, ['songName', 'name', 'title'], ''),
      artist: authors.join(' / ') || readStr(singingEntry, ['artist', 'singer'], ''),
      requester: readStr(
        userObj,
        ['name', 'uname'],
        readStr(singingEntry, ['uname', 'requester'], ''),
      ),
      lyricSource: readStr(songObj, ['lyricSource', 'from']) || undefined,
      lyricSourceId: readStr(songObj, ['lyricSourceId', 'sourceId']) || undefined,
      songId: readNum(songObj, ['id'], 0) || undefined,
      lyricOffsetMs: readNum(songObj, ['lyricOffsetMs'], 0),
      startSingAtMs: normalizeEpochMs(readNum(singingEntry, ['startSingAt', 'createAt'], 0)),
    },
    nextSongName,
    hideWhenEmpty,
  }
}

function parsePlaybackPayload(raw: unknown, prev: PlaybackSnapshot): PlaybackSnapshot | null {
  const unwrapped = unwrapApiPayload(raw)
  const rec = asRecord(unwrapped)
  if (!rec) return null
  const body = asRecord(rec.payload) ?? asRecord(rec.state) ?? rec

  const source = readStr(body, ['source'], prev.source)
  if (source && source !== 'karaoke' && prev.source === 'karaoke') {
    return null
  }

  const lrcRaw = readStr(body, ['lrc', 'lyric', 'lyrics'])
  const transRaw = readStr(body, ['tlyric', 'translation', 'translationLrc'])
  const romajiRaw = readStr(body, ['romalrc', 'romaji', 'romajiLrc'])

  const songTitle = readStr(body, ['title', 'songName', 'name'], prev.songTitle)
  const artist = readStr(body, ['artist', 'singer', 'author'], prev.artist)
  const requestId = readStr(body, ['requestId'], prev.requestId || '') || undefined
  const durationMs = readNum(body, ['durationMs', 'duration'], prev.durationMs)
  const rawPos = readNum(body, ['positionMs', 'currentTimeMs', 'currentMs'], Number.NaN)
  const rawPosSec = readNum(body, ['currentTime', 'position'], Number.NaN)
  const baseTimeMs = Number.isFinite(rawPos)
    ? rawPos
    : Number.isFinite(rawPosSec)
      ? rawPosSec * 1000
      : prev.baseTimeMs
  const lyricOffsetMs = readNum(body, ['lyricOffsetMs'], prev.lyricOffsetMs)
  const isPlaying = readBool(body, ['isPlaying', 'playing'], prev.isPlaying)
  const sameRequest = requestId === prev.requestId && songTitle === prev.songTitle
  const lines =
    typeof body.lrc === 'string' || lrcRaw
      ? parseLrc(lrcRaw, transRaw || null, romajiRaw || null)
      : sameRequest
        ? prev.lines
        : []

  return {
    source,
    requestId,
    songTitle,
    artist,
    lines,
    durationMs: durationMs > 0 && durationMs < 1000 ? durationMs * 1000 : durationMs,
    baseTimeMs,
    lyricOffsetMs,
    receivedPerfMs: performance.now(),
    isPlaying,
  }
}

export default function LiveRequestLyricPage({
  params,
  embedded = false,
}: LiveRequestLyricPageProps) {
  const id = parseStrParam(params, 'id') || parseStrParam(params, 'uid')
  const styleName = parseOverlayStyle(params.get('style') ?? 'glass')
  const visibleLines = Math.round(parseNumParam(params, 'lines', 3, 1, 7))
  const showTranslation = parseBoolParam(params, 'showTranslation', true)
  const showRomaji = parseBoolParam(params, 'showRomaji', false)
  const offsetMs = parseNumParam(params, 'offset', 0, -10000, 10000)
  const rawAlign = parseStrParam(params, 'align', 'center')
  const align: 'left' | 'center' | 'right' =
    rawAlign === 'left' || rawAlign === 'right' ? rawAlign : 'center'

  const [playback, setPlayback] = useState<PlaybackSnapshot>(EMPTY_PLAYBACK)
  const [singing, setSinging] = useState<SingingSongSnapshot | null>(null)
  const [nextSongName, setNextSongName] = useState('')
  const [hideWhenEmpty, setHideWhenEmpty] = useState(false)
  const [fallbackLines, setFallbackLines] = useState<ParsedLyricLine[]>([])
  const [activeIndex, setActiveIndex] = useState(-1)

  const playbackRef = useRef<PlaybackSnapshot>(EMPTY_PLAYBACK)
  const singingRef = useRef<SingingSongSnapshot | null>(null)
  const fallbackLinesRef = useRef<ParsedLyricLine[]>([])
  const activeIndexRef = useRef(-1)
  const progressBarRef = useRef<HTMLDivElement | null>(null)
  const timeTextRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    fallbackLinesRef.current = fallbackLines
  }, [fallbackLines])

  useEffect(() => {
    const applyState = (raw: unknown) => {
      const next = parsePlaybackPayload(raw, playbackRef.current)
      if (!next) return
      playbackRef.current = next
      setPlayback(next)
    }

    const fetchActiveAndPlayback = async (signal?: AbortSignal) => {
      if (!id) return
      const userId = Number(id)
      try {
        const [activeRes, playbackRes] = await Promise.allSettled([
          getApiLiveRequestGetActiveAndSettings({ id: userId }, { signal }).then((res) =>
            unwrapOk(res),
          ),
          getApiLiveRequestPlaybackState({ id: userId, source: 'karaoke' }, { signal }).then(
            (res) => unwrapOk(res),
          ),
        ])
        if (signal?.aborted) return

        if (activeRes.status === 'fulfilled') {
          const parsedActive = parseActiveRequestState(activeRes.value)
          singingRef.current = parsedActive.singing
          setSinging(parsedActive.singing)
          setNextSongName(parsedActive.nextSongName)
          setHideWhenEmpty(parsedActive.hideWhenEmpty)

          if (parsedActive.singing && playbackRef.current.lines.length === 0) {
            try {
              const {
                songName: name,
                artist,
                lyricSource,
                lyricSourceId,
                songId,
              } = parsedActive.singing
              const platform = Object.entries(SongPlatform).find(
                ([key, value]) =>
                  key.toLowerCase() === lyricSource?.toLowerCase() || String(value) === lyricSource,
              )?.[1]
              const lyric = unwrapOk(
                await getApiMusicLyric(
                  { name, artist, platform, sourceId: lyricSourceId, id: songId },
                  { signal },
                ),
              )
              if (lyric?.lrc && !signal?.aborted) {
                setFallbackLines(parseLrc(lyric.lrc, lyric.tlyric ?? null, lyric.romalrc ?? null))
              }
            } catch {
              // Fallback lyric is optional
            }
          }
        }

        if (playbackRes.status === 'fulfilled') {
          applyState(playbackRes.value)
        }
      } catch {
        // Ignore transient failure
      }
    }

    const controller = new AbortController()
    const initTimer = window.setTimeout(() => {
      void fetchActiveAndPlayback(controller.signal)
    }, 0)

    let bc: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('vtsuru:playback-sync')
        bc.addEventListener('message', (ev: MessageEvent) => {
          const localUserId = readNum(asRecord(ev.data), ['userId'])
          if (!localUserId || localUserId === Number(id)) applyState(ev.data)
        })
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
        bus.subscribe(`obs:display:live-request:${id}`, 'Changed', () => {
          void fetchActiveAndPlayback(controller.signal)
        }),
      )
      unsubs.push(
        bus.subscribe(`obs:playback:${id}`, 'PlaybackState', (payload) => {
          applyState(payload)
        }),
      )
    }

    return () => {
      controller.abort()
      window.clearTimeout(initTimer)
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
      const activeSinging = singingRef.current
      const activeLines = snap.lines.length > 0 ? snap.lines : fallbackLinesRef.current

      let currentMs = 0
      if (snap.durationMs > 0 || snap.baseTimeMs > 0 || snap.isPlaying) {
        const elapsed = snap.isPlaying ? performance.now() - snap.receivedPerfMs : 0
        currentMs = Math.max(0, snap.baseTimeMs + elapsed + snap.lyricOffsetMs + offsetMs)
      } else if (activeSinging?.startSingAtMs) {
        currentMs = Math.max(
          0,
          Date.now() - activeSinging.startSingAtMs + activeSinging.lyricOffsetMs + offsetMs,
        )
      }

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

      if (activeLines.length > 0) {
        const nextIdx = findActiveLyricIndex(activeLines, currentMs)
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

  if (!id) {
    return (
      <ObsMissingParam
        moduleName="实时歌词条"
        requiredParams={['id']}
        exampleQuery="/obs/live-request-lyric?id=10001&lines=3&style=glass"
      />
    )
  }

  if (!embedded && hideWhenEmpty && !singing && !playback.songTitle) {
    return null
  }

  const tone = getOverlayToneClasses(styleName)
  const displayLines = playback.lines.length > 0 ? playback.lines : fallbackLines
  const half = Math.floor(visibleLines / 2)
  const safeActive = Math.max(0, activeIndex)
  const start = Math.max(0, Math.min(displayLines.length - visibleLines, safeActive - half))
  const windowLines = displayLines.slice(start, start + visibleLines)

  const titleText = singing?.songName || playback.songTitle
  const artistText = singing?.artist || playback.artist
  const requesterText = singing?.requester

  const alignTextClass =
    align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center'
  const alignHeaderClass =
    align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-between'

  return (
    <div className={cn('flex h-full w-full flex-col justify-center', embedded ? 'p-0' : 'p-3')}>
      <OverlaySurface
        overlayStyle={styleName}
        padding="md"
        className={cn('flex flex-col gap-2.5 px-4.5 py-3.5', alignTextClass)}
      >
        {(titleText || playback.durationMs > 0) && (
          <div className={cn('flex items-center gap-2.5 text-xs', alignHeaderClass, tone.muted)}>
            <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
              <Music className={cn('size-3.5 shrink-0', tone.accent)} />
              <span className="truncate">
                {titleText || '歌词同步'}
                {artistText ? ` · ${artistText}` : ''}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {requesterText && <span>点歌：{requesterText}</span>}
              <span
                ref={timeTextRef}
                className="tabular-nums"
              >
                00:00
              </span>
            </div>
          </div>
        )}

        <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-400/25">
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left scale-x-0 bg-sky-400 will-change-transform"
          />
        </div>

        {windowLines.length === 0 ? (
          <div className={cn('py-2 text-sm', tone.muted)}>
            {singing
              ? `正在演唱中${nextSongName ? ` · 下一首：${nextSongName}` : ''}`
              : '当前暂无正在演唱曲目'}
          </div>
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
