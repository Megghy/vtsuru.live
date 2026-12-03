import { SongPlatform, type ResponseSongModel } from '@vtsuru/api/generated'
import type { RpcLocalFileEntry } from '@vtsuru/platform/rpc'

import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'

const libraryKey = 'client.musicPlayer.library'
const legacyHistoryKey = 'vtsuru:setting:music-request:history'
const historyLimit = 200

interface TrackInfo {
  title: string
  artist?: string
}

export type DesktopMusicTrack = TrackInfo &
  (
    | { source: 'netease'; songId: number }
    | { source: 'local'; file: RpcLocalFileEntry }
    | { source: 'library'; song: ResponseSongModel }
  )

export interface QueueEntry {
  id: string
  track: DesktopMusicTrack
}

export interface MusicHistoryEntry extends TrackInfo {
  id: string
  status: 'played' | 'cancelled'
  time: number
  requester?: string
  track?: DesktopMusicTrack
}

interface VueHistoryEntry {
  music: ResponseSongModel
  from?: { name?: string }
  status: MusicHistoryEntry['status']
  time: number
}

type PreviousHistoryEntry = DesktopMusicTrack & Pick<MusicHistoryEntry, 'status' | 'time'>
type Library = { queue: QueueEntry[]; history: MusicHistoryEntry[] }

function migrateHistory(entry: VueHistoryEntry | PreviousHistoryEntry): MusicHistoryEntry | null {
  if (!Number.isFinite(entry.time) || (entry.status !== 'played' && entry.status !== 'cancelled'))
    return null
  const base = { id: crypto.randomUUID(), time: entry.time, status: entry.status }
  if ('title' in entry) {
    return { ...base, title: entry.title, artist: entry.artist, track: entry }
  }
  const song = entry.music
  if (!song?.name) return null
  const title = song.name
  const artist = song.author?.join(' / ')
  const songId = Number(song.sourceId ?? song.id)
  const track: DesktopMusicTrack | undefined =
    song.from === SongPlatform.Netease && Number.isSafeInteger(songId) && songId > 0
      ? { title, artist, source: 'netease', songId }
      : undefined
  return { ...base, title, artist, requester: entry.from?.name, track }
}

async function loadLibrary(): Promise<Library> {
  const saved = await desktopKvGet<Library>(libraryKey)
  if (saved) return saved
  const [queue, previousHistory] = await Promise.all([
    desktopKvGet<QueueEntry[]>('client.musicPlayer.queue'),
    desktopKvGet<PreviousHistoryEntry[]>('client.musicPlayer.history'),
  ])
  const oldHistory =
    previousHistory ?? (await readPreviousDesktopKv<VueHistoryEntry[]>(legacyHistoryKey))
  return {
    queue: queue ?? [],
    history: Array.isArray(oldHistory)
      ? oldHistory.flatMap((entry) => migrateHistory(entry) ?? []).slice(0, historyLimit)
      : [],
  }
}

export function createMusicLibrary(set: (library: Library) => void, get: () => Library) {
  let initialized: Promise<void> | undefined
  let writes = Promise.resolve()

  function init() {
    initialized ??= loadLibrary()
      .then(set)
      .catch((error: unknown) => {
        initialized = undefined
        throw error
      })
    return initialized
  }

  function update(change: (library: Library) => Library | undefined) {
    const operation = writes.then(async () => {
      await init()
      const library = change(get())
      if (!library) return
      await desktopKvSet(libraryKey, library)
      set(library)
    })
    writes = operation.catch(() => {})
    return operation
  }

  async function readQueue() {
    await init()
    await writes
    return get().queue
  }

  return {
    init,
    readQueue,
    append: (track: DesktopMusicTrack) =>
      update(({ queue, history }) => ({
        queue: [...queue, { id: crypto.randomUUID(), track }],
        history,
      })),
    finishEntry: (id: string, status: MusicHistoryEntry['status']) =>
      update(({ queue, history }) => {
        const entry = queue.find((item) => item.id === id)
        if (!entry) return
        const { track } = entry
        const record = {
          id,
          track,
          title: track.title,
          artist: track.artist,
          status,
          time: Date.now(),
        }
        return {
          queue: queue.filter((item) => item.id !== id),
          history: [record, ...history].slice(0, historyLimit),
        }
      }),
    clearHistory: () => update(({ queue }) => ({ queue, history: [] })),
  }
}
