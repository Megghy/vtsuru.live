import type { BilibiliPageItem, ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'
import { getApiMusicBilibiliPages, getApiMusicSearch } from '@/api/generated/music/music'
import { getApiSongListGetNeteaseList } from '@/api/generated/song-list/song-list'
import { vtsuruMutator } from '@/api/orval-mutator'
import {
  desktopCapabilities,
  desktopInvokeInternal,
  isDesktopBridgeAvailable,
  refreshDesktopBridgeAvailability,
} from '@/shared/rpc/desktopBridge'

export interface NeteaseAccountStatus {
  loggedIn: boolean
  isValid: boolean
  userId?: number | null
  nickname?: string | null
  avatarUrl?: string | null
  vipType: number
  redVipLevel: number
  updatedAt?: number | null
  message?: string | null
}

export interface NeteaseTrackDto {
  id: number
  sourceId: string
  name: string
  author: string[]
  album?: string | null
  cover?: string | null
  durationMs?: number | null
  fee: number
  canPlay: boolean
  vipOnly: boolean
}

export interface NeteasePlaylistSummary {
  id: number
  name: string
  coverImgUrl?: string | null
  trackCount: number
  privacy: number
}

export interface NeteaseResolveLocalResult {
  url: string
  proxyUrl?: string | null
  br: number
  size: number
  fileType?: string | null
  level?: string | null
  isTrial: boolean
  trialStartMs?: number | null
  trialEndMs?: number | null
  headers?: Record<string, string>
}

export interface NeteaseLyricLocalResult {
  lrc: string
  tlyric?: string | null
  romalrc?: string | null
  source: string
}

interface LocalBiliSearchItem {
  id: number
  sourceId: string
  name: string
  author: string[]
  cover?: string | null
  durationMs?: number | null
  externalUrl?: string | null
  description?: string | null
}

const NETEASE_STATUS_CACHE_TTL_MS = 15_000
const KANA_RE = /[\u3041-\u3096\u30A1-\u30FA]/g

let cachedNeteaseStatus: { value: NeteaseAccountStatus | null; fetchedAt: number } | null = null

export function invalidateDesktopNeteaseStatusCache(): void {
  cachedNeteaseStatus = null
}

async function ensureBridge(): Promise<boolean> {
  if (isDesktopBridgeAvailable.value) return true
  return refreshDesktopBridgeAvailability(false)
}

function hostSupportsNeteaseLocal(): boolean {
  const cap = desktopCapabilities.value
  if (!cap) return false
  return cap.features.includes('netease_local_music') || cap.internalActions.includes('music.netease.status')
}

export async function getDesktopNeteaseStatus(forceRefresh = false): Promise<NeteaseAccountStatus | null> {
  const bridgeReady = await ensureBridge()
  if (!bridgeReady) {
    cachedNeteaseStatus = null
    return null
  }
  if (!hostSupportsNeteaseLocal()) {
    return null
  }

  const now = Date.now()
  if (!forceRefresh && cachedNeteaseStatus && now - cachedNeteaseStatus.fetchedAt < NETEASE_STATUS_CACHE_TTL_MS) {
    return cachedNeteaseStatus.value
  }

  try {
    const status = await desktopInvokeInternal<NeteaseAccountStatus>('music.netease.status', {
      refresh: forceRefresh,
    })
    cachedNeteaseStatus = { value: status, fetchedAt: now }
    return status
  } catch {
    cachedNeteaseStatus = { value: null, fetchedAt: now }
    return null
  }
}

export async function isLocalNeteaseReady(): Promise<boolean> {
  const status = await getDesktopNeteaseStatus(false)
  return Boolean(status?.loggedIn && status?.isValid)
}

export function mapNeteaseTrackToResponseSong(track: NeteaseTrackDto): ResponseSongModel {
  const now = Date.now()
  return {
    id: track.id,
    sourceId: track.sourceId || String(track.id),
    name: track.name,
    author: Array.isArray(track.author) ? track.author : [],
    cover: track.cover ?? null,
    durationMs: track.durationMs ?? null,
    from: SongPlatform.Netease,
    key: `netease:${track.id}`,
    createTime: now,
    updateTime: now,
    tags: [],
    aliases: [],
    lyricOffsetMs: 0,
    externalUrl: `https://music.163.com/#/song?id=${track.id}`,
    description: track.vipOnly ? (track.canPlay ? '网易云 VIP' : '网易云 VIP (需黑胶)') : '网易云音乐',
  }
}

function mapBiliItemToResponseSong(item: LocalBiliSearchItem): ResponseSongModel {
  const now = Date.now()
  return {
    id: item.id ?? 0,
    sourceId: item.sourceId,
    name: item.name,
    author: Array.isArray(item.author) ? item.author : [],
    cover: item.cover ?? null,
    durationMs: item.durationMs ?? null,
    from: SongPlatform.Bilibili,
    key: `bilibili:${item.sourceId}`,
    createTime: now,
    updateTime: now,
    tags: [],
    aliases: [],
    lyricOffsetMs: 0,
    externalUrl: item.externalUrl ?? `https://www.bilibili.com/video/${item.sourceId.split(':')[0]}`,
    description: item.description ?? 'B站音频',
  }
}

/**
 * 统一在线搜歌（客户端本地凭据优先，失败或未登录自动回退 VTsuru 后端）
 */
export async function searchMusicWithLocalFirst(params: {
  platform: SongPlatform
  keyword: string
  limit?: number
  filter?: number
}): Promise<{ data: ResponseSongModel[]; source: 'local' | 'server' }> {
  const keyword = params.keyword.trim()
  if (!keyword) return { data: [], source: 'server' }
  const limit = params.limit ?? 10

  if (params.platform === SongPlatform.Netease) {
    if (await isLocalNeteaseReady()) {
      try {
        const tracks = await desktopInvokeInternal<NeteaseTrackDto[]>('music.netease.search', {
          keyword,
          limit,
        })
        if (Array.isArray(tracks) && tracks.length > 0) {
          return {
            data: tracks.map(mapNeteaseTrackToResponseSong),
            source: 'local',
          }
        }
      } catch (err) {
        console.warn('[localMusicBridge] 本地网易云搜索失败，回退后端:', err)
      }
    }
  } else if (params.platform === SongPlatform.Bilibili) {
    if (await ensureBridge()) {
      try {
        const items = await desktopInvokeInternal<LocalBiliSearchItem[]>('music.bili.search', {
          keyword,
          limit,
        })
        if (Array.isArray(items) && items.length > 0) {
          return {
            data: items.map(mapBiliItemToResponseSong),
            source: 'local',
          }
        }
      } catch {
        // 本机未登录 B 站或旧版壳不支持时静默回退后端
      }
    }
  }

  const res = await getApiMusicSearch({
    platform: params.platform,
    keyword,
    limit,
    filter: params.filter,
  })
  return {
    data: res.code === 200 && Array.isArray(res.data) ? res.data : [],
    source: 'server',
  }
}

/**
 * B 站视频分 P 查询（桌面桥接本地优先，失败回退后端）
 */
export async function getBilibiliPagesWithLocalFirst(bvid: string): Promise<BilibiliPageItem[]> {
  const cleanBvid = bvid.trim().split(':')[0]
  if (!cleanBvid) return []

  if (await ensureBridge()) {
    try {
      const localPages = await desktopInvokeInternal<BilibiliPageItem[]>('music.bili.pages', {
        bvid: cleanBvid,
      })
      if (Array.isArray(localPages) && localPages.length > 0) {
        return localPages
      }
    } catch {
      // 回退后端
    }
  }

  const res = await getApiMusicBilibiliPages({ bvid: cleanBvid })
  return res.code === 200 && Array.isArray(res.data) ? res.data : []
}

/**
 * 网易云歌单拉取（本机登录网易云时优先直连，支持私密歌单与全量曲目）
 */
export async function getNeteasePlaylistWithLocalFirst(
  playlistId: number,
  limit = 1000,
): Promise<{ songs: ResponseSongModel[]; source: 'local' | 'server'; message?: string }> {
  if (!Number.isFinite(playlistId) || playlistId <= 0) {
    return { songs: [], source: 'server', message: '歌单 ID 无效' }
  }

  if (await isLocalNeteaseReady()) {
    try {
      const tracks = await desktopInvokeInternal<NeteaseTrackDto[]>('music.netease.playlist', {
        playlistId,
        limit,
      })
      if (Array.isArray(tracks) && tracks.length > 0) {
        return {
          songs: tracks.map(mapNeteaseTrackToResponseSong),
          source: 'local',
        }
      }
    } catch (err) {
      console.warn('[localMusicBridge] 本地拉取网易云歌单失败，回退后端:', err)
    }
  }

  const res = await getApiSongListGetNeteaseList({ id: playlistId })
  if (res.code === 200 && Array.isArray(res.data)) {
    return { songs: res.data, source: 'server' }
  }
  return { songs: [], source: 'server', message: res.message || '获取歌单失败' }
}

/**
 * 拉取本机已登录网易云账号的歌单列表（含私密歌单）
 */
export async function getNeteaseUserPlaylistsOnDesktop(): Promise<NeteasePlaylistSummary[] | null> {
  if (!(await isLocalNeteaseReady())) return null
  try {
    const list = await desktopInvokeInternal<NeteasePlaylistSummary[]>('music.netease.userPlaylists')
    return Array.isArray(list) ? list : null
  } catch {
    return null
  }
}

/**
 * 使用本机已登录网易云凭据直解完整音频流。
 * 若上游返回 30s 试听片段（账号无 VIP）则主动返回 null，交由后端跨源解锁兜底。
 */
export async function resolveNeteaseAudioOnDesktop(
  songId: number,
  options: { requireCors: boolean; level?: string },
): Promise<{ url: string; corsSafe: boolean; level?: string | null; br?: number } | null> {
  if (!Number.isFinite(songId) || songId <= 0) return null
  if (!(await isLocalNeteaseReady())) return null

  try {
    const res = await desktopInvokeInternal<NeteaseResolveLocalResult>('music.netease.resolve', {
      songId,
      level: options.level ?? 'exhigh',
      proxy: options.requireCors || true,
    })
    if (!res?.url || res.isTrial) {
      return null
    }
    if (res.proxyUrl) {
      return {
        url: res.proxyUrl,
        corsSafe: true,
        level: res.level,
        br: res.br,
      }
    }
    if (options.requireCors || res.url.startsWith('http://')) {
      return null
    }
    return {
      url: res.url,
      corsSafe: false,
      level: res.level,
      br: res.br,
    }
  } catch {
    return null
  }
}

function hasJapaneseKana(text: string): boolean {
  const matches = text.match(KANA_RE)
  return Boolean(matches && matches.length >= 3)
}

async function tryFetchServerRomaji(lrc: string): Promise<string | null> {
  try {
    const res = await vtsuruMutator<{ code: number; data?: { romalrc?: string | null } }>('/api/music/romaji', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lrc }),
    })
    return res?.code === 200 ? (res.data?.romalrc ?? null) : null
  } catch {
    return null
  }
}

/**
 * 使用本机网易云凭据直连拉取歌词；若为日语歌词且缺少官方罗马音，则调后端轻量转罗马音接口补齐。
 */
export async function fetchNeteaseLyricOnDesktop(songId: number): Promise<NeteaseLyricLocalResult | null> {
  if (!Number.isFinite(songId) || songId <= 0) return null
  if (!(await isLocalNeteaseReady())) return null

  try {
    const lyric = await desktopInvokeInternal<NeteaseLyricLocalResult>('music.netease.lyric', { songId })
    if (!lyric?.lrc?.trim()) return null

    let romalrc = lyric.romalrc ?? null
    if (!romalrc && hasJapaneseKana(lyric.lrc)) {
      romalrc = await tryFetchServerRomaji(lyric.lrc)
    }

    return {
      lrc: lyric.lrc,
      tlyric: lyric.tlyric ?? null,
      romalrc,
      source: lyric.source || 'netease-local',
    }
  } catch {
    return null
  }
}
