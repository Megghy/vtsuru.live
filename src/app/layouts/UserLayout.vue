<script setup lang="ts">
import { useElementSize, useMediaQuery } from '@vueuse/core'
import {
  Heart as HeartOutline,
  IdCard,
  Moon,
  Palette as ColorPaletteOutline,
  PanelsTopLeft as WindowWrench20Filled,
  Sun as Sunny,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import { ThemeType } from '@/api/client-types'
import { getPublicStreamerFanCardConfig, type PublicStreamerFanCardConfig } from '@/api/fanProfile'
import { useFollowingStates } from '@/api/following'
import type { ResponseUserInfo } from '@/api/generated/model'
import { WORKSPACE_LABELS, useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import FanCardSubmitDialog from '@/apps/user/components/FanCardSubmitDialog.vue'
import logoUrl from '@/assets/svgs/ic_vtuber.svg?url'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { buildCssAssetVars } from '@/domains/user-page/block/customHtmlRuntime'
import ImmersivePageDock from '@/domains/user-page/components/ImmersivePageDock.vue'
import { resolveUserPageTitle } from '@/domains/user-page/pageTitle'
import { providePublicUserPageRuntime } from '@/domains/user-page/runtime/context'
import { useLayeredThemeVars, usePublicUserCustomCss } from '@/domains/user-page/runtime/customCss'
import { resetPageDebugState, updatePageDebugState } from '@/domains/user-page/runtime/pageDebug'

import '@/domains/user-page/site-templates/surfaces.css'
import { clearUserPageRuntimeCache } from '@/domains/user-page/runtime/query'
import { usePublicPageSeo } from '@/domains/user-page/runtime/seo'
import SiteTemplateEffects from '@/domains/user-page/site-templates/SiteTemplateEffects.vue'
import SiteTemplateShell from '@/domains/user-page/site-templates/SiteTemplateShell.vue'
import type { BiliProfile, BiliProfileStatus, UserPagesSettings } from '@/domains/user-page/types'
import BrandLoader from '@/shared/components/BrandLoader.vue'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { setForcedThemeMode } from '@/shared/utils'

import PublicPagePromoFooter from './user-layout/PublicPagePromoFooter.vue'
import UserLoginDialog from './user-layout/UserLoginDialog.vue'
import UserSidebarContent from './user-layout/UserSidebarContent.vue'
import { useUserLayoutNavigation } from './user-layout/useUserLayoutNavigation'
import { useUserLayoutTheme } from './user-layout/useUserLayoutTheme'
import { watchUserLayoutProfile } from './user-layout/watchUserLayoutProfile'

// --- 响应式状态和常量 ---
const route = useRoute()
const router = useRouter()
const accountInfo = useAccount()
const useAuth = useBiliAuth()
const { lastWorkspace, enterLastWorkspace } = useManageWorkspace()

// 路由参数
const id = computed(() => route.params.id)

// 主题设置
const themeType = usePersistedStorage<ThemeType>('Settings.Theme', ThemeType.Auto)

// 用户和页面状态
const userInfo = ref<ResponseUserInfo | null>(null)
const isOwner = computed(() => {
  if (!accountInfo.value?.id || !userInfo.value?.id) return false
  return accountInfo.value.id === userInfo.value.id
})
const follows = useFollowingStates(() => (userInfo.value ? [userInfo.value.id] : []))
const biliUserInfo = ref<BiliProfile | null>(null)
const biliProfileStatus = ref<BiliProfileStatus>('idle')
const loadStatus = ref<'idle' | 'loading' | 'not-found' | 'error' | 'ready'>('idle')
const loadError = ref<Error | null>(null)
const isPreview = ref(false)
const reloadVersion = ref(0)
const isLoading = computed(() => loadStatus.value === 'idle' || loadStatus.value === 'loading')

// UI 控制状态
const registerAndLoginModalVisiable = ref(false)
const fanCardConfig = ref<PublicStreamerFanCardConfig | null>(null)
const fanCardDialogOpen = ref(false)

async function loadFanCardConfig(streamerId: number) {
  try {
    const res = await getPublicStreamerFanCardConfig(streamerId)
    if (res.code === 200 && res.data) {
      fanCardConfig.value = res.data
    }
  } catch {
    fanCardConfig.value = null
  }
}

async function openAudienceEntry() {
  registerAndLoginModalVisiable.value = false
  await useAuth.sessionReady
  void router.push(
    useAuth.isAuthed ? { name: 'bili-user-points' } : { name: 'bili-auth', query: { redirect: route.fullPath } },
  )
}
const sider = ref()
const { width: siderWidth } = useElementSize(sider)
const isDesktop = useMediaQuery('(min-width: 768px)')
const isMobileNav = useMediaQuery('(max-width: 520px)')
const siderCollapsed = usePersistedStorage<boolean>('Settings.UserSiderCollapsed', !isDesktop.value)
const siderAvatarSize = computed(() => (siderCollapsed.value ? 34 : 42))

const siderAvatarUrl = computed(() => {
  if (!userInfo.value?.biliId) return ''
  return userInfo.value.streamerInfo?.faceUrl || biliUserInfo.value?.face || ''
})
const siderPendantUrl = computed(() => {
  if (!userInfo.value?.biliId) return ''
  return biliUserInfo.value?.pendant?.image_enhance || biliUserInfo.value?.pendant?.image || ''
})
const showSiderProfile = computed(() => {
  if (!userInfo.value) return false
  if (siderAvatarUrl.value) return true
  return !siderCollapsed.value && !!userInfo.value.streamerInfo
})

const userPagesSettings = ref<UserPagesSettings | null>(null)
const customCssAssetVars = computed(() => buildCssAssetVars(userPagesSettings.value?.customCssAssets))

function retryPublicPage() {
  reloadVersion.value++
}

providePublicUserPageRuntime({
  settings: userPagesSettings,
  status: loadStatus,
  error: loadError,
  retry: retryPublicPage,
})

const headerSubtitle = computed(() => {
  if (isLoading.value) return '加载中...'
  if (route.name === 'user-page') return pageSlugTitle.value || ((route.meta.title as string) ?? '')
  return (route.meta.title as string) ?? ''
})

const userPageSlug = computed(() => {
  const v = route.params.pageSlug
  return typeof v === 'string' && v.length ? v : undefined
})

const { navGroups, activeMenuKey, updateMenuOptions } = useUserLayoutNavigation(route, userInfo, userPagesSettings)

const {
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
} = useUserLayoutTheme({
  route,
  userPageSlug,
  settings: userPagesSettings,
  themeType,
  isLoading,
})

const ROUTE_PAGE_KEYS: Record<string, string> = {
  'user-index': 'home',
  'user-songList': 'song-list',
  'user-questionBox': 'question-box',
  'user-schedule': 'schedule',
  'user-goods': 'goods',
  'user-checkin': 'check-in',
  'user-queue': 'queue',
  'user-video-collect': 'video-collect',
  'user-forum': 'forum',
  'user-forum-topic-detail': 'forum',
  'user-page': 'custom',
}

const currentPublicPageKey = computed(() => ROUTE_PAGE_KEYS[String(route.name ?? '')] ?? 'home')

useLayeredThemeVars(
  '.page-root',
  () => ({
    ...layoutUiVars.value,
    ...layoutPageBgVars.value,
  }),
  'vtsuruPublicThemeDefaults',
)

const { issues: publicCustomCssIssues } = usePublicUserCustomCss(
  userPagesSettings,
  '.page-root',
  () => currentUserPageConfig.value?.customCss,
)

watch(
  [
    userInfo,
    currentPublicPageKey,
    userPageSlug,
    currentUserPageMode,
    activeSiteTemplateId,
    activeShellMode,
    effectiveIsDark,
    isPreview,
    loadStatus,
    publicCustomCssIssues,
  ],
  () => {
    updatePageDebugState({
      streamerId: userInfo.value?.id ?? null,
      streamerName: userInfo.value?.name ?? '',
      page: currentPublicPageKey.value,
      slug: userPageSlug.value ?? null,
      mode: currentUserPageMode.value ?? null,
      siteTemplate: activeSiteTemplateId.value,
      shellMode: activeShellMode.value,
      theme: effectiveIsDark.value ? 'dark' : 'light',
      isLive: Boolean(userInfo.value?.streamerInfo?.isStreaming),
      isPreview: isPreview.value,
      status: loadStatus.value,
      cssIssues: publicCustomCssIssues.value,
    })
  },
  { immediate: true },
)
const seoTitle = computed(() => {
  if (loadStatus.value === 'not-found') return '用户页面不存在 · VTsuru'
  if (loadStatus.value === 'error') return '用户页面加载失败 · VTsuru'
  const pageLabel = pageSlugTitle.value || String(route.meta.title || '主页')
  return userInfo.value ? `${pageLabel} · ${userInfo.value.name} · VTsuru` : `${pageLabel} · VTsuru`
})

const pageSlugTitle = computed(() => {
  const name = route.name?.toString()
  if (name === 'user-index') return currentUserPageConfig.value?.title?.trim() || '主页'
  if (name !== 'user-page') return ''
  return resolveUserPageTitle(currentUserPageConfig.value) || '页面'
})

const seoDescription = computed(() => {
  const pageDescription = currentUserPageConfig.value?.description?.trim()
  if (pageDescription) return pageDescription
  if (userInfo.value) return `${userInfo.value.name} 的 VTsuru 公开主页`
  return 'VTsuru 公开主页'
})

const seoImage = computed(() => {
  const cfg = currentUserPageConfig.value as Record<string, any> | null
  const filePath = typeof cfg?.ogImageFile?.path === 'string' ? cfg.ogImageFile.path.trim() : ''
  if (filePath) return filePath
  const rawUrl = typeof cfg?.ogImageUrl === 'string' ? cfg.ogImageUrl.trim() : ''
  if (rawUrl) return rawUrl
  return siderAvatarUrl.value || ''
})

usePublicPageSeo({ title: seoTitle, description: seoDescription, image: seoImage })

const USERPAGE_HOST_CLASS = 'vtsuru-userpage-host'

onMounted(() => {
  document.documentElement.classList.add(USERPAGE_HOST_CLASS)
  if (window.innerWidth < 768) siderCollapsed.value = true
})

onBeforeUnmount(() => {
  subpageAnim?.cancel()
  subpageAnim = null
  document.documentElement.classList.remove(USERPAGE_HOST_CLASS)
  clearUserPageRuntimeCache()
  setForcedThemeMode(null)
})

onUnmounted(() => {
  resetPageDebugState()
})

watch(
  [() => route.query['fan-card'], () => loadStatus.value],
  ([fanCardParam, status]) => {
    if (fanCardParam === '1' && status === 'ready') {
      fanCardDialogOpen.value = true
      const nextQuery = { ...route.query }
      delete nextQuery['fan-card']
      void router.replace({ query: nextQuery })
    }
  },
  { immediate: true },
)

watchUserLayoutProfile({
  route,
  userInfo,
  userPagesSettings,
  biliUserInfo,
  biliProfileStatus,
  loadStatus,
  loadError,
  isPreview,
  reloadVersion,
  clearMenuOptions: () => {
    navGroups.value = []
  },
  updateMenuOptions,
  loadFanCardConfig,
})

watch(
  () => userPagesSettings.value?.pages,
  () => {
    if (userInfo.value) updateMenuOptions()
  },
  { deep: true },
)

const loadingLabel = computed(() => userInfo.value?.streamerInfo?.name || userInfo.value?.name || undefined)
const loadingSublabel = computed(() => {
  const raw = id.value
  if (typeof raw === 'string' && raw.trim()) return `@${raw.trim()}`
  return '正在载入主页'
})
const loadingAvatarUrl = computed(() => siderAvatarUrl.value || userInfo.value?.faceUrl || undefined)

const viewerContentEl = useTemplateRef<HTMLElement>('viewerContentEl')
let subpageAnim: Animation | null = null

watch(
  () => route.path,
  async (nextPath, prevPath) => {
    if (!prevPath || nextPath === prevPath || loadStatus.value !== 'ready') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    await nextTick()
    const el = viewerContentEl.value
    if (!el || typeof el.animate !== 'function') return
    subpageAnim?.cancel()
    subpageAnim = el.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 6px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: 190,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    )
  },
)

function scrollToTop() {
  const container = isMobileNav.value ? window : document.querySelector('.viewer-scroll')
  if (container) {
    container.scrollTo({ top: 0, behavior: 'smooth' })
  }
}
</script>

<template>
  <div
    v-if="loadStatus === 'not-found'"
    class="center-container p-6 vtsuru-starting-fade"
  >
    <div class="flex-col-center gap-3">
      <Empty description="用户未找到或该用户暂未开启个人空间" />
      <Button @click="$router.push('/')"> 返回首页 </Button>
    </div>
  </div>

  <div
    v-else-if="loadStatus === 'error'"
    class="center-container p-6 vtsuru-starting-fade"
  >
    <div class="flex-col-center gap-3">
      <div class="text-base font-semibold">页面加载失败</div>
      <div class="text-xs text-muted-foreground">网络暂时不可用或服务发生异常，请稍后重试</div>
      <Button @click="retryPublicPage"> 重新加载 </Button>
    </div>
  </div>

  <div
    v-else
    class="user-layout-stage"
  >
    <Transition name="user-veil-fade">
      <div
        v-if="isLoading"
        class="user-loading-veil"
      >
        <BrandLoader
          size="lg"
          :label="loadingLabel"
          :sublabel="loadingSublabel"
          :avatar-url="loadingAvatarUrl"
          :avatar-fallback="loadingLabel"
          show-wordmark
        />
      </div>
    </Transition>

    <div
      v-if="loadStatus === 'ready' && userInfo"
      class="page-root page-root--ready"
      :class="[layoutPageBgClass, { 'page-root--immersive': isImmersiveCustomPage }]"
      data-vtsuru-part="root"
      :data-theme="effectiveIsDark ? 'dark' : 'light'"
      :data-vtsuru-page="currentPublicPageKey"
      :data-vtsuru-slug="userPageSlug || undefined"
      :data-vtsuru-live="userInfo.streamerInfo?.isStreaming ? 'online' : 'offline'"
      :data-vtsuru-preview="isPreview ? 'true' : undefined"
      :data-site-template="activeSiteTemplateId"
      :data-shell-mode="activeShellMode"
      :style="customCssAssetVars"
    >
    <SiteTemplateEffects :template-id="activeSiteTemplateId" />

    <!-- 非经典侧栏整站模板导航壳 -->
    <SiteTemplateShell
      v-if="!isImmersiveCustomPage && activeShellMode !== 'classic-sidebar'"
      :template-id="activeSiteTemplateId"
      :shell-mode="activeShellMode"
      :user-info="userInfo"
      :bili-info="biliUserInfo"
      :nav-groups="navGroups"
      :active-menu-key="activeMenuKey"
      :is-owner="isOwner"
      :is-dark="effectiveIsDark"
      :theme-locked="pageThemeMode !== 'auto'"
      :theme-switch-title="themeSwitchTitle"
      :is-loading="isLoading"
      :is-logged-in="!!accountInfo?.id"
      :workspace-label="WORKSPACE_LABELS[lastWorkspace]"
      :follow-state="userInfo ? follows.states.value[userInfo.id] : undefined"
      :follow-error="follows.error.value"
      @toggle-theme="toggleUserTheme"
      @open-login="registerAndLoginModalVisiable = true"
      @open-builder="$router.push({ name: 'manage-userPageBuilder' })"
      @open-following="$router.push({ name: 'live-directory', query: { tab: 'following' } })"
      @open-workspace="enterLastWorkspace"
      @follow-changed="follows.refresh"
    />

    <!-- 经典顶部导航栏 -->
    <header
      v-if="!isImmersiveCustomPage && activeShellMode === 'classic-sidebar'"
      data-vtsuru-part="header"
      class="layout-header"
    >
      <div class="layout-header__inner">
        <div class="layout-header__left">
          <RouterLink
            :to="{ name: 'index' }"
            class="layout-header__brand"
            aria-label="返回 VTSURU 首页"
          >
            <img
              class="layout-header__logo"
              :src="logoUrl"
              alt="VTSURU"
              decoding="async"
            />
            <span class="site-title font-bold">VTSURU</span>
          </RouterLink>
          <span
            v-if="headerSubtitle"
            class="page-title text-muted-foreground text-xs truncate"
          >
            {{ headerSubtitle }}
          </span>
        </div>

        <div class="layout-header__right flex items-center gap-2">
          <!-- 主题切换开关 -->
          <Button
            v-if="fanCardConfig?.enableSelfCard && !isOwner"
            variant="outline"
            size="xs"
            @click="fanCardDialogOpen = true"
          >
            <IdCard
              class="size-3.5 text-primary"
              :class="{ 'mr-1': isDesktop }"
            />
            <span v-if="isDesktop">粉丝名片</span>
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            :disabled="isLoading || pageThemeMode !== 'auto'"
            :aria-label="themeSwitchTitle"
            @click="toggleUserTheme"
          >
            <Transition
              name="user-theme-icon"
              mode="out-in"
            >
              <component
                :is="effectiveIsDark ? Moon : Sunny"
                :key="effectiveIsDark ? 'dark' : 'light'"
                class="size-4"
              />
            </Transition>
          </Button>

          <!-- 已登录用户操作 -->
          <template v-if="accountInfo?.id">
            <Button
              v-if="isOwner"
              variant="outline"
              size="xs"
              aria-label="进入主页可视化装修与块配置"
              @click="$router.push({ name: 'manage-userPageBuilder' })"
            >
              <component
                :is="ColorPaletteOutline"
                class="size-4"
                :class="{ 'mr-1': isDesktop }"
              />
              <span v-if="isDesktop">装修主页</span>
            </Button>

            <Button
              variant="outline"
              size="xs"
              @click="$router.push({ name: 'live-directory', query: { tab: 'following' } })"
            >
              <component
                :is="HeartOutline"
                class="size-4"
                :class="{ 'mr-1': isDesktop }"
              />
              <span v-if="isDesktop">直播与关注</span>
            </Button>
            <Button
              size="xs"
              @click="enterLastWorkspace"
            >
              <component
                :is="WindowWrench20Filled"
                class="size-4"
                :class="{ 'mr-1': isDesktop }"
              />
              <span v-if="isDesktop">{{ WORKSPACE_LABELS[lastWorkspace] }}</span>
            </Button>
          </template>

          <!-- 纯 BiliAuth 观众操作 -->
          <Button
            v-else-if="useAuth.isAuthed"
            size="xs"
            @click="$router.push({ name: 'bili-user-points' })"
          >
            <component
              :is="WindowWrench20Filled"
              class="size-4"
              :class="{ 'mr-1': isDesktop }"
            />
            <span v-if="isDesktop">用户中心</span>
          </Button>

          <!-- 未登录用户操作 -->
          <Button
            v-else
            size="xs"
            @click="registerAndLoginModalVisiable = true"
          >
            注册 / 登录
          </Button>
        </div>
      </div>
    </header>

    <!-- 主体布局 (包含侧边栏和内容区) -->
    <div
      data-vtsuru-part="main"
      class="main-layout-body"
    >
      <!-- 左侧边栏（仅经典侧栏壳层渲染） -->
      <aside
        v-if="!isImmersiveCustomPage && activeShellMode === 'classic-sidebar'"
        ref="sider"
        data-vtsuru-part="sidebar"
        class="user-sider"
        :class="{ collapsed: siderCollapsed }"
      >
        <UserSidebarContent
          v-model:collapsed="siderCollapsed"
          :show-sider-profile="showSiderProfile"
          :sider-avatar-url="siderAvatarUrl"
          :sider-pendant-url="siderPendantUrl"
          :sider-avatar-size="siderAvatarSize"
          :sider-width="siderWidth"
          :user-info="userInfo"
          :show-fan-card="Boolean(fanCardConfig?.enableSelfCard && !isOwner)"
          :follow-state="userInfo ? follows.states.value[userInfo.id] : undefined"
          :follow-error="follows.error.value"
          :is-loading="isLoading"
          :is-mobile-nav="isMobileNav"
          :nav-groups="navGroups"
          :active-menu-key="activeMenuKey"
          @open-fan-card="fanCardDialogOpen = true"
          @follow-changed="follows.refresh"
        />
      </aside>

      <!-- 右侧内容区域布局容器 -->
      <div class="content-layout-container">
        <!-- 实际内容区域 (加载完成且找到用户时显示) -->
        <div class="viewer-scroll">
          <div
            ref="viewerContentEl"
            data-vtsuru-part="content"
            class="viewer-page-content"
            :class="[
              layoutContentBgClass,
              {
                'viewer-page-content--edge':
                  (route.name === 'user-index' && currentUserPageMode === 'legacy') || route.name === 'user-songList',
              },
            ]"
            :style="layoutContentBgVars"
          >
            <RouterView v-slot="{ Component, route: viewRoute }">
              <div
                v-if="viewRoute.meta.pageContainer !== 'none'"
                class="w-full mx-auto flex flex-col gap-[var(--vtsuru-page-spacing,16px)]"
                :class="{
                  'max-w-[var(--vtsuru-page-max-width,820px)]': !isImmersiveCustomPage && !isWideBlockPage,
                  'max-w-[var(--vtsuru-page-max-width,1140px)]': !isImmersiveCustomPage && isWideBlockPage,
                  '[--vtsuru-page-max-width:880px]': viewRoute.meta.pageWidth === 'md',
                  '[--vtsuru-page-max-width:1080px]': viewRoute.meta.pageWidth === 'lg',
                  '[--vtsuru-page-max-width:1440px]': viewRoute.meta.pageWidth === 'xl',
                }"
              >
                <KeepAlive :max="4">
                  <component
                    :is="Component"
                    :key="viewRoute.path"
                    :bili-info="biliUserInfo"
                    :bili-status="biliProfileStatus"
                    :user-info="userInfo"
                  />
                </KeepAlive>
              </div>
              <KeepAlive
                v-else
                :max="4"
              >
                <component
                  :is="Component"
                  :key="viewRoute.path"
                  :bili-info="biliUserInfo"
                  :bili-status="biliProfileStatus"
                  :user-info="userInfo"
                />
              </KeepAlive>
            </RouterView>
          </div>
        </div>
        <PublicPagePromoFooter
          v-if="!isImmersiveCustomPage"
          :streamer-id="userInfo?.id"
          :bili-room-id="userInfo?.biliRoomId"
          :is-owner="isOwner"
          :is-logged-in="Boolean(accountInfo?.id)"
        />
      </div>
    </div>
    <ImmersivePageDock
      v-if="isImmersiveCustomPage && loadStatus === 'ready'"
      :nav-groups="navGroups"
      :is-owner="isOwner"
      :page-slug="userPageSlug"
      :is-dark="effectiveIsDark"
      :theme-locked="pageThemeMode !== 'auto'"
      :theme-switch-title="themeSwitchTitle"
      @toggle-theme="toggleUserTheme"
    />
    </div>
  </div>

  <UserLoginDialog
    v-model:open="registerAndLoginModalVisiable"
    :is-audience-authed="useAuth.isAuthed"
    @open-audience="openAudienceEntry"
  />

  <FanCardSubmitDialog
    v-model:open="fanCardDialogOpen"
    :streamer-id="userInfo?.id"
    :streamer-name="userInfo?.streamerInfo?.name || userInfo?.name"
    :streamer-avatar="siderAvatarUrl"
    :self-card-prompt="fanCardConfig?.selfCardPrompt"
  />
</template>

<style lang="stylus" scoped>
.user-layout-stage {
  --vtsuru-header-height: 50px;
  --vtsuru-content-padding: 16px;
}

.center-container {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
}

.layout-header,
.page-root .layout-header,
.page-root.bg-host .layout-header {
  height: var(--vtsuru-header-height);
  padding: 0 12px;
  background-color: var(--popover, var(--background));
  border-bottom: 1px solid var(--border, var(--border));
  position: sticky !important;
  top: 0 !important;
  z-index: 40 !important;
  flex-shrink: 0;
}

.layout-header__inner {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.layout-header__left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.layout-header__brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  color: var(--foreground);
  text-decoration: none;
  border-radius: 6px;
  transition: opacity 0.15s ease;
}

.layout-header__brand:hover {
  opacity: 0.8;
}

.layout-header__brand:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}

.layout-header__logo {
  height: 24px;
  width: 24px;
}

.user-layout-stage {
  min-height: 100dvh;
  position: relative;
}

.user-loading-veil {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background-color: var(--background);
  color: var(--foreground);
}

.user-veil-fade-enter-active {
  transition: opacity 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.user-veil-fade-leave-active {
  pointer-events: none;
  transition:
    opacity 260ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.user-veil-fade-enter-from {
  opacity: 0;
}

.user-veil-fade-leave-to {
  opacity: 0;
  transform: scale(1.015);
}

.user-theme-icon-enter-active,
.user-theme-icon-leave-active {
  transition:
    opacity 150ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.user-theme-icon-enter-from {
  opacity: 0;
  transform: rotate(-40deg) scale(0.7);
}

.user-theme-icon-leave-to {
  opacity: 0;
  transform: rotate(40deg) scale(0.7);
}

.page-root--ready .viewer-page-content {
  animation: user-content-reveal 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.page-root--ready.bg-host::before {
  animation: user-bg-reveal 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes user-content-reveal {
  from {
    opacity: 0;
    transform: translate3d(0, 8px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@keyframes user-bg-reveal {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .user-veil-fade-enter-active,
  .user-veil-fade-leave-active,
  .user-theme-icon-enter-active,
  .user-theme-icon-leave-active {
    transition: none;
  }
  .page-root--ready .viewer-page-content,
  .page-root--ready.bg-host::before {
    animation: none;
  }
}

.page-root {
  min-height: 100vh;
  background-color: var(--background);
}

.page-root.bg-host {
  position: relative;
  background-color: transparent;
}

.page-root.bg-host::before {
  content: "";
  position: fixed;
  inset: 0;
  background-color: var(--user-page-bg-color, transparent);
  background-image: var(--user-page-bg-image, none);
  background-repeat: no-repeat;
  background-size: var(--user-page-bg-size, cover);
  background-position: center;
  transform: translateZ(0);
  pointer-events: none;
  z-index: 0;
}

.page-root.bg-host::after {
  content: "";
  position: fixed;
  inset: 0;
  background: var(--user-page-bg-scrim, transparent);
  pointer-events: none;
  z-index: 0;
}

.page-root.bg-host.bg-blur::before {
  inset: calc(-2 * var(--user-page-bg-blur, 0px));
  filter: blur(var(--user-page-bg-blur, 0px));
}

.page-root.bg-host > .main-layout-body {
  position: relative;
  z-index: 1;
}

.page-root.bg-host .main-layout-body,
.page-root.bg-host .content-layout-container {
  background-color: transparent;
}

.page-root.bg-host .layout-header,
.page-root.bg-host .user-sider,
.page-root.bg-host :deep(.public-page-promo-footer) {
  background-color: var(--card);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.page-root.bg-host.glass .layout-header,
.page-root.bg-host.glass .user-sider,
.page-root.bg-host.glass :deep(.public-page-promo-footer) {
  background-color: var(--glass-surface-bg, rgba(255, 255, 255, 0.55));
  backdrop-filter: blur(var(--user-page-bg-blur, 12px));
  -webkit-backdrop-filter: blur(var(--user-page-bg-blur, 12px));
}

.content-bg-host {
  position: relative;
  overflow: hidden;
  isolation: isolate;
}

.content-bg-host::before {
  content: "";
  position: absolute;
  inset: 0;
  background-color: var(--user-page-bg-color, transparent);
  background-image: var(--user-page-bg-image, none);
  background-repeat: no-repeat;
  background-size: var(--user-page-bg-size, cover);
  background-position: center;
  pointer-events: none;
  z-index: 0;
}

.content-bg-host::after {
  content: "";
  position: absolute;
  inset: 0;
  background: var(--user-page-bg-scrim, transparent);
  pointer-events: none;
  z-index: 0;
}

.content-bg-host.content-bg-blur::before {
  inset: calc(-2 * var(--user-page-bg-blur, 0px));
  filter: blur(var(--user-page-bg-blur, 0px));
}

.content-bg-host > * {
  position: relative;
  z-index: 1;
}

.main-layout-body {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.user-sider {
  position: sticky;
  top: var(--vtsuru-header-height);
  width: var(--vtsuru-sidebar-width, 180px);
  height: calc(100vh - var(--vtsuru-header-height));
  background-color: var(--popover, var(--background));
  border-right: 1px solid var(--border, var(--border));
  transition: width 0.2s ease;
  z-index: 35;
  flex-shrink: 0;
}

.user-sider.collapsed {
  width: var(--vtsuru-sidebar-collapsed-width, 56px);
}

.content-layout-container {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.viewer-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.viewer-page-content {
  flex: 1 0 auto;
  padding: var(--vtsuru-content-padding);
}

.viewer-page-content--edge {
  padding: 0;
  display: flex;
  flex-direction: column;
}

.page-root--immersive .viewer-page-content {
  min-height: 100dvh;
  padding: 0;
}

.page-root--immersive .main-layout-body,
.page-root--immersive .viewer-scroll,
.page-root--immersive .content-layout-container {
  min-width: 0;
  width: 100%;
}

.page-root--immersive .main-layout-body {
  min-height: 100dvh;
}

.page-root.bg-host > :deep(.immersive-dock) {
  position: fixed;
  z-index: 45;
}

@media (min-width: 769px) {
  .page-root {
    height: 100vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
}

@media (max-width: 768px) {
  .page-root.bg-host {
    height: auto;
    min-height: 100dvh;
    overflow: visible;
  }

  .main-layout-body {
    height: auto;
    min-height: calc(100dvh - var(--vtsuru-header-height));
    overflow: visible;
  }

  .viewer-scroll {
    overflow: visible;
  }

  .page-root.bg-host::before,
  .page-root.bg-host::after,
  .content-bg-host::before,
  .content-bg-host::after {
    position: fixed;
  }
}
</style>
