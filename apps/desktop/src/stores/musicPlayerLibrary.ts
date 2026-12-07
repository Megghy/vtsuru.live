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

export interface RequestMetadata {
  requester?: string
  requesterKey?: string
  pinned?: boolean
}

export interface QueueEntry extends RequestMetadata {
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
interface VueQueueEntry {
  requestId?: string
  from?: { name?: string; uid?: number | null; oid?: string | null }
  music: ResponseSongModel
  isPinned?: boolean
}

type Library = { queue: QueueEntry[]; history: MusicHistoryEntry[] }
type SavedLibrary = Library & { importedVueQueue?: true }

export function libraryTrack(song: ResponseSongModel): DesktopMusicTrack {
  return { source: 'library', song, title: song.name, artist: song.author?.join(' / ') }
}

function legacyQueueId(entry: VueQueueEntry) {
  const source = String(entry.music.sourceId ?? entry.music.id ?? entry.music.name)
  const requester = String(entry.from?.uid ?? entry.from?.oid ?? entry.from?.name ?? '')
  return entry.requestId || `vue-queue:${source}:${requester}:${entry.isPinned ? 'pinned' : 'normal'}`
}

function legacyHistoryId(entry: VueHistoryEntry | PreviousHistoryEntry) {
  const track = 'title' in entry ? entry.title : entry.music.name
  const artist = 'title' in entry ? entry.artist ?? '' : entry.music.author?.join('/') ?? ''
  const requester = 'from' in entry ? entry.from?.name ?? '' : ''
  return `vue-history:${entry.time}:${entry.status}:${track}:${artist}:${requester}`
}

async function importVueQueue(library: Library): Promise<Library> {
  const [oldQueue, oldHistory] = await Promise.all([
    readPreviousDesktopKv<VueQueueEntry[]>(legacyQueueKey),
    readPreviousDesktopKv<VueHistoryEntry[]>(legacyHistoryKey),
  ])
  const ids = new Set(library.queue.map((entry) => entry.id))
  const importedQueue: QueueEntry[] = []
  if (Array.isArray(oldQueue)) {
    for (const entry of oldQueue) {
      if (!entry.music?.name) continue
      const id = legacyQueueId(entry)
      if (ids.has(id)) continue
      ids.add(id)
      importedQueue.push({
        id,
        track: libraryTrack(entry.music),
        requester: entry.from?.name,
        requesterKey:
          entry.from &&
          (String(entry.from.uid || entry.from.oid || entry.from.name || '') || undefined),
        pinned: entry.isPinned,
      })
    }
  }
  const historyIds = new Set(library.history.map((entry) => entry.id))
  const importedHistory: MusicHistoryEntry[] = []
  if (Array.isArray(oldHistory)) {
    for (const entry of oldHistory) {
      const id = legacyHistoryId(entry)
      if (historyIds.has(id)) continue
      const migrated = migrateHistory(entry, id)
      if (!migrated) continue
      historyIds.add(id)
      importedHistory.push(migrated)
    }
  }
  if (importedQueue.length === 0 && importedHistory.length === 0) return library
  const merged = {
    queue: [...library.queue, ...importedQueue].toSorted(
      (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)),
    ),
    history: [...library.history, ...importedHistory].slice(0, historyLimit),
  }
  await saveLibrary(merged)
  return merged
}
function saveLibrary(library: Library): Promise<void> {
  return desktopKvSet<SavedLibrary>(libraryKey, { ...library, importedVueQueue: true })
}

function migrateHistory(entry: VueHistoryEntry | PreviousHistoryEntry, id: string = crypto.randomUUID()): MusicHistoryEntry | null {
  if (!Number.isFinite(entry.time) || (entry.status !== 'played' && entry.status !== 'cancelled'))
    return null
  const base = { id, time: entry.time, status: entry.status }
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
  if (saved) return importVueQueue(saved)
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
    append: (
      track: DesktopMusicTrack,
      request?: RequestMetadata,
      validate?: (queue: QueueEntry[]) => void,
    ) =>
      update(({ queue, history }) => {
        validate?.(queue)
        const entry = { id: crypto.randomUUID(), track, ...request }
        const index = entry.pinned ? queue.findIndex((item) => !item.pinned) : -1
        return { queue: index < 0 ? [...queue, entry] : queue.toSpliced(index, 0, entry), history }
      }),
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
