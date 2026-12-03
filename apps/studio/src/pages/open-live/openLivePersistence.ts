import type { StoreApi } from 'zustand/vanilla'

import type { OpenLiveScope } from './openLiveScope'

type LegacyKeys<Data> = Record<keyof Data, string>

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeField(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function decodeField<T>(raw: string | null, initial: T): T | undefined {
  if (raw === null) return
  try {
    const value: unknown = JSON.parse(raw)
    if (Array.isArray(initial)) return Array.isArray(value) ? (value as T) : undefined
    if (
      initial &&
      typeof initial === 'object' &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      return { ...initial, ...value }
    }
  } catch {
    // Unreadable snapshots remain in storage for manual recovery.
  }
}

export interface OpenLiveLegacyImport {
  available: () => boolean
  restore: () => number
}

export function openLivePersistence<Data extends object>(
  scope: OpenLiveScope | null,
  module: 'queue' | 'live-request' | 'lottery' | 'danmuji',
  defaults: Data,
  legacyKeys: LegacyKeys<Data>,
) {
  const fields = Object.keys(legacyKeys) as (keyof Data & string)[]
  const keyFor = (field: string) => `vtsuru:open-live:v2:${scope}:${module}:${field}`
  const initial = { ...defaults }
  if (scope) {
    for (const field of fields) {
      initial[field] = decodeField(readRaw(keyFor(field)), defaults[field]) ?? defaults[field]
    }
  }

  function readUnclaimedField<Field extends keyof Data & string>(field: Field) {
    if (!scope || readRaw(keyFor(field)) !== null) return undefined
    return decodeField(readRaw(legacyKeys[field]), defaults[field])
  }

  function bind<State extends Data>(store: StoreApi<State>) {
    if (scope) {
      store.subscribe((state, previous) => {
        for (const field of fields) {
          if (state[field] !== previous[field]) writeField(keyFor(field), state[field])
        }
      })
    }

    const legacy: OpenLiveLegacyImport = {
      available: () => fields.some((field) => readUnclaimedField(field) !== undefined),
      restore: () => {
        const restored: Partial<Data> = {}
        let count = 0
        for (const field of fields) {
          const value = readUnclaimedField(field)
          if (value === undefined || !writeField(keyFor(field), value)) continue
          restored[field] = value
          count++
        }
        if (count) store.setState((state) => ({ ...state, ...restored }))
        return count
      },
    }
    return Object.assign(store, { legacy })
  }

  return { initial, bind }
}
