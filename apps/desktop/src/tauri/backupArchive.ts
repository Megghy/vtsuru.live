import JSZip from 'jszip'
import superjson from 'superjson'

import { selectBackupEntries, type DesktopBackupPreview } from './backupImport'
import { desktopKvGet, desktopKvSet, exportDesktopKvEntries, flushDesktopKv } from './storage'

const sensitiveEntry = /cookie|token|password|secret|credential|api[-_]?key/i
const sensitiveField =
  /(?:api[-_]?key|auth[-_]?token|access[-_]?token|refresh[-_]?token|secret[-_]?(?:id|key)|password|authorization|^(?:cookie|token|credential|access[-_]?key|sessdata|bili_jct|refresh_token))$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
  )
}

function withoutCredentials(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutCredentials)
  if (!isRecord(value)) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !sensitiveField.test(key))
      .map(([key, child]) => [key, withoutCredentials(child)]),
  )
}

function restoreLocalCredentials(incoming: unknown, local: unknown): unknown {
  if (Array.isArray(incoming) && Array.isArray(local)) {
    const previousById = new Map(
      local
        .filter(isRecord)
        .filter((entry) => typeof entry.id === 'string')
        .map((entry) => [entry.id, entry]),
    )
    return incoming.map((entry) =>
      isRecord(entry) ? restoreLocalCredentials(entry, previousById.get(entry.id)) : entry,
    )
  }
  if (!isRecord(incoming) || !isRecord(local)) return incoming
  return Object.fromEntries([
    ...Object.entries(incoming).map(([key, value]) => [
      key,
      restoreLocalCredentials(value, Object.hasOwn(local, key) ? local[key] : undefined),
    ]),
    ...Object.entries(local).filter(([key]) => sensitiveField.test(key)),
  ])
}

function isSensitiveEntry(key: string) {
  return (
    key.startsWith('user.bilibili.') || key === 'webfetcher.rtmpInfo' || sensitiveEntry.test(key)
  )
}

export async function restoreDesktopBackup(
  preview: DesktopBackupPreview,
  selected: ReadonlySet<string>,
) {
  const writes = []
  for (const [key, incoming] of selectBackupEntries(preview, selected)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('备份配置键无效')
    if (!preview.includesSensitiveCredentials && isSensitiveEntry(key)) continue
    const value = preview.includesSensitiveCredentials
      ? incoming
      : restoreLocalCredentials(withoutCredentials(incoming), await desktopKvGet(key))
    writes.push([key, value] as const)
  }
  for (const [key, value] of writes) await desktopKvSet(key, value)
  await flushDesktopKv()
  return writes.length
}

export async function buildDesktopBackupArchive(
  includeSensitiveCredentials: boolean,
  createdAt = Date.now(),
) {
  const entries = await exportDesktopKvEntries()
  const payload = includeSensitiveCredentials
    ? entries
    : Object.fromEntries(
        Object.entries(entries)
          .filter(([key]) => !isSensitiveEntry(key))
          .map(([key, value]) => [key, withoutCredentials(value)]),
      )
  const zip = new JSZip()
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        schemaVersion: 1,
        app: 'vtsuru-client',
        encoding: 'superjson',
        includesSensitiveCredentials: includeSensitiveCredentials,
        createdAt,
      },
      null,
      2,
    ),
  )
  zip.file('tauri-store.json', superjson.stringify(payload))
  return zip
}
