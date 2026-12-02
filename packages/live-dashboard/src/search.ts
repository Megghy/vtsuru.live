import type { CollapsedDashboardEvent, DashboardEvent, DashboardEventType } from './types'

type SearchField = 'text' | 'type' | 'uid' | 'username' | 'message' | 'medal' | 'price'

type PriceCondition =
  | { kind: 'op'; op: '>=' | '<=' | '>' | '<' | '='; value: number }
  | { kind: 'range'; min?: number; max?: number }

export interface ParsedSearchClause {
  negated: boolean
  field: SearchField
  values: string[]
  priceConditions?: PriceCondition[]
}

export interface ParsedDashboardSearch {
  raw: string
  clauses: ParsedSearchClause[]
}

export interface DanmakuPulseOptions {
  now?: number
  windowMs?: number
  baselineWindowMs?: number
  topKeywords?: number
  spikeMultiplier?: number
  minSpikeCount?: number
}

export interface HotWordEntry {
  word: string
  count: number
}

export interface DanmakuPulseResult {
  recentCount: number
  ratePerMinute: number
  baselineRatePerMinute: number
  spikeRatio: number
  isSpike: boolean
  hotWords: HotWordEntry[]
}

const VALID_FIELDS = new Set<SearchField>(['type', 'uid', 'username', 'message', 'medal', 'price'])

const TYPE_ALIAS_MAP: Record<string, DashboardEventType> = {
  danmaku: 'danmaku',
  dm: 'danmaku',
  sc: 'sc',
  superchat: 'sc',
  gift: 'gift',
  guard: 'guard',
  enter: 'enter',
  follow: 'follow',
  like: 'like',
}

const STOPWORDS = new Set([
  '的',
  '了',
  '吗',
  '呢',
  '啊',
  '吧',
  '呀',
  '哦',
  '嗯',
  '就',
  '是',
  '在',
  '也',
  '都',
  '很',
  '还',
  '有',
  '和',
  '我',
  '你',
  '他',
  '她',
  '这',
  '那',
  'the',
  'and',
  'for',
  'that',
  'this',
  'with',
])

function tokenizeQuery(raw: string): string[] {
  const tokens: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (ch === undefined) continue

    if (quote !== null) {
      if (ch === quote) {
        quote = null
      } else {
        current += ch
      }
      continue
    }

    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }

    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current)
        current = ''
      }
      continue
    }

    current += ch
  }

  if (current.length > 0) {
    tokens.push(current)
  }
  return tokens
}

function parsePriceCondition(rawExpr: string): PriceCondition | null {
  const expr = rawExpr.trim()
  if (expr.length === 0) return null

  const rangeIdx = expr.indexOf('..')
  if (rangeIdx !== -1) {
    const minPart = expr.slice(0, rangeIdx).trim()
    const maxPart = expr.slice(rangeIdx + 2).trim()
    const min = minPart.length > 0 ? Number(minPart) : undefined
    const max = maxPart.length > 0 ? Number(maxPart) : undefined
    if ((min !== undefined && Number.isNaN(min)) || (max !== undefined && Number.isNaN(max))) {
      return null
    }
    if (min === undefined && max === undefined) return null
    return { kind: 'range', min, max }
  }

  const match = /^(>=|<=|>|<|=)?\s*(-?\d+(?:\.\d+)?)$/.exec(expr)
  if (!match) return null
  const op = (match[1] ?? '=') as '>=' | '<=' | '>' | '<' | '='
  const numStr = match[2]
  if (numStr === undefined) return null
  const value = Number(numStr)
  if (Number.isNaN(value)) return null
  return { kind: 'op', op, value }
}

function matchPriceCondition(price: number, cond: PriceCondition): boolean {
  if (cond.kind === 'range') {
    if (cond.min !== undefined && price < cond.min) return false
    if (cond.max !== undefined && price > cond.max) return false
    return true
  }
  switch (cond.op) {
    case '>=':
      return price >= cond.value
    case '<=':
      return price <= cond.value
    case '>':
      return price > cond.value
    case '<':
      return price < cond.value
    case '=':
      return price === cond.value
  }
}

export function parseDashboardSearch(raw: string): ParsedDashboardSearch {
  const tokens = tokenizeQuery(raw.trim())
  const clauses: ParsedSearchClause[] = []

  for (const token of tokens) {
    let working = token
    let negated = false
    if (working.startsWith('-') && working.length > 1) {
      negated = true
      working = working.slice(1)
    }

    const colonIdx = working.indexOf(':')
    if (colonIdx > 0) {
      const candidateField = working.slice(0, colonIdx).toLowerCase() as SearchField
      const rawValue = working.slice(colonIdx + 1)
      if (VALID_FIELDS.has(candidateField) && rawValue.length > 0) {
        const values = rawValue
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item.length > 0)

        if (values.length === 0) continue

        if (candidateField === 'price') {
          const priceConditions = values
            .map(parsePriceCondition)
            .filter((item): item is PriceCondition => item !== null)
          if (priceConditions.length > 0) {
            clauses.push({
              negated,
              field: 'price',
              values,
              priceConditions,
            })
          }
          continue
        }

        clauses.push({
          negated,
          field: candidateField,
          values,
        })
        continue
      }
    }

    const values = working
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
    if (values.length > 0) {
      clauses.push({
        negated,
        field: 'text',
        values,
      })
    }
  }

  return { raw, clauses }
}

function matchesClause(event: DashboardEvent, clause: ParsedSearchClause): boolean {
  switch (clause.field) {
    case 'type':
      return clause.values.some((val) => {
        const canonical = TYPE_ALIAS_MAP[val.toLowerCase()]
        return canonical !== undefined && event.type === canonical
      })
    case 'uid': {
      const uidStr = String(event.uid)
      return clause.values.some((val) => val === uidStr)
    }
    case 'username': {
      const uname = event.username.toLowerCase()
      return clause.values.some((val) => uname.includes(val.toLowerCase()))
    }
    case 'message': {
      const haystack = `${event.message ?? ''} ${event.giftName ?? ''}`.toLowerCase()
      return clause.values.some((val) => haystack.includes(val.toLowerCase()))
    }
    case 'medal': {
      const medal = (event.medalName ?? '').toLowerCase()
      return clause.values.some((val) => medal.includes(val.toLowerCase()))
    }
    case 'price': {
      const price = event.price ?? 0
      const conditions = clause.priceConditions ?? []
      return conditions.some((cond) => matchPriceCondition(price, cond))
    }
    case 'text': {
      const haystack = [
        event.username,
        event.message ?? '',
        event.giftName ?? '',
        event.medalName ?? '',
        String(event.uid),
      ]
        .join(' ')
        .toLowerCase()
      return clause.values.some((val) => haystack.includes(val.toLowerCase()))
    }
  }
}

export function createEventSearchPredicate(
  queryOrParsed: string | ParsedDashboardSearch,
): (event: DashboardEvent) => boolean {
  const parsed =
    typeof queryOrParsed === 'string' ? parseDashboardSearch(queryOrParsed) : queryOrParsed

  if (parsed.clauses.length === 0) {
    return () => true
  }

  return (event: DashboardEvent): boolean => {
    for (const clause of parsed.clauses) {
      const matched = matchesClause(event, clause)
      if (clause.negated ? matched : !matched) {
        return false
      }
    }
    return true
  }
}

const QUESTION_PATTERN =
  /[?？]|^(请问|想问|问一下|怎么|什么|为什么|为啥|能不能|可以吗|是不是|有没有|几点|多久|多少|哪里|哪首)/i

export function isQuestionMessage(text?: string): boolean {
  if (!text) return false
  const trimmed = text.trim()
  if (trimmed.length === 0) return false
  return QUESTION_PATTERN.test(trimmed) || /(吗|么|呢)[!！。]?$/.test(trimmed)
}

function normalizeDanmakuText(message: string): string {
  return message
    .trim()
    .toLowerCase()
    .replace(/^[!！?？~～.。,，、\s]+|[!！?？~～.。,，、\s]+$/g, '')
}

function extractTokensFromMessage(message: string): string[] {
  const normalized = normalizeDanmakuText(message)
  if (normalized.length === 0) return []

  // 短弹幕（如“好听”“再来一首”“666”“草”）直接作为整体热词统计
  if (normalized.length <= 10 && !/\s/.test(normalized)) {
    return STOPWORDS.has(normalized) ? [] : [normalized]
  }

  const parts = normalized
    .split(/[\s,，.。!！?？~～、；;：:()（）【】[\]「」/\\]+/)
    .filter((part) => part.length >= 2 && !STOPWORDS.has(part))

  return parts.length > 0 ? parts : [normalized]
}

export function computeDanmakuPulse(
  events: readonly DashboardEvent[],
  options: DanmakuPulseOptions = {},
): DanmakuPulseResult {
  const windowMs = options.windowMs ?? 60_000
  const baselineWindowMs = options.baselineWindowMs ?? 300_000
  const topKeywords = options.topKeywords ?? 6
  const spikeMultiplier = options.spikeMultiplier ?? 2.0
  const minSpikeCount = options.minSpikeCount ?? 6

  const danmakuEvents = events.filter((ev) => ev.type === 'danmaku' || ev.type === 'sc')
  if (danmakuEvents.length === 0) {
    return {
      recentCount: 0,
      ratePerMinute: 0,
      baselineRatePerMinute: 0,
      spikeRatio: 0,
      isSpike: false,
      hotWords: [],
    }
  }

  let latestTs = 0
  for (const ev of danmakuEvents) {
    if (ev.timestamp > latestTs) latestTs = ev.timestamp
  }
  const now = options.now ?? latestTs

  const recentStart = now - windowMs
  const baselineStart = recentStart - baselineWindowMs

  let recentCount = 0
  let baselineCount = 0
  const freqMap = new Map<string, number>()

  for (const ev of danmakuEvents) {
    if (ev.timestamp > now) continue
    if (ev.timestamp >= recentStart) {
      recentCount += 1
      if (ev.message) {
        const tokens = extractTokensFromMessage(ev.message)
        for (const token of tokens) {
          freqMap.set(token, (freqMap.get(token) ?? 0) + 1)
        }
      }
    } else if (ev.timestamp >= baselineStart) {
      baselineCount += 1
    }
  }

  const windowMinutes = Math.max(windowMs / 60_000, 1 / 60)
  const baselineMinutes = Math.max(baselineWindowMs / 60_000, 1 / 60)

  const ratePerMinute = Number((recentCount / windowMinutes).toFixed(1))
  const baselineRatePerMinute = Number((baselineCount / baselineMinutes).toFixed(1))

  let spikeRatio = 0
  let isSpike = false
  if (baselineRatePerMinute > 0) {
    spikeRatio = Number((ratePerMinute / baselineRatePerMinute).toFixed(2))
    isSpike = recentCount >= minSpikeCount && spikeRatio >= spikeMultiplier
  } else if (recentCount >= minSpikeCount) {
    spikeRatio = ratePerMinute
    isSpike = recentCount >= Math.max(minSpikeCount, 12)
  }

  const hotWords: HotWordEntry[] = Array.from(freqMap.entries())
    .filter(([, count]) => count >= 2)
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topKeywords)
    .map(([word, count]) => ({ word, count }))

  return {
    recentCount,
    ratePerMinute,
    baselineRatePerMinute,
    spikeRatio,
    isSpike,
    hotWords,
  }
}

export function collapseRepeatedDanmaku(
  events: readonly DashboardEvent[],
  windowMs = 15_000,
): CollapsedDashboardEvent[] {
  const result: CollapsedDashboardEvent[] = []
  const recentBucketIndex = new Map<string, number>()

  for (const ev of events) {
    if (ev.type !== 'danmaku' || !ev.message) {
      result.push({
        ...ev,
        repeatCount: 1,
        latestTimestamp: ev.timestamp,
        collapsedIds: [ev.id],
      })
      continue
    }

    const key = normalizeDanmakuText(ev.message)
    const existingIdx = key.length > 0 ? recentBucketIndex.get(key) : undefined
    const existing = existingIdx !== undefined ? result[existingIdx] : undefined

    if (existing !== undefined && Math.abs(ev.timestamp - existing.latestTimestamp) <= windowMs) {
      existing.repeatCount += 1
      existing.latestTimestamp = Math.max(existing.latestTimestamp, ev.timestamp)
      existing.collapsedIds.push(ev.id)
      existing.highlighted = Boolean(existing.highlighted || ev.highlighted)
      existing.read = Boolean(existing.read && ev.read)
      continue
    }

    const nextIdx = result.length
    result.push({
      ...ev,
      repeatCount: 1,
      latestTimestamp: ev.timestamp,
      collapsedIds: [ev.id],
    })
    if (key.length > 0) {
      recentBucketIndex.set(key, nextIdx)
    }
  }

  return result
}
