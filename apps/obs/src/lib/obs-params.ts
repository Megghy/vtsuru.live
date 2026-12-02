import type { OverlaySurfaceStyle } from '@vtsuru/ui/lite'

export type OverlayStyleName = 'classic' | 'fresh' | 'minimal' | 'glass' | 'transparent'
export type LotteryStyleName = 'slate' | 'transparent' | 'champagne' | 'classic'

export function parseStrParam(params: URLSearchParams, key: string, fallback = ''): string {
  const value = params.get(key)
  return value !== null && value.trim() !== '' ? value.trim() : fallback
}

export function parseNumParam(
  params: URLSearchParams,
  key: string,
  fallback: number,
  min?: number,
  max?: number,
): number {
  const raw = params.get(key)
  if (raw === null || raw.trim() === '') return fallback
  const num = Number(raw)
  if (!Number.isFinite(num)) return fallback
  let clamped = num
  if (min !== undefined) clamped = Math.max(min, clamped)
  if (max !== undefined) clamped = Math.min(max, clamped)
  return clamped
}

export function parseBoolParam(params: URLSearchParams, key: string, fallback = false): boolean {
  const raw = params.get(key)?.trim().toLowerCase()
  if (!raw) return fallback
  if (raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on') return true
  if (raw === '0' || raw === 'false' || raw === 'no' || raw === 'off') return false
  return fallback
}

export function parseOverlayStyle(raw?: string | null): OverlayStyleName {
  switch (raw?.trim().toLowerCase()) {
    case 'fresh':
      return 'fresh'
    case 'minimal':
      return 'minimal'
    case 'glass':
      return 'glass'
    case 'transparent':
      return 'transparent'
    default:
      return 'classic'
  }
}

export function parseLotteryStyle(raw?: string | null): LotteryStyleName {
  switch (raw?.trim().toLowerCase()) {
    case 'transparent':
      return 'transparent'
    case 'champagne':
      return 'champagne'
    case 'classic':
      return 'classic'
    default:
      return 'slate'
  }
}

/**
 * 依据 OverlaySurface 风格返回子条目（行/次级文案/分隔线）的 UnoCSS 语义类。
 */
export function getOverlayToneClasses(style: OverlaySurfaceStyle): {
  header: string
  item: string
  muted: string
  accent: string
} {
  if (style === 'fresh') {
    return {
      header: 'border-b border-sky-200/70 bg-sky-50/70',
      item: 'rounded-lg border border-sky-200/60 bg-white/80',
      muted: 'text-slate-500',
      accent: 'text-sky-600',
    }
  }
  if (style === 'minimal') {
    return {
      header: 'border-b border-white/10',
      item: 'border-b border-white/10 last:border-b-0',
      muted: 'text-zinc-300/75',
      accent: 'text-sky-400',
    }
  }
  if (style === 'transparent') {
    return {
      header: 'border-b border-white/20',
      item: 'rounded-lg bg-black/25 border border-white/10',
      muted: 'text-white/80',
      accent: 'text-amber-300',
    }
  }
  if (style === 'champagne') {
    return {
      header: 'border-b border-amber-300/20 bg-amber-300/8',
      item: 'rounded-lg border border-amber-300/18 bg-white/6',
      muted: 'text-amber-100/70',
      accent: 'text-amber-300',
    }
  }
  return {
    header: 'border-b border-white/12 bg-white/5',
    item: 'rounded-lg border border-white/10 bg-white/6',
    muted: 'text-zinc-300/75',
    accent: 'text-sky-400',
  }
}

export function asRecord(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null
}

export function unwrapApiPayload(raw: unknown): unknown {
  const rec = asRecord(raw)
  if (!rec) return raw
  if ('data' in rec && ('code' in rec || 'message' in rec)) {
    return rec.data
  }
  return raw
}

export function readStr(
  rec: Record<string, unknown> | null,
  keys: readonly string[],
  fallback = '',
): string {
  if (!rec) return fallback
  for (const key of keys) {
    const val = rec[key]
    if (typeof val === 'string' && val.trim() !== '') return val.trim()
    if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  }
  return fallback
}

export function readNum(
  rec: Record<string, unknown> | null,
  keys: readonly string[],
  fallback = 0,
): number {
  if (!rec) return fallback
  for (const key of keys) {
    const val = rec[key]
    if (typeof val === 'number' && Number.isFinite(val)) return val
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return fallback
}

export function readBool(
  rec: Record<string, unknown> | null,
  keys: readonly string[],
  fallback = false,
): boolean {
  if (!rec) return fallback
  for (const key of keys) {
    const val = rec[key]
    if (typeof val === 'boolean') return val
    if (typeof val === 'number') return val !== 0
  }
  return fallback
}

export function readArray(rec: Record<string, unknown> | null, keys: readonly string[]): unknown[] {
  if (!rec) return []
  for (const key of keys) {
    const val = rec[key]
    if (Array.isArray(val)) return val
  }
  return []
}
