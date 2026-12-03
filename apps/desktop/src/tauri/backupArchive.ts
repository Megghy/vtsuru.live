import JSZip from 'jszip'
import superjson from 'superjson'

import { exportDesktopKvEntries } from './storage'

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

export function restoreLocalCredentials(incoming: unknown, local: unknown): unknown {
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
      restoreLocalCredentials(value, local[key]),
    ]),
    ...Object.entries(local).filter(([key]) => sensitiveField.test(key)),
  ])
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
          .filter(
            ([key]) =>
              !key.startsWith('user.bilibili.') &&
              key !== 'webfetcher.rtmpInfo' &&
              !sensitiveEntry.test(key),
          )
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
