import { converter, formatHex, parse, wcagContrast } from '@/shared/config/theme/culori'

import type { ExtractedPalette, StudioThemePreset } from './types'

const toOklch = converter('oklch')
const toRgb = converter('rgb')

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = toRgb(parse(hexA) ?? { mode: 'rgb', r: 0.5, g: 0.5, b: 0.5 })
  const b = toRgb(parse(hexB) ?? { mode: 'rgb', r: 1, g: 1, b: 1 })
  const t = clamp(weightB, 0, 1)
  return (
    formatHex({
      mode: 'rgb',
      r: clamp((a?.r ?? 0.5) * (1 - t) + (b?.r ?? 1) * t, 0, 1),
      g: clamp((a?.g ?? 0.5) * (1 - t) + (b?.g ?? 1) * t, 0, 1),
      b: clamp((a?.b ?? 0.5) * (1 - t) + (b?.b ?? 1) * t, 0, 1),
    }) ?? hexA
  )
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = toRgb(parse(hex) ?? { mode: 'rgb', r: 0.5, g: 0.5, b: 0.5 })
  const r = Math.round(clamp(rgb?.r ?? 0.5, 0, 1) * 255)
  const g = Math.round(clamp(rgb?.g ?? 0.5, 0, 1) * 255)
  const b = Math.round(clamp(rgb?.b ?? 0.5, 0, 1) * 255)
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`
}

export function ensureContrast(
  color: string,
  background: string,
  minRatio = 4.5,
  preferDirection?: 'darker' | 'lighter',
): string {
  const fg = parse(color)
  const bg = parse(background)
  if (!fg || !bg) return color
  if (wcagContrast(fg, bg) >= minRatio) return formatHex(fg) ?? color

  const fgOk = toOklch(fg)
  const bgOk = toOklch(bg)
  if (!fgOk || !bgOk) return color

  const dir = preferDirection ?? (bgOk.l >= 0.55 ? 'darker' : 'lighter')
  const step = dir === 'darker' ? -0.04 : 0.04
  let bestHex = formatHex(fgOk) ?? color
  let bestRatio = wcagContrast(fgOk, bg)

  for (let i = 1; i <= 22; i++) {
    const nextL = clamp(fgOk.l + step * i, 0.1, 0.96)
    const candidate = {
      mode: 'oklch' as const,
      l: nextL,
      c: clamp(fgOk.c ?? 0.06, 0, 0.2),
      h: fgOk.h,
    }
    const ratio = wcagContrast(candidate, bg)
    const hex = formatHex(candidate) ?? bestHex
    if (ratio > bestRatio) {
      bestRatio = ratio
      bestHex = hex
    }
    if (ratio >= minRatio) return hex
  }
  return bestHex
}

export function readableInkOn(background: string): string {
  const dark = '#1b1a1f'
  const light = '#fbfaf7'
  return wcagContrast(light, background) >= wcagContrast(dark, background) ? light : dark
}

interface ColorBucket {
  rSum: number
  gSum: number
  bSum: number
  weight: number
  hue: number
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片加载失败'))
    img.src = src
  })
}

function createFallbackPalette(): ExtractedPalette {
  return {
    primary: '#c45b72',
    secondary: '#4d7ea8',
    paper: '#faf6f1',
    surface: '#fffdfa',
    ink: '#231f20',
    muted: '#6c6266',
    border: '#e5d8d0',
    swatches: ['#c45b72', '#4d7ea8', '#faf6f1', '#231f20'],
  }
}

/**
 * 从立绘/图片 dataUrl 采样像素并使用 culori (OKLCH + WCAG 对比度) 生成和谐色盘。
 */
export async function extractPaletteFromImage(dataUrl: string): Promise<ExtractedPalette> {
  const img = await loadImageElement(dataUrl)
  const size = 72
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return createFallbackPalette()

  const scale = Math.min(size / Math.max(1, img.width), size / Math.max(1, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(img, 0, 0, w, h)

  const pixels = ctx.getImageData(0, 0, w, h).data
  const buckets = new Map<number, ColorBucket>()

  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3]
    if (a < 180) continue
    const r = pixels[i] / 255
    const g = pixels[i + 1] / 255
    const b = pixels[i + 2] / 255

    const ok = toOklch({ mode: 'rgb', r, g, b })
    if (!ok) continue
    // 跳过接近纯白、纯黑和极低饱和的灰阶背景像素
    if (ok.l > 0.94 || ok.l < 0.14 || (ok.c ?? 0) < 0.03) continue

    const hue = ok.h ?? 0
    const bin = Math.floor(((hue + 360) % 360) / 24)
    const weight = Math.pow(ok.c ?? 0.04, 1.35) * (1 - Math.abs(ok.l - 0.56) * 0.9)
    const existing = buckets.get(bin)
    if (existing) {
      existing.rSum += r * weight
      existing.gSum += g * weight
      existing.bSum += b * weight
      existing.weight += weight
    } else {
      buckets.set(bin, { rSum: r * weight, gSum: g * weight, bSum: b * weight, weight, hue })
    }
  }

  const ranked = [...buckets.values()].toSorted((a, b) => b.weight - a.weight)
  if (!ranked.length) return createFallbackPalette()

  const bucketToHex = (bucket: ColorBucket) =>
    formatHex({
      mode: 'rgb',
      r: clamp(bucket.rSum / bucket.weight, 0, 1),
      g: clamp(bucket.gSum / bucket.weight, 0, 1),
      b: clamp(bucket.bSum / bucket.weight, 0, 1),
    }) ?? '#c45b72'

  const rawPrimary = bucketToHex(ranked[0])
  const primaryOk = toOklch(parse(rawPrimary)) ?? { mode: 'oklch' as const, l: 0.56, c: 0.14, h: 10 }

  // 挑选色相差异足够的辅色；若单色系立绘则自动做色相偏移
  const distinctSecondary = ranked.find((bucket) => {
    const diff = Math.abs((((bucket.hue - (primaryOk.h ?? 0)) + 540) % 360) - 180)
    return diff >= 42
  })

  const rawSecondary = distinctSecondary
    ? bucketToHex(distinctSecondary)
    : (formatHex({
        mode: 'oklch',
        l: clamp(primaryOk.l + 0.04, 0.35, 0.72),
        c: clamp((primaryOk.c ?? 0.12) * 0.8, 0.05, 0.15),
        h: ((primaryOk.h ?? 0) + 150) % 360,
      }) ?? '#4d7ea8')

  // 浅底纸色：保留极轻的主色相温度，保持干净高雅
  const paper =
    formatHex({
      mode: 'oklch',
      l: 0.972,
      c: clamp((primaryOk.c ?? 0.08) * 0.12, 0.008, 0.022),
      h: primaryOk.h ?? 40,
    }) ?? '#faf7f4'

  const surface = mixHex(paper, '#ffffff', 0.65)
  const rawInk =
    formatHex({
      mode: 'oklch',
      l: 0.21,
      c: clamp((primaryOk.c ?? 0.08) * 0.18, 0.012, 0.032),
      h: primaryOk.h ?? 40,
    }) ?? '#221f26'

  const ink = ensureContrast(rawInk, paper, 9.5, 'darker')
  const primary = ensureContrast(rawPrimary, paper, 3.6, 'darker')
  const secondary = ensureContrast(rawSecondary, paper, 3.2, 'darker')
  const muted = ensureContrast(mixHex(ink, paper, 0.42), paper, 4.5, 'darker')
  const border = mixHex(primary, paper, 0.78)

  return {
    primary,
    secondary,
    paper,
    surface,
    ink,
    muted,
    border,
    swatches: [primary, secondary, paper, ink],
  }
}

export interface ResolvedPalette {
  primary: string
  secondary: string
  paper: string
  surface: string
  ink: string
  muted: string
  border: string
  accentBg: string
  isDark: boolean
  headingFont: string
  bodyFont: string
  pattern: StudioThemePreset['pattern']
  cardRadius: number
  bgGradient?: string
}

export function resolveThemePalette(
  theme: StudioThemePreset,
  customPalette?: ExtractedPalette | null,
  useCustom = false,
): ResolvedPalette {
  if (!useCustom || !customPalette) {
    return {
      primary: theme.primary,
      secondary: theme.secondary,
      paper: theme.paper,
      surface: theme.surface,
      ink: theme.ink,
      muted: theme.muted,
      border: theme.border,
      accentBg: theme.accentBg,
      isDark: theme.isDark,
      headingFont: theme.headingFont,
      bodyFont: theme.bodyFont,
      pattern: theme.pattern,
      cardRadius: theme.cardRadius,
      bgGradient: theme.bgGradient,
    }
  }

  if (theme.isDark) {
    const darkPaper = ensureContrast('#14131c', customPalette.primary, 6.5, 'darker')
    const basePaper = mixHex('#12131a', customPalette.primary, 0.08)
    const primary = ensureContrast(customPalette.primary, basePaper, 3.8, 'lighter')
    const secondary = ensureContrast(customPalette.secondary, basePaper, 3.6, 'lighter')
    const ink = ensureContrast('#f7f6fb', basePaper, 10, 'lighter')
    const muted = ensureContrast(mixHex(ink, basePaper, 0.36), basePaper, 4.6, 'lighter')
    return {
      primary,
      secondary,
      paper: darkPaper ? basePaper : '#14131c',
      surface: mixHex(basePaper, '#ffffff', 0.07),
      ink,
      muted,
      border: hexToRgba(primary, 0.32),
      accentBg: hexToRgba(primary, 0.16),
      isDark: true,
      headingFont: theme.headingFont,
      bodyFont: theme.bodyFont,
      pattern: theme.pattern,
      cardRadius: theme.cardRadius,
      bgGradient: `radial-gradient(circle at 82% 18%, ${hexToRgba(primary, 0.24)} 0%, transparent 48%), radial-gradient(circle at 12% 88%, ${hexToRgba(secondary, 0.2)} 0%, transparent 45%), ${basePaper}`,
    }
  }

  return {
    primary: customPalette.primary,
    secondary: customPalette.secondary,
    paper: customPalette.paper,
    surface: customPalette.surface,
    ink: customPalette.ink,
    muted: customPalette.muted,
    border: customPalette.border,
    accentBg: hexToRgba(customPalette.primary, 0.1),
    isDark: false,
    headingFont: theme.headingFont,
    bodyFont: theme.bodyFont,
    pattern: theme.pattern,
    cardRadius: theme.cardRadius,
    bgGradient: `radial-gradient(circle at 86% 12%, ${hexToRgba(customPalette.primary, 0.14)} 0%, transparent 44%), radial-gradient(circle at 14% 92%, ${hexToRgba(customPalette.secondary, 0.11)} 0%, transparent 44%), ${customPalette.paper}`,
  }
}

export function buildPatternCss(pattern: StudioThemePreset['pattern'], isDark: boolean, borderColor: string): Record<string, string> {
  const dotColor = hexToRgba(borderColor, isDark ? 0.28 : 0.65)
  switch (pattern) {
    case 'paper-dots':
      return {
        backgroundImage: `radial-gradient(${dotColor} 1.2px, transparent 1.2px)`,
        backgroundSize: '24px 24px',
      }
    case 'grid':
      return {
        backgroundImage: `linear-gradient(${hexToRgba(borderColor, isDark ? 0.18 : 0.45)} 1px, transparent 1px), linear-gradient(90deg, ${hexToRgba(borderColor, isDark ? 0.18 : 0.45)} 1px, transparent 1px)`,
        backgroundSize: '36px 36px',
      }
    case 'diagonal':
      return {
        backgroundImage: `repeating-linear-gradient(-45deg, transparent, transparent 14px, ${hexToRgba(borderColor, isDark ? 0.12 : 0.28)} 14px, ${hexToRgba(borderColor, isDark ? 0.12 : 0.28)} 15px)`,
      }
    case 'waves':
      return {
        backgroundImage: `radial-gradient(circle at 50% 0%, transparent 18px, ${hexToRgba(borderColor, isDark ? 0.14 : 0.28)} 19px, transparent 20px)`,
        backgroundSize: '42px 24px',
      }
    case 'glow':
    case 'clean':
    default:
      return {}
  }
}
