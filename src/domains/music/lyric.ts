import { SongPlatform } from '@/api/generated/model'
import { getApiMusicLyric } from '@/api/generated/music/music'
import { getApiSongListGetNeteaseLyric } from '@/api/generated/song-list/song-list'
import { fetchNeteaseLyricOnDesktop } from '@/domains/music/localMusicBridge'

const LRC_TIME_TAG_RE = /\[(\d{2,}):(\d{2})(?:\.(\d{1,3}))?\]/g
const LRC_ONLY_TIME_TAGS_RE = /^(?:\[(\d{2,}):(\d{2})(?:\.(\d{1,3}))?\])+$/

interface ParsedTimeTag {
  rawTag: string
  timeMs: number
  centiMs: number
}

interface TranslatedEntry {
  rawTag: string
  timeMs: number
  centiMs: number
  text: string
  used: boolean
}

function parseLrcTimeTags(line: string): ParsedTimeTag[] {
  const tags: ParsedTimeTag[] = []
  for (const match of line.matchAll(LRC_TIME_TAG_RE)) {
    const minutes = Number(match[1])
    const seconds = Number(match[2])
    const msFrac = (match[3] ?? '0').padEnd(3, '0')
    const timeMs = minutes * 60_000 + seconds * 1000 + Number(msFrac)
    tags.push({
      rawTag: match[0],
      timeMs,
      centiMs: Math.floor(timeMs / 10),
    })
  }
  return tags
}

/**
 * 合并网易云原版歌词与翻译歌词（LRC 格式），按时间戳精确对齐并保持时间序。
 */
export function mergeLyrics(originalLyrics: string, translatedLyrics: string): string {
  const originalLines = originalLyrics?.split(/\r?\n/) ?? []
  const translatedLines = translatedLyrics?.split(/\r?\n/) ?? []

  const exactMap = new Map<number, TranslatedEntry[]>()
  const centiMap = new Map<number, TranslatedEntry[]>()
  const allTranslatedEntries: TranslatedEntry[] = []

  for (const rawLine of translatedLines) {
    const line = rawLine?.trim() ?? ''
    if (!line) continue
    const tags = parseLrcTimeTags(line)
    if (tags.length === 0) continue

    const text = line.replace(LRC_TIME_TAG_RE, '').trim()
    if (!text) continue

    for (const tag of tags) {
      const entry: TranslatedEntry = { ...tag, text, used: false }
      allTranslatedEntries.push(entry)
      const exactBucket = exactMap.get(tag.timeMs) ?? []
      exactBucket.push(entry)
      exactMap.set(tag.timeMs, exactBucket)

      const centiBucket = centiMap.get(tag.centiMs) ?? []
      centiBucket.push(entry)
      centiMap.set(tag.centiMs, centiBucket)
    }
  }

  function takeMatchingTranslation(tags: ParsedTimeTag[]): string {
    let matchedText = ''
    for (const tag of tags) {
      const exactCandidate = exactMap.get(tag.timeMs)?.find((entry) => !entry.used)
      if (exactCandidate) {
        exactCandidate.used = true
        if (!matchedText) matchedText = exactCandidate.text
        continue
      }
      const centiCandidate = centiMap.get(tag.centiMs)?.find((entry) => !entry.used)
      if (centiCandidate) {
        centiCandidate.used = true
        if (!matchedText) matchedText = centiCandidate.text
      }
    }
    return matchedText
  }

  const outputEntries: Array<{ timeMs: number | null; line: string }> = []

  for (const rawLine of originalLines) {
    const originalLine = rawLine?.trim() ?? ''
    if (!originalLine) continue

    const tags = parseLrcTimeTags(originalLine)
    let mergedLine = originalLine
    if (tags.length > 0) {
      const translatedText = takeMatchingTranslation(tags)
      if (translatedText) {
        mergedLine += ` (${translatedText})`
      }
    }

    if (!LRC_ONLY_TIME_TAGS_RE.test(mergedLine)) {
      outputEntries.push({
        timeMs: tags.length > 0 ? Math.min(...tags.map((t) => t.timeMs)) : null,
        line: mergedLine,
      })
    }
  }

  const unusedTranslated = allTranslatedEntries.filter((entry) => !entry.used).toSorted((a, b) => a.timeMs - b.timeMs)

  if (unusedTranslated.length === 0) {
    return outputEntries.map((entry) => entry.line).join('\n')
  }

  const resultLines: string[] = []
  let unusedCursor = 0
  for (const item of outputEntries) {
    if (item.timeMs !== null) {
      while (unusedCursor < unusedTranslated.length && unusedTranslated[unusedCursor].timeMs <= item.timeMs) {
        const extra = unusedTranslated[unusedCursor++]
        resultLines.push(`${extra.rawTag}${extra.text}`)
      }
    }
    resultLines.push(item.line)
  }
  while (unusedCursor < unusedTranslated.length) {
    const extra = unusedTranslated[unusedCursor++]
    resultLines.push(`${extra.rawTag}${extra.text}`)
  }

  return resultLines.join('\n')
}

export interface SyncedLyricLine {
  timeMs: number
  text: string
  translation?: string
  romaji?: string
}

interface LrcTrackLookup {
  exact: Map<number, string>
  centi: Map<number, string>
}

function buildLrcTrackLookup(lrcText: string): LrcTrackLookup {
  const exact = new Map<number, string>()
  const centi = new Map<number, string>()

  if (!lrcText) return { exact, centi }

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const tags = parseLrcTimeTags(line)
    if (tags.length === 0) continue
    const text = line.replace(LRC_TIME_TAG_RE, '').trim()
    if (!text) continue
    for (const tag of tags) {
      if (!exact.has(tag.timeMs)) exact.set(tag.timeMs, text)
      if (!centi.has(tag.centiMs)) centi.set(tag.centiMs, text)
    }
  }

  return { exact, centi }
}

function lookupLrcTrackText(lookup: LrcTrackLookup, tag: ParsedTimeTag): string | undefined {
  return (
    lookup.exact.get(tag.timeMs) ??
    lookup.centi.get(tag.centiMs) ??
    lookup.centi.get(tag.centiMs - 1) ??
    lookup.centi.get(tag.centiMs + 1)
  )
}

/**
 * 将原版歌词、翻译歌词与罗马音歌词解析为按时间排序的结构化行列表，供卡拉OK与 OBS 同步歌词使用。
 */
export function parseSyncedLrcLines(
  originalLyrics: string,
  translatedLyrics = '',
  romajiLyrics = '',
): SyncedLyricLine[] {
  const translationLookup = buildLrcTrackLookup(translatedLyrics)
  const romajiLookup = buildLrcTrackLookup(romajiLyrics)

  const lines: SyncedLyricLine[] = []
  for (const rawLine of originalLyrics.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const tags = parseLrcTimeTags(line)
    if (tags.length === 0) continue
    const text = line.replace(LRC_TIME_TAG_RE, '').trim()
    if (!text) continue
    for (const tag of tags) {
      const translation = lookupLrcTrackText(translationLookup, tag)
      const rawRomaji = lookupLrcTrackText(romajiLookup, tag)
      const romaji = rawRomaji && rawRomaji.toLowerCase() !== text.toLowerCase() ? rawRomaji : undefined
      lines.push({
        timeMs: tag.timeMs,
        text,
        translation,
        romaji,
      })
    }
  }

  return lines.toSorted((a, b) => a.timeMs - b.timeMs)
}

/**
 * 拉取指定网易云歌曲 ID 的合并双语歌词。
 */
export async function fetchNeteaseMergedLyric(songId: number): Promise<string> {
  if (!songId) return ''
  try {
    const local = await fetchNeteaseLyricOnDesktop(songId)
    if (local?.lrc) {
      return local.tlyric ? mergeLyrics(local.lrc, local.tlyric) : local.lrc
    }
    const res = await getApiSongListGetNeteaseLyric({ id: songId })
    if (res.code !== 200 || !res.data) return ''
    return res.data.tlyric ? mergeLyrics(res.data.lyric ?? '', res.data.tlyric) : (res.data.lyric ?? '')
  } catch {
    return ''
  }
}

/**
 * 拉取指定网易云歌曲 ID 的结构化同步歌词行。
 */
export async function fetchNeteaseSyncedLyricLines(songId: number): Promise<SyncedLyricLine[]> {
  if (!songId) return []
  try {
    const local = await fetchNeteaseLyricOnDesktop(songId)
    if (local?.lrc) {
      return parseSyncedLrcLines(local.lrc, local.tlyric ?? '', local.romalrc ?? '')
    }
    const res = await getApiSongListGetNeteaseLyric({ id: songId })
    if (res.code !== 200 || !res.data?.lyric) return []
    return parseSyncedLrcLines(res.data.lyric, res.data.tlyric ?? '')
  } catch {
    return []
  }
}

export interface UnifiedLyricResult {
  lines: SyncedLyricLine[]
  mergedLrc: string
  hasRomaji: boolean
  source?: string | null
}

const unifiedLyricCache = new Map<string, UnifiedLyricResult>()

function buildUnifiedLyricResult(
  rawLrc: string,
  rawTlyric: string,
  rawRomalrc: string,
  source?: string | null,
): UnifiedLyricResult {
  const lines = parseSyncedLrcLines(rawLrc, rawTlyric, rawRomalrc)
  return {
    lines,
    mergedLrc: rawTlyric ? mergeLyrics(rawLrc, rawTlyric) : rawLrc,
    hasRomaji: lines.some((l) => Boolean(l.romaji)),
    source: source ?? null,
  }
}

function storeUnifiedLyricCache(cacheKey: string, result: UnifiedLyricResult): void {
  if (result.lines.length === 0 && !result.mergedLrc) return
  if (unifiedLyricCache.size > 200) {
    const firstKey = unifiedLyricCache.keys().next().value
    if (firstKey !== undefined) unifiedLyricCache.delete(firstKey)
  }
  unifiedLyricCache.set(cacheKey, result)
}

export async function fetchUnifiedSyncedLyric(params: {
  platform?: SongPlatform | number | null
  sourceId?: string | null
  id?: number | null
  name?: string | null
  artist?: string | null
  durationMs?: number | null
}): Promise<UnifiedLyricResult> {
  const cleanName = params.name?.trim() ?? ''
  const cleanSourceId = params.sourceId?.trim() ?? ''
  const cleanId = params.id && params.id > 0 ? params.id : 0
  if (!cleanName && !cleanSourceId && cleanId <= 0) {
    return { lines: [], mergedLrc: '', hasRomaji: false, source: null }
  }

  const cacheKey = `${params.platform ?? ''}:${cleanSourceId || cleanId}:${cleanName}:${params.artist ?? ''}:${params.durationMs ?? 0}`
  const cached = unifiedLyricCache.get(cacheKey)
  if (cached) return cached

  try {
    // 网易云歌曲优先用客户端本机凭据直连拉歌词（若缺日语罗马音由 localMusicBridge 调后端补齐）
    if (params.platform === SongPlatform.Netease) {
      const neteaseId = cleanId > 0 ? cleanId : /^\d+$/.test(cleanSourceId) ? Number(cleanSourceId) : 0
      if (neteaseId > 0) {
        const local = await fetchNeteaseLyricOnDesktop(neteaseId)
        if (local?.lrc) {
          const result = buildUnifiedLyricResult(local.lrc, local.tlyric ?? '', local.romalrc ?? '', local.source)
          storeUnifiedLyricCache(cacheKey, result)
          return result
        }
      }
    }

    const res = await getApiMusicLyric({
      platform: params.platform !== null && params.platform !== undefined ? (params.platform as SongPlatform) : undefined,
      sourceId: cleanSourceId || undefined,
      id: cleanId > 0 ? cleanId : undefined,
      name: cleanName || undefined,
      artist: params.artist?.trim() || undefined,
      durationMs: params.durationMs ?? undefined,
    })

    if (res.code !== 200 || !res.data?.lrc) {
      return { lines: [], mergedLrc: '', hasRomaji: false, source: null }
    }

    const result = buildUnifiedLyricResult(
      res.data.lrc,
      res.data.tlyric ?? '',
      res.data.romalrc ?? '',
      res.data.source,
    )
    storeUnifiedLyricCache(cacheKey, result)
    return result
  } catch {
    return { lines: [], mergedLrc: '', hasRomaji: false, source: null }
  }
}
