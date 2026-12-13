import type { Rgb } from '@/shared/config/theme/culori'
import { converter, formatRgb, interpolate, parse, wcagContrast } from '@/shared/config/theme/culori'

const MIN_TEXT_CONTRAST = 4.6
const toRgb = converter('rgb')
const toOklch = converter('oklch')
const PURE_BLACK: Rgb = { mode: 'rgb', r: 0, g: 0, b: 0, alpha: 1 }
const PURE_WHITE: Rgb = { mode: 'rgb', r: 1, g: 1, b: 1, alpha: 1 }

function clampRgb(color: Rgb): Rgb {
  return {
    mode: 'rgb',
    r: Math.min(1, Math.max(0, color.r)),
    g: Math.min(1, Math.max(0, color.g)),
    b: Math.min(1, Math.max(0, color.b)),
    alpha: 1,
  }
}

function isInSrgbGamut(color: Rgb) {
  return (
    color.r >= -0.001 &&
    color.r <= 1.001 &&
    color.g >= -0.001 &&
    color.g <= 1.001 &&
    color.b >= -0.001 &&
    color.b <= 1.001
  )
}

export function quantizeRgb(color: Rgb): Rgb {
  const clamped = clampRgb(color)
  return {
    mode: 'rgb',
    r: Math.round(clamped.r * 255) / 255,
    g: Math.round(clamped.g * 255) / 255,
    b: Math.round(clamped.b * 255) / 255,
    alpha: 1,
  }
}

export function oklchToGamutRgb(l: number, c: number, h: number | undefined): Rgb {
  const safeC = Math.max(0, c)
  const direct = toRgb(safeC <= 0.001 ? { mode: 'oklch', l, c: 0 } : { mode: 'oklch', l, c: safeC, h: h ?? 0 })
  if (isInSrgbGamut(direct) || safeC <= 0.001) return clampRgb(direct)
  let low = 0
  let high = safeC
  for (let index = 0; index < 10; index++) {
    const middle = (low + high) / 2
    if (isInSrgbGamut(toRgb({ mode: 'oklch', l, c: middle, h: h ?? 0 }))) low = middle
    else high = middle
  }
  return clampRgb(toRgb({ mode: 'oklch', l, c: low, h: h ?? 0 }))
}

export function parseRgb(value: string) {
  const color = parse(value)
  return color ? toRgb(color) : undefined
}

export function compositeOpaque(foreground: Rgb, background: Rgb): Rgb {
  const alpha = foreground.alpha ?? 1
  return {
    mode: 'rgb',
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    alpha: 1,
  }
}

export function resolveOpaqueColor(value: string, background: Rgb) {
  const color = parseRgb(value)
  return color ? compositeOpaque(color, background) : undefined
}

export interface EnsureTextContrastOptions {
  /** 当请求文本色与表面同属亮或暗极性时优先翻转亮度，避免中性黑/白字停在低饱和灰阶 */
  reflectOpposite?: boolean
}

export function ensureTextContrast(
  value: string,
  surface: Rgb,
  isDark: boolean,
  enabled = true,
  options?: EnsureTextContrastOptions,
) {
  const fallback = parseRgb(isDark ? '#fafafa' : '#09090b') ?? (isDark ? PURE_WHITE : PURE_BLACK)
  const requested = quantizeRgb(resolveOpaqueColor(value, surface) ?? fallback)
  const requestedContrast = wcagContrast(requested, surface)

  if (!enabled || requestedContrast >= MIN_TEXT_CONTRAST) {
    return { color: formatRgb(requested), contrast: requestedContrast, adjusted: false }
  }

  const goDark = wcagContrast(PURE_BLACK, surface) >= wcagContrast(PURE_WHITE, surface)
  const ok = toOklch(requested)
  const chroma = ok.c ?? 0

  if (options?.reflectOpposite && ((goDark && ok.l >= 0.5) || (!goDark && ok.l <= 0.5))) {
    const reflectedL = Math.min(0.95, Math.max(0.18, 1 - ok.l))
    const reflected = quantizeRgb(oklchToGamutRgb(reflectedL, chroma, ok.h))
    const reflectedContrast = wcagContrast(reflected, surface)
    if (reflectedContrast >= MIN_TEXT_CONTRAST) {
      return { color: formatRgb(reflected), contrast: reflectedContrast, adjusted: true }
    }
  }

  const targetL = goDark ? 0 : 1
  let low = 0
  let high = 1
  for (let index = 0; index < 14; index++) {
    const middle = (low + high) / 2
    const l = ok.l + (targetL - ok.l) * middle
    const candidate = quantizeRgb(oklchToGamutRgb(l, chroma, ok.h))
    if (wcagContrast(candidate, surface) >= MIN_TEXT_CONTRAST) high = middle
    else low = middle
  }
  const color = quantizeRgb(oklchToGamutRgb(ok.l + (targetL - ok.l) * high, chroma, ok.h))
  return { color: formatRgb(color), contrast: wcagContrast(color, surface), adjusted: true }
}

export function resolveReadableTextColor(value: string, surfaceValue: string, isDark: boolean) {
  const backdrop = parseRgb(isDark ? '#09090b' : '#ffffff')
  const surface = resolveOpaqueColor(surfaceValue, backdrop) ?? backdrop
  return ensureTextContrast(value, surface, isDark).color
}

export function shiftColorForInteraction(value: string, amount: number) {
  const color = parseRgb(value)
  if (!color) return value
  const black = parseRgb('#000000')
  const white = parseRgb('#ffffff')
  const targetColor = wcagContrast(color, black) >= wcagContrast(color, white) ? black : white
  return formatRgb(interpolate([color, targetColor], 'rgb')(amount))
}

export function resolveReadableForeground(backgroundValue: string, surfaceValue: string, isDark: boolean) {
  const backdrop = parseRgb(isDark ? '#09090b' : '#ffffff')
  const surface = resolveOpaqueColor(surfaceValue, backdrop) ?? backdrop
  const background = resolveOpaqueColor(backgroundValue, surface) ?? surface
  const black = parseRgb('#09090b')
  const white = parseRgb('#fafafa')
  const foreground = wcagContrast(black, background) >= wcagContrast(white, background) ? black : white
  return ensureTextContrast(formatRgb(foreground), background, isDark).color
}
