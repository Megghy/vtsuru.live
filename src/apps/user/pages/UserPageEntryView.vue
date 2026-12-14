<script setup lang="ts">
import { computed, defineAsyncComponent, defineComponent, h, watch } from 'vue'
import { useRoute } from 'vue-router'

import type { ResponseUserInfo } from '@/api/generated/model'
import {
  getPageBackgroundCssVars,
  getUserPageThemeCssVars,
  resolveGlobalUserPageBackground,
  resolvePageBackground,
} from '@/domains/user-page/background'
import { validateRenderableBlockPageProject } from '@/domains/user-page/block/schema'
import { usePageCanvasColor } from '@/domains/user-page/canvasColor'
import { useGoogleFont } from '@/shared/fonts/googleFonts'
import { usePublicUserPageRuntime } from '@/domains/user-page/runtime/context'
import { reportPublicPageError } from '@/domains/user-page/runtime/observability'
import {
  loadBlockPageRenderer,
  loadContribPageRenderer,
  loadCustomPageRenderer,
} from '@/domains/user-page/runtime/preloadRenderer'
import {
  getSiteTemplate,
  mergeThemeWithSiteTemplate,
  resolveSiteTemplateId,
} from '@/domains/user-page/site-templates/registry'
import { resolvePageThemeIsDark } from '@/domains/user-page/theme'
import { pickUserPageThemeConfig, resolveGlobalUserPageTheme } from '@/domains/user-page/themeConfig'
import type { BiliProfile, BiliProfileStatus, UserPageConfig } from '@/domains/user-page/types'
import BrandLoader from '@/shared/components/BrandLoader.vue'
import { provideThemeScope } from '@/shared/config/theme/scope'
import { Button } from '@/shared/ui/button'
import { isDarkMode } from '@/shared/utils'

const AsyncRendererLoading = defineComponent({
  name: 'UserPageAsyncRendererLoading',
  setup() {
    return () => h('div', { class: 'flex-center min-h-[45vh] w-full' }, [h(BrandLoader, { size: 'md' })])
  },
})

const BlockPageRenderer = defineAsyncComponent({
  loader: loadBlockPageRenderer,
  loadingComponent: AsyncRendererLoading,
  delay: 120,
})
const CustomPageRenderer = defineAsyncComponent({
  loader: loadCustomPageRenderer,
  loadingComponent: AsyncRendererLoading,
  delay: 120,
})
const ContribPageRenderer = defineAsyncComponent({
  loader: loadContribPageRenderer,
  loadingComponent: AsyncRendererLoading,
  delay: 120,
})

const props = defineProps<{
  biliInfo: BiliProfile | undefined
  biliStatus?: BiliProfileStatus
  userInfo: ResponseUserInfo | undefined
}>()

const route = useRoute()
const { settings } = usePublicUserPageRuntime()
const pageSlug = computed(() => {
  const value = route.params.pageSlug
  return typeof value === 'string' && value.length ? value : undefined
})

const pageConfig = computed<UserPageConfig | null>(() => {
  if (!settings.value) return null
  return pageSlug.value ? (settings.value.pages?.[pageSlug.value] ?? null) : (settings.value.home ?? null)
})

const renderMode = computed(() => {
  if (!pageSlug.value) return pageConfig.value?.mode ?? 'legacy'
  return pageConfig.value?.mode ?? null
})

const blockValidation = computed(() => {
  if (renderMode.value !== 'block') return null
  return validateRenderableBlockPageProject(pageConfig.value?.block)
})

watch(blockValidation, (validation) => {
  if (validation?.ok === false) {
    reportPublicPageError(new Error(validation.issues.map((issue) => issue.message).join('; ')), 'render')
  }
})

const activeSiteTemplateId = computed(() => resolveSiteTemplateId(settings.value?.siteTemplate))
const activeSiteTemplate = computed(() => getSiteTemplate(activeSiteTemplateId.value))

const globalTheme = computed(() => resolveGlobalUserPageTheme(settings.value))

const contentTheme = computed(() => {
  const isSubpage = Boolean(pageSlug.value)
  const subpageBlockTheme =
    isSubpage && blockValidation.value?.ok
      ? (pickUserPageThemeConfig(blockValidation.value.project.theme) as Record<string, unknown>)
      : undefined
  const subpageTheme = isSubpage
    ? (pickUserPageThemeConfig(pageConfig.value?.theme) as Record<string, unknown>)
    : undefined
  return mergeThemeWithSiteTemplate(
    activeSiteTemplateId.value,
    globalTheme.value as Record<string, unknown>,
    subpageBlockTheme,
    subpageTheme,
  )
})

const mergedBlockProject = computed(() => {
  if (renderMode.value !== 'block') return null
  const validation = blockValidation.value
  if (!validation?.ok) return null
  return {
    ...validation.project,
    theme: contentTheme.value,
  }
})

const effectiveIsDark = computed(() => {
  const mode = contentTheme.value.pageThemeMode
  const resolved = mode === 'light' || mode === 'dark' ? mode : undefined
  return resolvePageThemeIsDark(resolved, isDarkMode.value)
})

useGoogleFont(computed(() => (typeof contentTheme.value.fontFamily === 'string' ? contentTheme.value.fontFamily : undefined)))

const pageBackground = computed(() => resolvePageBackground(pageConfig.value?.background))
const globalBackground = computed(() => resolveGlobalUserPageBackground(settings.value))
const blockBackground = computed(() =>
  blockValidation.value?.ok ? resolvePageBackground(blockValidation.value.project.theme) : null,
)
const visualBackground = computed(() => pageBackground.value ?? globalBackground.value ?? blockBackground.value)
const contentBackground = computed(() => (visualBackground.value?.coverSidebar ? null : visualBackground.value))
const canvasColor = usePageCanvasColor(visualBackground, effectiveIsDark)
const contentThemeVars = computed(() =>
  getUserPageThemeCssVars(contentTheme.value, effectiveIsDark.value, canvasColor.value, {
    hasPageBackground: Boolean(visualBackground.value),
  }),
)
const contentBackgroundVars = computed(() => {
  return contentBackground.value ? getPageBackgroundCssVars(contentBackground.value, effectiveIsDark.value) : {}
})
const mergedContentVars = computed(() => ({
  ...contentThemeVars.value,
  ...contentBackgroundVars.value,
}))
provideThemeScope(mergedContentVars)
const contentBackgroundClass = computed(() => ({
  'bg-host': !!contentBackground.value,
  'bg-blur': contentBackground.value?.blurMode === 'background',
}))
const indexTemplateComponent = computed(() => activeSiteTemplate.value.homeComponent)
const contentClass = computed(() => ({
  'glass-surface': contentBackground.value?.blurMode === 'glass',
}))
</script>

<template>
  <main
    class="min-h-screen font-[family-name:var(--vtsuru-page-font-family,inherit)]"
    :class="[contentBackgroundClass, contentClass]"
    :style="mergedContentVars"
  >
    <component
      :is="indexTemplateComponent"
      v-if="renderMode === 'legacy'"
      :user-info="userInfo"
      :bili-info="biliInfo"
    />

    <template v-else-if="renderMode === 'block'">
      <div
        v-if="blockValidation && !blockValidation.ok"
        class="flex-col-center p-12 text-center"
      >
        <div class="text-destructive font-semibold text-lg mb-2">页面配置错误</div>
        <div class="text-sm text-muted-foreground">该页面的发布配置无效，请联系页面所有者处理</div>
      </div>
      <BlockPageRenderer
        v-else-if="blockValidation?.ok && mergedBlockProject"
        :project="mergedBlockProject"
        :user-info="userInfo"
        :bili-info="biliInfo"
        :bili-status="biliStatus"
        :is-dark="effectiveIsDark"
        :canvas-color="canvasColor"
        :has-page-background="Boolean(visualBackground)"
      />
    </template>

    <ContribPageRenderer
      v-else-if="renderMode === 'contrib' && pageConfig?.contrib"
      :page="pageConfig.contrib"
      :user-info="userInfo"
      :bili-info="biliInfo"
    />

    <CustomPageRenderer
      v-else-if="renderMode === 'custom'"
      :config="pageConfig?.custom"
      :user-info="userInfo"
      :bili-info="biliInfo"
      :page-slug="pageSlug"
    />

    <div
      v-else-if="pageSlug"
      class="flex-col-center p-12 text-center"
    >
      <div class="text-3xl font-bold mb-2">404</div>
      <div class="text-lg font-medium mb-1">页面不存在</div>
      <div class="text-sm text-muted-foreground mb-4">该主播未配置此页面</div>
      <Button @click="$router.push({ name: 'user-index', params: { id: route.params.id } })"> 返回主页 </Button>
    </div>
  </main>
</template>

<style scoped>
.bg-host {
  position: relative;
  overflow: hidden;
}

.bg-host::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-color: var(--user-page-bg-color, transparent);
  background-image: var(--user-page-bg-image, none);
  background-repeat: no-repeat;
  background-position: center;
  background-size: var(--user-page-bg-size, cover);
  background-attachment: fixed;
}

.bg-host::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--user-page-bg-scrim, transparent);
}

.bg-host.bg-blur::before {
  inset: calc(-2 * var(--user-page-bg-blur, 0px));
  filter: blur(var(--user-page-bg-blur, 0px));
}

.bg-host > * {
  position: relative;
  z-index: 1;
}

.bg-host.glass-surface::after {
  background: var(--glass-surface-bg, color-mix(in srgb, var(--popover) 70%, transparent));
  backdrop-filter: blur(var(--user-page-bg-blur, 0px));
  -webkit-backdrop-filter: blur(var(--user-page-bg-blur, 0px));
}

.glass-surface {
  padding: 12px 0;
}

.glass-surface:not(.bg-host) {
  background: var(--glass-surface-bg, color-mix(in srgb, var(--popover) 70%, transparent));
  backdrop-filter: blur(var(--user-page-bg-blur, 0px));
  -webkit-backdrop-filter: blur(var(--user-page-bg-blur, 0px));
}

@media (prefers-reduced-transparency: reduce) {
  .bg-host.glass-surface::after,
  .glass-surface:not(.bg-host) {
    background: var(--popover);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}
</style>
