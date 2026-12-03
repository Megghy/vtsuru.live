import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'Bili.Auth.Selected'
const listeners = new Set<() => void>()
let snapshot: { token: string | null; revision: number } = { token: null, revision: 0 }

export function readSelectedBiliToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const token: unknown = raw?.startsWith('"') ? JSON.parse(raw) : raw
    return typeof token === 'string' ? token.trim() || null : null
  } catch {
    return null
  }
}

export function writeSelectedBiliToken(token: string | null): void {
  if (typeof window === 'undefined') return
  const trimmed = token?.trim()
  if (trimmed) window.localStorage.setItem(STORAGE_KEY, trimmed)
  else window.localStorage.removeItem(STORAGE_KEY)
  for (const listener of listeners) listener()
}

export function getSelectedBiliCredential() {
  const token = readSelectedBiliToken()
  if (token !== snapshot.token) snapshot = { token, revision: snapshot.revision + 1 }
  return snapshot
}

function subscribe(listener: () => void): () => void {
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useSelectedBiliCredential() {
  return useSyncExternalStore(subscribe, getSelectedBiliCredential)
}
