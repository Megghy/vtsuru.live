import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

import { desktopQueryClient } from '../api/queryClient'
import { dispatchInternalAction, resolveAuthorizedFileUrl } from '../rpc/internalActionRegistry'
import { desktopAuthStore } from './desktopAuthStore'
import {
  createMusicLibrary,
  libraryTrack,
  type DesktopMusicTrack,
  type MusicHistoryEntry,
  type QueueEntry,
  type RequestMetadata,
} from './musicPlayerLibrary'
import { pickIdleSong, resolveLibraryTrack, siteMusicLibraryOptions } from './musicSiteLibrary'
import { musicBridgeStore } from './speechAndMediaStore'

export type { DesktopMusicTrack } from './musicPlayerLibrary'

interface MusicPlayerState {
  queue: QueueEntry[]
  current: DesktopMusicTrack | null
  currentRequest: QueueEntry | null
  playing: boolean
  loading: boolean
  position: number
  duration: number
  history: MusicHistoryEntry[]
  init: () => Promise<void>
  append: (
    track: DesktopMusicTrack,
    request?: RequestMetadata,
    validate?: (queue: QueueEntry[]) => void,
  ) => Promise<void>
  remove: (id: string) => Promise<void>
  playNow: (track: DesktopMusicTrack) => Promise<void>
  playFromQueue: (id: string) => Promise<void>
  next: () => Promise<void>
  startWaitingRequest: (prioritize: boolean, isCurrentAccount: () => boolean) => Promise<void>
  skipRequest: (request: QueueEntry) => Promise<void>
  toggle: () => Promise<void>
  seek: (seconds: number) => void
  clearHistory: () => Promise<void>
}

export function reportMusicError(error: unknown): void {
  toast.error(error instanceof Error ? error.message : String(error))
}

async function resolveTrack(track: DesktopMusicTrack): Promise<string> {
  if (track.source === 'library') return resolveLibraryTrack(track.song)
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

type PlayerStore = StoreApi<MusicPlayerState>

function createAudioPlayer(
  set: PlayerStore['setState'],
  get: PlayerStore['getState'],
  finishEntry: ReturnType<typeof createMusicLibrary>['finishEntry'],
  onEnd: (previous: DesktopMusicTrack | null, isCurrent: () => boolean) => Promise<boolean>,
) {
  let active: HTMLAudioElement | null = null
  let revision = 0
  let currentQueueId: string | undefined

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
    handle('error', () => {
      if (!get().loading) {
        stopAudio()
        set({ currentRequest: null })
        syncPlaying(null, false)
        reportMusicError(new Error(`无法播放《${track.title}》`))
      }
    })
    return audio
  }

  function watchEnd(
    audio: HTMLAudioElement,
    track: DesktopMusicTrack,
    wasQueued: boolean,
    advance: boolean,
  ) {
    const ended = () => {
      if (active !== audio) return
      set({ currentRequest: null })
      syncPlaying(track, false)
      if (advance)
        void onEnd(wasQueued ? null : track, () => active === audio && audio.ended).catch(
          reportMusicError,
        )
    }
    if (audio.ended) ended()
    else audio.addEventListener('ended', ended, { once: true })
  }

  async function start(track: DesktopMusicTrack, started: number) {
    try {
      const source = await resolveTrack(track)
      if (started !== revision) return
      const audio = attach(source, track)
      await audio.play()
      if (started === revision) return audio
    } catch (error) {
      if (started !== revision) return
      stopAudio()
      syncPlaying(null, false)
      throw new Error(
        `播放《${track.title}》失败：${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      )
    }
  }

  async function play(track: DesktopMusicTrack, entry?: QueueEntry) {
    const queueId = entry?.id
    const started = ++revision
    currentQueueId = queueId
    stopAudio()
    syncPlaying(null, false)
    set({ current: track, currentRequest: null, loading: true, position: 0, duration: 0 })
    let audio: HTMLAudioElement | undefined
    try {
      audio = await start(track, started)
      if (!audio || started !== revision) return
      if (entry?.requesterKey) set({ currentRequest: entry })
      if (queueId) await finishEntry(queueId, 'played')
      if (started === revision) currentQueueId = undefined
    } finally {
      if (started === revision) {
        set({ loading: false })
        // Do not advance until the current entry has been removed from storage.
        if (audio) watchEnd(audio, track, Boolean(entry), currentQueueId === undefined)
      }
    }
  }

  function clearCurrent() {
    revision += 1
    currentQueueId = undefined
    stopAudio()
    syncPlaying(null, false)
    set({ current: null, currentRequest: null, loading: false, position: 0, duration: 0 })
  }

  function toggleActive() {
    if (!active) return undefined
    if (active.paused) return active.play()
    active.pause()
    return Promise.resolve()
  }

  function seek(seconds: number) {
    if (active && Number.isFinite(active.duration)) {
      active.currentTime = Math.min(Math.max(seconds, 0), active.duration)
    }
  }

  function isCurrentPlayback() {
    const captured = revision
    return () => captured === revision
  }

  return {
    play,
    clearCurrent,
    toggleActive,
    seek,
    isCurrentPlayback,
    getCurrentQueueId: () => currentQueueId,
  }
}

export const desktopMusicPlayer = createStore<MusicPlayerState>((set, get) => {
  const { init, readQueue, append, finishEntry, clearHistory } = createMusicLibrary(set, get)
  const { play, clearCurrent, toggleActive, seek, isCurrentPlayback, getCurrentQueueId } =
    createAudioPlayer(set, get, finishEntry, (previous, isCurrent) =>
      playNext(previous, false, isCurrent),
    )

  async function playNext(
    previous: DesktopMusicTrack | null,
    manual: boolean,
    isCurrent: () => boolean,
  ): Promise<boolean> {
    const [queued] = await readQueue()
    if (!isCurrent()) return false
    if (queued) {
      await play(queued.track, queued)
      return true
    }
    const { account, isDemoMode } = desktopAuthStore.getState()
    if (!account || isDemoMode || (!manual && !account.musicRequest?.playMusicWhenFree))
      return false
    const songs = await desktopQueryClient.fetchQuery(siteMusicLibraryOptions(account.id))
    const [added] = await readQueue()
    if (!isCurrent() || desktopAuthStore.getState().account?.id !== account.id) return false
    if (added) {
      await play(added.track, added)
      return true
    }
    const song = pickIdleSong(
      songs ?? [],
      previous?.source === 'library' ? previous.song : undefined,
      account.musicRequest,
      manual,
    )
    if (!song) return false
    await play(libraryTrack(song))
    return true
  }

  return {
    queue: [],
    history: [],
    current: null,
    currentRequest: null,
    playing: false,
    loading: false,
    position: 0,
    duration: 0,
    init,
    append,
    remove: (id) => finishEntry(id, 'cancelled'),
    playNow: (track) => play(track),
    async playFromQueue(id) {
      const entry = (await readQueue()).find((item) => item.id === id)
      if (entry) await play(entry.track, entry)
    },
    async next() {
      const { current, currentRequest } = get()
      const started = await playNext(currentRequest ? null : current, true, isCurrentPlayback())
      if (!started) throw new Error('待播队列与闲置曲库均为空')
    },
    async startWaitingRequest(prioritize, isCurrentAccount) {
      const [entry] = await readQueue()
      const { currentRequest, playing, loading } = get()
      if (entry && isCurrentAccount() && !loading && !currentRequest && (prioritize || !playing)) {
        await play(entry.track, entry)
      }
    },
    async skipRequest(request) {
      const isCurrent = () => get().currentRequest === request && !get().loading
      const started = await playNext(null, false, isCurrent)
      if (!started && isCurrent()) clearCurrent()
    },
    async toggle() {
      const queue = await readQueue()
      const { loading, current } = get()
      if (loading) return
      const toggled = toggleActive()
      if (toggled) return toggled
      const retry = queue.find((entry) => entry.id === getCurrentQueueId())
      if (retry) return play(retry.track, retry)
      if (current) return play(current)
      if (!(await playNext(null, true, isCurrentPlayback())))
        throw new Error('待播队列与闲置曲库均为空')
    },
    seek,
    clearHistory,
  }
})

export function useDesktopMusicPlayer<T>(selector: (state: MusicPlayerState) => T): T {
  return useStore(desktopMusicPlayer, selector)
}
