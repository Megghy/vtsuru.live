import { LazyStore } from '@tauri-apps/plugin-store'
import { createIndexedDbStorage, type AsyncKeyValueStorage } from '@vtsuru/platform'

import { readLegacyDesktopKv } from './legacyStorage'
import { isTauriRuntime } from './runtime'

const TAURI_STORE_FILE = 'vtsuru.data.json'
let lazyStoreInstance: LazyStore | null = null
let fallbackStorageInstance: AsyncKeyValueStorage | null = null

function getLazyStore(): LazyStore {
  if (!lazyStoreInstance) {
    lazyStoreInstance = new LazyStore(TAURI_STORE_FILE, {
      autoSave: true,
      defaults: {},
    })
  }
  return lazyStoreInstance
}

function getFallbackStorage(): AsyncKeyValueStorage {
  if (!fallbackStorageInstance) {
    fallbackStorageInstance = createIndexedDbStorage('vtsuru.desktop')
  }
  return fallbackStorageInstance
}

export async function desktopKvGet<T>(key: string): Promise<T | null> {
  if (isTauriRuntime()) {
    return (await getLazyStore().get<T>(key)) ?? null
  }
  return getFallbackStorage().get<T>(key)
}

export async function readPreviousDesktopKv<T>(key: string): Promise<T | null> {
  const value = await desktopKvGet<T>(key)
  return value ?? readLegacyDesktopKv<T>(key)
}

export async function desktopKvSet<T>(key: string, value: T): Promise<void> {
  if (isTauriRuntime()) {
    const store = getLazyStore()
    await store.set(key, value)
    return
  }
  await getFallbackStorage().set(key, value)
}

export async function flushDesktopKv(): Promise<void> {
  if (isTauriRuntime()) await getLazyStore().save()
}

export async function desktopKvRemove(key: string): Promise<void> {
  if (isTauriRuntime()) {
    await getLazyStore().delete(key)
    return
  }
  await getFallbackStorage().remove(key)
}

export async function desktopKvKeys(prefix?: string): Promise<string[]> {
  if (!isTauriRuntime()) return getFallbackStorage().keys(prefix)
  const all = await getLazyStore().keys()
  return prefix ? all.filter((key) => key.startsWith(prefix)) : all
}

export async function exportDesktopKvEntries(): Promise<Record<string, unknown>> {
  if (isTauriRuntime()) {
    const entries = await getLazyStore().entries<unknown>()
    return Object.fromEntries(entries)
  }
  const keys = await desktopKvKeys()
  const out: Record<string, unknown> = {}
  for (const key of keys) {
    out[key] = await desktopKvGet(key)
  }
  return out
}

export function createDesktopStorage(): AsyncKeyValueStorage {
  return {
    get: desktopKvGet,
    set: desktopKvSet,
    remove: desktopKvRemove,
    keys: desktopKvKeys,
  }
}
