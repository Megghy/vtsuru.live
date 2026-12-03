import { getGoogleFontFamilyCss, hexToRgba, transformImageUrl } from '@vtsuru/shared'
import { formatRgb } from 'culori'

import {
  compositeOpaque,
  deriveMutedColor,
  ensureTextContrast,
  isUserPageColorDark,
  normalizeUserPageColor,
  parseRgb,
  resolveOpaqueColor,
  resolveReadableForeground,
} from './contrast'

export const PAGE_BORDER_STRENGTHS = ['none', 'subtle', 'normal', 'strong'] as const
export const PAGE_BORDER_STYLES = ['solid', 'dashed'] as const
export const PAGE_SHADOW_LEVELS = ['none', 'subtle', 'normal', 'floating'] as const
export const PAGE_SPACING_LEVELS = ['compact', 'normal', 'relaxed'] as const
export const PAGE_CONTROL_SIZES = ['compact', 'normal', 'comfortable'] as const

export type PageBorderStrength = (typeof PAGE_BORDER_STRENGTHS)[number]
export type PageBorderStyle = (typeof PAGE_BORDER_STYLES)[number]
export type PageShadowLevel = (typeof PAGE_SHADOW_LEVELS)[number]
export type PageSpacingLevel = (typeof PAGE_SPACING_LEVELS)[number]
export type PageControlSize = (typeof PAGE_CONTROL_SIZES)[number]
export type PageThemeMode = 'auto' | 'light' | 'dark'
export type PageBackgroundType = 'none' | 'color' | 'image'
export type PageBackgroundImageFit = 'cover' | 'contain' | 'fill' | 'none'
export type PageBackgroundBlurMode = 'none' | 'background' | 'glass'
export type PageBackgroundScrimMode = 'auto' | 'black' | 'white'

export interface UserPageAppearanceTheme {
  radius?: number
  borderStrength?: PageBorderStrength
  borderStyle?: PageBorderStyle
  shadowLevel?: PageShadowLevel
  surfaceOpacity?: number
  spacing?: PageSpacingLevel
  controlSize?: PageControlSize
  pageMaxWidth?: string
}

export interface UserPageThemeConfig extends UserPageAppearanceTheme {
  fontFamily?: string
  primaryColor?: string
  textColor?: string
  textColorLight?: string
  textColorDark?: string
  autoTextContrast?: boolean
  backgroundColor?: string
  pageThemeMode?: PageThemeMode
}

export interface UserPageBackgroundConfig {
  pageBackgroundType?: PageBackgroundType
  pageBackgroundColor?: string
  pageBackgroundImageFile?: { path?: string } | null
  pageBackgroundImageUrl?: string
  pageBackgroundImageFit?: PageBackgroundImageFit
  pageBackgroundCoverSidebar?: boolean
  pageBackgroundBlurMode?: PageBackgroundBlurMode
  pageBackgroundBlur?: number
  pageBackgroundScrimMode?: PageBackgroundScrimMode
  pageBackgroundScrimStrength?: number
}

export const SITE_TEMPLATE_IDS = [
  'default',
  'broadcast-hud',
  'editorial-zine',
  'liquid-prism',
  'acid-desktop',
  'raw-brutalist',
  'kinetic-stage',
] as const

export type SiteTemplateId = (typeof SITE_TEMPLATE_IDS)[number]
export type SiteShellMode = 'classic-sidebar' | 'top-bar' | 'floating-dock' | 'os-desktop'

export interface SiteTemplateDefinition {
  id: SiteTemplateId
  name: string
  englishName: string
  tagline: string
  shellMode: SiteShellMode
  shellLabel: string
  themeDefaults: Partial<UserPageThemeConfig>
  accentFonts?: readonly string[]
  previewSwatches: readonly [string, string, string]
}

export const SITE_TEMPLATES: readonly SiteTemplateDefinition[] = [
  {
    id: 'default',
    name: '直播档案',
    englishName: 'CHANNEL ARCHIVE',
    tagline: '经典侧栏导航与档案布局，适配全部内容模块。',
    shellMode: 'classic-sidebar',
    shellLabel: '经典侧栏',
    themeDefaults: {},
    previewSwatches: ['#f4f4f5', '#ffffff', '#0ea5e9'],
  },
  {
    id: 'broadcast-hud',
    name: '信号控制台',
    englishName: 'BROADCAST HUD',
    tagline: '顶部机能状态栏、坐标网格与非对称监视台布局。',
    shellMode: 'top-bar',
    shellLabel: '顶栏机能导航',
    themeDefaults: {
      pageThemeMode: 'dark',
      primaryColor: '#22d3ee',
      radius: 4,
      borderStrength: 'normal',
      shadowLevel: 'none',
      surfaceOpacity: 88,
    },
    accentFonts: ['JetBrains Mono', 'Space Grotesk'],
    previewSwatches: ['#090d14', '#111827', '#22d3ee'],
  },
  {
    id: 'editorial-zine',
    name: '特设画报',
    englishName: 'EDITORIAL ZINE',
    tagline: '杂志刊头导航、纸感画布与刊物式双栏排版。',
    shellMode: 'top-bar',
    shellLabel: '杂志刊头顶栏',
    themeDefaults: {
      pageThemeMode: 'light',
      primaryColor: '#be123c',
      radius: 2,
      borderStrength: 'normal',
      shadowLevel: 'none',
      surfaceOpacity: 92,
    },
    accentFonts: ['Noto Serif SC', 'Syne'],
    previewSwatches: ['#f6f3ec', '#fffdf9', '#e11d48'],
  },
  {
    id: 'liquid-prism',
    name: '液态棱镜',
    englishName: 'LIQUID PRISM',
    tagline: '悬浮玻璃导航 Dock、折射高光边与典藏卡片展示。',
    shellMode: 'floating-dock',
    shellLabel: '悬浮玻璃导航',
    themeDefaults: {
      pageThemeMode: 'dark',
      primaryColor: '#c084fc',
      radius: 20,
      borderStrength: 'subtle',
      shadowLevel: 'floating',
      surfaceOpacity: 88,
    },
    accentFonts: ['Plus Jakarta Sans', 'Space Grotesk'],
    previewSwatches: ['#0b1020', '#1e1b3a', '#a855f7'],
  },
  {
    id: 'acid-desktop',
    name: '酸性桌面 2000',
    englishName: 'ACID OS 2000',
    tagline: 'Y2K 复古系统顶栏与底栏任务条、点阵画布与多窗口布局。',
    shellMode: 'os-desktop',
    shellLabel: 'OS 桌面栏',
    themeDefaults: {
      pageThemeMode: 'dark',
      primaryColor: '#a3e635',
      radius: 2,
      borderStrength: 'strong',
      shadowLevel: 'none',
      surfaceOpacity: 90,
    },
    accentFonts: ['JetBrains Mono', 'Silkscreen'],
    previewSwatches: ['#0a0d0a', '#161b16', '#a3e635'],
  },
  {
    id: 'raw-brutalist',
    name: '粗野海报',
    englishName: 'RAW BRUTALIST',
    tagline: '粗实线分格顶栏、硬切偏移投影与展演海报式排版。',
    shellMode: 'top-bar',
    shellLabel: '粗框分格顶栏',
    themeDefaults: {
      pageThemeMode: 'light',
      primaryColor: '#c2410c',
      radius: 0,
      borderStrength: 'strong',
      shadowLevel: 'none',
      surfaceOpacity: 94,
    },
    accentFonts: ['Space Grotesk', 'JetBrains Mono'],
    previewSwatches: ['#f2efe9', '#ffffff', '#c2410c'],
  },
  {
    id: 'kinetic-stage',
    name: '宽银幕舞台',
    englishName: 'KINETIC STAGE',
    tagline: '透明顶栏与底部悬浮导航、胶片暗角聚光与宽银幕滚动舞台。',
    shellMode: 'floating-dock',
    shellLabel: '宽银幕悬浮栏',
    themeDefaults: {
      pageThemeMode: 'dark',
      primaryColor: '#f59e0b',
      radius: 12,
      borderStrength: 'subtle',
      shadowLevel: 'floating',
      surfaceOpacity: 90,
    },
    accentFonts: ['Syne', 'Plus Jakarta Sans'],
    previewSwatches: ['#09090b', '#171412', '#f59e0b'],
  },
] as const

export const SITE_TEMPLATE_MAP: Record<SiteTemplateId, SiteTemplateDefinition> = Object.fromEntries(
  SITE_TEMPLATES.map((tpl) => [tpl.id, tpl]),
) as Record<SiteTemplateId, SiteTemplateDefinition>

export function isValidSiteTemplateId(value: unknown): value is SiteTemplateId {
  return typeof value === 'string' && (SITE_TEMPLATE_IDS as readonly string[]).includes(value)
}

export function resolveSiteTemplateId(raw?: unknown): SiteTemplateId {
  return isValidSiteTemplateId(raw) ? raw : 'default'
}

export function getSiteTemplate(id?: unknown): SiteTemplateDefinition {
  return SITE_TEMPLATE_MAP[resolveSiteTemplateId(id)]
}

export function mergeThemeWithSiteTemplate(
  templateId: SiteTemplateId,
  ...layers: Array<UserPageThemeConfig | null | undefined>
): UserPageThemeConfig {
  const merged: Record<string, unknown> = { ...getSiteTemplate(templateId).themeDefaults }
  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') continue
    for (const [key, value] of Object.entries(layer)) {
      if (value === undefined || value === null) continue
      if (typeof value === 'string' && value.trim() === '') continue
      if (key === 'pageThemeMode' && value === 'auto') {
        delete merged.pageThemeMode
        continue
      }
      merged[key] = value
    }
  }
  return merged as UserPageThemeConfig
}

export interface ResolvedUserPageAppearance {
  radius: number
  borderStrength: PageBorderStrength
  borderWidth: string
  borderStyle: PageBorderStyle
  shadowLevel: PageShadowLevel
  shadow: string
  surfaceOpacity?: number
  spacing: number
  controlSize: PageControlSize
  controlHeights: { small: string; medium: string; large: string }
  pageMaxWidth: string
  hasExplicitPageMaxWidth: boolean
}

const BORDER_WIDTHS: Record<PageBorderStrength, string> = {
  none: '0px',
  subtle: '0.5px',
  normal: '1px',
  strong: '1.5px',
}

const SPACING_VALUES: Record<PageSpacingLevel, number> = {
  compact: 10,
  normal: 16,
  relaxed: 20,
}

const CONTROL_HEIGHTS: Record<PageControlSize, ResolvedUserPageAppearance['controlHeights']> = {
  compact: { small: '24px', medium: '28px', large: '32px' },
  normal: { small: '28px', medium: '32px', large: '38px' },
  comfortable: { small: '32px', medium: '38px', large: '44px' },
}

const SHADOWS: Record<PageShadowLevel, string> = {
  none: 'none',
  subtle: '0 1px 2px rgba(0, 0, 0, 0.04), 0 1px 1px rgba(0, 0, 0, 0.02)',
  normal: '0 2px 4px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04)',
  floating: '0 4px 12px rgba(0, 0, 0, 0.08), 0 2px 4px rgba(0, 0, 0, 0.04)',
}

export function isValidPageMaxWidth(value: string): boolean {
  const normalized = value.trim()
  return !normalized || normalized === 'none' || /^\d+(?:\.\d+)?(?:px|%)$/.test(normalized)
}

export function resolveUserPageAppearance(
  theme?: UserPageThemeConfig | null,
): ResolvedUserPageAppearance {
  const borderStrength =
    theme?.borderStrength && PAGE_BORDER_STRENGTHS.includes(theme.borderStrength)
      ? theme.borderStrength
      : 'normal'
  const borderStyle =
    theme?.borderStyle && PAGE_BORDER_STYLES.includes(theme.borderStyle)
      ? theme.borderStyle
      : 'solid'
  const shadowLevel =
    theme?.shadowLevel && PAGE_SHADOW_LEVELS.includes(theme.shadowLevel)
      ? theme.shadowLevel
      : 'normal'
  const spacing =
    theme?.spacing && PAGE_SPACING_LEVELS.includes(theme.spacing) ? theme.spacing : 'normal'
  const controlSize =
    theme?.controlSize && PAGE_CONTROL_SIZES.includes(theme.controlSize)
      ? theme.controlSize
      : 'normal'
  const rawMax =
    typeof theme?.pageMaxWidth === 'string' && isValidPageMaxWidth(theme.pageMaxWidth)
      ? theme.pageMaxWidth.trim()
      : ''
  const radius =
    typeof theme?.radius === 'number' && Number.isFinite(theme.radius)
      ? Math.min(32, Math.max(0, theme.radius))
      : 8
  const surfaceOpacity =
    typeof theme?.surfaceOpacity === 'number' && Number.isFinite(theme.surfaceOpacity)
      ? Math.min(100, Math.max(15, theme.surfaceOpacity))
      : undefined

  return {
    radius,
    borderStrength,
    borderWidth: BORDER_WIDTHS[borderStrength],
    borderStyle,
    shadowLevel,
    shadow: SHADOWS[shadowLevel],
    surfaceOpacity,
    spacing: SPACING_VALUES[spacing],
    controlSize,
    controlHeights: CONTROL_HEIGHTS[controlSize],
    pageMaxWidth: rawMax || '820px',
    hasExplicitPageMaxWidth: rawMax.length > 0,
  }
}

export function resolvePageThemeIsDark(
  mode: PageThemeMode | undefined,
  fallbackIsDark: boolean,
): boolean {
  if (mode === 'dark') return true
  if (mode === 'light') return false
  return fallbackIsDark
}

function applyColorOpacity(value: string, opacity: number): string {
  const parsed = parseRgb(value)
  return parsed ? formatRgb({ ...parsed, alpha: opacity / 100 }) : value
}

function mixWithTransparent(value: string, amount: number): string {
  const parsed = parseRgb(value)
  return parsed ? formatRgb({ ...parsed, alpha: (parsed.alpha ?? 1) * amount }) : value
}

function mixRgbColor(base: string, target: string, ratio: number, alpha?: number): string {
  const from = parseRgb(base)
  const to = parseRgb(target)
  if (!from || !to) return base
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

function resolveWorstCaseSurface(isDark: boolean, surfaceColor?: string) {
  const worstBackdrop = parseRgb(isDark ? '#ffffff' : '#000000')!
  return (
    resolveOpaqueColor(
      surfaceColor ?? (isDark ? 'rgba(24, 24, 27, 0.70)' : 'rgba(255, 255, 255, 0.62)'),
      worstBackdrop,
    ) ?? worstBackdrop
  )
}

function resolveTextPalette(
  theme: UserPageThemeConfig | undefined,
  isDark: boolean,
  surfaceColor?: string,
) {
  const surface = resolveWorstCaseSurface(isDark, surfaceColor)
  const preferred =
    (isDark ? theme?.textColorDark : theme?.textColorLight)?.trim() ||
    theme?.textColor?.trim() ||
    (isDark ? '#fafafa' : '#09090b')
  const primary = ensureTextContrast(preferred, surface, isDark, theme?.autoTextContrast !== false)
  return {
    color: primary.color,
    muted: deriveMutedColor(primary.color, surface, 0.76),
    subtle: deriveMutedColor(primary.color, surface, 0.62),
  }
}

export function getUserPageThemeCssVars(
  theme: UserPageThemeConfig | undefined,
  effectiveIsDark: boolean,
  canvasColor?: string,
) {
  const primaryColor = normalizeUserPageColor(theme?.primaryColor)
  const backgroundColor = normalizeUserPageColor(theme?.backgroundColor)
  const fontFamily = theme?.fontFamily?.trim() ?? ''
  const appearance = resolveUserPageAppearance(theme)

  const surfaceAlpha =
    appearance.surfaceOpacity === undefined
      ? effectiveIsDark
        ? 0.7
        : 0.62
      : appearance.surfaceOpacity / 100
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

  const surfaceBg = effectiveIsDark
    ? `rgba(24, 24, 27, ${surfaceAlpha})`
    : `rgba(255, 255, 255, ${surfaceAlpha})`
  const borderColor = `rgba(148, 163, 184, ${borderAlpha})`
  const sitePrimary = effectiveIsDark ? '#5fc3e3' : '#23ade5'
  const rawPrimary = primaryColor || sitePrimary
  const customSurface =
    backgroundColor && appearance.surfaceOpacity !== undefined
      ? applyColorOpacity(backgroundColor, appearance.surfaceOpacity)
      : ''
  const tintedSurface = backgroundColor && parseRgb(backgroundColor)
  const baseSurface = resolveWorstCaseSurface(effectiveIsDark, surfaceBg)
  const contrastSurface =
    customSurface ||
    (tintedSurface
      ? formatRgb(
          compositeOpaque(
            { ...tintedSurface, alpha: (tintedSurface.alpha ?? 1) * 0.32 },
            baseSurface,
          ),
        )
      : surfaceBg)

  const textPalette = resolveTextPalette(theme, effectiveIsDark, contrastSurface)
  const canvasIsDark = canvasColor ? isUserPageColorDark(canvasColor) : effectiveIsDark
  const canvasPalette = canvasColor
    ? resolveTextPalette(theme, canvasIsDark, canvasColor)
    : textPalette

  const surfaceRef = resolveWorstCaseSurface(effectiveIsDark, contrastSurface)
  const accentRgb = parseRgb(rawPrimary)
  const activeSurface = accentRgb
    ? compositeOpaque({ ...accentRgb, alpha: (accentRgb.alpha ?? 1) * 0.14 }, surfaceRef)
    : surfaceRef
  const pagePrimary = ensureTextContrast(rawPrimary, activeSurface, effectiveIsDark).color

  const controlBg =
    customSurface || (backgroundColor ? mixWithTransparent(backgroundColor, 0.52) : surfaceBg)
  const surfaceColor =
    customSurface ||
    (backgroundColor
      ? mixWithTransparent(backgroundColor, 0.32)
      : applyColorOpacity(
          effectiveIsDark ? '#18181b' : '#ffffff',
          appearance.surfaceOpacity ?? (effectiveIsDark ? 70 : 62),
        ))
  const popoverColor = backgroundColor
    ? applyColorOpacity(backgroundColor, Math.max(92, appearance.surfaceOpacity ?? 92))
    : applyColorOpacity(effectiveIsDark ? '#1c1c20' : '#ffffff', effectiveIsDark ? 94 : 97)

  const surfaceBase = backgroundColor || (effectiveIsDark ? '#18181b' : '#ffffff')
  const secondarySurface = mixRgbColor(
    surfaceBase,
    textPalette.color,
    effectiveIsDark ? 0.14 : 0.12,
    0.94,
  )
  const mutedSurface = mixRgbColor(
    surfaceBase,
    textPalette.color,
    effectiveIsDark ? 0.09 : 0.06,
    0.9,
  )
  const primaryFg = resolveReadableForeground(pagePrimary, controlBg, effectiveIsDark)
  const radius = `${appearance.radius}px`

  return {
    '--background': controlBg,
    '--control': controlBg,
    '--inset': mutedSurface,
    '--surface-hover': mixRgbColor(surfaceBase, rawPrimary, effectiveIsDark ? 0.24 : 0.18, 1),
    '--input-hover': `color-mix(in srgb, ${pagePrimary} 45%, ${borderColor})`,
    '--radius-control': radius,
    '--foreground': textPalette.color,
    '--card': surfaceColor,
    '--card-foreground': textPalette.color,
    '--popover': popoverColor,
    '--popover-foreground': textPalette.color,
    '--primary': pagePrimary,
    '--primary-foreground': primaryFg,
    '--brand': pagePrimary,
    '--brand-foreground': primaryFg,
    '--brand-soft': `color-mix(in srgb, ${pagePrimary} 12%, transparent)`,
    '--brand-tint': `color-mix(in srgb, ${pagePrimary} 18%, transparent)`,
    '--secondary': secondarySurface,
    '--secondary-foreground': textPalette.color,
    '--muted': mutedSurface,
    '--muted-foreground': textPalette.muted,
    '--accent': secondarySurface,
    '--accent-foreground': textPalette.color,
    '--border': borderColor,
    '--input': borderColor,
    '--ring': pagePrimary,
    '--radius': radius,
    '--ui-border-width': appearance.borderWidth,
    '--ui-border-style': appearance.borderStyle,
    '--ui-shadow': appearance.shadow,
    '--ui-height-sm': appearance.controlHeights.small,
    '--ui-height': appearance.controlHeights.medium,
    '--ui-height-lg': appearance.controlHeights.large,
    '--vtsuru-page-radius': radius,
    '--vtsuru-page-border': `${appearance.borderWidth} ${appearance.borderStyle} ${borderColor}`,
    '--vtsuru-page-shadow': appearance.shadow,
    '--vtsuru-page-font-family': getGoogleFontFamilyCss(fontFamily),
    '--vtsuru-page-spacing': `${appearance.spacing}px`,
    ...(appearance.hasExplicitPageMaxWidth
      ? { '--vtsuru-page-max-width': appearance.pageMaxWidth }
      : {}),
    '--vtsuru-page-text': canvasPalette.color,
    '--vtsuru-page-text-muted': canvasPalette.muted,
    '--vtsuru-page-text-subtle': canvasPalette.subtle,
  }
}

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

export function resolvePageBackground(
  raw: UserPageBackgroundConfig | undefined | null,
  resolveUrl: (path: string) => string = (p) => p,
): ResolvedPageBackground | null {
  if (!raw || typeof raw !== 'object') return null
  const type: PageBackgroundType =
    raw.pageBackgroundType === 'color' || raw.pageBackgroundType === 'image'
      ? raw.pageBackgroundType
      : 'none'
  if (type === 'none') return null

  const blurMode: PageBackgroundBlurMode =
    raw.pageBackgroundBlurMode === 'background' || raw.pageBackgroundBlurMode === 'glass'
      ? raw.pageBackgroundBlurMode
      : 'none'
  const fit: PageBackgroundImageFit =
    raw.pageBackgroundImageFit === 'contain' ||
    raw.pageBackgroundImageFit === 'fill' ||
    raw.pageBackgroundImageFit === 'none'
      ? raw.pageBackgroundImageFit
      : 'cover'
  const scrimMode: PageBackgroundScrimMode =
    raw.pageBackgroundScrimMode === 'black' || raw.pageBackgroundScrimMode === 'white'
      ? raw.pageBackgroundScrimMode
      : 'auto'

  const scrimStrength =
    typeof raw.pageBackgroundScrimStrength === 'number' &&
    Number.isFinite(raw.pageBackgroundScrimStrength)
      ? Math.min(100, Math.max(0, Math.round(raw.pageBackgroundScrimStrength)))
      : blurMode === 'none'
        ? 0
        : 100
  const blurPx =
    typeof raw.pageBackgroundBlur === 'number' && Number.isFinite(raw.pageBackgroundBlur)
      ? Math.min(40, Math.max(0, Math.round(raw.pageBackgroundBlur)))
      : 14
  const color = raw.pageBackgroundColor
    ? normalizeUserPageColor(raw.pageBackgroundColor, 'transparent')
    : 'transparent'
  const rawPath = raw.pageBackgroundImageFile?.path ?? raw.pageBackgroundImageUrl ?? ''
  const imagePath = rawPath ? resolveUrl(rawPath) : ''
  if (type === 'image' && !imagePath) return null

  return {
    type,
    coverSidebar: raw.pageBackgroundCoverSidebar !== false,
    blurMode,
    fit,
    blurPx,
    scrimMode,
    scrimStrength,
    color,
    imagePath,
  }
}

export function getPageBackgroundCssVars(
  bg: ResolvedPageBackground,
  effectiveIsDark: boolean,
): Record<string, string> {
  const rawImg = bg.type === 'image' ? bg.imagePath.trim() : ''
  const img = rawImg ? transformImageUrl(rawImg, bg.fit === 'none' ? '90q.webp' : '1920w_90q') : ''
  const safeUrl = img ? img.replaceAll('"', '\\"') : ''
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
    bg.scrimMode === 'white' || (bg.scrimMode === 'auto' && !effectiveIsDark)
      ? '255, 255, 255'
      : '0, 0, 0'
  const darkFloor = effectiveIsDark && bg.type === 'image' && scrimRgb === '0, 0, 0' ? 0.12 : 0
  const scrimAlpha = Math.min(0.9, Math.max(darkFloor, scrimBaseAlpha * (bg.scrimStrength / 100)))
  const scrim = scrimAlpha > 0 ? `rgba(${scrimRgb}, ${scrimAlpha})` : 'transparent'

  const glassColor =
    bg.type === 'color' && bg.color
      ? hexToRgba(bg.color, 0.55)
      : bg.type === 'image'
        ? 'transparent'
        : null

  return {
    '--user-page-bg-color': bg.type === 'color' ? bg.color : 'transparent',
    '--user-page-bg-image': safeUrl ? `url("${safeUrl}")` : 'none',
    '--user-page-bg-size': bg.fit === 'fill' ? '100% 100%' : bg.fit === 'none' ? 'auto' : bg.fit,
    '--user-page-bg-blur': `${blurPx}px`,
    '--user-page-bg-scrim': scrim,
    '--glass-surface-bg':
      glassColor || (effectiveIsDark ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.18)'),
  }
}
