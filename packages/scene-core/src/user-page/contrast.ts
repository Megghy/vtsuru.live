import type { Rgb } from 'culori'
import { converter, formatRgb, interpolate, parse, wcagContrast, wcagLuminance } from 'culori'

const MIN_TEXT_CONTRAST = 4.6
const toRgb = converter('rgb')

export function parseRgb(value: string): Rgb | undefined {
  const color = parse(value)
  return color ? toRgb(color) : undefined
}

export function normalizeUserPageColor(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback
  const parsed = parseRgb(trimmed)
  return parsed ? formatRgb(parsed) : fallback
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

export function resolveOpaqueColor(value: string, background: Rgb): Rgb | undefined {
  const color = parseRgb(value)
  return color ? compositeOpaque(color, background) : undefined
}

export function isUserPageColorDark(value: string): boolean {
  const color = parseRgb(value)
  if (!color) return false
  return wcagLuminance({ ...color, alpha: 1 }) < 0.45
}

export function ensureTextContrast(value: string, surface: Rgb, isDark: boolean, enabled = true) {
  const fallback = parseRgb(isDark ? '#fafafa' : '#09090b')!
  const requested = resolveOpaqueColor(value, surface) ?? fallback
  const requestedContrast = wcagContrast(requested, surface)

  if (!enabled || requestedContrast >= MIN_TEXT_CONTRAST) {
    return { color: formatRgb(requested), contrast: requestedContrast, adjusted: false }
  }

  const black = parseRgb('#000000')!
  const white = parseRgb('#ffffff')!
  const target = wcagContrast(black, surface) >= wcagContrast(white, surface) ? black : white
  const mix = interpolate([requested, target], 'rgb')
  let low = 0
  let high = 1
  for (let index = 0; index < 12; index += 1) {
    const middle = (low + high) / 2
    if (wcagContrast(mix(middle), surface) >= MIN_TEXT_CONTRAST) high = middle
    else low = middle
  }
  const color = mix(high)
  return { color: formatRgb(color), contrast: wcagContrast(color, surface), adjusted: true }
}

export function resolveReadableForeground(
  backgroundValue: string,
  surfaceValue: string,
  isDark: boolean,
): string {
  const backdrop = parseRgb(isDark ? '#09090b' : '#ffffff')!
  const surface = resolveOpaqueColor(surfaceValue, backdrop) ?? backdrop
  const background = resolveOpaqueColor(backgroundValue, surface) ?? surface
  const black = parseRgb('#09090b')!
  const white = parseRgb('#fafafa')!
  const foreground =
    wcagContrast(black, background) >= wcagContrast(white, background) ? black : white
  return ensureTextContrast(formatRgb(foreground), background, isDark).color
}

export function deriveMutedColor(textColor: string, surface: Rgb, desiredStrength: number): string {
  const text = parseRgb(textColor)
  if (!text) return textColor
  const mix = interpolate([surface, text], 'rgb')
  if (wcagContrast(mix(desiredStrength), surface) >= 4.5) return formatRgb(mix(desiredStrength))
  let low = desiredStrength
  let high = 1
  for (let index = 0; index < 12; index += 1) {
    const middle = (low + high) / 2
    if (wcagContrast(mix(middle), surface) >= 4.5) high = middle
    else low = middle
  }
  return formatRgb(mix(high))
}
