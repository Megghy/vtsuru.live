import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'

import type { ResponseVideoCollectModel } from '@/api/generated/model'
import { fetchUserPagesSettingsByUserId } from '@/domains/user-page/api'
import {
  getPageBackgroundCssVars,
  getUserPageThemeCssVars,
  resolveGlobalUserPageBackground,
} from '@/domains/user-page/background'
import { usePageCanvasColor } from '@/domains/user-page/canvasColor'
import { useGoogleFont } from '@/shared/fonts/googleFonts'
import { usePublicUserCustomCss } from '@/domains/user-page/runtime/customCss'
import { mergeThemeWithSiteTemplate, resolveSiteTemplateId } from '@/domains/user-page/site-templates/registry'
import { resolvePageThemeIsDark } from '@/domains/user-page/theme'
import { resolveGlobalUserPageTheme } from '@/domains/user-page/themeConfig'
import type { UserPagesSettings } from '@/domains/user-page/types'
import { buildSiteTokens } from '@/shared/config/theme/tokens'
import { isDarkMode } from '@/shared/utils'

export function useVideoCollectPageTheme(table: Ref<ResponseVideoCollectModel | null | undefined>) {
  const ownerSettings = ref<UserPagesSettings | null>(null)
  const isThemeLoading = ref(false)
  let requestId = 0

  watch(
    () => table.value?.owner.id,
    async (ownerId) => {
      const currentRequest = ++requestId
      ownerSettings.value = null
      if (!ownerId) {
        isThemeLoading.value = false
        return
      }

      isThemeLoading.value = true
      try {
        const settings = await fetchUserPagesSettingsByUserId(ownerId)
        if (currentRequest === requestId) ownerSettings.value = settings
      } catch (error) {
        console.error('加载视频征集所有者主题失败', error)
      } finally {
        if (currentRequest === requestId) isThemeLoading.value = false
      }
    },
    { immediate: true },
  )

  const appearanceTheme = computed(() =>
    mergeThemeWithSiteTemplate(
      resolveSiteTemplateId(ownerSettings.value?.siteTemplate),
      resolveGlobalUserPageTheme(ownerSettings.value) as Record<string, unknown>,
    ),
  )
  const effectiveIsDark = computed(() => {
    const mode = appearanceTheme.value.pageThemeMode
    return resolvePageThemeIsDark(mode === 'light' || mode === 'dark' ? mode : undefined, isDarkMode.value)
  })
  const pageBackground = computed(() => resolveGlobalUserPageBackground(ownerSettings.value))
  const showDefaultBackdrop = computed(() => !isThemeLoading.value && !pageBackground.value)
  const canvasColor = usePageCanvasColor(pageBackground, effectiveIsDark)
  const pageThemeVars = computed(() => ({
    ...getUserPageThemeCssVars(appearanceTheme.value, effectiveIsDark.value, canvasColor.value, {
      hasPageBackground: Boolean(pageBackground.value),
    }),
    '--vtsuru-page-canvas': buildSiteTokens(effectiveIsDark.value).canvas,
  }))
  const pageBackgroundVars = computed(() =>
    pageBackground.value ? getPageBackgroundCssVars(pageBackground.value, effectiveIsDark.value) : {},
  )
  const pageBackgroundClass = computed(() => ({
    'has-background': Boolean(pageBackground.value),
    'background-blur': pageBackground.value?.blurMode === 'background',
    'background-glass': pageBackground.value?.blurMode === 'glass',
  }))

  useGoogleFont(
    computed(() => (typeof appearanceTheme.value.fontFamily === 'string' ? appearanceTheme.value.fontFamily : undefined)),
  )
  usePublicUserCustomCss(ownerSettings, '.video-collect-page')

  return {
    effectiveIsDark,
    pageBackgroundClass,
    pageBackgroundVars,
    pageThemeVars,
    showDefaultBackdrop,
  }
}
