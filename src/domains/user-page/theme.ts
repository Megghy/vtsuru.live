import type { Rgb } from '@/shared/config/theme/culori'
import { converter, formatRgb, interpolate, wcagContrast, wcagLuminance } from '@/shared/config/theme/culori'

import {
  compositeOpaque,
  ensureTextContrast,
  oklchToGamutRgb,
  parseRgb,
  quantizeRgb,
  resolveOpaqueColor,
} from '@/shared/config/theme/contrast'
import { buildSiteTokens } from '@/shared/config/theme/tokens'

import type { PageThemeMode } from './block/schema'
import type { UserPageThemeConfig } from './themeConfig'

const MIN_TEXT_CONTRAST = 4.5
const toOklch = converter('oklch')

export type UserPageTextTheme = Pick<
  UserPageThemeConfig,
  | 'fontFamily'
  | 'textColor'
  | 'textColorLight'
  | 'textColorDark'
  | 'autoTextContrast'
  | 'backgroundColor'
  | 'pageThemeMode'
>

export interface ResolvedUserPageTextColor {
  color: string
  contrast: number
  adjusted: boolean
  source: 'base' | 'light' | 'dark' | 'default'
}

export interface ResolvedUserPageTextPalette extends ResolvedUserPageTextColor {
  muted: string
  subtle: string
}

export interface UserPageSurfaceReferenceOptions {
  /** 已知的实际画布底色（纯色背景、采样后的壁纸均色或无壁纸时的真实宿主底色） */
  backdropColor?: string
  /** 是否存在显式页面背景（图片或纯色壁纸） */
  hasPageBackground?: boolean
  surfaceOpacity?: number
}

export function resolvePageThemeIsDark(mode: PageThemeMode | undefined, fallbackIsDark: boolean) {
  if (mode === 'dark') return true
  if (mode === 'light') return false
  return fallbackIsDark
}

/** 相对亮度低于 0.45 视为深色画布，用来给直接铺在背景上的文字选色 */
export function isUserPageColorDark(value: string) {
  const color = parseRgb(value)
  if (!color) return false
  return wcagLuminance({ ...color, alpha: 1 }) < 0.45
}

/**
 * 仅有单色槽的 backgroundColor 若与当前明暗模式极性冲突（如暗色模式下遇到 #ffffff），
 * 保留色相与克制色度并适配到当前模式明暗域，防止产生脏灰混叠或迫使暗色模式退回白底。
 */
export function adaptUserPageBackgroundColor(backgroundColor: string | undefined, isDark: boolean) {
  const trimmed = backgroundColor?.trim()
  if (!trimmed) return ''
  const rgb = parseRgb(trimmed)
  if (!rgb) return trimmed
  if (isUserPageColorDark(trimmed) === isDark) return trimmed

  const ok = toOklch(rgb)
  const chroma = ok.c ?? 0
  const alpha = rgb.alpha
  const fallbackCanvas = buildSiteTokens(isDark).canvas
  const adapted =
    chroma < 0.005
      ? parseRgb(fallbackCanvas)!
      : oklchToGamutRgb(isDark ? 0.21 : 0.97, Math.min(chroma, isDark ? 0.045 : 0.028), ok.h)

  return formatRgb(alpha === undefined || alpha >= 1 ? adapted : { ...adapted, alpha })
}

function resolveBackdrop(isDark: boolean, options?: UserPageSurfaceReferenceOptions): Rgb {
  if (options?.backdropColor) {
    const parsed = parseRgb(options.backdropColor)
    if (parsed) return { ...parsed, alpha: 1 }
  }
  if (options?.hasPageBackground) {
    // 壁纸图片采样完成前按模式遮罩区间估底，避免半透明暗卡被纯白最坏底拖成亮灰而输出黑字
    return parseRgb(isDark ? '#52525b' : '#a1a1aa')!
  }
  return parseRgb(buildSiteTokens(isDark).canvas)!
}

function resolveSurface(isDark: boolean, surfaceColor?: string, options?: UserPageSurfaceReferenceOptions) {
  const backdrop = resolveBackdrop(isDark, options)
  const defaultSurface = options?.hasPageBackground
    ? isDark
      ? 'rgba(56, 56, 63, 0.70)'
      : 'rgba(228, 228, 231, 0.62)'
    : buildSiteTokens(isDark).surface
  return resolveOpaqueColor(surfaceColor ?? defaultSurface, backdrop) ?? backdrop
}

export function resolveUserPageSurfaceReference(
  backgroundColor: string | undefined,
  isDark: boolean,
  options?: UserPageSurfaceReferenceOptions,
) {
  const backdrop = resolveBackdrop(isDark, options)
  const adapted = adaptUserPageBackgroundColor(backgroundColor, isDark)
  if (adapted) {
    const tint = parseRgb(adapted)
    if (tint) {
      if (!options?.hasPageBackground && options?.surfaceOpacity === undefined) {
        return formatRgb(compositeOpaque({ ...tint, alpha: tint.alpha ?? 1 }, backdrop))
      }
      const alphaScale = options?.surfaceOpacity !== undefined ? options.surfaceOpacity / 100 : 0.32
      return formatRgb(compositeOpaque({ ...tint, alpha: (tint.alpha ?? 1) * alphaScale }, backdrop))
    }
  }
  const defaultAlpha = options?.surfaceOpacity !== undefined ? options.surfaceOpacity / 100 : undefined
  if (defaultAlpha !== undefined) {
    const base = parseRgb(isDark ? '#38383f' : '#e4e4e7')!
    return formatRgb(compositeOpaque({ ...base, alpha: defaultAlpha }, backdrop))
  }
  return formatRgb(resolveSurface(isDark, undefined, options))
}

function selectTextColor(theme: UserPageTextTheme | undefined, isDark: boolean) {
  const modeColor = isDark ? theme?.textColorDark : theme?.textColorLight
  const source = isDark ? ('dark' as const) : ('light' as const)
  if (modeColor?.trim()) return { value: modeColor, source }
  if (theme?.textColor?.trim()) return { value: theme.textColor, source: 'base' as const }
  return { value: isDark ? '#fafafa' : '#09090b', source: 'default' as const }
}

export function resolveUserPageTextColor(
  theme: UserPageTextTheme | undefined,
  isDark: boolean,
  surfaceColor?: string,
  options?: UserPageSurfaceReferenceOptions,
): ResolvedUserPageTextColor {
  const surface = resolveSurface(
    isDark,
    surfaceColor ?? resolveUserPageSurfaceReference(theme?.backgroundColor, isDark, options),
    options,
  )
  const selected = selectTextColor(theme, isDark)
  return {
    ...ensureTextContrast(selected.value, surface, isDark, theme?.autoTextContrast !== false, {
      reflectOpposite: true,
    }),
    source: selected.source,
  }
}

export function resolveUserPageReadableAccent(
  primaryColor: string | undefined,
  backgroundColor: string | undefined,
  isDark: boolean,
  surfaceColor?: string,
  options?: UserPageSurfaceReferenceOptions,
) {
  if (!primaryColor?.trim()) return ''
  const surface = resolveSurface(
    isDark,
    surfaceColor ?? resolveUserPageSurfaceReference(backgroundColor, isDark, options),
    options,
  )
  const accent = parseRgb(primaryColor)
  const activeSurface = accent ? compositeOpaque({ ...accent, alpha: (accent.alpha ?? 1) * 0.1 }, surface) : surface
  return ensureTextContrast(primaryColor, activeSurface, isDark).color
}

function deriveMutedColor(textColor: string, surface: Rgb, desiredStrength: number) {
  const text = parseRgb(textColor)
  const mix = interpolate([surface, text], 'rgb')
  const desired = quantizeRgb(mix(desiredStrength))
  if (wcagContrast(desired, surface) >= MIN_TEXT_CONTRAST) return formatRgb(desired)
  let low = desiredStrength
  let high = 1
  for (let index = 0; index < 12; index++) {
    const middle = (low + high) / 2
    if (wcagContrast(quantizeRgb(mix(middle)), surface) >= MIN_TEXT_CONTRAST) high = middle
    else low = middle
  }
  return formatRgb(quantizeRgb(mix(high)))
}

export function resolveUserPageTextPalette(
  theme: UserPageTextTheme | undefined,
  isDark: boolean,
  surfaceColor?: string,
  options?: UserPageSurfaceReferenceOptions,
): ResolvedUserPageTextPalette {
  const text = resolveUserPageTextColor(theme, isDark, surfaceColor, options)
  const surface = resolveSurface(
    isDark,
    surfaceColor ?? resolveUserPageSurfaceReference(theme?.backgroundColor, isDark, options),
    options,
  )
  return {
    ...text,
    muted: deriveMutedColor(text.color, surface, 0.76),
    subtle: deriveMutedColor(text.color, surface, 0.62),
  }
}
