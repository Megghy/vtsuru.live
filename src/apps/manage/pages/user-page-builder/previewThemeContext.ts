import type { MaybeRefOrGetter } from 'vue'
import { computed } from 'vue'

import {
  getPageBackgroundCssVars,
  getUserPageThemeCssVars,
  resolveGlobalUserPageBackground,
  resolvePageBackground,
} from '@/domains/user-page/background'
import type { CustomHtmlAsset } from '@/domains/user-page/block/customHtmlContract'
import type { CustomHtmlTheme } from '@/domains/user-page/block/customHtmlRuntime'
import { buildCssAssetVars } from '@/domains/user-page/block/customHtmlRuntime'
import type { BlockPageProject } from '@/domains/user-page/block/schema'
import { usePageCanvasColor } from '@/domains/user-page/canvasColor'
import { useScopedUserCustomCss, type ScopedCustomCssPart } from '@/domains/user-page/runtime/customCss'
import { useGoogleFont } from '@/shared/fonts/googleFonts'
import {
  getSiteTemplate,
  mergeThemeWithSiteTemplate,
  resolveSiteTemplateId,
} from '@/domains/user-page/site-templates/registry'
import { resolvePageThemeIsDark, resolveUserPageReadableAccent } from '@/domains/user-page/theme'
import { pickUserPageThemeConfig, resolveGlobalUserPageTheme } from '@/domains/user-page/themeConfig'
import type { UserPageConfig, UserPagesSettings } from '@/domains/user-page/types'
import { buildSiteTokens } from '@/shared/config/theme/tokens'
import { isDarkMode } from '@/shared/utils'

export interface UsePreviewThemeContextOptions {
  settings: () => UserPagesSettings | undefined
  currentPage: () => UserPageConfig | undefined
  currentProject: () => BlockPageProject | null | undefined
  darkOverride?: () => boolean | undefined
  respectPageThemeMode?: boolean
}

export function usePreviewThemeContext(options: UsePreviewThemeContextOptions) {
  const siteTemplateId = computed(() => resolveSiteTemplateId(options.settings()?.siteTemplate))
  const siteTemplate = computed(() => getSiteTemplate(siteTemplateId.value))

  const mergedTheme = computed<Record<string, any>>(() => {
    const settings = options.settings()
    const page = options.currentPage()
    const project = options.currentProject()
    const isHome = Boolean(settings && page && page === settings.home)
    if (isHome) {
      return mergeThemeWithSiteTemplate(
        siteTemplateId.value,
        pickUserPageThemeConfig(project?.theme) as Record<string, unknown>,
        resolveGlobalUserPageTheme(settings) as Record<string, unknown>,
      )
    }
    return mergeThemeWithSiteTemplate(
      siteTemplateId.value,
      resolveGlobalUserPageTheme(settings) as Record<string, unknown>,
      pickUserPageThemeConfig(project?.theme) as Record<string, unknown>,
      pickUserPageThemeConfig(page?.theme) as Record<string, unknown>,
    )
  })

  useGoogleFont(
    computed(() => (typeof mergedTheme.value.fontFamily === 'string' ? mergedTheme.value.fontFamily : undefined)),
  )

  const effectiveIsDark = computed(() => {
    const baseDark = options.darkOverride?.() ?? isDarkMode.value
    if (options.respectPageThemeMode === false) return baseDark
    return resolvePageThemeIsDark(mergedTheme.value.pageThemeMode, baseDark)
  })

  const resolvedBackground = computed(() => {
    const page = options.currentPage()
    const settings = options.settings()
    const project = options.currentProject()
    return (
      resolvePageBackground(page?.background) ??
      resolveGlobalUserPageBackground(settings) ??
      resolvePageBackground(project?.theme)
    )
  })

  const canvasColor = usePageCanvasColor(resolvedBackground, effectiveIsDark)
  const bgVars = computed(() =>
    resolvedBackground.value ? getPageBackgroundCssVars(resolvedBackground.value, effectiveIsDark.value) : {},
  )
  const uiVars = computed(() =>
    getUserPageThemeCssVars(mergedTheme.value, effectiveIsDark.value, canvasColor.value, {
      hasPageBackground: Boolean(resolvedBackground.value),
    }),
  )

  const customHtmlTheme = computed<CustomHtmlTheme>(() => {
    const tokens = buildSiteTokens(effectiveIsDark.value)
    const vars = uiVars.value
    const rawPrimary = vars['--primary'] || tokens.brand
    const backgroundColor =
      typeof mergedTheme.value.backgroundColor === 'string' ? mergedTheme.value.backgroundColor : undefined
    return {
      fg: vars['--foreground'] || tokens.foreground,
      fgMuted: vars['--muted-foreground'] || tokens.mutedForeground,
      bg: vars['--background'] || tokens.canvas,
      bgElevated: vars['--popover'] || tokens.elevated,
      card: vars['--card'] || tokens.elevated,
      cardForeground: vars['--card-foreground'] || vars['--foreground'] || tokens.foreground,
      secondary: vars['--secondary'] || tokens.elevated,
      secondaryForeground: vars['--secondary-foreground'] || vars['--foreground'] || tokens.foreground,
      muted: vars['--muted'] || tokens.elevated,
      accent: vars['--accent'] || tokens.elevated,
      accentForeground: vars['--accent-foreground'] || vars['--foreground'] || tokens.foreground,
      border: vars['--border'] || tokens.borderColor,
      input: vars['--input'] || vars['--border'] || tokens.borderColor,
      ring: vars['--ring'] || rawPrimary,
      primary: rawPrimary,
      primaryReadable:
        vars['--primary'] ||
        resolveUserPageReadableAccent(rawPrimary, backgroundColor, effectiveIsDark.value, undefined, {
          backdropColor: canvasColor.value,
          hasPageBackground: Boolean(resolvedBackground.value),
        }),
      radius: vars['--radius'] || tokens.radiusSurface,
      borderWidth: vars['--ui-border-width'] || vars['--border-width'] || '1px',
      borderStyle: vars['--ui-border-style'] || vars['--border-style'] || 'solid',
      shadow: vars['--ui-shadow'] || 'none',
      fontFamily: vars['--vtsuru-page-font-family'],
      colorScheme: effectiveIsDark.value ? 'dark' : 'light',
    }
  })

  const customCssAssets = computed(() => options.settings()?.customCssAssets ?? [])
  const cssAssetVars = computed(() => buildCssAssetVars(customCssAssets.value))

  const customCss = computed<ScopedCustomCssPart[]>(() => [
    { label: 'global', css: options.settings()?.customCss },
    { label: 'page', css: options.currentPage()?.customCss },
  ])

  return {
    siteTemplateId,
    siteTemplate,
    mergedTheme,
    effectiveIsDark,
    resolvedBackground,
    canvasColor,
    bgVars,
    uiVars,
    customHtmlTheme,
    customCss,
    customCssAssets,
    cssAssetVars,
  }
}

export function useScopedCustomCssPreview(
  scopeSelector: string,
  cssSource: MaybeRefOrGetter<ScopedCustomCssPart[] | string | undefined>,
  assetsSource?: MaybeRefOrGetter<CustomHtmlAsset[] | undefined>,
) {
  return useScopedUserCustomCss(scopeSelector, cssSource, {
    assets: assetsSource,
    datasetKey: 'vtsuruBuilderCustomCssPreview',
  })
}
