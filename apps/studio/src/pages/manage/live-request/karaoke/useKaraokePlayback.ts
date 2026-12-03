import { useQuery } from '@tanstack/react-query'
import { SongPlatform } from '@vtsuru/api/generated'
import { parseLrc } from '@vtsuru/shared'
import { toast } from '@vtsuru/ui'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { LiveRequestItem } from '../types'
import { getSavedPitch, KaraokeAudioGraph, supportsAudioOutput } from './audioGraph'
import { getKaraokeLyric, resolveAccompaniment, type Accompaniment } from './requests'
import { publishKaraokeState } from './sync'

const volumeKey = 'karaoke.volume'
const outputKey = 'karaoke.deviceId'

interface Clock {
  position: number
  duration: number
  playing: boolean
}

const emptyClock = { position: 0, duration: 0, playing: false }

export function useKaraokePlayback(request: LiveRequestItem, userId: number, isDemoMode: boolean) {
  const directAudio = useRef<HTMLAudioElement>(null)
  const processedAudio = useRef<HTMLAudioElement>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const graph = useRef<KaraokeAudioGraph | null>(null)
  const [pitch, setPitch] = useState(() =>
    getSavedPitch(request.song?.keyShift, request.song?.keyShiftSemitones),
  )
  const [processable, setProcessable] = useState(true)
  const [device, setDevice] = useState(() => {
    const stored = localStorage.getItem(outputKey)
    return stored === 'default' ? '' : (stored ?? '')
  })
  const resolution = useRef<AbortController | null>(null)
  const localUrl = useRef<string | null>(null)
  const [clock, setClock] = useState<Clock>(emptyClock)
  const [source, setSource] = useState<Accompaniment | null>(null)
  const [loading, setLoading] = useState(false)
  const [offset, setOffset] = useState(request.song?.lyricOffsetMs ?? 0)
  const [volume, setVolume] = useState(() => {
    const stored = Number(localStorage.getItem(volumeKey) ?? 0.85)
    return Number.isFinite(stored) ? Math.min(1, Math.max(0, stored)) : 0.85
  })
  const lyricsQuery = useQuery({
    queryKey: [
      'karaoke',
      'lyrics',
      request.id,
      request.songName,
      request.song?.lyricSourceId,
      isDemoMode,
    ],
    queryFn: ({ signal }) => (isDemoMode ? null : getKaraokeLyric(request, signal)),
    staleTime: 60_000,
  })
  const lyrics = lyricsQuery.data
  const lines = useMemo(() => parseLrc(lyrics?.lrc, lyrics?.tlyric, lyrics?.romalrc), [lyrics])

  function sync(
    overrideOffset = offset,
    playing?: boolean,
    element = audio.current,
    semitones = pitch,
  ) {
    if (!element?.getAttribute('src') || element !== audio.current) return
    const position = element.currentTime
    const duration = Number.isFinite(element.duration) ? element.duration : 0
    const active = playing ?? (!element.paused && !element.ended)
    publishKaraokeState(
      userId,
      {
        source: 'karaoke',
        requestId: request.id,
        songId: request.song?.key ?? request.songName,
        title: request.songName,
        artist: request.song?.author.join(' / '),
        cover: request.song?.cover,
        platform: source?.platform,
        positionMs: Math.round(position * 1000),
        durationMs: Math.round(duration * 1000),
        isPlaying: active,
        lyricOffsetMs: overrideOffset,
        keyShiftSemitones: processable ? semitones : 0,
        syncedAtUnixMs: Date.now(),
      },
      lyrics ?? { lrc: '' },
      isDemoMode,
      () => toast.error('OBS 播放状态同步失败', { id: 'karaoke-obs-sync' }),
    )
  }

  const stop = useRef<(element: HTMLAudioElement | null) => void>(() => {})
  useEffect(() => {
    stop.current = (element) => sync(offset, false, element)
  })
  useEffect(() => {
    return () => {
      const element = audio.current
      resolution.current?.abort()
      stop.current(element)
      element?.pause()
      graph.current?.dispose()
      graph.current = null
      if (localUrl.current) URL.revokeObjectURL(localUrl.current)
    }
  }, [])

  function updateClock(element: HTMLAudioElement) {
    if (element !== audio.current) return
    setClock({
      position: element.currentTime,
      duration: Number.isFinite(element.duration) ? element.duration : 0,
      playing: !element.paused && !element.ended,
    })
  }

  async function play(next: Accompaniment, file?: File) {
    resolution.current?.abort()
    const controller = new AbortController()
    resolution.current = controller
    setLoading(true)
    let fileUrl = file ? URL.createObjectURL(file) : null
    try {
      const media = fileUrl
        ? { url: fileUrl, processable: true }
        : await resolveAccompaniment(next, controller.signal)
      if (controller.signal.aborted) return
      const element = media.processable ? processedAudio.current : directAudio.current
      if (!element) return
      if (media.processable) {
        const currentGraph = (graph.current ??= new KaraokeAudioGraph(element))
        await Promise.all([
          currentGraph.resume(),
          currentGraph.setPitch(pitch),
          currentGraph.setOutput(device),
        ])
      } else if (supportsAudioOutput) {
        await element.setSinkId(device)
      }
      if (controller.signal.aborted) return
      const previous = audio.current
      audio.current = element
      if (previous && previous !== element) {
        previous.pause()
        previous.removeAttribute('src')
        previous.load()
      }
      if (localUrl.current) URL.revokeObjectURL(localUrl.current)
      localUrl.current = fileUrl
      fileUrl = null
      setProcessable(media.processable)
      setSource(next)
      element.src = media.url
      element.volume = volume
      await element.play()
    } catch (error) {
      if (!controller.signal.aborted)
        toast.error(error instanceof Error ? error.message : '伴奏播放失败')
    } finally {
      if (fileUrl) URL.revokeObjectURL(fileUrl)
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function playFile(file: File) {
    void play({ key: 'local-file', name: file.name, platform: SongPlatform.Local }, file)
  }

  async function toggle() {
    const element = audio.current
    if (!element?.getAttribute('src')) return
    if (element.paused) {
      try {
        await element.play()
      } catch {
        toast.error('伴奏播放失败')
      }
    } else {
      element.pause()
    }
  }

  function seek(position: number) {
    const element = audio.current
    if (element && Number.isFinite(element.duration))
      element.currentTime = Math.min(element.duration, Math.max(0, position))
  }
  function setLyricOffset(value: number) {
    setOffset(value)
    sync(value)
  }
  function changeVolume(value: number) {
    setVolume(value)
    if (audio.current) audio.current.volume = value
    localStorage.setItem(volumeKey, String(value))
  }
  async function changeDevice(id: string) {
    if (!supportsAudioOutput) return
    try {
      await Promise.all([directAudio.current?.setSinkId(id), graph.current?.setOutput(id)])
      setDevice(id)
      localStorage.setItem(outputKey, id)
    } catch {
      toast.error('无法切换伴奏输出设备')
    }
  }
  async function changePitch(value: number) {
    try {
      await graph.current?.setPitch(value)
      setPitch(value)
      sync(offset, undefined, audio.current, value)
    } catch {
      toast.error('无法调整伴奏音调')
    }
  }
  return {
    directAudio,
    processedAudio,
    device,
    changeDevice,
    pitch,
    changePitch,
    processable,
    clock,
    source,
    loading,
    lyricsQuery,
    lines,
    offset,
    volume,
    play,
    playFile,
    toggle,
    seek,
    setLyricOffset,
    changeVolume,
    updateClock,
    sync,
  }
}
