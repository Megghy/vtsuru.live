import {
  migrateUserPagesSettings,
  type BlockNode,
  type BlockPageProject,
  type UserPagesSettings,
} from '@vtsuru/scene-core/user-page'

import { getLayoutChildrenReadonly, setLayoutChildren } from './blockTree'

export interface UserPagesLocalDraftSnapshot {
  accountId: number
  settings: UserPagesSettings
  baseSnapshot: string | null
  savedAt: number
}

export const MAX_CONFIG_BYTES = 1024 * 1024

const IDB_DB_NAME = 'vtsuru_user_pages_drafts_v2'
const IDB_STORE_NAME = 'drafts'
const IDB_VERSION = 1
const FALLBACK_STORAGE_PREFIX = 'vtsuru:user-pages:local-draft:v2:'

function openDraftDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_DB_NAME, IDB_VERSION)
      req.addEventListener('upgradeneeded', () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME, { keyPath: 'accountId' })
        }
      })
      req.addEventListener('success', () => resolve(req.result))
      req.addEventListener('error', () => resolve(null))
    } catch {
      resolve(null)
    }
  })
}

function parseDraftSnapshot(raw: unknown, accountId: number): UserPagesLocalDraftSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  const baseSnapshot =
    typeof obj.baseSnapshot === 'string'
      ? obj.baseSnapshot
      : obj.baseSnapshot === null
        ? null
        : null
  if (obj.baseSnapshot !== null && typeof obj.baseSnapshot !== 'string') return null
  return {
    accountId,
    settings: migrateUserPagesSettings(obj.settings),
    baseSnapshot,
    savedAt:
      typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : Date.now(),
  }
}

export async function readLocalUserPagesDraft(
  accountId: number,
): Promise<UserPagesLocalDraftSnapshot | null> {
  const db = await openDraftDb()
  if (db) {
    try {
      const record = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly')
        const store = tx.objectStore(IDB_STORE_NAME)
        const req = store.get(accountId)
        req.addEventListener('success', () => resolve(req.result ?? null))
        req.addEventListener('error', () => resolve(null))
      })
      db.close()
      if (record) return parseDraftSnapshot(record, accountId)
    } catch {
      db.close()
    }
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(`${FALLBACK_STORAGE_PREFIX}${accountId}`)
      if (raw) return parseDraftSnapshot(JSON.parse(raw), accountId)
    } catch {
      return null
    }
  }
  return null
}

export async function writeLocalUserPagesDraft(
  snapshot: UserPagesLocalDraftSnapshot,
): Promise<void> {
  const db = await openDraftDb()
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite')
        const store = tx.objectStore(IDB_STORE_NAME)
        const req = store.put(snapshot)
        req.addEventListener('success', () => resolve())
        req.addEventListener('error', () => resolve())
      })
      db.close()
      return
    } catch {
      db.close()
    }
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(
        `${FALLBACK_STORAGE_PREFIX}${snapshot.accountId}`,
        JSON.stringify(snapshot),
      )
    } catch {
      // ignore quota errors
    }
  }
}

export async function clearLocalUserPagesDraft(accountId: number): Promise<void> {
  const db = await openDraftDb()
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite')
        const store = tx.objectStore(IDB_STORE_NAME)
        const req = store.delete(accountId)
        req.addEventListener('success', () => resolve())
        req.addEventListener('error', () => resolve())
      })
    } finally {
      db.close()
    }
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(`${FALLBACK_STORAGE_PREFIX}${accountId}`)
    } catch {
      // ignore
    }
  }
}

function stableStringify(value: unknown): string {
  const seen = new WeakSet<object>()
  const normalize = (x: unknown): unknown => {
    if (!x || typeof x !== 'object') return x
    if (Array.isArray(x)) return x.map(normalize)
    if (seen.has(x)) return undefined
    seen.add(x)
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(x).toSorted()) {
      const val = (x as Record<string, unknown>)[k]
      if (val !== undefined) out[k] = normalize(val)
    }
    return out
  }
  return JSON.stringify(normalize(value))
}

export function isSameSettings(
  a: UserPagesSettings | null | undefined,
  b: UserPagesSettings | null | undefined,
): boolean {
  if (!a || !b) return false
  try {
    return stableStringify(a) === stableStringify(b)
  } catch {
    return false
  }
}

export function isSnapshotMatching(
  snapshot: string | null | undefined,
  settings: UserPagesSettings | null | undefined,
): boolean {
  if (!snapshot || !settings) return false
  try {
    return stableStringify(JSON.parse(snapshot)) === stableStringify(settings)
  } catch {
    return false
  }
}

export function isEmptyDraftPlaceholder(settings: UserPagesSettings | null): boolean {
  if (!settings || settings.version !== 2 || Object.keys(settings.pages ?? {}).length !== 0) {
    return false
  }
  if (
    Object.keys(settings).some(
      (key) =>
        key !== 'version' &&
        key !== 'home' &&
        key !== 'pages' &&
        (settings as unknown as Record<string, unknown>)[key] !== undefined,
    )
  ) {
    return false
  }
  if (!settings.home || settings.home.mode !== 'legacy') return false
  const homeKeys = Object.entries(settings.home)
    .filter(([, v]) => v !== undefined)
    .map(([k]) => k)
  return (
    homeKeys.every(
      (k) => k === 'mode' || k === 'navVisible' || k === 'navOrder' || k === 'ogImageFile',
    ) && !settings.home.ogImageFile
  )
}

export function isMeaningfulSettings(
  settings: UserPagesSettings | null | undefined,
): settings is UserPagesSettings {
  if (!settings || settings.version !== 2) return false
  if (settings.home) return true
  return Object.keys(settings.pages ?? {}).length > 0
}

export function estimateUtf8Bytes(text: string): number {
  try {
    return new TextEncoder().encode(text).length
  } catch {
    return text.length
  }
}

function isHiddenEmptyBlock(block: BlockNode): boolean {
  if (!block.hidden) return false
  if (block.type === 'layout') {
    const children = getLayoutChildrenReadonly(block)
    return !children || children.every(isHiddenEmptyBlock)
  }
  if (block.type === 'spacer') return true
  const p = block.props
  if (
    block.type === 'heading' ||
    block.type === 'text' ||
    block.type === 'divider' ||
    block.type === 'footer'
  ) {
    return !String(p.text ?? p.content ?? p.label ?? '').trim()
  }
  if (block.type === 'richText') {
    return !String(p.html ?? '')
      .replace(/<[^>]+>/g, '')
      .trim()
  }
  return false
}

export function pruneHiddenEmptyBlocks(settingsToPrune: UserPagesSettings): number {
  let removed = 0
  const pruneList = (list: BlockNode[]): BlockNode[] => {
    const out: BlockNode[] = []
    for (const block of list) {
      if (isHiddenEmptyBlock(block)) {
        removed += 1
        continue
      }
      if (block.type === 'layout') {
        const children = getLayoutChildrenReadonly(block)
        if (children) {
          setLayoutChildren(block, pruneList(children))
        }
      }
      out.push(block)
    }
    return out
  }
  const pruneProject = (project: BlockPageProject | undefined) => {
    if (!project) return
    project.blocks = pruneList(project.blocks)
  }
  if (settingsToPrune.home?.mode === 'block') pruneProject(settingsToPrune.home.block)
  for (const cfg of Object.values(settingsToPrune.pages ?? {})) {
    if (cfg.mode === 'block') pruneProject(cfg.block)
  }
  return removed
}
