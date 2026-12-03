const LEGACY_LOCAL_KEYS: Record<string, string> = {
  'vtsuru:cookie': 'Cookie',
  'vtsuru:settings:theme': 'Settings.Theme',
  'vtsuru:setting:danmaku-window': 'Setting.DanmakuWindow',
  'vtsuru:setting:gift-window': 'Setting.GiftWindow',
  'vtsuru:setting:speech': 'Setting.Speech',
  'vtsuru:setting:music-request:history': 'Setting.MusicRequest.History',
  'vtsuru:setting:music-request:waiting': 'Setting.MusicRequest.Waiting',
  'vtsuru:user:bilibili:cookie': 'user.bilibili.cookie',
}

function decode<T>(raw: unknown): T | null {
  if (raw == null) return null
  if (typeof raw !== 'string') return raw as T
  try {
    return JSON.parse(raw) as T
  } catch {
    return raw as T
  }
}

async function readLegacyDatabase(
  dbName: string,
  storeName: string,
  key: string,
): Promise<unknown> {
  if (typeof indexedDB === 'undefined') return null
  if (!(await indexedDB.databases()).some(({ name }) => name === dbName)) return null

  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    if (!db.objectStoreNames.contains(storeName)) return null
    return await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction(storeName).objectStore(storeName).get(key)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export async function readLegacyDesktopKv<T>(key: string): Promise<T | null> {
  const stored = await readLegacyDatabase('vtsuru.live', 'kv', key)
  if (stored != null) return decode<T>(stored)
  if (key.startsWith('autoAction.') || key.startsWith('autoAction_history_')) {
    const stored = await readLegacyDatabase('keyval-store', 'keyval', key)
    if (stored != null) return decode<T>(stored)
  }
  const alias = LEGACY_LOCAL_KEYS[key]
  return decode<T>(localStorage.getItem(key) ?? (alias ? localStorage.getItem(alias) : null))
}
