import type { EventModel } from '@/api/client-types'
import type { DanmakuUserInfo, ResponseSongModel } from '@/api/generated/model'
import { SongPlatform } from '@/api/generated/model'

export interface Music {
  id: number
  sourceId?: string | null
  from?: SongPlatform
  title: string
  artist: string
  src: string
  pic: string
  lrc: string
  durationMs?: number | null
}

export function normalizeSongMatchKey(raw?: string | null): string {
  if (!raw) return ''
  return raw
    .trim()
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[\s\p{P}\p{S}]+/gu, '')
    .toLowerCase()
}

export function resolveSongPlaybackUrl(song: ResponseSongModel): string {
  if (song.url?.trim()) return song.url.trim()
  if (song.from === SongPlatform.Netease && song.id > 0) {
    return `https://music.163.com/song/media/outer/url?id=${song.id}.mp3`
  }
  return ''
}

export function isSongPlayable(song: ResponseSongModel | null | undefined): song is ResponseSongModel {
  if (!song || song.isDisabled) return false
  if (song.from !== SongPlatform.Custom) {
    return Boolean(song.sourceId?.trim() || song.id > 0 || song.url?.trim())
  }
  return Boolean(song.url?.trim())
}

export function songToMusic(s: ResponseSongModel): Music {
  return {
    id: s.id,
    sourceId: s.sourceId ?? (s.id > 0 ? String(s.id) : null),
    from: s.from,
    title: s.name,
    artist: s.author?.join('/') ?? '',
    src: resolveSongPlaybackUrl(s),
    pic: s.cover ?? '',
    lrc: '',
    durationMs: s.durationMs ?? null,
  }
}

export function isSameMusicSong(a?: ResponseSongModel, b?: ResponseSongModel): boolean {
  if (!a || !b) return false
  if (a.from === b.from) {
    if (a.sourceId && b.sourceId) {
      return a.sourceId === b.sourceId
    }
    if (a.id > 0 && b.id > 0) {
      return a.id === b.id
    }
  }
  return normalizeSongMatchKey(a.name) !== '' && normalizeSongMatchKey(a.name) === normalizeSongMatchKey(b.name)
}

export function findSongInLibrary(library: readonly ResponseSongModel[], keyword: string): ResponseSongModel | undefined {
  const kw = keyword.trim().toLowerCase()
  if (!kw) return undefined
  const normalizedKw = normalizeSongMatchKey(kw)
  const playable = library.filter((m) => isSongPlayable(m))

  // 1. 精确匹配歌名 / 译名 / 别名
  const exact = playable.find(
    (m) =>
      m.name.toLowerCase() === kw ||
      m.translateName?.toLowerCase() === kw ||
      m.aliases?.some((a) => a.toLowerCase() === kw),
  )
  if (exact) return exact

  // 2. 归一化匹配（忽略空格、标点、全半角）
  if (normalizedKw) {
    const normalized = playable.find(
      (m) =>
        normalizeSongMatchKey(m.name) === normalizedKw ||
        (m.translateName && normalizeSongMatchKey(m.translateName) === normalizedKw) ||
        m.aliases?.some((a) => normalizeSongMatchKey(a) === normalizedKw),
    )
    if (normalized) return normalized
  }

  // 3. 模糊包含匹配（歌名 / 译名 / 别名 / 歌手+歌名）
  return playable.find(
    (m) =>
      m.name.toLowerCase().includes(kw) ||
      Boolean(m.translateName?.toLowerCase().includes(kw)) ||
      Boolean(m.aliases?.some((a) => a.toLowerCase().includes(kw))) ||
      `${m.name} ${(m.author ?? []).join(' ')}`.toLowerCase().includes(kw),
  )
}

export function findBlacklistHit(blacklist: readonly string[] | undefined, text: string): string | undefined {
  const normalized = text.trim().toLowerCase()
  if (!normalized || !blacklist?.length) return undefined
  return blacklist.find((b) => {
    const needle = b?.trim().toLowerCase()
    return Boolean(needle && normalized.includes(needle))
  })
}

export function getDanmakuUserKey(danmaku: Pick<EventModel, 'uid' | 'open_id' | 'uname'>): string {
  return String(danmaku.uid || danmaku.open_id || danmaku.uname)
}

export function getWaitingUserKey(from?: DanmakuUserInfo): string {
  if (!from) return ''
  return String(from.uid || from.oid || from.name || '')
}

export interface DanmakuPrefixConflict {
  musicLabel: string
  musicPrefix: string
  songLabel: string
  songPrefix: string
  reason: 'identical' | 'prefix-overlap'
}

export function detectDanmakuPrefixConflicts(params: {
  musicOrderPrefix?: string | null
  musicSkipPrefix?: string | null
  musicCancelPrefix?: string | null
  allowSkipCommand?: boolean
  allowCancelCommand?: boolean
  songOrderPrefix?: string | null
  songPriorityKeyword?: string | null
  allowPointPriority?: boolean
}): DanmakuPrefixConflict[] {
  const musicItems: Array<{ label: string; value: string; exactOnly?: boolean }> = []
  const musicOrder = (params.musicOrderPrefix ?? '').trim()
  if (musicOrder) musicItems.push({ label: '点歌机点歌前缀', value: musicOrder })
  if (params.allowSkipCommand) {
    const skip = (params.musicSkipPrefix ?? '').trim()
    if (skip) musicItems.push({ label: '点歌机切歌指令', value: skip, exactOnly: true })
  }
  if (params.allowCancelCommand) {
    const cancel = (params.musicCancelPrefix ?? '').trim()
    if (cancel) musicItems.push({ label: '点歌机取消指令', value: cancel, exactOnly: true })
  }

  const songItems: Array<{ label: string; value: string }> = []
  const songOrder = (params.songOrderPrefix ?? '').trim()
  if (songOrder) songItems.push({ label: '点播弹幕前缀', value: songOrder })
  if (params.allowPointPriority) {
    const priority = (params.songPriorityKeyword ?? '').trim()
    if (priority) songItems.push({ label: '点播积分插队前缀', value: priority })
  }

  const conflicts: DanmakuPrefixConflict[] = []
  for (const m of musicItems) {
    const mLower = m.value.toLowerCase()
    for (const s of songItems) {
      const sLower = s.value.toLowerCase()
      if (mLower === sLower) {
        conflicts.push({
          musicLabel: m.label,
          musicPrefix: m.value,
          songLabel: s.label,
          songPrefix: s.value,
          reason: 'identical',
        })
      } else if (!m.exactOnly && (mLower.startsWith(sLower) || sLower.startsWith(mLower))) {
        conflicts.push({
          musicLabel: m.label,
          musicPrefix: m.value,
          songLabel: s.label,
          songPrefix: s.value,
          reason: 'prefix-overlap',
        })
      } else if (m.exactOnly && mLower.startsWith(sLower)) {
        // 精确指令（如“切歌”）以点播前缀开头时，观众发该指令也会被点播前缀捕获
        conflicts.push({
          musicLabel: m.label,
          musicPrefix: m.value,
          songLabel: s.label,
          songPrefix: s.value,
          reason: 'prefix-overlap',
        })
      }
    }
  }
  return conflicts
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}
