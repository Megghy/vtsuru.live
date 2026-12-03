import type { AsyncKeyValueStorage } from './types'

interface KvRecord {
  key: string
  value: unknown
  updatedAt: number
}

export function readLocalPref<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeLocalPref<T>(key: string, value: T): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota errors
  }
}

export function removeLocalPref(key: string): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore storage errors
  }
}

export function createMemoryStorage(): AsyncKeyValueStorage {
  const store = new Map<string, unknown>()
  return {
    async get<T>(key: string) {
      return (store.get(key) as T | undefined) ?? null
    },
    async set<T>(key: string, value: T) {
      store.set(key, value)
    },
    async remove(key: string) {
      store.delete(key)
    },
    async keys(prefix) {
      return Array.from(store.keys()).filter((key) => !prefix || key.startsWith(prefix))
    },
  }
}

export function createIndexedDbStorage(dbName = 'vtsuru.v2'): AsyncKeyValueStorage {
  if (typeof indexedDB === 'undefined') {
    return createMemoryStorage()
  }

  let tablePromise: Promise<import('dexie').Table<KvRecord, string>> | null = null

  const getTable = () => {
    if (!tablePromise) {
      tablePromise = import('dexie').then(({ Dexie }) => {
        const db = new Dexie(dbName)
        db.version(1).stores({
          kv: '&key, updatedAt',
        })
        return db.table<KvRecord, string>('kv')
      })
    }
    return tablePromise
  }

  return {
    async get<T>(key: string) {
      const table = await getTable()
      const record = await table.get(key)
      return (record?.value as T | undefined) ?? null
    },
    async set<T>(key: string, value: T) {
      const table = await getTable()
      await table.put({ key, value, updatedAt: Date.now() })
    },
    async remove(key: string) {
      const table = await getTable()
      await table.delete(key)
    },
    async keys(prefix) {
      const table = await getTable()
      return prefix
        ? table.where(':id').startsWith(prefix).primaryKeys()
        : table.toCollection().primaryKeys()
    },
  }
}
