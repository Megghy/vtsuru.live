export type QueueSortType = 'time' | 'guard' | 'price' | 'priority'

export interface QueueSortableItem {
  id: string | number
  createdAt?: number
  guardLevel?: number
  price?: number
  isPriority?: boolean
}

/**
 * 排队 / 点播通用排序引擎：优先插队 > 策略排序（舰长等级 / 金额 / 报名时间）。
 */
export function sortByQueueType<T extends QueueSortableItem>(items: readonly T[], sortType: QueueSortType): T[] {
  return [...items].sort((a, b) => {
    if (Boolean(a.isPriority) !== Boolean(b.isPriority)) {
      return a.isPriority ? -1 : 1
    }
    if (sortType === 'guard') {
      const ga = a.guardLevel ? 4 - a.guardLevel : 0
      const gb = b.guardLevel ? 4 - b.guardLevel : 0
      if (ga !== gb) return gb - ga
    } else if (sortType === 'price') {
      const pa = a.price ?? 0
      const pb = b.price ?? 0
      if (pa !== pb) return pb - pa
    }
    return (a.createdAt ?? 0) - (b.createdAt ?? 0)
  })
}

export function getGuardColor(guardLevel: number): string {
  if (guardLevel === 1) return '#ef4444'
  if (guardLevel === 2) return '#a855f7'
  if (guardLevel === 3) return '#3b82f6'
  return '#94a3b8'
}

export function getGuardLabel(guardLevel: number): string {
  if (guardLevel === 1) return '总督'
  if (guardLevel === 2) return '提督'
  if (guardLevel === 3) return '舰长'
  return ''
}

export function getSuperChatColor(price: number): { bg: string; header: string } {
  if (price >= 2000) return { bg: '#ab1a32', header: '#ffd8d8' }
  if (price >= 1000) return { bg: '#e54d4d', header: '#ffe5e5' }
  if (price >= 500) return { bg: '#e09443', header: '#fff1e0' }
  if (price >= 100) return { bg: '#e2b52b', header: '#fff8db' }
  if (price >= 50) return { bg: '#427d9e', header: '#e2f4ff' }
  return { bg: '#2a60b2', header: '#dbeafe' }
}

export function normalizeSongMatchKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.,，。！？!?:：'"“”‘’()（）【】[\]《》<>·]/g, '')
}

export interface ParsedLyricLine {
  timeMs: number
  text: string
  translation?: string
  romaji?: string
}

const LRC_TIME_RE = /\[(\d{1,3}):(\d{1,2})(?:\.(\d{1,3}))?\]/g

export function parseLrc(raw?: string | null, translationRaw?: string | null, romajiRaw?: string | null): ParsedLyricLine[] {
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

export function findActiveLyricIndex(lines: readonly ParsedLyricLine[], currentTimeMs: number): number {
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

export interface VoteOptionInput {
  id: string | number
  label: string
  votes: number
  color?: string
}

export interface VoteStandingItem extends VoteOptionInput {
  percent: number
  rank: number
}

export function computeVoteStandings(options: readonly VoteOptionInput[]): {
  totalVotes: number
  standings: VoteStandingItem[]
} {
  const totalVotes = options.reduce((sum, item) => sum + Math.max(0, item.votes), 0)
  const sorted = [...options].sort((a, b) => b.votes - a.votes)
  const rankMap = new Map<string | number, number>()
  sorted.forEach((item, index) => rankMap.set(item.id, index + 1))

  return {
    totalVotes,
    standings: options.map((item) => ({
      ...item,
      votes: Math.max(0, item.votes),
      percent: totalVotes > 0 ? Math.round((Math.max(0, item.votes) / totalVotes) * 1000) / 10 : 0,
      rank: rankMap.get(item.id) ?? options.length,
    })),
  }
}

const OBS_CHANNEL_RE = /^[a-zA-Z0-9_-]{1,64}$/

export function resolveObsSyncChannel(raw?: string | null): string {
  const trimmed = raw?.trim() ?? ''
  return OBS_CHANNEL_RE.test(trimmed) ? trimmed : 'default'
}
