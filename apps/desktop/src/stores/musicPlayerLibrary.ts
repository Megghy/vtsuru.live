import { SongPlatform, type ResponseSongModel } from '@vtsuru/api/generated'
import type { RpcLocalFileEntry } from '@vtsuru/platform/rpc'

import { desktopKvGet, desktopKvSet, readPreviousDesktopKv } from '../tauri/storage'

const libraryKey = 'client.musicPlayer.library'
const legacyHistoryKey = 'vtsuru:setting:music-request:history'
const legacyQueueKey = 'vtsuru:setting:music-request:waiting'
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
  requester?: string
  pinned?: boolean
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
interface VueQueueEntry {
  requestId?: string
  from?: { name?: string }
  music: ResponseSongModel
  isPinned?: boolean
}

type Library = { queue: QueueEntry[]; history: MusicHistoryEntry[] }
type SavedLibrary = Library & { importedVueQueue?: true }

function libraryTrack(song: ResponseSongModel): DesktopMusicTrack {
  return { source: 'library', song, title: song.name, artist: song.author?.join(' / ') }
}

async function importVueQueue(library: Library): Promise<Library> {
  const oldQueue = await readPreviousDesktopKv<VueQueueEntry[]>(legacyQueueKey)
  if (!Array.isArray(oldQueue)) return library
  const ids = new Set(library.queue.map((entry) => entry.id))
  const imported: QueueEntry[] = []
  for (const entry of oldQueue) {
    if (!entry.music?.name) continue
    const id = entry.requestId || crypto.randomUUID()
    if (ids.has(id)) continue
    ids.add(id)
    imported.push({
      id,
      track: libraryTrack(entry.music),
      requester: entry.from?.name,
      pinned: entry.isPinned,
    })
  }
  const queue = [...library.queue, ...imported].toSorted(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)),
  )
  const merged = { ...library, queue }
  await saveLibrary(merged)
  return merged
}

function saveLibrary(library: Library): Promise<void> {
  return desktopKvSet<SavedLibrary>(libraryKey, { ...library, importedVueQueue: true })
}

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
  const saved = await desktopKvGet<SavedLibrary>(libraryKey)
  if (saved) return saved.importedVueQueue ? saved : importVueQueue(saved)
  const [queue, previousHistory] = await Promise.all([
    desktopKvGet<QueueEntry[]>('client.musicPlayer.queue'),
    desktopKvGet<PreviousHistoryEntry[]>('client.musicPlayer.history'),
  ])
  const oldHistory =
    previousHistory ?? (await readPreviousDesktopKv<VueHistoryEntry[]>(legacyHistoryKey))
  return importVueQueue({
    queue: queue ?? [],
    history: Array.isArray(oldHistory)
      ? oldHistory.flatMap((entry) => migrateHistory(entry) ?? []).slice(0, historyLimit)
      : [],
  })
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
      await saveLibrary(library)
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
          requester: entry.requester,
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
