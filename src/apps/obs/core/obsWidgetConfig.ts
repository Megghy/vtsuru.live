export type ObsWidgetModuleId =
  | 'live-request'
  | 'live-request-today'
  | 'music-request'
  | 'music-request-lyric'
  | 'queue'
  | 'live-request-lyric'
  | 'live-lottery'
  | 'danmaku-vote'
  | 'question-display'
  | 'danmuji'

export type ObsSurfaceMode = 'solid' | 'glass' | 'minimal' | 'bare'
export type ObsBadgeStyle = 'pill' | 'outline' | 'plain-text'
export type ObsLayoutVariant = 'card-list' | 'compact-bar' | 'ticker-row' | 'card' | 'banner' | 'compact' | 'grid'
export type ObsTextAlign = 'left' | 'center' | 'right'
export type ObsGrowDirection = 'normal' | 'reverse'
export type ObsDensity = 'compact' | 'normal' | 'relaxed'
export type ObsScrollMode = 'ping-pong' | 'marquee' | 'none'
export type ObsShadowStrength = 'none' | 'soft' | 'strong'
export type ObsAppearancePresetId =
  | 'bare-stroke'
  | 'bare-soft'
  | 'glass-dark'
  | 'glass-light'
  | 'classic-card'
  | 'minimal-line'

export interface ObsWidgetSurfaceConfig {
  mode: ObsSurfaceMode
  backgroundColor: string
  backdropBlur: number
  borderWidth: number
  borderColor: string
  borderRadius: number
  padding: number
  boxShadow: ObsShadowStrength
  badgeStyle: ObsBadgeStyle
}

export interface ObsWidgetItemCardConfig {
  backgroundColor: string
  borderWidth: number
  borderColor: string
  borderRadius: number
  currentBackgroundColor: string
  currentBorderColor: string
}

export interface ObsWidgetLayoutConfig {
  variant: ObsLayoutVariant
  align: ObsTextAlign
  direction: ObsGrowDirection
  density: ObsDensity
  maxItems: number
  scrollMode: ObsScrollMode
  scrollSpeed: number
  hideWhenEmpty: boolean
}

export interface ObsWidgetTypographyConfig {
  fontFamily: string
  fontSize: number
  fontWeight: 400 | 500 | 600 | 700
  lineHeight: number
  textColor: string
  mutedColor: string
  accentColor: string
  textShadow: ObsShadowStrength
  textStrokeWidth: number
  textStrokeColor: string
}

export interface ObsWidgetAppearance {
  presetId: ObsAppearancePresetId
  surface: ObsWidgetSurfaceConfig
  itemCard: ObsWidgetItemCardConfig
  layout: ObsWidgetLayoutConfig
  typography: ObsWidgetTypographyConfig
}

export type ObsFeedbackMode = 'off' | 'failed' | 'all'

export interface ObsListContentConfig {
  customTitle: string
  showHeader: boolean
  showStatusDot: boolean
  showCount: boolean
  showCurrent: boolean
  showCurrentAvatar: boolean
  showCurrentProgress: boolean
  showCurrentLyric: boolean
  indexStyle: 'badge' | 'hash' | 'number' | 'none'
  showSecondary: boolean
  showBadges: boolean
  badgePosition: 'inline' | 'below'
  showTimestamp: boolean
  showFooterRules: boolean
  footerRuleStyle: 'tags' | 'inline'
  showEmptyState: boolean
  feedbackMode: ObsFeedbackMode
}

export interface ObsLyricContentConfig {
  visibleLines: number
  showSongInfo: boolean
  showRequester: boolean
  showProgress: boolean
  showRomaji: boolean
  showTranslation: boolean
  romajiScale: number
  translationScale: number
  currentScale: number
  showInterludeHint: boolean
  showNextSongPreview: boolean
  offsetMs: number
  showEmptyState: boolean
}

export interface ObsLotteryContentConfig {
  customTitle: string
  triggerHint: string
  showHeader: boolean
  showCount: boolean
  showAvatar: boolean
  showFansMedal: boolean
  hideParticipantsWhenWaiting: boolean
  showEmptyState: boolean
}

export interface ObsWidgetConfig<TContent = ObsListContentConfig> {
  appearance: ObsWidgetAppearance
  content: TContent
}

export interface ObsWidgetProfile<TContent = ObsListContentConfig> {
  id: string
  name: string
  config: ObsWidgetConfig<TContent>
  updatedAt?: number
}

export interface ObsWidgetProfileStore<TContent = ObsListContentConfig> {
  version: 1
  activeProfileId: string
  profiles: Record<string, ObsWidgetProfile<TContent>>
}

export interface ObsAppearancePresetMeta {
  id: ObsAppearancePresetId
  label: string
  badgeText?: string
  swatches: [string, string, string]
  appearance: ObsWidgetAppearance
}

export const OBS_WIDGET_CONFIG_PREFIX = 'obs-widget:'
export const DEFAULT_OBS_PROFILE_ID = 'default'

export function getObsWidgetConfigName(moduleId: ObsWidgetModuleId): string {
  return `${OBS_WIDGET_CONFIG_PREFIX}${moduleId}`
}

export const LEGACY_STYLE_TO_PRESET: Record<string, ObsAppearancePresetId> = {
  transparent: 'bare-stroke',
  bare: 'bare-stroke',
  'bare-stroke': 'bare-stroke',
  'bare-soft': 'bare-soft',
  glass: 'glass-dark',
  'glass-dark': 'glass-dark',
  slate: 'glass-dark',
  fresh: 'glass-light',
  light: 'glass-light',
  'glass-light': 'glass-light',
  classic: 'classic-card',
  champagne: 'classic-card',
  'classic-card': 'classic-card',
  minimal: 'minimal-line',
  'minimal-line': 'minimal-line',
}

export function normalizeLegacyStyleToPreset(style?: string | null): ObsAppearancePresetId | undefined {
  if (!style) return undefined
  return LEGACY_STYLE_TO_PRESET[style.trim().toLowerCase()]
}

export const OBS_APPEARANCE_PRESETS: readonly ObsAppearancePresetMeta[] = [
  {
    id: 'glass-dark',
    label: '深色毛玻璃',
    badgeText: '通用',
    swatches: ['rgba(15, 23, 42, 0.82)', '#38bdf8', '#f8fafc'],
    appearance: {
      presetId: 'glass-dark',
      surface: {
        mode: 'glass',
        backgroundColor: 'rgba(15, 23, 42, 0.78)',
        backdropBlur: 16,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.14)',
        borderRadius: 14,
        padding: 14,
        boxShadow: 'strong',
        badgeStyle: 'pill',
      },
      itemCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 10,
        currentBackgroundColor: 'rgba(255, 255, 255, 0.08)',
        currentBorderColor: 'rgba(56, 189, 248, 0.35)',
      },
      layout: {
        variant: 'card-list',
        align: 'left',
        direction: 'normal',
        density: 'normal',
        maxItems: 0,
        scrollMode: 'ping-pong',
        scrollSpeed: 1,
        hideWhenEmpty: false,
      },
      typography: {
        fontFamily: 'Noto Sans SC',
        fontSize: 14,
        fontWeight: 600,
        lineHeight: 1.4,
        textColor: '#f8fafc',
        mutedColor: 'rgba(203, 213, 225, 0.82)',
        accentColor: '#38bdf8',
        textShadow: 'soft',
        textStrokeWidth: 0,
        textStrokeColor: '#020617',
      },
    },
  },
  {
    id: 'bare-stroke',
    label: '纯文字描边',
    badgeText: '无框',
    swatches: ['transparent', '#38bdf8', '#ffffff'],
    appearance: {
      presetId: 'bare-stroke',
      surface: {
        mode: 'bare',
        backgroundColor: 'rgba(0, 0, 0, 0)',
        backdropBlur: 0,
        borderWidth: 0,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderRadius: 0,
        padding: 6,
        boxShadow: 'none',
        badgeStyle: 'plain-text',
      },
      itemCard: {
        backgroundColor: 'rgba(0, 0, 0, 0)',
        borderWidth: 0,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderRadius: 0,
        currentBackgroundColor: 'rgba(0, 0, 0, 0)',
        currentBorderColor: 'rgba(255, 255, 255, 0)',
      },
      layout: {
        variant: 'card-list',
        align: 'left',
        direction: 'normal',
        density: 'compact',
        maxItems: 0,
        scrollMode: 'ping-pong',
        scrollSpeed: 1,
        hideWhenEmpty: false,
      },
      typography: {
        fontFamily: 'Noto Sans SC',
        fontSize: 15,
        fontWeight: 700,
        lineHeight: 1.4,
        textColor: '#ffffff',
        mutedColor: 'rgba(226, 232, 240, 0.9)',
        accentColor: '#38bdf8',
        textShadow: 'strong',
        textStrokeWidth: 2,
        textStrokeColor: 'rgba(15, 23, 42, 0.92)',
      },
    },
  },
  {
    id: 'bare-soft',
    label: '纯文字柔影',
    badgeText: '无框',
    swatches: ['transparent', '#fbbf24', '#ffffff'],
    appearance: {
      presetId: 'bare-soft',
      surface: {
        mode: 'bare',
        backgroundColor: 'rgba(0, 0, 0, 0)',
        backdropBlur: 0,
        borderWidth: 0,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderRadius: 0,
        padding: 6,
        boxShadow: 'none',
        badgeStyle: 'plain-text',
      },
      itemCard: {
        backgroundColor: 'rgba(0, 0, 0, 0)',
        borderWidth: 0,
        borderColor: 'rgba(255, 255, 255, 0)',
        borderRadius: 0,
        currentBackgroundColor: 'rgba(0, 0, 0, 0)',
        currentBorderColor: 'rgba(255, 255, 255, 0)',
      },
      layout: {
        variant: 'card-list',
        align: 'left',
        direction: 'normal',
        density: 'normal',
        maxItems: 0,
        scrollMode: 'ping-pong',
        scrollSpeed: 1,
        hideWhenEmpty: false,
      },
      typography: {
        fontFamily: 'Noto Sans SC',
        fontSize: 15,
        fontWeight: 600,
        lineHeight: 1.45,
        textColor: '#ffffff',
        mutedColor: 'rgba(241, 245, 249, 0.78)',
        accentColor: '#fbbf24',
        textShadow: 'strong',
        textStrokeWidth: 0,
        textStrokeColor: '#000000',
      },
    },
  },
  {
    id: 'glass-light',
    label: '浅色冰透',
    swatches: ['rgba(255, 255, 255, 0.86)', '#0284c7', '#0f172a'],
    appearance: {
      presetId: 'glass-light',
      surface: {
        mode: 'glass',
        backgroundColor: 'rgba(255, 255, 255, 0.86)',
        backdropBlur: 14,
        borderWidth: 1,
        borderColor: 'rgba(15, 23, 42, 0.1)',
        borderRadius: 14,
        padding: 14,
        boxShadow: 'soft',
        badgeStyle: 'pill',
      },
      itemCard: {
        backgroundColor: 'rgba(15, 23, 42, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(15, 23, 42, 0.1)',
        borderRadius: 10,
        currentBackgroundColor: 'rgba(2, 132, 199, 0.08)',
        currentBorderColor: 'rgba(2, 132, 199, 0.32)',
      },
      layout: {
        variant: 'card-list',
        align: 'left',
        direction: 'normal',
        density: 'normal',
        maxItems: 0,
        scrollMode: 'ping-pong',
        scrollSpeed: 1,
        hideWhenEmpty: false,
      },
      typography: {
        fontFamily: 'Noto Sans SC',
        fontSize: 14,
        fontWeight: 600,
        lineHeight: 1.4,
        textColor: '#0f172a',
        mutedColor: '#475569',
        accentColor: '#0284c7',
        textShadow: 'none',
        textStrokeWidth: 0,
        textStrokeColor: '#ffffff',
      },
    },
  },
  {
    id: 'classic-card',
    label: '经典高对比卡片',
    swatches: ['rgba(24, 24, 27, 0.94)', '#f59e0b', '#fafafa'],
    appearance: {
      presetId: 'classic-card',
      surface: {
        mode: 'solid',
        backgroundColor: 'rgba(24, 24, 27, 0.94)',
        backdropBlur: 0,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.16)',
        borderRadius: 12,
        padding: 14,
        boxShadow: 'strong',
        badgeStyle: 'outline',
      },
      itemCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 8,
        currentBackgroundColor: 'rgba(245, 158, 11, 0.1)',
        currentBorderColor: 'rgba(245, 158, 11, 0.42)',
      },
      layout: {
        variant: 'card-list',
        align: 'left',
        direction: 'normal',
        density: 'normal',
        maxItems: 0,
        scrollMode: 'ping-pong',
        scrollSpeed: 1,
        hideWhenEmpty: false,
      },
      typography: {
        fontFamily: 'Noto Sans SC',
        fontSize: 14,
        fontWeight: 600,
        lineHeight: 1.4,
        textColor: '#fafafa',
        mutedColor: '#a1a1aa',
        accentColor: '#f59e0b',
        textShadow: 'none',
        textStrokeWidth: 0,
        textStrokeColor: '#000000',
      },
    },
  },
  {
    id: 'minimal-line',
    label: '极简分割线',
    swatches: ['rgba(9, 9, 11, 0.45)', '#22d3ee', '#f8fafc'],
    appearance: {
      presetId: 'minimal-line',
      surface: {
        mode: 'minimal',
        backgroundColor: 'rgba(9, 9, 11, 0.45)',
        backdropBlur: 6,
        borderWidth: 0,
        borderColor: 'rgba(255, 255, 255, 0.14)',
        borderRadius: 10,
        padding: 12,
        boxShadow: 'none',
        badgeStyle: 'plain-text',
      },
      itemCard: {
        backgroundColor: 'rgba(0, 0, 0, 0)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 0,
        currentBackgroundColor: 'rgba(0, 0, 0, 0)',
        currentBorderColor: 'rgba(34, 211, 238, 0.4)',
      },
      layout: {
        variant: 'card-list',
        align: 'left',
        direction: 'normal',
        density: 'compact',
        maxItems: 0,
        scrollMode: 'ping-pong',
        scrollSpeed: 1,
        hideWhenEmpty: false,
      },
      typography: {
        fontFamily: 'Noto Sans SC',
        fontSize: 14,
        fontWeight: 500,
        lineHeight: 1.45,
        textColor: '#f8fafc',
        mutedColor: 'rgba(226, 232, 240, 0.72)',
        accentColor: '#22d3ee',
        textShadow: 'soft',
        textStrokeWidth: 0,
        textStrokeColor: '#000000',
      },
    },
  },
]

export function getObsPresetMeta(presetId?: string | null): ObsAppearancePresetMeta {
  const normalized = normalizeLegacyStyleToPreset(presetId) ?? presetId
  return OBS_APPEARANCE_PRESETS.find((p) => p.id === normalized) ?? OBS_APPEARANCE_PRESETS[0]
}

export function cloneAppearance(appearance: ObsWidgetAppearance): ObsWidgetAppearance {
  return {
    presetId: appearance.presetId,
    surface: { ...appearance.surface },
    itemCard: { ...appearance.itemCard },
    layout: { ...appearance.layout },
    typography: { ...appearance.typography },
  }
}

export function createDefaultListContentConfig(moduleId?: ObsWidgetModuleId): ObsListContentConfig {
  const isToday = moduleId === 'live-request-today'
  return {
    customTitle: '',
    showHeader: true,
    showStatusDot: true,
    showCount: true,
    showCurrent: true,
    showCurrentAvatar: true,
    showCurrentProgress: moduleId === 'music-request' || moduleId === 'live-request',
    showCurrentLyric: moduleId === 'music-request',
    indexStyle: 'badge',
    showSecondary: true,
    showBadges: true,
    badgePosition: 'inline',
    showTimestamp: isToday,
    showFooterRules: !isToday && moduleId !== 'music-request',
    footerRuleStyle: 'tags',
    showEmptyState: true,
    feedbackMode: isToday ? 'off' : 'failed',
  }
}

export function createDefaultObsListConfig(
  moduleId?: ObsWidgetModuleId,
  presetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<ObsListContentConfig> {
  return {
    appearance: cloneAppearance(getObsPresetMeta(presetId).appearance),
    content: createDefaultListContentConfig(moduleId),
  }
}

export function createDefaultObsLyricConfig(
  presetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<ObsLyricContentConfig> {
  const appearance = cloneAppearance(getObsPresetMeta(presetId).appearance)
  appearance.layout.align = 'center'
  return {
    appearance,
    content: {
      visibleLines: 3,
      showSongInfo: true,
      showRequester: true,
      showProgress: true,
      showRomaji: false,
      showTranslation: true,
      romajiScale: 0.72,
      translationScale: 0.78,
      currentScale: 1.2,
      showInterludeHint: true,
      showNextSongPreview: true,
      offsetMs: 0,
      showEmptyState: true,
    },
  }
}

export function createDefaultObsLotteryConfig(
  presetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<ObsLotteryContentConfig> {
  const appearance = cloneAppearance(getObsPresetMeta(presetId).appearance)
  appearance.layout.variant = 'card'
  return {
    appearance,
    content: {
      customTitle: '',
      triggerHint: '',
      showHeader: true,
      showCount: true,
      showAvatar: true,
      showFansMedal: true,
      hideParticipantsWhenWaiting: false,
      showEmptyState: true,
    },
  }
}

export function mergeAppearanceConfig(
  raw: Partial<ObsWidgetAppearance> | undefined | null,
  fallbackPresetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetAppearance {
  const presetBase = getObsPresetMeta(raw?.presetId ?? fallbackPresetId).appearance
  return {
    presetId: presetBase.presetId,
    surface: {
      ...presetBase.surface,
      ...raw?.surface,
      backdropBlur: clampNumber(raw?.surface?.backdropBlur, 0, 40, presetBase.surface.backdropBlur),
      borderWidth: clampNumber(raw?.surface?.borderWidth, 0, 6, presetBase.surface.borderWidth),
      borderRadius: clampNumber(raw?.surface?.borderRadius, 0, 32, presetBase.surface.borderRadius),
      padding: clampNumber(raw?.surface?.padding, 0, 32, presetBase.surface.padding),
    },
    itemCard: {
      ...presetBase.itemCard,
      ...raw?.itemCard,
      borderWidth: clampNumber(raw?.itemCard?.borderWidth, 0, 6, presetBase.itemCard.borderWidth),
      borderRadius: clampNumber(raw?.itemCard?.borderRadius, 0, 32, presetBase.itemCard.borderRadius),
    },
    layout: {
      ...presetBase.layout,
      ...raw?.layout,
      maxItems: clampNumber(raw?.layout?.maxItems, 0, 50, presetBase.layout.maxItems),
      scrollSpeed: clampNumber(raw?.layout?.scrollSpeed, 0.25, 3, presetBase.layout.scrollSpeed),
    },
    typography: {
      ...presetBase.typography,
      ...raw?.typography,
      fontSize: clampNumber(raw?.typography?.fontSize, 11, 36, presetBase.typography.fontSize),
      lineHeight: clampNumber(raw?.typography?.lineHeight, 1.1, 2.0, presetBase.typography.lineHeight),
      textStrokeWidth: clampNumber(raw?.typography?.textStrokeWidth, 0, 4, presetBase.typography.textStrokeWidth),
    },
  }
}

export function mergeObsWidgetConfig<TContent extends object>(
  raw: Partial<ObsWidgetConfig<Partial<TContent>>> | undefined | null,
  defaultFactory: () => ObsWidgetConfig<TContent>,
  normalizeContent?: (content: TContent) => TContent,
): ObsWidgetConfig<TContent> {
  const base = defaultFactory()
  if (!raw) return base
  const mergedContent: TContent = {
    ...base.content,
    ...raw.content,
  }
  return {
    appearance: mergeAppearanceConfig(raw.appearance, base.appearance.presetId),
    content: normalizeContent ? normalizeContent(mergedContent) : mergedContent,
  }
}

export function mergeObsLyricConfig(
  raw: Partial<ObsWidgetConfig<Partial<ObsLyricContentConfig>>> | undefined | null,
  fallbackPresetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<ObsLyricContentConfig> {
  return mergeObsWidgetConfig(
    raw,
    () => createDefaultObsLyricConfig(raw?.appearance?.presetId ?? fallbackPresetId),
    (c) => ({
      ...c,
      visibleLines: clampNumber(c.visibleLines, 1, 7, 3),
      romajiScale: clampNumber(c.romajiScale, 0.5, 1.0, 0.72),
      translationScale: clampNumber(c.translationScale, 0.5, 1.0, 0.78),
      currentScale: clampNumber(c.currentScale, 1.0, 1.6, 1.2),
      offsetMs: clampNumber(c.offsetMs, -10000, 10000, 0),
    }),
  )
}

export function mergeObsLotteryConfig(
  raw: Partial<ObsWidgetConfig<Partial<ObsLotteryContentConfig>>> | undefined | null,
  fallbackPresetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<ObsLotteryContentConfig> {
  return mergeObsWidgetConfig(
    raw,
    () => createDefaultObsLotteryConfig(raw?.appearance?.presetId ?? fallbackPresetId),
  )
}

export function mergeObsListConfig(
  raw: Partial<ObsWidgetConfig<Partial<ObsListContentConfig>>> | undefined | null,
  moduleId?: ObsWidgetModuleId,
  fallbackPresetId: ObsAppearancePresetId = 'glass-dark',
): ObsWidgetConfig<ObsListContentConfig> {
  const defaultMode: ObsFeedbackMode = moduleId === 'live-request-today' ? 'off' : 'failed'
  return mergeObsWidgetConfig(
    raw,
    () => createDefaultObsListConfig(moduleId, raw?.appearance?.presetId ?? fallbackPresetId),
    (c) => ({
      ...c,
      feedbackMode: c.feedbackMode === 'off' || c.feedbackMode === 'failed' || c.feedbackMode === 'all'
        ? c.feedbackMode
        : defaultMode,
    }),
  )
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, num))
}
