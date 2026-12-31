export interface VStockPublicQuote {
  roomId: number
  anchorName: string
  avatarUrl: string | null
  currentPrice: number
  previousClosePrice: number
  changePct: number
  nav: number
  pbRatio: number
  isLiving: boolean
  clubLevel: number
  stockUrl: string
}

export interface VStockPublicQuotesResponse {
  quotes: Record<string, VStockPublicQuote>
  updatedAt: string
  siteOrigin: string
}

export interface VStockWidgetClub {
  level: number
  memberCount: number
  chiefName: string | null
  chiefAvatarUrl: string | null
  bannerSlogan: string | null
  liveSupportCount: number
}

export interface VStockIntradayPoint {
  time: number
  price: number
}

export interface VStockWidgetData {
  roomId: number
  anchorName: string
  agency: string | null
  avatarUrl: string | null
  medalName: string | null
  status: 'normal' | 'st_warning' | 'halted' | 'delisted'
  isLiving: boolean
  currentPrice: number
  previousClosePrice: number
  changePct: number
  nav: number
  pbRatio: number
  longShares: number
  shortShares: number
  volume24h: number
  sparkline: number[]
  intradayPoints: VStockIntradayPoint[]
  club: VStockWidgetClub
  stockUrl: string
  updatedAt: string
}

export type VStockColorScheme = 'cn' | 'intl'

const DEFAULT_API_BASE = 'https://api.vstock.icu'
const DEFAULT_SITE_BASE = 'https://vstock.icu'
const QUOTE_CACHE_TTL_MS = 15_000
const WIDGET_CACHE_TTL_MS = 10_000
const MAX_CACHE_ENTRIES = 300

const quoteCache = new Map<number, { data: VStockPublicQuote | null; expiresAt: number }>()
const widgetCache = new Map<number, { data: VStockWidgetData | null; expiresAt: number }>()
const quoteVersion = new Map<number, number>()
const widgetVersion = new Map<number, number>()

function pruneCache<T>(map: Map<number, { data: T; expiresAt: number }>, now: number) {
  if (map.size < MAX_CACHE_ENTRIES) return
  for (const [key, entry] of map) {
    if (entry.expiresAt <= now) map.delete(key)
  }
  while (map.size >= MAX_CACHE_ENTRIES) {
    const oldest = map.keys().next().value
    if (oldest === undefined) break
    map.delete(oldest)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parsePublicQuote(raw: unknown): VStockPublicQuote | null {
  if (!isRecord(raw)) return null
  if (
    !isFiniteNumber(raw.roomId) ||
    typeof raw.anchorName !== 'string' ||
    !isFiniteNumber(raw.currentPrice) ||
    !isFiniteNumber(raw.previousClosePrice) ||
    !isFiniteNumber(raw.changePct) ||
    !isFiniteNumber(raw.nav) ||
    !isFiniteNumber(raw.pbRatio)
  ) {
    return null
  }
  return {
    roomId: raw.roomId,
    anchorName: raw.anchorName,
    avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : null,
    currentPrice: raw.currentPrice,
    previousClosePrice: raw.previousClosePrice,
    changePct: raw.changePct,
    nav: raw.nav,
    pbRatio: raw.pbRatio,
    isLiving: Boolean(raw.isLiving),
    clubLevel: isFiniteNumber(raw.clubLevel) ? raw.clubLevel : 0,
    stockUrl: typeof raw.stockUrl === 'string' ? raw.stockUrl : buildVStockStockUrl(raw.roomId, 'vtsuru'),
  }
}

function parseWidgetData(raw: unknown): VStockWidgetData | null {
  if (!isRecord(raw) || !isRecord(raw.club)) return null
  if (
    !isFiniteNumber(raw.roomId) ||
    typeof raw.anchorName !== 'string' ||
    !isFiniteNumber(raw.currentPrice) ||
    !isFiniteNumber(raw.previousClosePrice) ||
    !isFiniteNumber(raw.changePct) ||
    !isFiniteNumber(raw.nav) ||
    !isFiniteNumber(raw.pbRatio)
  ) {
    return null
  }
  const club = raw.club
  const sparkline = Array.isArray(raw.sparkline) ? raw.sparkline.filter(isFiniteNumber) : []
  const intradayPoints = Array.isArray(raw.intradayPoints)
    ? raw.intradayPoints
        .filter((p): p is VStockIntradayPoint => isRecord(p) && isFiniteNumber(p.time) && isFiniteNumber(p.price))
        .map((p) => ({ time: p.time, price: p.price }))
    : []
  const rawStatus = raw.status
  const status: VStockWidgetData['status'] =
    rawStatus === 'st_warning' || rawStatus === 'halted' || rawStatus === 'delisted' ? rawStatus : 'normal'

  return {
    roomId: raw.roomId,
    anchorName: raw.anchorName,
    agency: typeof raw.agency === 'string' ? raw.agency : null,
    avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : null,
    medalName: typeof raw.medalName === 'string' ? raw.medalName : null,
    status,
    isLiving: Boolean(raw.isLiving),
    currentPrice: raw.currentPrice,
    previousClosePrice: raw.previousClosePrice,
    changePct: raw.changePct,
    nav: raw.nav,
    pbRatio: raw.pbRatio,
    longShares: isFiniteNumber(raw.longShares) ? raw.longShares : 0,
    shortShares: isFiniteNumber(raw.shortShares) ? raw.shortShares : 0,
    volume24h: isFiniteNumber(raw.volume24h) ? raw.volume24h : 0,
    sparkline,
    intradayPoints,
    club: {
      level: isFiniteNumber(club.level) ? club.level : 0,
      memberCount: isFiniteNumber(club.memberCount) ? club.memberCount : 0,
      chiefName: typeof club.chiefName === 'string' ? club.chiefName : null,
      chiefAvatarUrl: typeof club.chiefAvatarUrl === 'string' ? club.chiefAvatarUrl : null,
      bannerSlogan: typeof club.bannerSlogan === 'string' ? club.bannerSlogan : null,
      liveSupportCount: isFiniteNumber(club.liveSupportCount) ? club.liveSupportCount : 0,
    },
    stockUrl: typeof raw.stockUrl === 'string' ? raw.stockUrl : buildVStockStockUrl(raw.roomId, 'vtsuru'),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  }
}

export function getVStockApiBase(): string {
  const raw = (import.meta.env.VITE_VSTOCK_API_BASE as string | undefined)?.trim()
  return (raw || DEFAULT_API_BASE).replace(/\/+$/, '')
}

export function getVStockSiteBase(): string {
  const raw = (import.meta.env.VITE_VSTOCK_SITE_BASE as string | undefined)?.trim()
  return (raw || DEFAULT_SITE_BASE).replace(/\/+$/, '')
}

export function buildVStockHomeUrl(medium: string): string {
  return `${getVStockSiteBase()}/?utm_source=vtsuru&utm_medium=${encodeURIComponent(medium)}`
}

export function buildVStockStockUrl(roomId: number, medium: string): string {
  return `${getVStockSiteBase()}/stock/${roomId}?utm_source=vtsuru&utm_medium=${encodeURIComponent(medium)}`
}

export function formatVStockPrice(price: number): string {
  if (!Number.isFinite(price)) return '—'
  return price >= 10 ? price.toFixed(2) : price.toFixed(3)
}

export function formatVStockChangePct(changePct: number): string {
  if (!Number.isFinite(changePct)) return '0.00%'
  const sign = changePct > 0 ? '+' : ''
  return `${sign}${changePct.toFixed(2)}%`
}

export function resolveVStockTrend(changePct: number, colorScheme: VStockColorScheme) {
  const isUp = changePct > 0
  const isDown = changePct < 0
  const upHex = colorScheme === 'intl' ? '#10b981' : '#f43f5e'
  const downHex = colorScheme === 'intl' ? '#f43f5e' : '#10b981'
  const upClass = colorScheme === 'intl' ? 'text-emerald-500' : 'text-rose-500'
  const downClass = colorScheme === 'intl' ? 'text-rose-500' : 'text-emerald-500'
  return {
    isUp,
    isDown,
    colorHex: isUp ? upHex : isDown ? downHex : '#94a3b8',
    textClass: isUp ? upClass : isDown ? downClass : 'text-muted-foreground',
  }
}

export function pickVStockSparklineSeries(data: VStockWidgetData | null): number[] {
  if (!data) return []
  if (data.intradayPoints.length >= 2) {
    return data.intradayPoints.map((p) => p.price)
  }
  return data.sparkline
}

export function buildSparklinePath(
  values: readonly number[],
  width: number,
  height: number,
  padding = 2,
): { linePath: string; areaPath: string; lastX: number; lastY: number } | null {
  const finite = values.filter((v) => Number.isFinite(v))
  if (finite.length < 2) return null

  const min = Math.min(...finite)
  const max = Math.max(...finite)
  const range = max - min
  const innerW = Math.max(1, width - padding * 2)
  const innerH = Math.max(1, height - padding * 2)

  const coords = finite.map((val, idx) => {
    const x = padding + (idx / (finite.length - 1)) * innerW
    const ratio = range > 0 ? (val - min) / range : 0.5
    const y = padding + (1 - ratio) * innerH
    return { x, y }
  })

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
    .join(' ')
  const last = coords[coords.length - 1]!
  const first = coords[0]!
  const bottomY = (height - padding).toFixed(2)
  const areaPath = `${linePath} L${last.x.toFixed(2)},${bottomY} L${first.x.toFixed(2)},${bottomY} Z`

  return { linePath, areaPath, lastX: last.x, lastY: last.y }
}

export async function fetchVStockQuotes(
  roomIds: readonly number[],
  signal?: AbortSignal,
): Promise<Record<number, VStockPublicQuote>> {
  const uniqueIds = Array.from(
    new Set(roomIds.filter((id) => Number.isSafeInteger(id) && id > 0)),
  )
  const result: Record<number, VStockPublicQuote> = {}
  if (uniqueIds.length === 0) return result

  const now = Date.now()
  const missing: number[] = []
  for (const id of uniqueIds) {
    const cached = quoteCache.get(id)
    if (cached && cached.expiresAt > now) {
      if (cached.data) result[id] = cached.data
    } else {
      missing.push(id)
    }
  }

  for (let offset = 0; offset < missing.length; offset += 100) {
    const batch = missing.slice(offset, offset + 100)
    const versions = new Map<number, number>()
    for (const id of batch) {
      const nextVer = (quoteVersion.get(id) ?? 0) + 1
      quoteVersion.set(id, nextVer)
      versions.set(id, nextVer)
    }
    try {
      const url = `${getVStockApiBase()}/api/public/quotes?roomIds=${batch.join(',')}`
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      })
      if (!res.ok) continue
      const body = (await res.json()) as unknown
      const rawQuotes = isRecord(body) && isRecord(body.quotes) ? body.quotes : null
      if (!rawQuotes) continue
      const nowAfter = Date.now()
      pruneCache(quoteCache, nowAfter)
      const expiresAt = nowAfter + QUOTE_CACHE_TTL_MS
      for (const id of batch) {
        const matched = parsePublicQuote(rawQuotes[String(id)])
        if (quoteVersion.get(id) === versions.get(id)) {
          quoteCache.set(id, { data: matched, expiresAt })
        }
        if (matched) result[id] = matched
      }
    } catch {
      if (signal?.aborted) return result
    }
  }

  return result
}

export async function fetchVStockWidget(
  roomId: number,
  options: { signal?: AbortSignal; force?: boolean } = {},
): Promise<{ status: 'ok'; data: VStockWidgetData } | { status: 'not_found' } | { status: 'error' }> {
  if (!Number.isSafeInteger(roomId) || roomId <= 0) return { status: 'not_found' }

  const now = Date.now()
  if (!options.force) {
    const cached = widgetCache.get(roomId)
    if (cached && cached.expiresAt > now) {
      return cached.data ? { status: 'ok', data: cached.data } : { status: 'not_found' }
    }
  }

  const ver = (widgetVersion.get(roomId) ?? 0) + 1
  widgetVersion.set(roomId, ver)

  try {
    const url = `${getVStockApiBase()}/api/public/widget/${roomId}`
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: options.signal,
    })
    if (res.status === 404) {
      if (widgetVersion.get(roomId) === ver) {
        const nowAfter = Date.now()
        pruneCache(widgetCache, nowAfter)
        widgetCache.set(roomId, { data: null, expiresAt: nowAfter + WIDGET_CACHE_TTL_MS })
      }
      return { status: 'not_found' }
    }
    if (!res.ok) return { status: 'error' }
    const parsed = parseWidgetData(await res.json())
    if (!parsed) return { status: 'error' }
    if (widgetVersion.get(roomId) === ver) {
      const nowAfter = Date.now()
      pruneCache(widgetCache, nowAfter)
      widgetCache.set(roomId, { data: parsed, expiresAt: nowAfter + WIDGET_CACHE_TTL_MS })
    }
    return { status: 'ok', data: parsed }
  } catch {
    return { status: 'error' }
  }
}
