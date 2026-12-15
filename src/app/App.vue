<script setup lang="ts">
import { computed, defineAsyncComponent, watchEffect } from 'vue'
import { useRoute } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import AppBootstrapGate from '@/app/components/AppBootstrapGate.vue'
import AppDialogHost from '@/app/components/AppDialogHost.vue'
import GlobalCommandPalette from '@/app/components/GlobalCommandPalette.vue'
import GlobalLoadingBar from '@/app/components/GlobalLoadingBar.vue'
import BrandLoader from '@/shared/components/BrandLoader.vue'
import MessageLinkPreviewHost from '@/shared/components/MessageLinkPreviewHost.vue'
import { useAssistantStore } from '@/domains/assistant/store/useAssistantStore'
import { applyThemeCssVars, buildSiteTokens, getThemeCssVars } from '@/shared/config/theme'
import { provideThemeScope } from '@/shared/config/theme/scope'
import { MotionConfig } from '@/shared/motion'
import { Toaster } from '@/shared/ui/sonner'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { isDarkMode } from '@/shared/utils'

// 将大型布局组件改为异步组件，避免打入入口包
const ManageLayout = defineAsyncComponent(() => import('@/app/layouts/ManageLayout.vue'))
const UserLayout = defineAsyncComponent(() => import('@/app/layouts/UserLayout.vue'))
const ClientLayout = defineAsyncComponent(() => import('@/app/layouts/ClientLayout.vue'))
const OBSLayout = defineAsyncComponent(() => import('@/app/layouts/OBSLayout.vue'))
const OpenLiveLayout = defineAsyncComponent(() => import('@/app/layouts/OpenLiveLayout.vue'))
const AssistantModal = defineAsyncComponent(() => import('@/domains/assistant/components/AssistantModal.vue'))

const route = useRoute()
const assistantStore = useAssistantStore()

const layout = computed(() =>
  route.matched.reduce<NonNullable<typeof route.meta.layout>>(
    (current, record) => record.meta.layout ?? current,
    'none',
  ),
)

const pageTitle = computed(() => {
  const title = route.meta.title ? String(route.meta.title) : ''
  switch (layout.value) {
    case 'user':
      return `${title} · ${route.params.id} · VTsuru`
    case 'manage':
      return `${title} · 管理 · VTsuru`
    case 'open-live':
      return `${title} · 开放平台 · VTsuru`
    case 'obs':
      return `${title} · OBS · VTsuru`
    case 'client':
      return `${title} · 客户端 · VTsuru`
    default:
      return `${title} · VTsuru`
  }
})

const isTransparentShell = computed(() => {
  if (route.matched.length === 0 && typeof document !== 'undefined') {
    return document.documentElement.classList.contains('transparent-shell')
  }
  return layout.value === 'obs' || Boolean(route.meta.transparent)
})
const siteTokens = computed(() => buildSiteTokens(isDarkMode.value))
provideThemeScope(computed(() => getThemeCssVars(siteTokens.value)))
const shellStyle = computed(() => {
  if (isTransparentShell.value) return { height: '100%' }
  if (route.name === 'live-dashboard') return { height: '100dvh' }
  if (layout.value === 'user' || layout.value === 'none') return { minHeight: '100dvh' }
  return { height: '100dvh' }
})

watchEffect(() => {
  document.title = pageTitle.value
  const root = document.documentElement
  root.classList.toggle('dark', isDarkMode.value)
  root.classList.toggle('transparent-shell', isTransparentShell.value)
  applyThemeCssVars(siteTokens.value)
})
</script>

<template>
  <div
    :style="shellStyle"
    :class="['app-root text-foreground antialiased', { 'bg-background': !isTransparentShell }]"
  >
    <MotionConfig
      reduced-motion="user"
      :skip-animations="isTransparentShell"
    >
      <TooltipProvider :delay-duration="200">
      <GlobalLoadingBar v-if="!isTransparentShell" />
      <Suspense>
        <AppBootstrapGate>
          <div
            :style="shellStyle"
            class="app-shell w-full h-full"
          >
            <UserLayout v-if="layout === 'user'" />
            <ManageLayout v-else-if="layout === 'manage'" />
            <OpenLiveLayout v-else-if="layout === 'open-live'" />
            <OBSLayout v-else-if="layout === 'obs'" />
            <ClientLayout v-else-if="layout === 'client'" />
            <template v-else>
              <RouterView v-slot="{ Component, route: viewRoute }">
                <Transition
                  v-if="!isTransparentShell"
                  name="page-fade"
                  mode="out-in"
                >
                  <div
                    v-if="Component"
                    :key="viewRoute.path"
                    class="w-full"
                    :class="viewRoute.name === 'live-dashboard' ? 'h-full' : 'min-h-full'"
                  >
                    <component :is="Component" />
                  </div>
                </Transition>
                <component
                  :is="Component"
                  v-else
                />
              </RouterView>
            </template>
          </div>
        </AppBootstrapGate>
        <template #fallback>
          <div
            v-if="!isTransparentShell"
            class="flex-center min-h-screen"
          >
            <BrandLoader
              size="lg"
              show-wordmark
            />
          </div>
        </template>
      </Suspense>
      <AppDialogHost />
      <MessageLinkPreviewHost v-if="layout !== 'obs'" />
      <GlobalCommandPalette :disabled="layout === 'obs'" />
      <AssistantModal v-if="layout !== 'obs' && isLoggedIn && assistantStore.hasOpened" />
      <Toaster
        richColors
        position="top-right"
        :theme="isDarkMode ? 'dark' : 'light'"
      />
      </TooltipProvider>
    </MotionConfig>
  </div>
</template>

<style>
/* 重置浏览器默认 body margin: 否则满高(100vh)布局会被顶下 8px, 形成一圈白边 + 仅能滚几像素的页面级滚动条 */
html,
body {
  margin: 0;
  color: var(--foreground);
  background-color: var(--background);
}
body {
  font-size: 0.875rem;
  line-height: 1.5;
}

html.transparent-shell,
html.transparent-shell body {
  height: 100%;
  overflow: hidden;
  background-color: transparent;
}
html.transparent-shell #app {
  height: 100%;
}

:root {
  font-feature-settings:
    'liga' 1,
    'calt' 1;
  --vtsuru-header-height: 50px;
  --vtsuru-content-padding: 12px;
}

* {
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--foreground) 22%, transparent) transparent;
}

::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

::-webkit-scrollbar-track,
::-webkit-scrollbar-corner {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background-color: color-mix(in srgb, var(--foreground) 22%, transparent);
  border-radius: 999px;
}

::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in srgb, var(--foreground) 40%, transparent);
}

/* 全局选区与文本链接：使用品牌色作低饱和度 tint */
::selection {
  background: var(--brand-tint);
  color: var(--foreground);
}

a {
  color: var(--brand);
  text-decoration: none;
  transition: color 0.15s ease;
}
a:hover {
  color: var(--brand);
}

@supports (font-variation-settings: normal) {
  :root {
    font-family: InterVariable, 'Noto Sans SC', sans-serif;
  }
}

/* 进入和离开过渡的样式 */
.v-enter-from,
.v-leave-to {
  opacity: 0;
}
.v-enter-active,
.v-leave-active {
  transition: opacity 0.5s ease;
}
.v-enter-to,
.v-leave-from {
  opacity: 1;
}

.bounce-enter-active {
  animation: bounce 0.3s;
}
.bounce-leave-active {
  animation: bounce 0.3s reverse;
}

@keyframes bounce {
  0% {
    transform: scale(1);
    opacity: 0;
  }
  60% {
    transform: scale(1.1);
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.scale-enter-active,
.scale-leave-active {
  transition: all 0.3s ease;
}
.scale-enter-from,
.scale-leave-to {
  opacity: 0;
  transform: scale(0.9);
}

.slide-enter-active,
.slide-leave-active {
  transition: all 0.5s ease-out;
}
.slide-enter-to {
  position: absolute;
  right: 0;
}
.slide-enter-from {
  position: absolute;
  right: -100%;
}
.slide-leave-to {
  position: absolute;
  left: -100%;
}
.slide-leave-from {
  position: absolute;
  left: 0;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.5s ease-out;
}
.slide-up-enter-to {
  position: absolute;
  top: 0;
}
.slide-up-enter-from {
  position: absolute;
  top: -100%;
}
.slide-up-leave-to {
  position: absolute;
  bottom: -100%;
}
.slide-up-leave-from {
  position: absolute;
  bottom: 0;
}

/* 主题切换 View Transitions API 圆形扩散过渡（仅作用于 theme-transition 态） */
html[data-theme-transition]::view-transition-old(root),
html[data-theme-transition]::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}

html[data-theme-transition]::view-transition-old(root) {
  z-index: 1;
}

html[data-theme-transition]::view-transition-new(root) {
  z-index: 9999;
}

/* 全站路由切换轻量过渡（GPU 合成层，遵循 prefers-reduced-motion） */
.page-fade-enter-active,
.page-fade-leave-active {
  transition:
    opacity 150ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.page-fade-enter-from {
  opacity: 0;
  transform: translate3d(0, 4px, 0);
}

.page-fade-leave-to {
  opacity: 0;
  transform: translate3d(0, -3px, 0);
}

/* 现代原生 @starting-style 浮层与渐显辅助 */
@supports (transition-behavior: allow-discrete) {
  .vtsuru-starting-fade {
    transition:
      opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    @starting-style {
      opacity: 0;
      transform: translate3d(0, 6px, 0);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .page-fade-enter-active,
  .page-fade-leave-active,
  .vtsuru-starting-fade {
    transition: none;
  }
  .page-fade-enter-from,
  .page-fade-leave-to {
    transform: none;
  }
}
</style>
