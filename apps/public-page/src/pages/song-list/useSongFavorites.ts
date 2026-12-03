import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '@vtsuru/ui'

type FavoritesByOwner = Record<string, string[]>

const storageKey = 'SongList.FavoritesByOwner'
const queryKey = ['public-page', 'song-favorites'] as const

function decodeFavorites(value: unknown): FavoritesByOwner {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  return Object.fromEntries(
    Object.entries(parsed).filter(
      ([owner, songs]) =>
        /^\d+$/.test(owner) &&
        Array.isArray(songs) &&
        songs.every((song) => typeof song === 'string'),
    ),
  )
}

function openFavoritesStore(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    // The Vue site uses this out-of-line key store via idb-keyval.
    const request = indexedDB.open('vtsuru.live')
    request.onupgradeneeded = () => request.result.createObjectStore('kv')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
}

function transactFavorites(
  db: IDBDatabase,
  update?: (favorites: FavoritesByOwner) => FavoritesByOwner,
): Promise<FavoritesByOwner> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('kv', update ? 'readwrite' : 'readonly')
    const store = transaction.objectStore('kv')
    const request = store.get(storageKey)
    let favorites: FavoritesByOwner
    request.onsuccess = () => {
      try {
        favorites = decodeFavorites(request.result ?? localStorage.getItem(storageKey))
        if (update) {
          favorites = update(favorites)
          store.put(JSON.stringify(favorites), storageKey)
        }
      } catch (error) {
        reject(error)
        transaction.abort()
      }
    }
    transaction.oncomplete = () => resolve(favorites)
    transaction.onabort = () => reject(transaction.error ?? new Error('收藏存储操作已中断'))
  })
}

async function accessFavorites(update?: (favorites: FavoritesByOwner) => FavoritesByOwner) {
  const db = await openFavoritesStore()
  if (!db) {
    const stored = decodeFavorites(localStorage.getItem(storageKey))
    if (!update) return stored
    const next = update(stored)
    localStorage.setItem(storageKey, JSON.stringify(next))
    return next
  }

  try {
    return await transactFavorites(db, update)
  } finally {
    db.close()
  }
}

function toggleSong(
  favorites: FavoritesByOwner,
  ownerId: number,
  songKey: string,
): FavoritesByOwner {
  const favoritesForOwner = new Set(favorites[ownerId])
  if (!favoritesForOwner.delete(songKey)) favoritesForOwner.add(songKey)
  if (favoritesForOwner.size) favorites[ownerId] = [...favoritesForOwner]
  else delete favorites[ownerId]
  return favorites
}

export function useSongFavorites(ownerId: number) {
  const client = useQueryClient()
  const query = useQuery({ queryKey, queryFn: () => accessFavorites(), retry: false })
  const toggle = useMutation({
    scope: { id: storageKey },
    mutationFn: async (songKey: string) => {
      await client.cancelQueries({ queryKey })
      return accessFavorites((favorites) => toggleSong(favorites, ownerId, songKey))
    },
    onSuccess: (favorites) => client.setQueryData(queryKey, favorites),
    onError: () => toast.error('无法保存收藏，请检查浏览器存储设置'),
  })
  return {
    keys: new Set(query.data?.[ownerId]),
    unavailable: query.isError,
    loading: query.isPending,
    savingKey: toggle.isPending ? toggle.variables : undefined,
    toggle: toggle.mutate,
  }
}
