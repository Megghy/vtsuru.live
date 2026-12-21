import { resolveFileUrl } from '@/shared/config/api'
import { parseRgb, resolveOpaqueColor, resolveReadableForeground } from '@/shared/config/theme/contrast'
import { formatRgb, wcagContrast } from '@/shared/config/theme/culori'
import { getShadcnCssVars } from '@/shared/config/theme/shadcn'
import { buildSiteTokens } from '@/shared/config/theme/tokens'
import { transformImageUrl } from '@/shared/services/imageTransform'
import { hexToRgba } from '@/shared/utils'
import { toSafeCssUrlValue } from '@/shared/utils/songMedia'

import type {
  PageBackgroundBlurMode,
  PageBackgroundImageFit,
  PageBackgroundScrimMode,
  PageBackgroundType,
} from './block/schema'
import { getGoogleFontFamilyCss } from '../../shared/fonts/googleFonts'
import {
  adaptUserPageBackgroundColor,
  isUserPageColorDark,
  resolveUserPageReadableAccent,
  resolveUserPageTextColor,
  resolveUserPageTextPalette,
  type UserPageSurfaceReferenceOptions,
} from './theme'
import { normalizeUserPageColor, parseUserPageColor } from './themeColor'
import { resolveUserPageAppearance } from './themeConfig'
import type { UserPagesSettings } from './types'

export interface ResolvedPageBackground {
  type: PageBackgroundType
  coverSidebar: boolean
  blurMode: PageBackgroundBlurMode
  fit: PageBackgroundImageFit
  blurPx: number
  scrimMode: PageBackgroundScrimMode
  scrimStrength: number
  color: string
  imagePath: string
}

function asObject(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== 'object') return null
  if (Array.isArray(v)) return null
  return v as Record<string, unknown>
}

export function getUploadedFilePath(v: unknown): string {
  const obj = asObject(v)
  const path = obj?.path
  return typeof path === 'string' ? resolveFileUrl(path) : ''
}

export function resolvePageBackground(raw: unknown): ResolvedPageBackground | null {
  const obj = asObject(raw)
  if (!obj) return null

  const typeRaw = obj.pageBackgroundType
  const type: PageBackgroundType = typeRaw === 'color' || typeRaw === 'image' ? typeRaw : 'none'
  if (type === 'none') return null

  const coverSidebar = obj.pageBackgroundCoverSidebar !== false
  const blurModeRaw = obj.pageBackgroundBlurMode
  const blurMode: PageBackgroundBlurMode =
    blurModeRaw === 'background' || blurModeRaw === 'glass' ? blurModeRaw : 'none'
  const fitRaw = obj.pageBackgroundImageFit
  const fit: PageBackgroundImageFit = fitRaw === 'contain' || fitRaw === 'fill' || fitRaw === 'none' ? fitRaw : 'cover'

  const scrimModeRaw = obj.pageBackgroundScrimMode
  const scrimMode: PageBackgroundScrimMode =
    scrimModeRaw === 'black' || scrimModeRaw === 'white' ? scrimModeRaw : 'auto'

  const hasScrimStrength = Object.prototype.hasOwnProperty.call(obj, 'pageBackgroundScrimStrength')
  const scrimStrengthRaw = Number(obj.pageBackgroundScrimStrength)
  const scrimStrength =
    hasScrimStrength && Number.isFinite(scrimStrengthRaw)
      ? Math.min(100, Math.max(0, Math.round(scrimStrengthRaw)))
      : blurMode === 'none'
        ? 0
        : 100

  const blur = Number(obj.pageBackgroundBlur)
  const blurPx = Number.isFinite(blur) ? Math.min(40, Math.max(0, Math.round(blur))) : 14
  const color =
    obj.pageBackgroundColor === undefined
      ? 'transparent'
      : normalizeUserPageColor(obj.pageBackgroundColor, 'pageBackgroundColor')
  const imagePath = getUploadedFilePath(obj.pageBackgroundImageFile)

  if (type === 'image' && !imagePath) return null

  return {
    type,
    coverSidebar,
    blurMode,
    fit,
    blurPx,
    scrimMode,
    scrimStrength,
    color,
    imagePath,
  }
}

function getUserPageSurfaceCssVars(effectiveIsDark: boolean, theme?: unknown) {
  const appearance = resolveUserPageAppearance(theme)
  const surfaceAlpha =
    appearance.surfaceOpacity === undefined ? (effectiveIsDark ? 0.7 : 0.62) : appearance.surfaceOpacity / 100
  const borderAlpha =
    appearance.borderStrength === 'none'
      ? 0
      : appearance.borderStrength === 'subtle'
        ? effectiveIsDark
          ? 0.1
          : 0.14
        : appearance.borderStrength === 'strong'
          ? effectiveIsDark
            ? 0.32
            : 0.42
          : effectiveIsDark
            ? 0.2
            : 0.26

  return {
    surfaceBg: effectiveIsDark ? `rgba(24, 24, 27, ${surfaceAlpha})` : `rgba(255, 255, 255, ${surfaceAlpha})`,
    borderColor: `rgba(148, 163, 184, ${borderAlpha})`,
  }
}

function readThemeString(theme: unknown, key: 'primaryColor' | 'backgroundColor' | 'fontFamily') {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return ''
  const value = (theme as Record<string, unknown>)[key]
  return typeof value === 'string' ? value.trim() : ''
}

function readThemeColor(theme: unknown, key: 'primaryColor' | 'backgroundColor') {
  const value = readThemeString(theme, key)
  return value ? normalizeUserPageColor(value, key) : ''
}

function applyColorOpacity(value: string, opacity: number) {
  return formatRgb({ ...parseUserPageColor(value), alpha: opacity / 100 })
}

function mixWithTransparent(value: string, amount: number) {
  const color = parseUserPageColor(value)
  return formatRgb({ ...color, alpha: (color.alpha ?? 1) * amount })
}

function mixRgbColor(base: string, target: string, ratio: number, alpha?: number) {
  const from = parseUserPageColor(base)
  const to = parseUserPageColor(target)
  const clamped = Math.min(1, Math.max(0, ratio))
  const keep = 1 - clamped
  return formatRgb({
    mode: 'rgb',
    r: from.r * keep + to.r * clamped,
    g: from.g * keep + to.g * clamped,
    b: from.b * keep + to.b * clamped,
    alpha: alpha ?? from.alpha ?? 1,
  })
}

export interface UserPageThemeCssVarsOptions {
  /** 是否存在显式页面背景（图片或纯色壁纸）；无壁纸时以真实画布计算对比度并实色呈现背景 */
  hasPageBackground?: boolean
}

export function resolveGlobalUserPageBackground(settings: UserPagesSettings | null | undefined) {
  const globalRaw = settings?.background
  if (globalRaw && typeof globalRaw.pageBackgroundType === 'string') {
    return resolvePageBackground(globalRaw)
  }
  const home = settings?.home
  return (
    resolvePageBackground(home?.background) ??
    (home?.mode === 'block' ? resolvePageBackground(home.block?.theme) : null)
  )
}

export function getUserPageThemeCssVars(
  theme: unknown,
  effectiveIsDark: boolean,
  canvasColor?: string,
  options?: UserPageThemeCssVarsOptions,
) {
  const primaryColor = readThemeColor(theme, 'primaryColor')
  const rawBackgroundColor = readThemeColor(theme, 'backgroundColor')
  const backgroundColor = adaptUserPageBackgroundColor(rawBackgroundColor, effectiveIsDark)
  const fontFamily = readThemeString(theme, 'fontFamily')
  const appearance = resolveUserPageAppearance(theme)
  const surfaceVars = getUserPageSurfaceCssVars(effectiveIsDark, theme)
  const siteTokens = buildSiteTokens(effectiveIsDark)
  const hasPageBackground = options?.hasPageBackground ?? Boolean(canvasColor)
  const rawPrimary = primaryColor || siteTokens.primary

  const customSurface =
    backgroundColor && appearance.surfaceOpacity !== undefined
      ? applyColorOpacity(backgroundColor, appearance.surfaceOpacity)
      : ''

  // 无壁纸时实色铺开自定义底色并微提卡片层级，避免半透明直接透出宿主底色把主题色洗脏；
  // 有壁纸时保留半透明磨砂底，让控件和卡片自然承载于壁纸之上。
  const pageBg = customSurface
    ? customSurface
    : backgroundColor
      ? hasPageBackground
        ? mixWithTransparent(backgroundColor, 0.52)
        : backgroundColor
      : hasPageBackground || appearance.surfaceOpacity !== undefined
        ? surfaceVars.surfaceBg
        : siteTokens.canvas

  const controlBg = customSurface
    ? customSurface
    : backgroundColor
      ? hasPageBackground
        ? mixWithTransparent(backgroundColor, 0.52)
        : mixRgbColor(backgroundColor, '#ffffff', effectiveIsDark ? 0.04 : 0.35, 1)
      : hasPageBackground || appearance.surfaceOpacity !== undefined
        ? surfaceVars.surfaceBg
        : siteTokens.surface

  const defaultCardSurface =
    hasPageBackground || appearance.surfaceOpacity !== undefined
      ? applyColorOpacity(siteTokens.surfaceHover, appearance.surfaceOpacity ?? (effectiveIsDark ? 70 : 62))
      : siteTokens.surface

  const surfaceColor = customSurface
    ? customSurface
    : backgroundColor
      ? hasPageBackground
        ? mixWithTransparent(backgroundColor, 0.32)
        : mixRgbColor(backgroundColor, '#ffffff', effectiveIsDark ? 0.06 : 0.55, 1)
      : defaultCardSurface

  const popoverColor = backgroundColor
    ? applyColorOpacity(backgroundColor, Math.max(92, appearance.surfaceOpacity ?? 92))
    : applyColorOpacity(siteTokens.elevated, effectiveIsDark ? 94 : 97)

  const hostCanvasRgb = parseRgb(siteTokens.canvas)!
  const effectivePageCanvas = hasPageBackground
    ? canvasColor
    : formatRgb(resolveOpaqueColor(pageBg, hostCanvasRgb) ?? hostCanvasRgb)

  const cardSurfaceOptions: UserPageSurfaceReferenceOptions = {
    backdropColor: effectivePageCanvas,
    hasPageBackground,
    surfaceOpacity: appearance.surfaceOpacity,
  }
  const fallbackBackdropRgb = parseRgb(
    hasPageBackground ? (effectiveIsDark ? '#52525b' : '#a1a1aa') : siteTokens.canvas,
  )!
  const effectiveBackdropRgb = (effectivePageCanvas ? parseRgb(effectivePageCanvas) : undefined) ?? fallbackBackdropRgb
  const effectiveCardSurface = formatRgb(resolveOpaqueColor(surfaceColor, effectiveBackdropRgb) ?? hostCanvasRgb)
  const effectivePopoverSurface = formatRgb(resolveOpaqueColor(popoverColor, effectiveBackdropRgb) ?? hostCanvasRgb)

  const themeObj = asObject(theme) ?? undefined
  const textPalette = resolveUserPageTextPalette(themeObj, effectiveIsDark, effectiveCardSurface, cardSurfaceOptions)
  const popoverIsDark = isUserPageColorDark(effectivePopoverSurface)
  const popoverText = resolveUserPageTextColor(themeObj, popoverIsDark, effectivePopoverSurface, {
    backdropColor: effectivePageCanvas,
    hasPageBackground,
  }).color
  const canvasIsDark = effectivePageCanvas ? isUserPageColorDark(effectivePageCanvas) : effectiveIsDark
  const canvasPalette = effectivePageCanvas
    ? resolveUserPageTextPalette(themeObj, canvasIsDark, effectivePageCanvas, {
        backdropColor: effectivePageCanvas,
        hasPageBackground,
      })
    : textPalette

  const surfaceText = textPalette.color
  // 主色按当前实际表面修正为可读色后再派生文本/描边/激活态 token；
  // 实心主色填充（--vtsuru-primary-fill）只要原主色与表面存在清晰区分（>= 1.5:1），保留原色并自动配高对比前景字。
  const pagePrimary = resolveUserPageReadableAccent(
    rawPrimary,
    backgroundColor,
    effectiveIsDark,
    effectiveCardSurface,
    cardSurfaceOptions,
  )
  const pagePrimaryForeground = resolveReadableForeground(pagePrimary, effectiveCardSurface, effectiveIsDark)
  const canvasPrimary = effectivePageCanvas
    ? resolveUserPageReadableAccent(rawPrimary, undefined, canvasIsDark, effectivePageCanvas, {
        backdropColor: effectivePageCanvas,
        hasPageBackground,
      })
    : pagePrimary
  const canvasPrimaryForeground = resolveReadableForeground(
    canvasPrimary,
    effectivePageCanvas ?? effectiveCardSurface,
    canvasIsDark,
  )

  const rawPrimaryRgb = parseRgb(rawPrimary)
  const effectiveCardRgb = parseRgb(effectiveCardSurface)
  const primaryFill =
    rawPrimaryRgb && effectiveCardRgb && wcagContrast(rawPrimaryRgb, effectiveCardRgb) >= 1.5
      ? formatRgb(rawPrimaryRgb)
      : pagePrimary
  const primaryFillForeground = resolveReadableForeground(primaryFill, effectiveCardSurface, effectiveIsDark)

  // 次级表面（secondary / accent / muted）基于与实际卡片同极性的底色向前景色偏移，
  // 避免默认亮色、自定义 backgroundColor 或低透明卡片遇反极性壁纸时出现前景与底色融为一体。
  const defaultSurfaceBase = backgroundColor || (effectiveIsDark ? siteTokens.surface : siteTokens.elevated)
  const cardIsDark = isUserPageColorDark(effectiveCardSurface)
  const surfaceBase =
    isUserPageColorDark(defaultSurfaceBase) === cardIsDark ? defaultSurfaceBase : effectiveCardSurface
  const secondarySurface = mixRgbColor(surfaceBase, surfaceText, cardIsDark ? 0.14 : 0.12, 0.94)
  const effectiveSecondarySurface = formatRgb(
    resolveOpaqueColor(secondarySurface, effectiveBackdropRgb) ?? hostCanvasRgb,
  )
  const secondaryText = resolveUserPageTextColor(themeObj, cardIsDark, effectiveSecondarySurface, {
    backdropColor: effectivePageCanvas,
    hasPageBackground,
  }).color
  const mutedSurface = mixRgbColor(surfaceBase, surfaceText, cardIsDark ? 0.09 : 0.06, 0.9)
  const borderColor = surfaceVars.borderColor
  const { radii } = appearance

  return {
    ...getShadcnCssVars(siteTokens),
    '--background': pageBg,
    '--foreground': surfaceText,
    '--card': surfaceColor,
    '--card-foreground': surfaceText,
    '--control': controlBg,
    '--inset': controlBg,
    '--popover': popoverColor,
    '--popover-foreground': popoverText,
    '--primary': pagePrimary,
    '--primary-foreground': pagePrimaryForeground,
    '--brand': pagePrimary,
    '--brand-foreground': pagePrimaryForeground,
    '--brand-soft': `color-mix(in srgb, ${pagePrimary} 12%, transparent)`,
    '--brand-tint': `color-mix(in srgb, ${pagePrimary} 18%, transparent)`,
    '--secondary': secondarySurface,
    '--secondary-foreground': secondaryText,
    '--muted': mutedSurface,
    '--muted-foreground': textPalette.muted,
    '--accent': secondarySurface,
    '--accent-foreground': secondaryText,
    '--border': borderColor,
    '--input': borderColor,
    '--ring': pagePrimary,
    '--radius': `${radii.surface}px`,
    '--radius-inner': `${radii.inner}px`,
    '--radius-control': `${radii.control}px`,
    '--radius-small': `${radii.small}px`,
    '--ui-border-width': appearance.borderWidth,
    '--ui-border-style': appearance.borderStyle,
    '--ui-shadow': appearance.shadow,
    '--ui-height-sm': appearance.controlHeights.small,
    '--ui-height': appearance.controlHeights.medium,
    '--ui-height-lg': appearance.controlHeights.large,
    '--border-width': appearance.borderWidth,
    '--border-style': appearance.borderStyle,
    '--vtsuru-page-font-family': getGoogleFontFamilyCss(fontFamily),
    '--vtsuru-page-spacing': `${appearance.spacing}px`,
    ...(appearance.hasExplicitPageMaxWidth ? { '--vtsuru-page-max-width': appearance.pageMaxWidth } : {}),
    '--vtsuru-page-text': canvasPalette.color,
    '--vtsuru-page-text-muted': canvasPalette.muted,
    '--vtsuru-page-text-subtle': canvasPalette.subtle,
    '--vtsuru-page-primary': canvasPrimary,
    '--vtsuru-page-primary-foreground': canvasPrimaryForeground,
    '--vtsuru-card-primary': pagePrimary,
    '--vtsuru-card-primary-foreground': pagePrimaryForeground,
    '--vtsuru-primary-fill': primaryFill,
    '--vtsuru-primary-fill-foreground': primaryFillForeground,
  } as Record<string, string>
}

export function resolvePageBackgroundImageUrl(bg: ResolvedPageBackground | null | undefined): string {
  if (!bg || bg.type !== 'image') return ''
  const rawImg = bg.imagePath.trim()
  if (!rawImg) return ''
  // 原始大小模式下保留原图分辨率（仅转码压缩），避免 2K/4K 背景被 1920w 裁小后在大屏露边
  return transformImageUrl(rawImg, bg.fit === 'none' ? '90q.webp' : '1920w_90q')
}

export function getPageBackgroundCssVars(bg: ResolvedPageBackground, effectiveIsDark: boolean) {
  const img = resolvePageBackgroundImageUrl(bg)
  const safeUrl = toSafeCssUrlValue(img)

  const blurPx = bg.blurMode === 'none' ? 0 : bg.blurPx

  const scrimBaseAlpha =
    bg.blurMode === 'glass'
      ? effectiveIsDark
        ? 0.24
        : 0.14
      : bg.blurMode === 'background'
        ? effectiveIsDark
          ? 0.42
          : 0.2
        : effectiveIsDark
          ? 0.32
          : 0.12
  const scrimRgb =
    bg.scrimMode === 'white' || (bg.scrimMode === 'auto' && !effectiveIsDark) ? '255, 255, 255' : '0, 0, 0'
  const darkImageScrimFloor = effectiveIsDark && bg.type === 'image' && scrimRgb === '0, 0, 0' ? 0.12 : 0
  const scrimAlpha = Math.min(0.9, Math.max(darkImageScrimFloor, scrimBaseAlpha * (bg.scrimStrength / 100)))
  const scrim = scrimAlpha > 0 ? `rgba(${scrimRgb}, ${scrimAlpha})` : 'transparent'

  const glassColor =
    bg.type === 'color' && bg.color ? hexToRgba(bg.color, 0.55) : bg.type === 'image' ? 'transparent' : null

  // 玻璃底色默认值：降低不透明度，避免浅色模式下出现大块白色遮罩
  const defaultGlassSurfaceBg = effectiveIsDark ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.18)'

  return {
    '--user-page-bg-color': bg.type === 'color' ? bg.color : 'transparent',
    '--user-page-bg-image': safeUrl ? `url("${safeUrl}")` : 'none',
    '--user-page-bg-size': bg.fit === 'fill' ? '100% 100%' : bg.fit === 'none' ? 'auto' : bg.fit,
    '--user-page-bg-blur': `${blurPx}px`,
    '--user-page-bg-scrim': scrim,
    '--glass-surface-bg': glassColor || defaultGlassSurfaceBg,
  } as Record<string, string>
}
