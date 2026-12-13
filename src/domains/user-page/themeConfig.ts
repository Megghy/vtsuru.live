import type { UserPagesSettings } from './types'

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
  pageThemeMode?: 'auto' | 'light' | 'dark'
}

const appearanceKeys = [
  'radius',
  'borderStrength',
  'borderStyle',
  'shadowLevel',
  'surfaceOpacity',
  'spacing',
  'controlSize',
  'pageMaxWidth',
] as const satisfies readonly (keyof UserPageAppearanceTheme)[]

const userPageThemeKeys = [
  ...appearanceKeys,
  'fontFamily',
  'primaryColor',
  'textColor',
  'textColorLight',
  'textColorDark',
  'autoTextContrast',
  'backgroundColor',
  'pageThemeMode',
] as const satisfies readonly (keyof UserPageThemeConfig)[]

export const USER_PAGE_THEME_KEYS: readonly (keyof UserPageThemeConfig)[] = userPageThemeKeys

export function getUserPageAppearanceOverrides(theme?: UserPageAppearanceTheme): UserPageAppearanceTheme {
  return Object.fromEntries(appearanceKeys.flatMap((key) => (theme?.[key] === undefined ? [] : [[key, theme[key]]])))
}

export function pickUserPageThemeConfig(theme?: unknown): UserPageThemeConfig {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return {}
  const record = theme as Record<string, unknown>
  const result: Record<string, unknown> = {}
  for (const key of userPageThemeKeys) {
    const value = record[key]
    if (value === undefined || value === null) continue
    if (typeof value === 'string' && value.trim() === '') continue
    result[key] = value
  }
  return result as UserPageThemeConfig
}

/**
 * 解析全站生效的基础主题：以 settings.theme 为最高优先级，缺省字段兼容旧版 home.theme 与 home.block.theme。
 */
export function resolveGlobalUserPageTheme(settings?: UserPagesSettings | null): UserPageThemeConfig {
  if (!settings) return {}
  const legacyHomeBlock = settings.home?.mode === 'block' ? pickUserPageThemeConfig(settings.home.block?.theme) : {}
  const legacyHome = pickUserPageThemeConfig(settings.home?.theme)
  const explicitGlobal = pickUserPageThemeConfig(settings.theme)
  return {
    ...legacyHomeBlock,
    ...legacyHome,
    ...explicitGlobal,
  }
}

export interface ResolvedUserPageRadii {
  surface: number
  inner: number
  control: number
  small: number
}

export interface ResolvedUserPageAppearance {
  radius: number
  radii: ResolvedUserPageRadii
  borderStrength: PageBorderStrength
  borderWidth: string
  borderStyle: PageBorderStyle
  shadowLevel: PageShadowLevel
  shadow: string
  surfaceOpacity?: number
  spacing: number
  controlSize: PageControlSize
  controlHeights: {
    small: string
    medium: string
    large: string
  }
  pageMaxWidth: string
  hasExplicitPageMaxWidth: boolean
}

const borderWidths: Record<PageBorderStrength, string> = {
  none: '0px',
  subtle: '0.5px',
  normal: '1px',
  strong: '1.5px',
}

const spacingValues: Record<PageSpacingLevel, number> = {
  compact: 10,
  normal: 16,
  relaxed: 20,
}

const controlHeights: Record<PageControlSize, ResolvedUserPageAppearance['controlHeights']> = {
  compact: { small: '24px', medium: '28px', large: '32px' },
  normal: { small: '28px', medium: '32px', large: '38px' },
  comfortable: { small: '32px', medium: '38px', large: '44px' },
}

const shadows: Record<PageShadowLevel, string> = {
  none: 'none',
  subtle: '0 1px 2px rgba(0, 0, 0, 0.04), 0 1px 1px rgba(0, 0, 0, 0.02)',
  normal: '0 2px 4px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04)',
  floating: '0 4px 12px rgba(0, 0, 0, 0.08), 0 2px 4px rgba(0, 0, 0, 0.04)',
}

function readEnum<T extends string>(theme: unknown, key: string, values: readonly T[], fallback: T): T {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return fallback
  const value = (theme as Record<string, unknown>)[key]
  return values.includes(value as T) ? (value as T) : fallback
}

function readNumber(theme: unknown, key: string, fallback: number, min: number, max: number) {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) return fallback
  const value = (theme as Record<string, unknown>)[key]
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
}

export function isValidPageMaxWidth(value: string) {
  const normalized = value.trim()
  return !normalized || normalized === 'none' || /^\d+(?:\.\d+)?(?:px|%)$/.test(normalized)
}

/**
 * 按外层卡片圆角与内边距派生四级圆角：
 * - surface（--radius）：保留用户配置原值（0–32px）
 * - inner（--radius-inner）：内嵌子卡/列表项，兼顾同心圆角（R_out - padding）与封顶，避免嵌套曲率打架与裁图
 * - control（--radius-control）：按钮/输入框/下拉/多行文本域，封顶 12px 防止控件胶囊化或裁切角落
 * - small（--radius-small）：复选框/标签触发器/微缩略图，封顶 5px 保证 16px Checkbox 不变圆
 */
export function resolveUserPageRadiusTokens(radius: number, spacing: number): ResolvedUserPageRadii {
  const surface = Math.min(32, Math.max(0, radius))
  if (surface === 0) {
    return { surface: 0, inner: 0, control: 0, small: 0 }
  }
  if (surface < 1) {
    return { surface, inner: surface, control: surface, small: surface }
  }
  const innerCap = spacing >= 20 ? 12 : 14
  const inner = Math.min(
    surface,
    innerCap,
    surface <= 8 ? Math.round(surface * 0.75) : Math.round(6 + ((surface - 8) / 24) * (innerCap - 6)),
  )
  const control = Math.min(
    surface,
    12,
    surface <= 8 ? Math.round(surface * 0.7) : Math.round(6 + ((surface - 8) / 24) * 6),
  )
  const small = Math.min(
    surface,
    5,
    surface <= 8 ? Math.max(1, Math.round(surface * 0.375)) : Math.round(3 + ((surface - 8) / 24) * 2),
  )
  return { surface, inner, control, small }
}

export function resolveUserPageAppearance(theme: unknown): ResolvedUserPageAppearance {
  const borderStrength = readEnum(theme, 'borderStrength', PAGE_BORDER_STRENGTHS, 'normal')
  const shadowLevel = readEnum(theme, 'shadowLevel', PAGE_SHADOW_LEVELS, 'normal')
  const spacing = readEnum(theme, 'spacing', PAGE_SPACING_LEVELS, 'normal')
  const controlSize = readEnum(theme, 'controlSize', PAGE_CONTROL_SIZES, 'normal')
  const rawMaxWidth =
    theme && typeof theme === 'object' && !Array.isArray(theme)
      ? (theme as Record<string, unknown>).pageMaxWidth
      : undefined
  const normalizedMaxWidth =
    typeof rawMaxWidth === 'string' && isValidPageMaxWidth(rawMaxWidth) ? rawMaxWidth.trim() : ''
  const hasExplicitPageMaxWidth = normalizedMaxWidth.length > 0
  const pageMaxWidth = normalizedMaxWidth || '820px'
  const rawOpacity = readNumber(theme, 'surfaceOpacity', -1, 15, 100)
  const radius = readNumber(theme, 'radius', 8, 0, 32)
  const resolvedSpacing = spacingValues[spacing]

  return {
    radius,
    radii: resolveUserPageRadiusTokens(radius, resolvedSpacing),
    borderStrength,
    borderWidth: borderWidths[borderStrength],
    borderStyle: readEnum(theme, 'borderStyle', PAGE_BORDER_STYLES, 'solid'),
    shadowLevel,
    shadow: shadows[shadowLevel],
    surfaceOpacity: rawOpacity < 0 ? undefined : rawOpacity,
    spacing: resolvedSpacing,
    controlSize,
    controlHeights: controlHeights[controlSize],
    pageMaxWidth,
    hasExplicitPageMaxWidth,
  }
}
