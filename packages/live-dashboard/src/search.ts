import dayjs from 'dayjs'

import type { CollapsedDashboardEvent, DashboardEvent, DashboardEventType } from './types'

type SearchField =
  | 'text'
  | 'type'
  | 'uid'
  | 'ouid'
  | 'username'
  | 'message'
  | 'medal'
  | 'price'
  | 'note'
  | 'time'

type PriceCondition =
  | { kind: 'op'; op: '>=' | '<=' | '>' | '<' | '='; value: number }
  | { kind: 'range'; min?: number; max?: number }

type TimeCondition =
  | { kind: 'recent'; durationMs: number }
  | { kind: 'clockRange'; startMin: number; endMin: number }
  | { kind: 'clockOp'; op: '>=' | '<=' | '>' | '<' | '='; minutes: number }

export interface ParsedSearchClause {
  negated: boolean
  field: SearchField
  values: string[]
  priceConditions?: PriceCondition[]
  timeConditions?: TimeCondition[]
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
  /** 近 3 分钟按 10 秒分桶的弹幕数量（长度 18），用于迷你曲线展示 */
  buckets: number[]
  peakBucket: number
  /** 检测到异常提示类高频热词（如 没声音/卡了/爆音 等） */
  alertWords: string[]
}

const VALID_FIELDS = new Set<SearchField>([
  'type',
  'uid',
  'ouid',
  'username',
  'message',
  'medal',
  'price',
  'note',
  'time',
])

const TYPE_ALIAS_MAP: Record<string, DashboardEventType> = {
  danmaku: 'danmaku',
  dm: 'danmaku',
  message: 'danmaku',
  sc: 'sc',
  superchat: 'sc',
  gift: 'gift',
  guard: 'guard',
  toast: 'guard',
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

const ALERT_WORD_RE =
  /(?:没声音|没声|静音|无声|麦炸|爆音|卡了|好卡|掉帧|黑屏|花屏|糊了|回音|重音|画音不同步)/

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

function parseClockMinutes(clock: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(clock.trim())
  if (!m) return null
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

function parseTimeCondition(rawExpr: string): TimeCondition | null {
  const expr = rawExpr.trim().toLowerCase()
  if (!expr) return null

  const relMatch = /^(\d+)\s*(s|m|h)$/.exec(expr)
  if (relMatch) {
    const val = Number(relMatch[1])
    const unit = relMatch[2]
    const mult = unit === 'h' ? 3_600_000 : unit === 'm' ? 60_000 : 1_000
    return { kind: 'recent', durationMs: val * mult }
  }

  const rangeIdx = expr.indexOf('..')
  if (rangeIdx !== -1) {
    const startMin = parseClockMinutes(expr.slice(0, rangeIdx))
    const endMin = parseClockMinutes(expr.slice(rangeIdx + 2))
    if (startMin !== null && endMin !== null) {
      return { kind: 'clockRange', startMin, endMin }
    }
    return null
  }

  const opMatch = /^(>=|<=|>|<|=)?\s*(\d{1,2}:\d{2})$/.exec(expr)
  if (opMatch) {
    const op = (opMatch[1] ?? '>=') as '>=' | '<=' | '>' | '<' | '='
    const minutes = parseClockMinutes(opMatch[2] ?? '')
    if (minutes !== null) {
      return { kind: 'clockOp', op, minutes }
    }
  }
  return null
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

function matchTimeCondition(timestamp: number, cond: TimeCondition, referenceNow: number): boolean {
  if (cond.kind === 'recent') {
    return timestamp >= referenceNow - cond.durationMs
  }
  const d = dayjs(timestamp)
  const mins = d.hour() * 60 + d.minute()
  if (cond.kind === 'clockRange') {
    return mins >= cond.startMin && mins <= cond.endMin
  }
  switch (cond.op) {
    case '>=':
      return mins >= cond.minutes
    case '<=':
      return mins <= cond.minutes
    case '>':
      return mins > cond.minutes
    case '<':
      return mins < cond.minutes
    case '=':
      return mins === cond.minutes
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

        if (candidateField === 'time') {
          const timeConditions = values
            .map(parseTimeCondition)
            .filter((item): item is TimeCondition => item !== null)
          if (timeConditions.length > 0) {
            clauses.push({
              negated,
              field: 'time',
              values,
              timeConditions,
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

function matchesClause(
  event: DashboardEvent,
  clause: ParsedSearchClause,
  note: string | undefined,
  referenceNow: number,
): boolean {
  switch (clause.field) {
    case 'type':
      return clause.values.some((val) => {
        const canonical = TYPE_ALIAS_MAP[val.toLowerCase()]
        return canonical !== undefined && event.type === canonical
      })
    case 'uid': {
      const uidStr = String(event.uid)
      const ouidLower = (event.ouid ?? '').toLowerCase()
      return clause.values.some(
        (val) => val === uidStr || (ouidLower.length > 0 && val.toLowerCase() === ouidLower),
      )
    }
    case 'ouid': {
      const ouidLower = (event.ouid ?? '').toLowerCase()
      return (
        ouidLower.length > 0 && clause.values.some((val) => ouidLower.includes(val.toLowerCase()))
      )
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
    case 'note': {
      const n = (note ?? '').toLowerCase()
      return n.length > 0 && clause.values.some((val) => n.includes(val.toLowerCase()))
    }
    case 'price': {
      const price = event.price ?? 0
      const conditions = clause.priceConditions ?? []
      return conditions.some((cond) => matchPriceCondition(price, cond))
    }
    case 'time': {
      const conditions = clause.timeConditions ?? []
      return conditions.some((cond) => matchTimeCondition(event.timestamp, cond, referenceNow))
    }
    case 'text': {
      const haystack = [
        event.username,
        event.message ?? '',
        event.giftName ?? '',
        event.medalName ?? '',
        String(event.uid),
        event.ouid ?? '',
        note ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return clause.values.some((val) => haystack.includes(val.toLowerCase()))
    }
  }
}

export function createEventSearchPredicate(
  queryOrParsed: string | ParsedDashboardSearch,
  getNote?: (event: DashboardEvent) => string | undefined,
  referenceNow?: number,
): (event: DashboardEvent) => boolean {
  const parsed =
    typeof queryOrParsed === 'string' ? parseDashboardSearch(queryOrParsed) : queryOrParsed

  if (parsed.clauses.length === 0) {
    return () => true
  }

  return (event: DashboardEvent): boolean => {
    const note = getNote?.(event)
    const now = referenceNow ?? Date.now()
    for (const clause of parsed.clauses) {
      const matched = matchesClause(event, clause, note, now)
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

const SPARKLINE_BUCKET_MS = 10_000
const SPARKLINE_BUCKET_COUNT = 18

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
      buckets: Array.from({ length: SPARKLINE_BUCKET_COUNT }, () => 0),
      peakBucket: 0,
      alertWords: [],
    }
  }

  let latestTs = 0
  for (const ev of danmakuEvents) {
    if (ev.timestamp > latestTs) latestTs = ev.timestamp
  }
  const now = options.now ?? latestTs

  const recentStart = now - windowMs
  const baselineStart = recentStart - baselineWindowMs
  const sparklineStart = now - SPARKLINE_BUCKET_COUNT * SPARKLINE_BUCKET_MS

  const buckets = Array.from({ length: SPARKLINE_BUCKET_COUNT }, () => 0)
  let recentCount = 0
  let baselineCount = 0
  const freqMap = new Map<string, number>()

  for (const ev of danmakuEvents) {
    if (ev.timestamp > now) continue
    if (ev.timestamp >= sparklineStart) {
      const idx = Math.min(
        SPARKLINE_BUCKET_COUNT - 1,
        Math.max(0, Math.floor((ev.timestamp - sparklineStart) / SPARKLINE_BUCKET_MS)),
      )
      buckets[idx] = (buckets[idx] ?? 0) + 1
    }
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

  const alertWords = hotWords
    .filter((item) => ALERT_WORD_RE.test(item.word))
    .map((item) => item.word)
  const peakBucket = buckets.reduce((m, v) => (v > m ? v : m), 0)

  return {
    recentCount,
    ratePerMinute,
    baselineRatePerMinute,
    spikeRatio,
    isSpike,
    hotWords,
    buckets,
    peakBucket,
    alertWords,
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
