import type { RpcLocalFileEntry } from '@vtsuru/platform/rpc'
import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { dispatchInternalAction, resolveAuthorizedFileUrl } from '../rpc/internalActionRegistry'
import { musicBridgeStore } from './speechAndMediaStore'

interface TrackInfo {
  title: string
  artist?: string
}

export type DesktopMusicTrack = TrackInfo &
  ({ source: 'netease'; songId: number } | { source: 'local'; file: RpcLocalFileEntry })

interface QueueEntry {
  id: string
  track: DesktopMusicTrack
}

interface MusicPlayerState {
  queue: QueueEntry[]
  current: DesktopMusicTrack | null
  playing: boolean
  loading: boolean
  position: number
  duration: number
  append: (track: DesktopMusicTrack) => void
  remove: (id: string) => void
  playNow: (track: DesktopMusicTrack) => Promise<void>
  playFromQueue: (id: string) => Promise<void>
  next: () => Promise<void>
  toggle: () => Promise<void>
  seek: (seconds: number) => void
}

export function reportMusicError(error: unknown): void {
  toast.error(error instanceof Error ? error.message : String(error))
}

async function resolveTrack(track: DesktopMusicTrack): Promise<string> {
  if (track.source === 'local') {
    const { fileId, relativePath, fingerprint } = track.file
    const url = await resolveAuthorizedFileUrl({
      scope: 'music',
      fileId,
      relativePath,
      fingerprint,
    })
    if (url) return url
    throw new Error(`无法读取本地曲目《${track.title}》`)
  }
  const source = (await dispatchInternalAction(
    'music.netease.resolve',
    { songId: track.songId },
    false,
  )) as { proxyUrl?: string; isTrial?: boolean } | null
  if (source?.proxyUrl) return source.proxyUrl
  if (source?.isTrial) throw new Error(`《${track.title}》仅提供试听`)
  throw new Error(`《${track.title}》暂无可播放音源`)
}

export const desktopMusicPlayer = createStore<MusicPlayerState>((set, get) => {
  let active: HTMLAudioElement | null = null
  let revision = 0

  function stopAudio() {
    const previous = active
    active = null
    previous?.pause()
    previous?.removeAttribute('src')
    previous?.load()
  }

  function syncPlaying(track: DesktopMusicTrack | null, playing: boolean) {
    set({ playing })
    void musicBridgeStore
      .getState()
      .syncNowPlayingFile(track && { title: track.title, artist: track.artist, playing })
      .catch(reportMusicError)
  }

  function attach(source: string, track: DesktopMusicTrack) {
    const audio = new Audio(source)
    active = audio
    const handle = (event: keyof HTMLMediaElementEventMap, listener: () => void) => {
      audio.addEventListener(event, () => {
        if (active === audio) listener()
      })
    }
    const updatePosition = () =>
      set({
        position: audio.currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      })
    handle('durationchange', updatePosition)
    handle('timeupdate', updatePosition)
    handle('playing', () => syncPlaying(track, true))
    handle('pause', () => syncPlaying(track, false))
    handle('ended', () => {
      syncPlaying(track, false)
      if (get().queue.length) void get().next().catch(reportMusicError)
    })
    handle('error', () => {
      if (!get().loading) {
        stopAudio()
        syncPlaying(null, false)
        reportMusicError(new Error(`无法播放《${track.title}》`))
      }
    })
    return audio
  }

  return {
    queue: [],
    current: null,
    playing: false,
    loading: false,
    position: 0,
    duration: 0,
    append(track) {
      set((state) => ({ queue: [...state.queue, { id: crypto.randomUUID(), track }] }))
    },
    remove(id) {
      set((state) => ({ queue: state.queue.filter((entry) => entry.id !== id) }))
    },
    async playNow(track) {
      const started = ++revision
      stopAudio()
      syncPlaying(null, false)
      set({ current: track, loading: true, position: 0, duration: 0 })
      try {
        const source = await resolveTrack(track)
        if (started !== revision) return
        await attach(source, track).play()
      } catch (error) {
        if (started !== revision) return
        stopAudio()
        syncPlaying(null, false)
        throw new Error(
          `播放《${track.title}》失败：${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        )
      } finally {
        if (started === revision) set({ loading: false })
      }
    },
    async playFromQueue(id) {
      const entry = get().queue.find((item) => item.id === id)
      if (!entry) return
      get().remove(id)
      await get().playNow(entry.track)
    },
    async next() {
      const entry = get().queue[0]
      if (!entry) throw new Error('待播队列为空')
      await get().playFromQueue(entry.id)
    },
    async toggle() {
      const { loading, current, queue } = get()
      if (loading) return
      if (!active) {
        if (current) await get().playNow(current)
        else if (queue.length) await get().next()
        else throw new Error('请先添加待播曲目')
        return
      }
      if (active.paused) await active.play()
      else active.pause()
    },
    seek(seconds) {
      if (active && Number.isFinite(active.duration)) {
        active.currentTime = Math.min(Math.max(seconds, 0), active.duration)
      }
    },
  }
})

export function useDesktopMusicPlayer<T>(selector: (state: MusicPlayerState) => T): T {
  return useStore(desktopMusicPlayer, selector)
}
