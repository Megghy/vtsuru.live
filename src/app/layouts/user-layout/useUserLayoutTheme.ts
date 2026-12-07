import { computed, watch } from 'vue'
import type { Ref } from 'vue'
import { useRoute } from 'vue-router'

import { ThemeType } from '@/api/client-types'
import {
  getPageBackgroundCssVars,
  getUserPageThemeCssVars,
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
import { getUserPageAppearanceOverrides } from '@/domains/user-page/themeConfig'
import type { UserPagesSettings } from '@/domains/user-page/types'
import { provideThemeScope } from '@/shared/config/theme/scope'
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

  const templateDefaultThemeMode = computed<PageThemeMode>(() => {
    const m = activeSiteTemplate.value.themeDefaults.pageThemeMode
    return m === 'light' || m === 'dark' ? m : 'auto'
  })

  const globalThemeMode = computed<PageThemeMode>(() => {
    const m = (userPagesSettings.value as any)?.theme?.pageThemeMode
    return m === 'auto' || m === 'light' || m === 'dark' ? m : 'auto'
  })

  const pageOverrideThemeMode = computed<PageThemeMode>(() => {
    const m = (currentUserPageConfig.value as any)?.theme?.pageThemeMode
    return m === 'auto' || m === 'light' || m === 'dark' ? m : 'auto'
  })

  const blockThemeMode = computed<PageThemeMode>(() => {
    const v = currentBlockValidation.value
    const m = v && v.ok ? (v.project.theme as any)?.pageThemeMode : undefined
    return m === 'auto' || m === 'light' || m === 'dark' ? m : 'auto'
  })

  const pageThemeMode = computed<PageThemeMode>(() => {
    if (blockThemeMode.value !== 'auto') return blockThemeMode.value
    if (pageOverrideThemeMode.value !== 'auto') return pageOverrideThemeMode.value
    if (globalThemeMode.value !== 'auto') return globalThemeMode.value
    return templateDefaultThemeMode.value
  })

  const homeAppearanceTheme = computed(() => {
    const home = userPagesSettings.value?.home
    return home?.mode === 'block' ? getUserPageAppearanceOverrides(home.block?.theme) : {}
  })

  const layoutTheme = computed(() => {
    const isBuiltInPage = !['user-index', 'user-page'].includes(route.name?.toString() ?? '')
    return mergeThemeWithSiteTemplate(
      activeSiteTemplateId.value,
      (userPagesSettings.value as any)?.theme,
      isBuiltInPage ? homeAppearanceTheme.value : (currentUserPageConfig.value as any)?.theme,
    )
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

  const globalBg = computed(() => resolvePageBackground(userPagesSettings.value?.background))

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
    getUserPageThemeCssVars(layoutTheme.value, effectiveIsDark.value, layoutCanvasColor.value),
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

  function toggleUserTheme() {
    themeType.value = cycleThemeType(themeType.value)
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
