import { SongPlatform } from '@/api/generated/model'
import { getApiMusicResolve } from '@/api/generated/music/music'
import {
  registerDesktopProxyStream,
  resolveBilibiliDashOnDesktop,
  resolveLocalTrackUrl,
} from '@/apps/client/utils/localMediaBridge'
import { getCurrentAPIUrl, isTauri } from '@/shared/config/api'
import { resolveNeteaseAudioOnDesktop } from '@/shared/music/localMusicBridge'
import { isDesktopBridgeAvailable, refreshDesktopBridgeAvailability } from '@/shared/rpc/desktopBridge'

export const SONG_PLATFORM_LABELS: Record<number, string> = {
  [SongPlatform.Custom]: '自定义',
  [SongPlatform.Netease]: '网易云',
  [SongPlatform.FiveSing]: '5sing',
  [SongPlatform.Kugou]: '酷狗',
  [SongPlatform.Bilibili]: 'B站',
  [SongPlatform.Kuwo]: '酷我',
  [SongPlatform.Migu]: '咪咕',
  [SongPlatform.Local]: '本地',
}

export function getSongPlatformLabel(platform?: SongPlatform | number | null): string {
  if (platform === undefined || platform === null) return '未知'
  return SONG_PLATFORM_LABELS[platform] ?? '未知'
}

export function parseKeyShiftSemitones(raw?: string | null, fallbackSemitones?: number | null): number {
  if (typeof fallbackSemitones === 'number' && Number.isFinite(fallbackSemitones)) {
    return Math.max(-12, Math.min(12, Math.round(fallbackSemitones)))
  }
  if (!raw) return 0
  const trimmed = raw.trim()
  if (!trimmed || trimmed.includes('原调') || trimmed === '0') return 0
  const m = trimmed.match(/([+-]?\d+)/)
  if (!m) return 0
  let num = Number(m[1])
  if (!Number.isFinite(num)) return 0
  if ((trimmed.includes('降') || trimmed.includes('b') || trimmed.includes('♭')) && num > 0) {
    num = -num
  }
  return Math.max(-12, Math.min(12, Math.round(num)))
}

export function formatKeyShiftSemitones(semitones: number): string {
  const clamped = Math.max(-12, Math.min(12, Math.round(semitones)))
  if (clamped === 0) return '原调'
  return clamped > 0 ? `+${clamped}` : String(clamped)
}

export interface ResolvableAudioTarget {
  platform: SongPlatform
  sourceId?: string | null
  id?: number
  name?: string | null
  artist?: string | null
  durationMs?: number | null
  url?: string | null
}

export interface ResolvedAudioOutcome {
  url: string | null
  resolvedPlatform: SongPlatform
  resolvedSourceId?: string | null
  corsSafe: boolean
  reason?: string
}

function joinApiPath(relativeOrFull: string): string {
  if (/^https?:\/\//i.test(relativeOrFull)) return relativeOrFull
  const base = getCurrentAPIUrl().replace(/\/+$/, '')
  const path = relativeOrFull.startsWith('/') ? relativeOrFull : `/${relativeOrFull}`
  return `${base}${path}`
}

export async function resolvePlayableAudio(
  target: ResolvableAudioTarget,
  options: { requireCors: boolean; allowFallback?: boolean },
): Promise<ResolvedAudioOutcome> {
  const desktop = isDesktopBridgeAvailable.value || (await refreshDesktopBridgeAvailability(false))

  if (target.platform === SongPlatform.Local) {
    if (!desktop) {
      return {
        url: null,
        resolvedPlatform: SongPlatform.Local,
        resolvedSourceId: target.sourceId,
        corsSafe: false,
        reason: '本地音频仅在桌面客户端（或已连接的本地桥接）可用',
      }
    }
    const localUrl = await resolveLocalTrackUrl({
      relativePath: target.sourceId,
      fileName: target.name,
    })
    return {
      url: localUrl,
      resolvedPlatform: SongPlatform.Local,
      resolvedSourceId: target.sourceId,
      corsSafe: Boolean(localUrl),
      reason: localUrl ? undefined : '未在已授权的本地目录中找到对应音频文件',
    }
  }

  if (target.platform === SongPlatform.Custom) {
    const raw = target.url?.trim() || null
    if (!raw) {
      return {
        url: null,
        resolvedPlatform: SongPlatform.Custom,
        corsSafe: false,
        reason: '未配置音频直链',
      }
    }
    if (desktop && (options.requireCors || raw.startsWith('http://'))) {
      try {
        const proxied = await registerDesktopProxyStream(raw)
        return {
          url: proxied,
          resolvedPlatform: SongPlatform.Custom,
          corsSafe: true,
        }
      } catch {
        // Legacy pre-v3 remote RPC client without createStreamProxy falls through to direct URL
      }
    }
    return {
      url: raw,
      resolvedPlatform: SongPlatform.Custom,
      corsSafe: !options.requireCors,
    }
  }

  // B站桌面端优先本机住宅 IP 直解析
  if (target.platform === SongPlatform.Bilibili && desktop && target.sourceId) {
    const desktopBili = await resolveBilibiliDashOnDesktop(target.sourceId)
    if (desktopBili) {
      return {
        url: desktopBili,
        resolvedPlatform: SongPlatform.Bilibili,
        resolvedSourceId: target.sourceId,
        corsSafe: true,
      }
    }
  }

  // 网易云桌面端优先使用用户本机登录的网易云凭据直解完整音频流（若为 30s 试听片段则自动回退后端跨源解锁）
  if (target.platform === SongPlatform.Netease && desktop) {
    const neteaseSongId =
      target.id && target.id > 0
        ? target.id
        : target.sourceId && /^\d+$/.test(target.sourceId.trim())
          ? Number(target.sourceId.trim())
          : 0
    if (neteaseSongId > 0) {
      const desktopNetease = await resolveNeteaseAudioOnDesktop(neteaseSongId, {
        requireCors: options.requireCors,
      })
      if (desktopNetease) {
        return {
          url: desktopNetease.url,
          resolvedPlatform: SongPlatform.Netease,
          resolvedSourceId: String(neteaseSongId),
          corsSafe: desktopNetease.corsSafe,
        }
      }
    }
  }

  let res: Awaited<ReturnType<typeof getApiMusicResolve>>
  try {
    res = await getApiMusicResolve({
      platform: target.platform,
      sourceId: target.sourceId ?? undefined,
      id: target.id && target.id > 0 ? target.id : undefined,
      name: target.name ?? undefined,
      artist: target.artist ?? undefined,
      durationMs: target.durationMs ?? undefined,
      allowFallback: options.allowFallback ?? true,
    })
  } catch (err) {
    return {
      url: null,
      resolvedPlatform: target.platform,
      resolvedSourceId: target.sourceId,
      corsSafe: false,
      reason: err instanceof Error ? err.message : '音频流解析请求失败',
    }
  }

  if (res.code !== 200 || !res.data) {
    return {
      url: null,
      resolvedPlatform: target.platform,
      resolvedSourceId: target.sourceId,
      corsSafe: false,
      reason: res.message || '未找到可播放音频流',
    }
  }

  const data = res.data
  const rawUrl = data.rawUrl ?? data.playableUrl ?? null
  if (!rawUrl && !data.proxyStreamUrl) {
    return {
      url: null,
      resolvedPlatform: data.resolvedPlatform,
      resolvedSourceId: data.resolvedSourceId,
      corsSafe: false,
      reason: '上游未返回有效播放地址',
    }
  }

  if (desktop && rawUrl) {
    if (options.requireCors || data.requiresHeaders || rawUrl.startsWith('http://')) {
      const headersRecord = data.headers
        ? (Object.fromEntries(Object.entries(data.headers).filter(([, v]) => typeof v === 'string')) as Record<
            string,
            string
          >)
        : undefined
      try {
        const proxied = await registerDesktopProxyStream(rawUrl, headersRecord)
        return {
          url: proxied,
          resolvedPlatform: data.resolvedPlatform,
          resolvedSourceId: data.resolvedSourceId,
          corsSafe: true,
        }
      } catch (err) {
        if (isTauri() || !data.proxyStreamUrl) throw err
      }
    }
    return {
      url: data.playableUrl ?? rawUrl,
      resolvedPlatform: data.resolvedPlatform,
      resolvedSourceId: data.resolvedSourceId,
      corsSafe: false,
    }
  }

  // Web 环境：需要 CORS 或自定义 Header 时走服务端签名代理
  if ((options.requireCors || data.requiresHeaders) && data.proxyStreamUrl) {
    return {
      url: joinApiPath(data.proxyStreamUrl),
      resolvedPlatform: data.resolvedPlatform,
      resolvedSourceId: data.resolvedSourceId,
      corsSafe: true,
    }
  }

  return {
    url: data.playableUrl ?? rawUrl,
    resolvedPlatform: data.resolvedPlatform,
    resolvedSourceId: data.resolvedSourceId,
    corsSafe: !options.requireCors,
  }
}
