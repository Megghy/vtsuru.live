import { computed, watch } from 'vue'
import type { Ref } from 'vue'
import { useRoute } from 'vue-router'

import { ThemeType } from '@/api/client-types'
import {
  getPageBackgroundCssVars,
  getUserPageThemeCssVars,
  resolveGlobalUserPageBackground,
  resolvePageBackground,
} from '@/domains/user-page/background'
import { isWidePageLayout } from '@/domains/user-page/block/pageLayout'
import { validateRenderableBlockPageProject } from '@/domains/user-page/block/schema'
import { usePageCanvasColor } from '@/domains/user-page/canvasColor'
import {
  getSiteTemplate,
  mergeThemeWithSiteTemplate,
  resolveSiteTemplateId,
} from '@/domains/user-page/site-templates/registry'
import { resolvePageThemeIsDark } from '@/domains/user-page/theme'
import { pickUserPageThemeConfig, resolveGlobalUserPageTheme } from '@/domains/user-page/themeConfig'
import type { UserPagesSettings } from '@/domains/user-page/types'
import { provideThemeScope } from '@/shared/config/theme/scope'
import { toggleThemeWithTransition } from '@/shared/config/theme/transition'
import { useGoogleFont } from '@/shared/fonts/googleFonts'
import { cycleThemeType, getThemeTypeLabel, isDarkMode, setForcedThemeMode } from '@/shared/utils'
export function useUserLayoutTheme({
  route,
  userPageSlug,
  settings: userPagesSettings,
  themeType,
  isLoading,
}: {
  route: ReturnType<typeof useRoute>
  userPageSlug: Ref<string | undefined>
  settings: Ref<UserPagesSettings | null>
  themeType: Ref<ThemeType>
  isLoading: Ref<boolean>
}) {
  const currentUserPageConfig = computed(() => {
    const name = route.name?.toString()
    if (name !== 'user-index' && name !== 'user-page') return null
    const s = userPagesSettings.value
    if (!s) return null
    if (!userPageSlug.value) return s.home ?? null
    return s.pages?.[userPageSlug.value] ?? null
  })

  const currentUserPageMode = computed(() => {
    const name = route.name?.toString()
    if (name !== 'user-index' && name !== 'user-page') return null
    if (!userPageSlug.value) return (currentUserPageConfig.value as any)?.mode ?? 'legacy'
    return (currentUserPageConfig.value as any)?.mode ?? null
  })

  const isImmersiveCustomPage = computed(
    () => currentUserPageConfig.value?.mode === 'custom' && currentUserPageConfig.value.custom?.immersive === true,
  )

  const currentBlockValidation = computed(() => {
    if (currentUserPageMode.value !== 'block') return null
    return validateRenderableBlockPageProject((currentUserPageConfig.value as any)?.block)
  })

  const isWideBlockPage = computed(
    () =>
      currentUserPageMode.value === 'block' &&
      currentBlockValidation.value?.ok === true &&
      isWidePageLayout(currentBlockValidation.value.project),
  )

  type PageThemeMode = 'auto' | 'light' | 'dark'

  const activeSiteTemplateId = computed(() => resolveSiteTemplateId(userPagesSettings.value?.siteTemplate))
  const activeSiteTemplate = computed(() => getSiteTemplate(activeSiteTemplateId.value))
  const activeShellMode = computed(() => activeSiteTemplate.value.shellMode)

  const globalTheme = computed(() => resolveGlobalUserPageTheme(userPagesSettings.value))

  const layoutTheme = computed(() => {
    const isSubpage = route.name?.toString() === 'user-page'
    const subpageBlockTheme =
      isSubpage && currentBlockValidation.value?.ok
        ? (pickUserPageThemeConfig(currentBlockValidation.value.project.theme) as Record<string, unknown>)
        : undefined
    const subpageTheme = isSubpage
      ? (pickUserPageThemeConfig(currentUserPageConfig.value?.theme) as Record<string, unknown>)
      : undefined
    return mergeThemeWithSiteTemplate(
      activeSiteTemplateId.value,
      globalTheme.value as Record<string, unknown>,
      subpageBlockTheme,
      subpageTheme,
    )
  })

  const pageThemeMode = computed<PageThemeMode>(() => {
    const m = layoutTheme.value.pageThemeMode
    return m === 'light' || m === 'dark' ? m : 'auto'
  })

  useGoogleFont(
    computed(() => (typeof layoutTheme.value.fontFamily === 'string' ? layoutTheme.value.fontFamily : undefined)),
  )

  const effectiveIsDark = computed(() => resolvePageThemeIsDark(pageThemeMode.value, isDarkMode.value))

  watch(
    () => pageThemeMode.value,
    (mode) => {
      setForcedThemeMode(mode === 'dark' || mode === 'light' ? mode : null)
    },
    { immediate: true },
  )
  const pageBgOverride = computed(() => {
    const name = route.name?.toString()
    if (name !== 'user-index' && name !== 'user-page') return null
    return resolvePageBackground((currentUserPageConfig.value as any)?.background)
  })

  const globalBg = computed(() => resolveGlobalUserPageBackground(userPagesSettings.value))

  const blockThemeBg = computed(() => {
    if (currentUserPageMode.value !== 'block') return null
    const v = currentBlockValidation.value
    if (!v || !v.ok) return null
    return resolvePageBackground(v.project.theme)
  })

  const layoutPageBg = computed(() => {
    const name = route.name?.toString()
    if (name === 'user-index' || name === 'user-page') {
      if (pageBgOverride.value) return pageBgOverride.value.coverSidebar ? pageBgOverride.value : null
      if (globalBg.value) return globalBg.value.coverSidebar ? globalBg.value : null
      if (blockThemeBg.value) return blockThemeBg.value.coverSidebar ? blockThemeBg.value : null
      return null
    }
    if (globalBg.value) return globalBg.value.coverSidebar ? globalBg.value : null
    return null
  })

  const layoutPageBgVars = computed(() => {
    const bg = layoutPageBg.value
    if (!bg) return {}
    return getPageBackgroundCssVars(bg, effectiveIsDark.value)
  })

  const layoutContentBg = computed(() => {
    const name = route.name?.toString()
    if (name === 'user-index' || name === 'user-page') return null
    return globalBg.value?.coverSidebar ? null : globalBg.value
  })

  const layoutContentBgVars = computed(() =>
    layoutContentBg.value ? getPageBackgroundCssVars(layoutContentBg.value, effectiveIsDark.value) : {},
  )

  const layoutContentBgClass = computed(() => ({
    'content-bg-host': !!layoutContentBg.value,
    'content-bg-blur': layoutContentBg.value?.blurMode === 'background',
    'content-bg-glass': layoutContentBg.value?.blurMode === 'glass',
  }))

  const layoutVisualBg = computed(() => layoutPageBg.value ?? layoutContentBg.value)
  const layoutCanvasColor = usePageCanvasColor(layoutVisualBg, effectiveIsDark)
  const layoutUiVars = computed(() =>
    getUserPageThemeCssVars(layoutTheme.value, effectiveIsDark.value, layoutCanvasColor.value, {
      hasPageBackground: Boolean(layoutVisualBg.value),
    }),
  )

  const mergedLayoutVars = computed(() => ({ ...layoutUiVars.value, ...layoutPageBgVars.value }))
  provideThemeScope(mergedLayoutVars)

  const layoutPageBgClass = computed(() => ({
    'bg-host': !!layoutPageBg.value,
    'bg-blur': layoutPageBg.value?.blurMode === 'background',
    glass: layoutPageBg.value?.blurMode === 'glass',
  }))

  const themeSwitchTitle = computed(() => {
    if (isLoading.value) return '页面加载中'
    if (pageThemeMode.value === 'dark') return '该用户页面强制为深色主题'
    if (pageThemeMode.value === 'light') return '该用户页面强制为浅色主题'
    const nextType = cycleThemeType(themeType.value)
    return `当前：${getThemeTypeLabel(themeType.value)}，点击切换为${getThemeTypeLabel(nextType)}`
  })

  function toggleUserTheme(event?: MouseEvent) {
    if (isLoading.value || pageThemeMode.value !== 'auto') return
    toggleThemeWithTransition(event)
  }

  return {
    currentUserPageConfig,
    currentUserPageMode,
    isImmersiveCustomPage,
    isWideBlockPage,
    activeSiteTemplateId,
    activeShellMode,
    pageThemeMode,
    effectiveIsDark,
    layoutPageBgVars,
    layoutContentBgVars,
    layoutContentBgClass,
    layoutUiVars,
    layoutPageBgClass,
    themeSwitchTitle,
    toggleUserTheme,
  }
}
