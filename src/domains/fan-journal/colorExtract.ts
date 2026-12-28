import { converter, formatHex, parse, wcagContrast } from 'culori'

import type { FanJournalThemeMode } from './types'

const toOklch = converter('oklch')
const toRgb = converter('rgb')

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function parseHexSafe(color: string, fallback = '#c2596f'): string {
  const parsed = parse(color)
  if (!parsed) return fallback
  return formatHex(parsed) ?? fallback
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = toRgb(parse(hexA) ?? { mode: 'rgb', r: 0.76, g: 0.35, b: 0.44 })
  const b = toRgb(parse(hexB) ?? { mode: 'rgb', r: 1, g: 1, b: 1 })
  const t = clamp(weightB, 0, 1)
  return (
    formatHex({
      mode: 'rgb',
      r: (a?.r ?? 0) * (1 - t) + (b?.r ?? 1) * t,
      g: (a?.g ?? 0) * (1 - t) + (b?.g ?? 1) * t,
      b: (a?.b ?? 0) * (1 - t) + (b?.b ?? 1) * t,
    }) ?? hexA
  )
}

export function rgbaFromHex(hex: string, alpha: number): string {
  const rgb = toRgb(parse(hex) ?? { mode: 'rgb', r: 0.5, g: 0.5, b: 0.5 })
  const r = Math.round(clamp(rgb?.r ?? 0.5, 0, 1) * 255)
  const g = Math.round(clamp(rgb?.g ?? 0.5, 0, 1) * 255)
  const b = Math.round(clamp(rgb?.b ?? 0.5, 0, 1) * 255)
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`
}

/**
 * 调整前景色亮度直到与背景满足 WCAG 对比度下限，保持原有色相特征。
 */
export function ensureContrastColor(
  color: string,
  background: string,
  minRatio = 4.5,
  preferDirection?: 'darker' | 'lighter',
): string {
  const fg = parse(color)
  const bg = parse(background)
  if (!fg || !bg) return color

  if (wcagContrast(fg, bg) >= minRatio) {
    return formatHex(fg) ?? color
  }

  const fgOk = toOklch(fg)
  const bgOk = toOklch(bg)
  if (!fgOk || !bgOk) return color

  const dir = preferDirection ?? (bgOk.l >= 0.55 ? 'darker' : 'lighter')
  const step = dir === 'darker' ? -0.035 : 0.035

  let bestHex = formatHex(fgOk) ?? color
  let bestRatio = wcagContrast(fgOk, bg)

  for (let i = 1; i <= 24; i++) {
    const nextL = clamp(fgOk.l + step * i, dir === 'darker' ? 0.14 : fgOk.l, dir === 'lighter' ? 0.94 : fgOk.l)
    const candidate = {
      mode: 'oklch' as const,
      l: nextL,
      c: clamp(fgOk.c ?? 0.08, 0, 0.22),
      h: fgOk.h,
    }
    const ratio = wcagContrast(candidate, bg)
    const hex = formatHex(candidate) ?? bestHex
    if (ratio > bestRatio) {
      bestRatio = ratio
      bestHex = hex
    }
    if (ratio >= minRatio) {
      return hex
    }
  }

  // Fallback opposite direction if initial direction still cannot satisfy ratio
  const oppStep = -step
  for (let i = 1; i <= 24; i++) {
    const nextL = clamp(fgOk.l + oppStep * i, 0.1, 0.96)
    const candidate = {
      mode: 'oklch' as const,
      l: nextL,
      c: clamp(fgOk.c ?? 0.08, 0, 0.2),
      h: fgOk.h,
    }
    const ratio = wcagContrast(candidate, bg)
    if (ratio >= minRatio) {
      return formatHex(candidate) ?? bestHex
    }
  }

  return bestHex
}

export function readableOnColor(background: string): string {
  const dark = '#1e1a18'
  const light = '#fffaf5'
  const cDark = wcagContrast(dark, background)
  const cLight = wcagContrast(light, background)
  return cLight >= cDark ? light : dark
}

interface ColorBucket {
  rSum: number
  gSum: number
  bSum: number
  weight: number
  hue: number
  sat: number
}

/**
 * 从本地立绘或同源图片中提取高辨识度主色与和谐辅色。
 */
export async function extractPaletteFromImage(
  imageUrl: string,
): Promise<{ primary: string; secondary: string } | null> {
  if (!imageUrl) return null

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image()
    if (!imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) {
      el.crossOrigin = 'anonymous'
    }
    el.onload = () => resolve(el)
    el.onerror = () => resolve(null)
    el.src = imageUrl
  })
  if (!img || !img.naturalWidth || !img.naturalHeight) return null

  const size = 72
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  ctx.drawImage(img, 0, 0, size, size)
  let data: Uint8ClampedArray
  try {
    data = ctx.getImageData(0, 0, size, size).data
  } catch {
    return null
  }

  const buckets = new Map<number, ColorBucket>()

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a < 180) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]

    const max = Math.max(r, g, b) / 255
    const min = Math.min(r, g, b) / 255
    const l = (max + min) / 2
    const d = max - min
    if (l < 0.1 || l > 0.92) continue
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
    if (s < 0.14) continue

    let h = 0
    if (d !== 0) {
      if (max === r / 255) h = ((g - b) / 255 / d + (g < b ? 6 : 0)) * 60
      else if (max === g / 255) h = ((b - r) / 255 / d + 2) * 60
      else h = ((r - g) / 255 / d + 4) * 60
    }

    const bin = Math.floor(h / 18) % 20
    const weight = 0.5 + s * 2.2 + (1 - Math.abs(l - 0.52) * 1.4)
    const cur = buckets.get(bin) ?? { rSum: 0, gSum: 0, bSum: 0, weight: 0, hue: h, sat: s }
    cur.rSum += r * weight
    cur.gSum += g * weight
    cur.bSum += b * weight
    cur.weight += weight
    cur.hue = (cur.hue * (cur.weight - weight) + h * weight) / cur.weight
    cur.sat = (cur.sat * (cur.weight - weight) + s * weight) / cur.weight
    buckets.set(bin, cur)
  }

  const ranked = Array.from(buckets.values()).toSorted((a, b) => b.weight - a.weight)
  if (ranked.length === 0) return null

  const primaryBucket = ranked[0]
  const primaryHex =
    formatHex({
      mode: 'rgb',
      r: primaryBucket.rSum / primaryBucket.weight / 255,
      g: primaryBucket.gSum / primaryBucket.weight / 255,
      b: primaryBucket.bSum / primaryBucket.weight / 255,
    }) ?? '#c2596f'

  const secondaryBucket = ranked.find((b) => {
    const diff = Math.abs(b.hue - primaryBucket.hue)
    const circular = Math.min(diff, 360 - diff)
    return circular >= 36 && b.weight >= primaryBucket.weight * 0.18
  })

  let secondaryHex: string
  if (secondaryBucket) {
    secondaryHex =
      formatHex({
        mode: 'rgb',
        r: secondaryBucket.rSum / secondaryBucket.weight / 255,
        g: secondaryBucket.gSum / secondaryBucket.weight / 255,
        b: secondaryBucket.bSum / secondaryBucket.weight / 255,
      }) ?? mixHex(primaryHex, '#d9986b', 0.5)
  } else {
    const ok = toOklch(parse(primaryHex))
    secondaryHex = ok
      ? formatHex({
          mode: 'oklch',
          l: clamp(ok.l + 0.08, 0.35, 0.78),
          c: clamp(ok.c * 0.85, 0.06, 0.16),
          h: ((ok.h ?? 0) + 46) % 360,
        }) ?? primaryHex
      : primaryHex
  }

  return {
    primary: parseHexSafe(primaryHex),
    secondary: parseHexSafe(secondaryHex),
  }
}

export interface JournalThemeTokens {
  canvas: string
  canvasAlt: string
  surface: string
  surfaceSoft: string
  ink: string
  subtle: string
  line: string
  accent: string
  accentText: string
  accentSoft: string
  accentOnSolid: string
  secondary: string
  secondaryText: string
  secondarySoft: string
  tape: string
  isDark: boolean
}

export function buildJournalThemeTokens(
  themeMode: FanJournalThemeMode,
  rawPrimary: string,
  rawSecondary: string,
): JournalThemeTokens {
  const isDark = themeMode === 'night'
  const primary = parseHexSafe(rawPrimary, '#c2596f')
  const secondary = parseHexSafe(rawSecondary, '#d9986b')

  if (isDark) {
    const canvas = mixHex('#10131e', primary, 0.1)
    const canvasAlt = mixHex('#171c2b', secondary, 0.1)
    const surface = mixHex('#171b2a', primary, 0.06)
    const surfaceSoft = mixHex('#20263a', primary, 0.08)
    const ink = '#f5f0e8'
    const subtle = '#adb4c6'
    const line = rgbaFromHex(mixHex('#ffffff', primary, 0.25), 0.14)
    const accent = ensureContrastColor(primary, surface, 3.2, 'lighter')
    const accentText = ensureContrastColor(primary, surface, 4.7, 'lighter')
    const sec = ensureContrastColor(secondary, surface, 3.2, 'lighter')
    const secText = ensureContrastColor(secondary, surface, 4.7, 'lighter')
    return {
      canvas,
      canvasAlt,
      surface,
      surfaceSoft,
      ink,
      subtle,
      line,
      accent,
      accentText,
      accentSoft: rgbaFromHex(accent, 0.18),
      accentOnSolid: readableOnColor(accent),
      secondary: sec,
      secondaryText: secText,
      secondarySoft: rgbaFromHex(sec, 0.18),
      tape: rgbaFromHex(sec, 0.34),
      isDark: true,
    }
  }

  const canvas = mixHex('#fcfaf5', primary, 0.045)
  const canvasAlt = mixHex('#f6f1e8', secondary, 0.055)
  const surface = '#fffdf9'
  const surfaceSoft = mixHex('#f9f4ed', primary, 0.06)
  const ink = '#2e2624'
  const subtle = '#6e605b'
  const line = rgbaFromHex(mixHex('#6f5b52', primary, 0.3), 0.2)
  const accent = ensureContrastColor(primary, surface, 3.2, 'darker')
  const accentText = ensureContrastColor(primary, surface, 4.8, 'darker')
  const sec = ensureContrastColor(secondary, surface, 3.0, 'darker')
  const secText = ensureContrastColor(secondary, surface, 4.6, 'darker')
  return {
    canvas,
    canvasAlt,
    surface,
    surfaceSoft,
    ink,
    subtle,
    line,
    accent,
    accentText,
    accentSoft: rgbaFromHex(accent, 0.12),
    accentOnSolid: readableOnColor(accent),
    secondary: sec,
    secondaryText: secText,
    secondarySoft: rgbaFromHex(sec, 0.14),
    tape: rgbaFromHex(mixHex(primary, '#f4ebd9', 0.42), 0.58),
    isDark: false,
  }
}
