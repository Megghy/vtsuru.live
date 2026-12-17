import { createTauriLazyStore, isTauri } from '@/shared/platform'

import type { RemovableRef, StorageLikeAsync, UseStorageAsyncOptions } from '@vueuse/core'
import { useStorageAsync } from '@vueuse/core'
import { createStore, del, entries as idbEntries, get, set } from 'idb-keyval'
import { computed, effectScope, ref, toValue, watch, type Ref } from 'vue'

import { PERSIST_LEGACY_KEY_MAP } from '@/shared/storage/persistKeys'

type PersistBackend = 'tauri' | 'idb' | 'local' | 'memory'

const PERSIST_DB_NAME = 'vtsuru.live'
const PERSIST_STORE_NAME = 'kv'
const IDB_PROBE_TIMEOUT_MS = 1500
const IDB_STORE = createStore(PERSIST_DB_NAME, PERSIST_STORE_NAME)
const AUTO_ACTION_STORE = createStore('keyval-store', 'keyval')
const AUTO_ACTION_USER_DATA_STORE = createStore('AutoActionUserDataDB', 'userData')
const memoryStore = new Map<string, string>()

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 超时 (${timeoutMs}ms)`)), timeoutMs)
  })
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer !== undefined) clearTimeout(timer)
  })
}

function safeLocalStorageGet(key: string): { ok: true; value: string | null } | { ok: false; value: null } {
  try {
    return { ok: true, value: window.localStorage.getItem(key) }
  } catch {
    return { ok: false, value: null }
  }
}

function safeLocalStorageSet(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

function safeLocalStorageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // 忽略受限存储环境
  }
}

function canUseLocalStorage(): boolean {
  try {
    const storage = window.localStorage
    storage.setItem(BACKEND_TEST_KEY, '1')
    const v = storage.getItem(BACKEND_TEST_KEY)
    storage.removeItem(BACKEND_TEST_KEY)
    return v === '1'
  } catch {
    return false
  }
}

const MIGRATION_FLAG_KEY = 'vtsuru:meta:storage:migrated-localstorage-to-idb'
const LOCAL_CANONICAL_MIGRATION_FLAG_KEY = 'vtsuru:meta:storage:migrated-localstorage-to-canonical'
const UNIFIED_FLAG_KEY = 'vtsuru:meta:storage:unified-v1'
const BACKEND_TEST_KEY = 'vtsuru:meta:storage:backend-test'

export const AUTO_ACTION_USER_DATA_PREFIX = 'autoAction.userData.'

const LEGACY_TO_CANONICAL = new Map<string, string>(Object.entries(PERSIST_LEGACY_KEY_MAP))

let resolvedBackend: PersistBackend | null = null
let resolveBackendPromise: Promise<PersistBackend> | null = null
let migrationDone = false
let migrationPromise: Promise<void> | null = null
let tauriStorePromise: Promise<TauriStoreAdapter> | null = null

interface TauriStoreAdapter {
  get: <T>(key: string) => Promise<T | undefined>
  set: (key: string, value: unknown) => Promise<void>
  delete: (key: string) => Promise<boolean>
  keys: () => Promise<string[]>
  entries: () => Promise<[string, unknown][]>
  clear: () => Promise<void>
  save: () => Promise<void>
}

export function canonicalizePersistKey(key: string): string {
  const raw = key.trim()
  if (!raw) throw new Error('[persist] key 不能为空')
  return LEGACY_TO_CANONICAL.get(raw) ?? raw
}

function decodeStoredValue(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  if (!trimmed) return value
  try {
    return JSON.parse(value)
  } catch (err) {
    // 非 JSON 的原始字符串（如版本号、token）按原值返回；仅对疑似 JSON 对象/数组反序列化失败记录告警
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      console.warn('[persist] JSON 反序列化失败，已按原始字符串返回:', err)
    }
    return value
  }
}

function encodeForVueUse(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}

async function getTauriStore(): Promise<TauriStoreAdapter> {
  if (!tauriStorePromise) {
    tauriStorePromise = createTauriLazyStore('vtsuru.data.json', { autoSave: true, defaults: {} })
  }
  return tauriStorePromise
}

async function resolvePersistBackend(): Promise<PersistBackend> {
  if (resolvedBackend) return resolvedBackend
  if (!resolveBackendPromise) {
    resolveBackendPromise = (async () => {
      if (typeof window === 'undefined') {
        throw new TypeError('[persist] window 未定义，无法使用持久化存储')
      }
      if (isTauri()) return 'tauri'

      let hasIndexedDB = false
      try {
        hasIndexedDB = typeof window.indexedDB !== 'undefined' && window.indexedDB !== null
      } catch {
        hasIndexedDB = false
      }

      if (hasIndexedDB) {
        try {
          const ok = await withTimeout(
            (async () => {
              await set(BACKEND_TEST_KEY, '1', IDB_STORE)
              const v = await get<string>(BACKEND_TEST_KEY, IDB_STORE)
              await del(BACKEND_TEST_KEY, IDB_STORE)
              return v === '1'
            })(),
            IDB_PROBE_TIMEOUT_MS,
            '[persist] IndexedDB 探测',
          )
          if (ok) return 'idb'
        } catch (e) {
          console.warn('[persist] IndexedDB 不可用或响应超时，降级为 localStorage/memory', e)
        }
      }

      if (canUseLocalStorage()) return 'local'
      console.warn('[persist] localStorage 不可用，降级为内存存储')
      return 'memory'
    })()
  }

  resolvedBackend = await resolveBackendPromise
  return resolvedBackend
}

async function copyIfAbsent(store: TauriStoreAdapter, key: string, value: unknown): Promise<void> {
  if (value === undefined) return
  const existing = await store.get(key)
  if (existing !== undefined) return
  await store.set(key, value)
}

async function migrateIdbStoreIntoTauri(
  store: TauriStoreAdapter,
  idbStore: ReturnType<typeof createStore>,
  keyMap?: (key: string) => string,
): Promise<void> {
  const rows = await idbEntries(idbStore)
  for (const [rawKey, rawValue] of rows) {
    const key = keyMap ? keyMap(String(rawKey)) : String(rawKey)
    if (!key || key === BACKEND_TEST_KEY) continue
    await copyIfAbsent(store, key, decodeStoredValue(rawValue))
  }
}

async function migrateLocalStorageCanonicalIntoTauri(store: TauriStoreAdapter): Promise<void> {
  for (const [legacyKey, canonicalKey] of LEGACY_TO_CANONICAL.entries()) {
    const rawValue = localStorage.getItem(legacyKey) ?? localStorage.getItem(canonicalKey)
    if (rawValue == null) continue
    await copyIfAbsent(store, canonicalKey, decodeStoredValue(rawValue))
  }
}

async function migrateIntoTauri(): Promise<void> {
  const store = await getTauriStore()
  const migrated = await store.get<string>(UNIFIED_FLAG_KEY)
  if (migrated === '1') return

  await migrateLocalStorageCanonicalIntoTauri(store)
  await migrateIdbStoreIntoTauri(store, IDB_STORE)
  await migrateIdbStoreIntoTauri(store, AUTO_ACTION_STORE)
  await migrateIdbStoreIntoTauri(store, AUTO_ACTION_USER_DATA_STORE, (key) =>
    key.startsWith(AUTO_ACTION_USER_DATA_PREFIX) ? key : `${AUTO_ACTION_USER_DATA_PREFIX}${key}`,
  )
  await store.set(UNIFIED_FLAG_KEY, '1')
  await store.save()
}

async function migrateLocalStorageToIdb(ctrl: { aborted: boolean; abortTx?: () => void }): Promise<void> {
  const migrated = await get<string>(MIGRATION_FLAG_KEY, IDB_STORE)
  if (ctrl.aborted || migrated === '1') return

  const entriesToWrite: Array<[string, string]> = []
  const keysToClean: string[] = []
  let allReadable = true

  for (const [legacyKey, canonicalKey] of LEGACY_TO_CANONICAL.entries()) {
    const legacyRead = safeLocalStorageGet(legacyKey)
    const canonicalRead = safeLocalStorageGet(canonicalKey)
    if (!legacyRead.ok || !canonicalRead.ok) {
      allReadable = false
      continue
    }

    const rawValue = legacyRead.value ?? canonicalRead.value
    if (rawValue != null) {
      entriesToWrite.push([canonicalKey, rawValue])
    }
    if (legacyRead.value != null) keysToClean.push(legacyKey)
    if (canonicalRead.value != null) keysToClean.push(canonicalKey)
  }

  if (ctrl.aborted) return

  // 单事务原子提交所有待迁移键值与完成标记；超时时可直接 abort 事务撤销写入，且仅在整批提交成功后才清理 localStorage 旧键
  await IDB_STORE('readwrite', (store) => {
    const tx = store.transaction
    ctrl.abortTx = () => {
      try {
        tx.abort()
      } catch {
        // 事务已结束时忽略 abort 异常
      }
    }
    if (ctrl.aborted) {
      ctrl.abortTx()
      return Promise.reject(new Error('[persist] IDB 迁移已中止'))
    }

    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('[persist] IDB 迁移事务已中止'))
      tx.onerror = () => reject(tx.error ?? new Error('[persist] IDB 迁移事务失败'))

      let pendingChecks = entriesToWrite.length
      const writeFlagIfReady = () => {
        if (ctrl.aborted) {
          ctrl.abortTx?.()
          return
        }
        if (allReadable) {
          store.put('1', MIGRATION_FLAG_KEY)
        }
      }

      if (pendingChecks === 0) {
        writeFlagIfReady()
        return
      }

      for (const [canonicalKey, rawValue] of entriesToWrite) {
        const req = store.get(canonicalKey)
        req.onsuccess = () => {
          if (ctrl.aborted) {
            ctrl.abortTx?.()
            return
          }
          if (req.result == null) {
            store.put(rawValue, canonicalKey)
          }
          pendingChecks -= 1
          if (pendingChecks === 0) {
            writeFlagIfReady()
          }
        }
      }
    })
  })

  if (ctrl.aborted) return
  for (const key of keysToClean) {
    safeLocalStorageRemove(key)
  }
}

async function migrateLocalStorageCanonical(): Promise<void> {
  const flagRead = safeLocalStorageGet(LOCAL_CANONICAL_MIGRATION_FLAG_KEY)
  if (!flagRead.ok || flagRead.value === '1') return

  let allSucceeded = true
  for (const [legacyKey, canonicalKey] of LEGACY_TO_CANONICAL.entries()) {
    const legacyRead = safeLocalStorageGet(legacyKey)
    if (!legacyRead.ok) {
      allSucceeded = false
      continue
    }
    const rawValue = legacyRead.value
    if (rawValue == null) continue

    const canonicalRead = safeLocalStorageGet(canonicalKey)
    if (!canonicalRead.ok) {
      allSucceeded = false
      continue
    }
    if (canonicalRead.value == null) {
      if (!safeLocalStorageSet(canonicalKey, rawValue)) {
        allSucceeded = false
        continue
      }
    }
    safeLocalStorageRemove(legacyKey)
  }

  if (allSucceeded) {
    safeLocalStorageSet(LOCAL_CANONICAL_MIGRATION_FLAG_KEY, '1')
  }
}

async function ensureMigrated(): Promise<void> {
  if (migrationDone) return
  if (!migrationPromise) {
    migrationPromise = (async () => {
      try {
        const backend = await resolvePersistBackend()
        if (backend === 'tauri') {
          await migrateIntoTauri()
        } else if (backend === 'idb') {
          const ctrl: { aborted: boolean; abortTx?: () => void } = { aborted: false }
          try {
            await withTimeout(migrateLocalStorageToIdb(ctrl), IDB_PROBE_TIMEOUT_MS * 2, '[persist] IDB 迁移')
          } catch (err) {
            ctrl.aborted = true
            ctrl.abortTx?.()
            // IDB 迁移超时/失败时同步降级后端，避免后续业务读写继续命中卡死的 IDB 并阻止超时迁移继续提交副作用
            const fallback: PersistBackend = canUseLocalStorage() ? 'local' : 'memory'
            resolvedBackend = fallback
            resolveBackendPromise = Promise.resolve(fallback)
            console.warn(`[persist] IDB 迁移失败，已降级为 ${fallback}:`, err)
            if (fallback === 'local') {
              await migrateLocalStorageCanonical()
            }
          }
        } else if (backend === 'local') {
          await migrateLocalStorageCanonical()
        }
      } catch (err) {
        console.warn('[persist] 存储迁移失败，已跳过以继续启动:', err)
      } finally {
        migrationDone = true
      }
    })()
  }
  await migrationPromise
}

async function persistGetJson<T>(key: string): Promise<T | undefined> {
  await ensureMigrated()
  const backend = await resolvePersistBackend()
  if (backend === 'tauri') {
    return await (await getTauriStore()).get<T>(key)
  }
  if (backend === 'idb') {
    const value = await get<unknown>(key, IDB_STORE)
    if (value == null) return undefined
    return decodeStoredValue(value) as T
  }
  if (backend === 'memory') {
    const raw = memoryStore.get(key)
    if (raw == null) return undefined
    return decodeStoredValue(raw) as T
  }
  // 写 localStorage 失败降级落入 memoryStore 的覆盖值优先于旧磁盘值，保证写后可读
  if (memoryStore.has(key)) {
    return decodeStoredValue(memoryStore.get(key)) as T
  }
  const read = safeLocalStorageGet(key)
  if (!read.ok || read.value == null) return undefined
  return decodeStoredValue(read.value) as T
}

async function persistSetJson(key: string, value: unknown): Promise<void> {
  await ensureMigrated()
  const backend = await resolvePersistBackend()
  if (backend === 'tauri') {
    await (await getTauriStore()).set(key, value)
    return
  }
  const raw = encodeForVueUse(value)
  if (backend === 'idb') {
    await set(key, raw, IDB_STORE)
    return
  }
  if (backend === 'memory') {
    memoryStore.set(key, raw)
    return
  }
  if (safeLocalStorageSet(key, raw)) {
    memoryStore.delete(key)
  } else {
    memoryStore.set(key, raw)
  }
}

const persistedAsyncStorage: StorageLikeAsync = {
  async getItem(key) {
    const value = await persistGetJson(key)
    if (value === undefined) return null
    return encodeForVueUse(value)
  },
  async setItem(key, value) {
    await persistSetJson(key, decodeStoredValue(value))
  },
  async removeItem(key) {
    await ensureMigrated()
    const backend = await resolvePersistBackend()
    if (backend === 'tauri') {
      await (await getTauriStore()).delete(key)
      return
    }
    if (backend === 'idb') {
      await del(key, IDB_STORE)
      return
    }
    if (backend === 'memory') {
      memoryStore.delete(key)
      return
    }
    safeLocalStorageRemove(key)
    memoryStore.delete(key)
  },
}

type PersistKey = string | Ref<string> | (() => string)

const sharedRefCache = new Map<string, RemovableRef<any>>()
const sharedReadyCache = new Map<string, Promise<any>>()
// 静态持久化 key 缓存实例脱离调用方组件 scope，防止首个挂载组件卸载后停止写入底层存储
const sharedPersistScope = effectScope(true)

function createPersistedBinding<T>(
  key: PersistKey,
  initialValue: T,
  options?: UseStorageAsyncOptions<T>,
  staticCanonicalKey?: string,
): RemovableRef<T> {
  const canonicalKey = computed(() => canonicalizePersistKey(toValue(key)))

  let resolveReady: (val: any) => void
  const readyPromise = new Promise<any>((resolve) => {
    resolveReady = resolve
  })
  if (staticCanonicalKey) {
    sharedReadyCache.set(staticCanonicalKey, readyPromise)
  }

  const mergeDefaults =
    options?.mergeDefaults ??
    (initialValue !== null && typeof initialValue === 'object' && !Array.isArray(initialValue))

  const wrappedOptions: UseStorageAsyncOptions<T> = {
    ...options,
    mergeDefaults,
    onReady: (value: T) => {
      resolveReady(value)
      options?.onReady?.(value)
    },
  }

  const state = ref<T>(initialValue) as RemovableRef<T>
  ;(state as any).ready = readyPromise
  let active: any = null
  let stopFromStorage: (() => void) | null = null
  let stopToStorage: (() => void) | null = null
  let syncing = false

  function bind(nextCanonicalKey: string) {
    stopFromStorage?.()
    stopToStorage?.()
    stopFromStorage = null
    stopToStorage = null

    const storageRef = useStorageAsync<T>(nextCanonicalKey, initialValue, persistedAsyncStorage, wrappedOptions) as any

    active = storageRef

    stopFromStorage = watch(
      () => storageRef.value as T,
      (v) => {
        syncing = true
        state.value = v
        syncing = false
      },
      { deep: true, immediate: true },
    )

    stopToStorage = watch(
      state,
      (v) => {
        if (syncing) return
        if (active !== storageRef) return
        storageRef.value = v
      },
      { deep: true },
    )
  }

  watch(
    canonicalKey,
    (k) => {
      bind(k)
    },
    { immediate: true },
  )

  ;(state as any).remove = () => {
    const storageRef = active
    if (storageRef?.remove) return storageRef.remove()
    return persistedAsyncStorage.removeItem(canonicalKey.value)
  }

  if (staticCanonicalKey) {
    sharedRefCache.set(staticCanonicalKey, state)
  }

  return state
}

export function usePersistedStorage<T>(
  key: PersistKey,
  initialValue: T,
  options?: UseStorageAsyncOptions<T>,
): RemovableRef<T> {
  const isStaticKey = typeof key === 'string'

  if (isStaticKey) {
    const canonicalStaticKey = canonicalizePersistKey(key)
    const cached = sharedRefCache.get(canonicalStaticKey)
    if (cached) {
      if (options?.onReady) {
        const readyPromise = sharedReadyCache.get(canonicalStaticKey)
        if (readyPromise) {
          void readyPromise.then((val) => options.onReady?.(val))
        } else {
          options.onReady(cached.value)
        }
      }
      return cached as RemovableRef<T>
    }

    const created = sharedPersistScope.run(() =>
      createPersistedBinding(key, initialValue, options, canonicalStaticKey),
    )
    if (!created) {
      throw new Error(`[persist] 无法在持久化作用域中创建 key: ${canonicalStaticKey}`)
    }
    return created
  }

  return createPersistedBinding(key, initialValue, options)
}

export function whenPersistedReady<T>(storage: RemovableRef<T>): Promise<T> {
  const ready = (storage as RemovableRef<T> & { ready?: Promise<T> }).ready
  return ready ?? Promise.resolve(storage.value)
}

export function persistLoaded(storage: RemovableRef<unknown>) {
  const loaded = ref(false)
  void whenPersistedReady(storage).then(() => {
    loaded.value = true
  })
  return loaded
}

export async function persistedGetItemRaw(key: string): Promise<string | null> {
  return persistedAsyncStorage.getItem(canonicalizePersistKey(key))
}

export async function persistedSetItemRaw(key: string, value: string): Promise<void> {
  await persistedAsyncStorage.setItem(canonicalizePersistKey(key), value)
}

export async function persistedRemoveItem(key: string): Promise<void> {
  await persistedAsyncStorage.removeItem(canonicalizePersistKey(key))
}

export async function persistedGetJson<T>(key: string): Promise<T | undefined> {
  return persistGetJson<T>(canonicalizePersistKey(key))
}

export async function persistedSetJson(key: string, value: unknown): Promise<void> {
  await persistSetJson(canonicalizePersistKey(key), value)
}

export async function persistedEntries(): Promise<[string, unknown][]> {
  await ensureMigrated()
  const backend = await resolvePersistBackend()
  if (backend === 'tauri') {
    return await (await getTauriStore()).entries()
  }
  if (backend === 'idb') {
    const rows = await idbEntries(IDB_STORE)
    return rows.map(([key, value]) => [String(key), decodeStoredValue(value)])
  }
  if (backend === 'memory') {
    return Array.from(memoryStore.entries()).map(([key, value]) => [key, decodeStoredValue(value)])
  }
  const merged = new Map<string, unknown>()
  try {
    const storage = window.localStorage
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (!key) continue
      const read = safeLocalStorageGet(key)
      if (read.ok) merged.set(key, decodeStoredValue(read.value))
    }
  } catch {
    // 忽略受限存储枚举异常
  }
  for (const [key, value] of memoryStore.entries()) {
    merged.set(key, decodeStoredValue(value))
  }
  return Array.from(merged.entries())
}

export async function persistedListKeys(prefix?: string): Promise<string[]> {
  const keys = (await persistedEntries()).map(([key]) => key)
  return prefix ? keys.filter((key) => key.startsWith(prefix)) : keys
}

export async function persistedFlush(): Promise<void> {
  await ensureMigrated()
  if ((await resolvePersistBackend()) === 'tauri') {
    await (await getTauriStore()).save()
  }
}

export async function persistedRemoveKeys(keys: string[]): Promise<void> {
  await Promise.all(keys.map((key) => persistedAsyncStorage.removeItem(key)))
}

export async function persistedSetMany(entries: Array<[string, unknown]>): Promise<void> {
  for (const [key, value] of entries) {
    await persistSetJson(key, value)
  }
}

export async function initPersistedStorage(): Promise<void> {
  await resolvePersistBackend()
  await ensureMigrated()
}
