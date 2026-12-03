import { open } from '@tauri-apps/plugin-dialog'
import type { RpcLocalFileEntry } from '@vtsuru/platform/rpc'

import { isTauriRuntime, strictInvoke } from '../tauri/runtime'
import { desktopKvGet, desktopKvSet } from '../tauri/storage'

const SCOPE = 'vts-macro-audio'
const DIRS_KEY = 'vts.macroAudioDirectories'
const EXTENSIONS = ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'webm']

function normalizePath(path: string) {
  return path
    .replaceAll('\\', '/')
    .replace(/^\/\/\?\/UNC\//i, '//')
    .replace(/^\/\/\?\//, '')
    .replace(/\/+$/, '')
}

function pathKey(path: string) {
  const normalized = normalizePath(path)
  return isWindowsPath(normalized) ? normalized.toLowerCase() : normalized
}

function isWindowsPath(path: string) {
  return /^(?:[a-z]:(?:\/|$)|\/\/)/i.test(path)
}

async function scanAudioDirectory(dir: string) {
  // Native file IDs are derived from relative paths, so index each directory separately.
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pathKey(dir)))
  const suffix = Array.from(new Uint8Array(hash, 0, 12), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  const scope = `vts-sfx-${suffix}`
  const entries = await strictInvoke<RpcLocalFileEntry[]>('host_scan_authorized_dirs', {
    scope,
    dirs: [dir],
    extensions: EXTENSIONS,
    withFingerprint: false,
  })
  return { scope, entries }
}

function matchesAudioPath(
  { dirRoot, relativePath }: RpcLocalFileEntry,
  requested: string,
  absolute: boolean,
) {
  if (absolute) return pathKey(`${normalizePath(dirRoot)}/${relativePath}`) === requested
  const relative = normalizePath(relativePath)
  if (isWindowsPath(normalizePath(dirRoot)))
    return relative.toLowerCase() === requested.toLowerCase()
  return relative === requested
}

export async function pickVtsMacroAudio() {
  const folder = await open({ directory: true, multiple: false, title: '选择要授权的音效目录' })
  if (typeof folder !== 'string') return null
  const file = await open({
    defaultPath: folder,
    multiple: false,
    title: '选择音效文件',
    filters: [{ name: '音频文件', extensions: EXTENSIONS }],
  })
  if (typeof file !== 'string') return null
  if (!pathKey(file).startsWith(`${pathKey(folder)}/`)) throw new Error('请选择授权目录内的文件')
  const saved = (await desktopKvGet<string[]>(DIRS_KEY)) ?? []
  const dirs = [...saved.filter((value) => pathKey(value) !== pathKey(folder)), folder]
  const approved = await strictInvoke<string[]>('host_set_authorized_dirs', { scope: SCOPE, dirs })
  await desktopKvSet(DIRS_KEY, approved)
  return file
}

export async function resolveVtsMacroAudio(path: string): Promise<string> {
  if (/^(https?:|blob:|data:)/i.test(path)) return path
  if (!isTauriRuntime()) return path
  const dirs = (await desktopKvGet<string[]>(DIRS_KEY)) ?? []
  const absolute = /^(?:[a-z]:[\\/]|[\\/])/i.test(path)
  const requested = pathKey(path)
  const roots = absolute
    ? dirs
        .filter((dir) => requested.startsWith(`${pathKey(dir)}/`))
        .toSorted((a, b) => pathKey(b).length - pathKey(a).length)
        .slice(0, 1)
    : dirs
  if (!roots.length) throw new Error('请先授权音效所在目录')
  const indexes = await Promise.all(roots.map(scanAudioDirectory))
  const matches = indexes.flatMap(({ scope, entries }) =>
    entries
      .filter((entry) => matchesAudioPath(entry, requested, absolute))
      .map(({ fileId }) => ({ scope, fileId })),
  )
  const file = matches[0]
  if (!file || matches.length !== 1) throw new Error('授权目录中找不到唯一的音效文件')
  const url = await strictInvoke<string | null>('host_resolve_authorized_file_url', file)
  if (!url) throw new Error('无法取得本地音效的播放地址')
  return url
}
