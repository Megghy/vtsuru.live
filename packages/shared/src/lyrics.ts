export interface ParsedLyricLine {
  timeMs: number
  text: string
  translation?: string
  romaji?: string
}

const LRC_TIME_RE = /\[(\d{1,3}):(\d{1,2})(?:\.(\d{1,3}))?\]/g

export function parseLrc(
  raw?: string | null,
  translationRaw?: string | null,
  romajiRaw?: string | null,
): ParsedLyricLine[] {
  if (!raw?.trim()) return []

  const parseSingle = (content: string): Map<number, string> => {
    const entries = new Map<number, string>()
    for (const line of content.split(/\r?\n/)) {
      const times: number[] = []
      LRC_TIME_RE.lastIndex = 0
      let match = LRC_TIME_RE.exec(line)
      while (match) {
        const min = Number(match[1])
        const sec = Number(match[2])
        const fracRaw = match[3] ?? '0'
        const ms = Number(fracRaw.padEnd(3, '0').slice(0, 3))
        times.push(min * 60_000 + sec * 1000 + ms)
        match = LRC_TIME_RE.exec(line)
      }
      if (times.length === 0) continue
      const text = line.replace(LRC_TIME_RE, '').trim()
      if (!text) continue
      for (const timeMs of times) {
        entries.set(timeMs, text)
      }
    }
    return entries
  }

  const mainMap = parseSingle(raw)
  const transMap = translationRaw ? parseSingle(translationRaw) : null
  const romajiMap = romajiRaw ? parseSingle(romajiRaw) : null

  return [...mainMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([timeMs, text]) => ({
      timeMs,
      text,
      translation: transMap?.get(timeMs),
      romaji: romajiMap?.get(timeMs),
    }))
}

export function findActiveLyricIndex(
  lines: readonly ParsedLyricLine[],
  currentTimeMs: number,
): number {
  let low = 0
  let high = lines.length - 1
  let result = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    const line = lines[mid]
    if (line && line.timeMs <= currentTimeMs) {
      result = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return result
}
