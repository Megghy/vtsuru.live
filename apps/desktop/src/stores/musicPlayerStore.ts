import { SongPlatform, type ResponseSongModel } from '@vtsuru/api/generated'
import type { RpcLocalFileEntry } from '@vtsuru/platform/rpc'
import { toast } from '@vtsuru/ui'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

import { dispatchInternalAction, resolveAuthorizedFileUrl } from '../rpc/internalActionRegistry'
import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'
import { musicBridgeStore } from './speechAndMediaStore'

const queueKey = 'client.musicPlayer.queue'
const historyKey = 'client.musicPlayer.history'
const legacyHistoryKey = 'vtsuru:setting:music-request:history'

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

export interface MusicHistoryEntry {
  title: string
  artist?: string
  status: 'played' | 'cancelled'
  time: number
  source: DesktopMusicTrack['source']
  songId?: number
  file?: RpcLocalFileEntry
}

interface LegacyHistoryEntry {
  music?: ResponseSongModel
  status?: MusicHistoryEntry['status']
  time?: number
}

interface MusicPlayerState {
  queue: QueueEntry[]
  current: DesktopMusicTrack | null
  playing: boolean
  loading: boolean
  position: number
  duration: number
  history: MusicHistoryEntry[]
  init: () => Promise<void>
  append: (track: DesktopMusicTrack) => Promise<void>
  remove: (id: string) => Promise<void>
  playNow: (track: DesktopMusicTrack) => Promise<void>
  playFromQueue: (id: string) => Promise<void>
  next: () => Promise<void>
  toggle: () => Promise<void>
  seek: (seconds: number) => void
  requeueHistory: (entry: MusicHistoryEntry) => Promise<void>
  clearHistory: () => Promise<void>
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

type PlayerStore = StoreApi<MusicPlayerState>

function createQueueStorage(set: PlayerStore['setState'], get: PlayerStore['getState']) {
  let initialized: Promise<void> | undefined
  let queueWrites = Promise.resolve()

  function normalizeHistoryEntry(entry: LegacyHistoryEntry): MusicHistoryEntry | null {
    const music = entry.music
    if (!music || !entry.status || !entry.time) return null
    if (music.from === SongPlatform.Netease && music.id > 0) {
      return {
        title: music.name,
        artist: music.author?.join(' / '),
        status: entry.status,
        time: entry.time,
        source: 'netease',
        songId: music.id,
      }
    }
    if (music.from === SongPlatform.Local && music.sourceId) {
      return {
        title: music.name,
        artist: music.author?.join(' / '),
        status: entry.status,
        time: entry.time,
        source: 'local',
        file: {
          fileId: music.sourceId,
          dirRoot: '',
          relativePath: music.name,
          fileName: music.name,
          ext: '',
          size: 0,
          fingerprint: music.key,
        },
      }
    }
    return null
  }

  function toHistoryEntry(
    track: DesktopMusicTrack,
    status: MusicHistoryEntry['status'],
  ): MusicHistoryEntry {
    return { ...track, status, time: Date.now() }
  }

  function init() {
    initialized ??= Promise.all([
      desktopKvGet<QueueEntry[]>(queueKey),
      desktopKvGet<MusicHistoryEntry[] | LegacyHistoryEntry[]>(historyKey),
      readPreviousDesktopKv<LegacyHistoryEntry[]>(legacyHistoryKey),
    ])
      .then(([queue, history, legacyHistory]) => {
        const normalized = (history ?? legacyHistory ?? [])
          .map((entry) => ('title' in entry ? entry : normalizeHistoryEntry(entry)))
          .filter((entry): entry is MusicHistoryEntry => entry !== null)
          .slice(0, 200)
        set({ queue: queue ?? [], history: normalized })
      })
      .catch((error: unknown) => {
        initialized = undefined
        throw error
      })
    return initialized
  }

  function updateQueue(update: (queue: QueueEntry[]) => QueueEntry[]) {
    const operation = queueWrites.then(async () => {
      await init()
      const queue = update(get().queue)
      await desktopKvSet(queueKey, queue)
      set({ queue })
    })
    queueWrites = operation.catch(() => {})
    return operation
  }

  async function updateHistory(entry: MusicHistoryEntry) {
    await init()
    const history = [entry, ...get().history].slice(0, 200)
    await desktopKvSet(historyKey, history)
    set({ history })
  }

  async function readQueue() {
    await init()
    await queueWrites
    return get().queue
  }

  async function clearHistory() {
    await init()
    await desktopKvSet(historyKey, [])
    set({ history: [] })
  }

  return { init, readQueue, updateQueue, updateHistory, toHistoryEntry, clearHistory }
}

function createAudioPlayer(
  set: PlayerStore['setState'],
  get: PlayerStore['getState'],
  queue: Pick<
    ReturnType<typeof createQueueStorage>,
    'updateQueue' | 'updateHistory' | 'toHistoryEntry'
  >,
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
        syncPlaying(null, false)
        reportMusicError(new Error(`无法播放《${track.title}》`))
      }
    })
    return audio
  }

  function watchEnd(audio: HTMLAudioElement, track: DesktopMusicTrack, advance: boolean) {
    const ended = () => {
      if (active !== audio) return
      syncPlaying(track, false)
      if (advance && get().queue.length) void get().next().catch(reportMusicError)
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

  async function play(track: DesktopMusicTrack, queueId?: string) {
    const started = ++revision
    currentQueueId = queueId
    stopAudio()
    syncPlaying(null, false)
    set({ current: track, loading: true, position: 0, duration: 0 })
    let audio: HTMLAudioElement | undefined
    try {
      audio = await start(track, started)
      if (!audio || started !== revision) return
      if (queueId) {
        const entry = get().queue.find((item) => item.id === queueId)
        await queue.updateQueue((queue) => queue.filter((item) => item.id !== queueId))
        if (entry) await queue.updateHistory(queue.toHistoryEntry(entry.track, 'played'))
      }
      if (started === revision) currentQueueId = undefined
    } finally {
      if (started === revision) {
        set({ loading: false })
        // Do not advance until the current entry has been removed from storage.
        if (audio) watchEnd(audio, track, currentQueueId === undefined)
      }
    }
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

  return { play, toggleActive, seek, getCurrentQueueId: () => currentQueueId }
}

export const desktopMusicPlayer = createStore<MusicPlayerState>((set, get) => {
  const { init, readQueue, updateQueue, updateHistory, toHistoryEntry, clearHistory } =
    createQueueStorage(set, get)
  const { play, toggleActive, seek, getCurrentQueueId } = createAudioPlayer(set, get, {
    updateQueue,
    updateHistory,
    toHistoryEntry,
  })

  return {
    queue: [],
    history: [],
    current: null,
    playing: false,
    loading: false,
    position: 0,
    duration: 0,
    init,
    append(track) {
      return updateQueue((queue) => [...queue, { id: crypto.randomUUID(), track }])
    },
    remove: async (id) => {
      const entry = get().queue.find((item) => item.id === id)
      await updateQueue((queue) => queue.filter((item) => item.id !== id))
      if (entry) await updateHistory(toHistoryEntry(entry.track, 'cancelled'))
    },
    playNow: (track) => play(track),
    async playFromQueue(id) {
      const entry = (await readQueue()).find((item) => item.id === id)
      if (entry) await play(entry.track, id)
    },
    async next() {
      const [entry] = await readQueue()
      if (!entry) throw new Error('待播队列为空')
      await play(entry.track, entry.id)
    },
    async toggle() {
      const queue = await readQueue()
      const { loading, current } = get()
      if (loading) return
      const toggled = toggleActive()
      if (toggled) return toggled
      const retry = queue.find((entry) => entry.id === getCurrentQueueId())
      if (retry) return play(retry.track, retry.id)
      if (current) return play(current)
      const [first] = queue
      if (first) return play(first.track, first.id)
      throw new Error('请先添加待播曲目')
    },
    seek,
    requeueHistory: async (entry) => {
      if (entry.source === 'netease' && entry.songId !== undefined) {
        const songId = entry.songId
        return updateQueue((queue) => [
          ...queue,
          {
            id: crypto.randomUUID(),
            track: {
              source: 'netease',
              songId,
              title: entry.title,
              artist: entry.artist,
            },
          },
        ])
      }
      if (entry.source === 'local' && entry.file !== undefined) {
        const file = entry.file
        return updateQueue((queue) => [
          ...queue,
          {
            id: crypto.randomUUID(),
            track: { source: 'local', file, title: entry.title, artist: entry.artist },
          },
        ])
      }
    },
    clearHistory,
  }
})

export function useDesktopMusicPlayer<T>(selector: (state: MusicPlayerState) => T): T {
  return useStore(desktopMusicPlayer, selector)
}
