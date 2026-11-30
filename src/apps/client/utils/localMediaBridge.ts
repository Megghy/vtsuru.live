import { invoke } from '@tauri-apps/api/core'
import { ref } from 'vue'

import { isTauri } from '@/shared/config/api'
import {
  desktopCreateStreamProxy,
  desktopFsGetDirs,
  desktopFsPickDir,
  desktopFsRemoveDir,
  desktopFsResolveUrl,
  desktopFsScan,
  isDesktopBridgeAvailable,
  refreshDesktopBridgeAvailability,
} from '@/shared/rpc/desktopBridge'

export interface MediaServerInfo {
  baseUrl: string
  token: string
}

export interface LocalAudioEntry {
  fileId: string
  dirRoot: string
  relativePath: string
  fileName: string
  ext: string
  size: number
  fingerprint: string
}

const authorizedMusicDirs = ref<string[]>([])
export const localAudioEntries = ref<LocalAudioEntry[]>([])
export const isScanningLocalAudio = ref(false)
let initialized = false

function normalizeSearchKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[\s\-_()（）[\]【】《》'"·.,!?！？:：/\\]+/g, '')
}

async function ensureBridgeAvailable(force = false): Promise<boolean> {
  if (isDesktopBridgeAvailable.value) return true
  return refreshDesktopBridgeAvailability(force)
}

export function getAuthorizedLocalMusicDirs() {
  return authorizedMusicDirs
}

export async function ensureLocalMediaBridgeReady(): Promise<void> {
  if (initialized) return
  if (!(await ensureBridgeAvailable(false))) return
  initialized = true
  try {
    authorizedMusicDirs.value = await desktopFsGetDirs('music')
    if (authorizedMusicDirs.value.length > 0) {
      await refreshLocalAudioIndex()
    }
  } catch (err) {
    initialized = false
    console.warn('[localMediaBridge] 初始化本地音乐目录失败:', err)
  }
}

export async function getMediaServerInfo(): Promise<MediaServerInfo | null> {
  if (!isTauri()) return null
  return invoke<MediaServerInfo>('get_media_server_info')
}

export async function refreshLocalAudioIndex(): Promise<LocalAudioEntry[]> {
  if (!(await ensureBridgeAvailable(false))) return []
  isScanningLocalAudio.value = true
  try {
    authorizedMusicDirs.value = await desktopFsGetDirs('music')
    const entries = await desktopFsScan('music')
    localAudioEntries.value = entries
    return entries
  } finally {
    isScanningLocalAudio.value = false
  }
}

export async function pickAndAddLocalMusicDir(): Promise<string[]> {
  if (!(await ensureBridgeAvailable(true))) return []
  const picked = await desktopFsPickDir('music')
  if (!picked) return authorizedMusicDirs.value
  authorizedMusicDirs.value = await desktopFsGetDirs('music')
  await refreshLocalAudioIndex()
  return authorizedMusicDirs.value
}

export async function removeLocalMusicDir(dir: string): Promise<string[]> {
  if (!(await ensureBridgeAvailable(true))) return []
  const verified = await desktopFsRemoveDir(dir, 'music')
  authorizedMusicDirs.value = verified
  await refreshLocalAudioIndex()
  return verified
}

export function searchLocalAudioEntries(keyword: string, limit = 10): LocalAudioEntry[] {
  const norm = normalizeSearchKey(keyword)
  if (!norm) return localAudioEntries.value.slice(0, limit)
  const rawLower = keyword.trim().toLowerCase()
  return localAudioEntries.value
    .map((entry) => {
      const nameNorm = normalizeSearchKey(entry.fileName)
      const relNorm = normalizeSearchKey(entry.relativePath)
      const isInst =
        entry.fileName.includes('伴奏') ||
        entry.fileName.toLowerCase().includes('inst') ||
        entry.fileName.toLowerCase().includes('off vocal') ||
        entry.relativePath.includes('伴奏')
      let score = 0
      if (nameNorm === norm) score += 100
      else if (nameNorm.includes(norm) || relNorm.includes(norm)) score += 60
      else if (entry.fileName.toLowerCase().includes(rawLower)) score += 40
      if (isInst) score += 10
      return { entry, score }
    })
    .filter((x) => x.score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.entry)
}

export async function resolveLocalTrackUrl(params: {
  relativePath?: string | null
  fingerprint?: string | null
  fileName?: string | null
}): Promise<string | null> {
  if (!(await ensureBridgeAvailable(false))) return null
  await ensureLocalMediaBridgeReady()
  return desktopFsResolveUrl({
    scope: 'music',
    relativePath: params.relativePath ?? undefined,
    fingerprint: params.fingerprint ?? undefined,
    fileName: params.fileName ?? undefined,
  })
}

export async function registerDesktopProxyStream(
  url: string,
  headers?: Record<string, string>,
): Promise<string> {
  const result = await desktopCreateStreamProxy({
    url,
    headers,
  })
  return result.url
}

function parseBiliSourceId(sourceId: string): { bvid: string; cid?: number } | null {
  const m = sourceId.trim().match(/(BV[0-9A-Za-z]{10})(?::(\d+))?/i)
  if (!m) return null
  return {
    bvid: m[1],
    cid: m[2] ? Number(m[2]) : undefined,
  }
}

/**
 * 桌面端/本地桥接优先利用本机住宅 IP 解析 B 站 DASH 音频流，避免 CDN 地域绑定与服务器出口 412。
 */
export async function resolveBilibiliDashOnDesktop(sourceId: string): Promise<string | null> {
  if (!(await ensureBridgeAvailable(false))) return null
  const parsed = parseBiliSourceId(sourceId)
  if (!parsed) return null

  try {
    const res = await desktopCreateStreamProxy({ biliDash: parsed })
    return res.url
  } catch {
    // 若本机未登录 B 站或旧壳暂不支持该 RPC 方法，交由后端 /api/music/resolve 兜底
    return null
  }
}
