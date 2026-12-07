<script setup lang="ts">
import WindowWrench20Filled from '@vicons/fluent/es/WindowWrench20Filled'
import ChevronBackOutline from '@vicons/ionicons5/es/ChevronBackOutline'
import ChevronForwardOutline from '@vicons/ionicons5/es/ChevronForwardOutline'
import ColorPaletteOutline from '@vicons/ionicons5/es/ColorPaletteOutline'
import HeartOutline from '@vicons/ionicons5/es/HeartOutline'
import Home from '@vicons/ionicons5/es/Home'
import Moon from '@vicons/ionicons5/es/Moon'
import Sunny from '@vicons/ionicons5/es/Sunny'
import { useElementSize, useMediaQuery } from '@vueuse/core'
import { IdCard } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import { ThemeType } from '@/api/client-types'
import { getPublicStreamerFanCardConfig, type PublicStreamerFanCardConfig } from '@/api/fanProfile'
import { useFollowingStates } from '@/api/following'
import type { ResponseUserInfo } from '@/api/generated/model'
import { WORKSPACE_LABELS, useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import FanCardSubmitDialog from '@/apps/user/components/FanCardSubmitDialog.vue'
import {
  fetchBiliProfile,
  fetchPublicUserInfo,
  fetchUserPagesSettingsByUserId,
} from '@/apps/user-page/api'
import { getPageBackgroundCssVars, getUserPageThemeCssVars, resolvePageBackground } from '@/apps/user-page/background'
import { inspectCustomCss } from '@/apps/user-page/block/customHtmlRuntime'
import { isWidePageLayout } from '@/apps/user-page/block/pageLayout'
import { validateRenderableBlockPageProject } from '@/apps/user-page/block/schema'
import { usePageCanvasColor } from '@/apps/user-page/canvasColor'
import ImmersivePageDock from '@/apps/user-page/components/ImmersivePageDock.vue'
import {
  getEnabledUserFunctions,
  isUserFeatureEnabled,
  USER_FEATURE_DEFINITIONS,
} from '@/apps/user-page/featureNavigation'
import { useGoogleFont } from '@/apps/user-page/googleFonts'
import { resolveUserPageNavIcon } from '@/apps/user-page/pageIcons'
import { resolveUserPageNavLabel, resolveUserPageTitle } from '@/apps/user-page/pageTitle'
import { providePublicUserPageRuntime } from '@/apps/user-page/runtime/context'
import { consumeDraftPreview } from '@/apps/user-page/runtime/draftPreview'
import { reportPublicPageError } from '@/apps/user-page/runtime/observability'
import { clearUserPageRuntimeCache } from '@/apps/user-page/runtime/query'
import { usePublicPageSeo } from '@/apps/user-page/runtime/seo'
import '@/apps/user-page/site-templates/surfaces.css'
import SiteTemplateEffects from '@/apps/user-page/site-templates/SiteTemplateEffects.vue'
import SiteTemplateShell from '@/apps/user-page/site-templates/SiteTemplateShell.vue'
import {
  getSiteTemplate,
  mergeThemeWithSiteTemplate,
  resolveSiteTemplateId,
} from '@/apps/user-page/site-templates/registry'
import { resolvePageThemeIsDark } from '@/apps/user-page/theme'
import { getUserPageAppearanceOverrides } from '@/apps/user-page/themeConfig'
import type { BiliProfile, BiliProfileStatus, UserPagesSettings } from '@/apps/user-page/types'
import FollowButton from '@/components/common/FollowButton.vue'
import RegisterAndLogin from '@/components/RegisterAndLogin.vue'
import { provideThemeScope } from '@/shared/config/theme/scope'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Separator } from '@/shared/ui/separator'
import { Spin } from '@/shared/ui/spin'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { cycleThemeType, getThemeTypeLabel, isDarkMode, NavigateToNewTab, setForcedThemeMode } from '@/shared/utils'
import { useBiliAuth } from '@/store/useBiliAuth'
import logoUrl from '@/svgs/ic_vtuber.svg?url'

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
    useAuth.isAuthed
      ? { name: 'bili-user-points' }
      : { name: 'bili-auth', query: { redirect: route.fullPath } },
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

type UserNavItem = {
  key: string
  label: string
  icon: any
  to?: any
  disabled?: boolean
  disabledReason?: string
}

type UserNavGroup = {
  key: string
  label: string
  items: UserNavItem[]
}

const navGroups = shallowRef<UserNavGroup[]>([])
const userPagesSettings = ref<UserPagesSettings | null>(null)
const publicCustomCss = computed(() => {
  const css = userPagesSettings.value?.customCss
  if (typeof css !== 'string' || !css.trim()) return ''
  const result = inspectCustomCss(css)
  return result.issues.length ? '' : result.css
})
let customCssElement: HTMLStyleElement | null = null

function syncPublicCustomCss(css: string) {
  customCssElement?.remove()
  customCssElement = null
  if (!css) return
  customCssElement = document.createElement('style')
  customCssElement.dataset.vtsuruUserCustomCss = 'true'
  customCssElement.textContent = css
  document.head.append(customCssElement)
}

watch(publicCustomCss, syncPublicCustomCss, { immediate: true })

function retryPublicPage() {
  reloadVersion.value++
}

providePublicUserPageRuntime({
  settings: userPagesSettings,
  status: loadStatus,
  error: loadError,
  retry: retryPublicPage,
})

const activeMenuKey = computed(() => {
  const name = route.name?.toString()
  if (name === 'user-page') {
    const slug = route.params.pageSlug
    if (typeof slug === 'string' && slug.length) return `user-page:${slug}`
  }
  return name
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

const seoTitle = computed(() => {
  if (loadStatus.value === 'not-found') return '用户页面不存在 · VTSURU'
  if (loadStatus.value === 'error') return '用户页面加载失败 · VTSURU'
  const pageLabel = pageSlugTitle.value || String(route.meta.title || '主页')
  return userInfo.value ? `${pageLabel} · ${userInfo.value.name} · VTSURU` : `${pageLabel} · VTSURU`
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
  if (userInfo.value) return `${userInfo.value.name} 的 VTSURU 公开主页`
  return 'VTSURU 公开用户页面'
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
const USERPAGE_HOST_CLASS = 'vtsuru-userpage-host'

onMounted(() => {
  document.documentElement.classList.add(USERPAGE_HOST_CLASS)
  if (window.innerWidth < 768) siderCollapsed.value = true
})

onBeforeUnmount(() => {
  document.documentElement.classList.remove(USERPAGE_HOST_CLASS)
  clearUserPageRuntimeCache()
  customCssElement?.remove()
  customCssElement = null
  setForcedThemeMode(null)
})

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

function updateMenuOptions() {
  if (!userInfo.value) {
    navGroups.value = []
    return
  }
  const baseItems: UserNavItem[] = [{ label: '主页', key: 'user-index', icon: Home, to: { name: 'user-index' } }]

  const enabledFunctions = getEnabledUserFunctions(userInfo.value)
  baseItems.push(
    ...USER_FEATURE_DEFINITIONS.filter(
      (feature) => feature.key !== 'forum' && isUserFeatureEnabled(feature, enabledFunctions),
    ).map((feature) => ({
      label: feature.label,
      key: feature.routeName,
      icon: feature.icon,
      to: { name: feature.routeName },
    })),
  )

  const pages = userPagesSettings.value?.pages ?? {}
  const pageItems = Object.entries(pages)
    .filter(([, cfg]) => (cfg as any)?.navVisible !== false)
    .map(([slug, cfg]) => ({
      slug,
      title: resolveUserPageNavLabel(slug, cfg),
      order: typeof (cfg as any)?.navOrder === 'number' ? (cfg as any).navOrder : 0,
      icon: resolveUserPageNavIcon((cfg as any)?.navIcon),
    }))
    .toSorted((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
    .map((it) => ({
      label: it.title,
      key: `user-page:${it.slug}`,
      icon: it.icon,
      to: { name: 'user-page', params: { id: route.params.id, pageSlug: it.slug } },
    })) as UserNavItem[]

  const groups: UserNavGroup[] = []
  if (baseItems.length) groups.push({ key: 'user-core', label: '导航', items: baseItems })
  if (pageItems.length) groups.push({ key: 'user-pages', label: '页面', items: pageItems })

  navGroups.value = groups
}

async function requestBiliUserData(user: ResponseUserInfo, signal: AbortSignal) {
  if (!user.biliId) {
    biliProfileStatus.value = 'empty'
    return
  }
  biliProfileStatus.value = 'loading'
  try {
    const profile = await fetchBiliProfile(user.biliId, signal)
    if (signal.aborted) return
    if (profile) {
      biliUserInfo.value = profile
      biliProfileStatus.value = 'ready'
    } else {
      biliUserInfo.value = null
      biliProfileStatus.value = 'empty'
    }
  } catch (cause) {
    if (!signal.aborted) {
      biliProfileStatus.value = 'error'
      reportPublicPageError(cause, 'bili-profile')
    }
  }
}

async function loadPublicUser(userId: string | string[] | undefined, signal: AbortSignal) {
  loadStatus.value = 'loading'
  loadError.value = null
  userInfo.value = null
  userPagesSettings.value = null
  biliUserInfo.value = null
  biliProfileStatus.value = 'idle'
  navGroups.value = []

  if (!userId || Array.isArray(userId)) {
    loadStatus.value = 'not-found'
    return
  }

  let fetchedUserInfo: ResponseUserInfo | undefined
  try {
    fetchedUserInfo = (await fetchPublicUserInfo(userId, { signal })) ?? undefined
  } catch (cause) {
    if (signal.aborted) return
    reportPublicPageError(cause, 'user')
    loadError.value = cause instanceof Error ? cause : new Error(String(cause))
    loadStatus.value = 'error'
    return
  }
  if (signal.aborted) return
  if (!fetchedUserInfo) {
    loadStatus.value = 'not-found'
    return
  }

  userInfo.value = fetchedUserInfo
  try {
    userPagesSettings.value =
      consumeDraftPreview(route.query.draftPreview, fetchedUserInfo.id) ??
      (await fetchUserPagesSettingsByUserId(fetchedUserInfo.id, { signal }))
  } catch (cause) {
    if (signal.aborted) return
    reportPublicPageError(cause, 'settings')
    loadError.value = cause instanceof Error ? cause : new Error(String(cause))
    loadStatus.value = 'error'
    return
  }
  if (signal.aborted) return

  updateMenuOptions()
  loadStatus.value = 'ready'
  void requestBiliUserData(fetchedUserInfo, signal)
  void loadFanCardConfig(fetchedUserInfo.id)
}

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

watch(
  [() => route.params.id, () => route.query.draftPreview, () => reloadVersion.value],
  ([userId], _, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    void loadPublicUser(userId, controller.signal)
  },
  { immediate: true },
)

watch(
  () => userPagesSettings.value?.pages,
  () => {
    if (userInfo.value) updateMenuOptions()
  },
  { deep: true },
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
    class="center-container p-6"
  >
    <div class="flex-col-center gap-3">
      <Empty description="用户未找到或该用户暂未开启个人空间" />
      <Button @click="$router.push('/')"> 返回首页 </Button>
    </div>
  </div>

  <div
    v-else-if="loadStatus === 'error'"
    class="center-container p-6"
  >
    <div class="flex-col-center gap-3">
      <div class="text-base font-semibold">页面加载失败</div>
      <div class="text-xs text-muted-foreground">网络暂时不可用或服务发生异常，请稍后重试</div>
      <Button @click="retryPublicPage"> 重新加载 </Button>
    </div>
  </div>

  <div
    v-else
    class="page-root"
    :class="[layoutPageBgClass, { 'page-root--immersive': isImmersiveCustomPage }]"
    :data-site-template="activeSiteTemplateId"
    :data-shell-mode="activeShellMode"
    :style="[layoutUiVars, layoutPageBgVars]"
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
      class="layout-header"
    >
      <div class="layout-header__inner">
        <div class="layout-header__left">
          <img
            class="layout-header__logo"
            :src="logoUrl"
            alt="VTSURU"
            decoding="async"
          />
          <span class="site-title font-bold">VTSURU</span>
          <span
            v-if="headerSubtitle"
            class="page-title text-muted-foreground text-xs"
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
            <component
              :is="effectiveIsDark ? Moon : Sunny"
              class="size-4"
            />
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
              <span v-if="isDesktop">关注管理</span>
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
    <div class="main-layout-body">
      <!-- 左侧边栏（仅经典侧栏壳层渲染） -->
      <aside
        v-if="!isImmersiveCustomPage && activeShellMode === 'classic-sidebar'"
        ref="sider"
        class="user-sider"
        :class="{ collapsed: siderCollapsed }"
        :style="{ width: siderCollapsed ? '56px' : '180px' }"
      >
        <div
          class="sider-shell"
          :class="{ collapsed: siderCollapsed }"
        >
          <div class="sider-top">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger as-child>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    class="sider-collapse-btn"
                    @click="siderCollapsed = !siderCollapsed"
                  >
                    <component
                      :is="siderCollapsed ? ChevronForwardOutline : ChevronBackOutline"
                      class="sider-collapse-icon"
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {{ siderCollapsed ? '展开侧栏' : '收起侧栏' }}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <!-- 用户头像和昵称 -->
          <div
            v-if="showSiderProfile"
            class="sider-profile"
          >
            <div class="flex-col-center">
              <Button
                v-if="siderAvatarUrl"
                variant="ghost"
                class="sider-avatar-button p-0 h-auto rounded-full hover:opacity-90"
                aria-label="前往用户B站主页"
                @click="NavigateToNewTab(`https://space.bilibili.com/${userInfo?.biliId}`)"
              >
                <Avatar
                  class="sider-avatar"
                  :class="{ 'streaming-avatar': userInfo?.streamerInfo?.isStreaming }"
                  :style="{ width: `${siderAvatarSize}px`, height: `${siderAvatarSize}px` }"
                >
                  <AvatarImage :src="siderAvatarUrl" />
                  <AvatarFallback>{{ userInfo?.name?.slice(0, 1) || 'U' }}</AvatarFallback>
                </Avatar>
                <img
                  v-if="siderPendantUrl && !siderCollapsed"
                  class="sider-avatar-pendant"
                  :src="siderPendantUrl"
                  alt=""
                  aria-hidden="true"
                  referrerpolicy="no-referrer"
                />
              </Button>
              <div
                v-if="siderWidth > 100"
                class="truncate max-w-full mt-1.5 flex items-center gap-1 text-xs font-medium"
              >
                <span class="truncate">{{ userInfo?.streamerInfo?.name || userInfo?.name }}</span>
                <span
                  v-if="userInfo?.streamerInfo?.isStreaming"
                  class="live-indicator-dot"
                  title="直播中"
                />
              </div>
            </div>
          </div>

          <div
            v-if="userInfo && !siderCollapsed"
            class="p-2 text-center space-y-1.5"
          >
            <FollowButton
              :user-id="userInfo.id"
              :following="follows.states.value[userInfo.id]?.isFollowing"
              :followers="follows.states.value[userInfo.id]?.followers"
              @changed="follows.refresh"
            />
            <Button
              v-if="fanCardConfig?.enableSelfCard && !isOwner"
              variant="outline"
              size="xs"
              class="w-full"
              @click="fanCardDialogOpen = true"
            >
              <IdCard class="size-3.5 mr-1 text-primary" />
              递交粉丝名片
            </Button>
            <div
              v-if="follows.error.value"
              class="text-[11px] text-destructive mt-1"
            >
              {{ follows.error.value }}
            </div>
          </div>

          <!-- 侧边栏加载状态 -->
          <div
            v-if="isLoading"
            class="sider-loading py-4 flex justify-center"
          >
            <Spin />
          </div>

          <Separator class="my-1.5" />

          <!-- 导航菜单 -->
          <div
            class="sider-scroll"
            :class="{ disabled: isLoading }"
          >
            <nav
              class="sider-nav"
              :class="{ collapsed: siderCollapsed }"
            >
              <template
                v-for="g in navGroups"
                :key="g.key"
              >
                <div class="nav-group">
                  <div
                    v-if="!siderCollapsed"
                    class="nav-group__header"
                  >
                    <span class="nav-group__label">{{ g.label }}</span>
                  </div>
                  <div class="nav-group__items">
                    <div
                      v-for="item in g.items"
                      :key="item.key"
                      class="nav-item-row"
                    >
                      <template v-if="!item.disabled && item.to">
                        <TooltipProvider v-if="siderCollapsed && !isMobileNav">
                          <Tooltip>
                            <TooltipTrigger as-child>
                              <RouterLink
                                :to="item.to"
                                class="nav-item"
                                :class="{ active: activeMenuKey === item.key }"
                                :aria-label="item.label"
                              >
                                <component
                                  :is="item.icon"
                                  class="nav-item__icon"
                                />
                              </RouterLink>
                            </TooltipTrigger>
                            <TooltipContent side="right">
                              {{ item.label }}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>

                        <RouterLink
                          v-else
                          :to="item.to"
                          class="nav-item"
                          :class="{ active: activeMenuKey === item.key }"
                          :aria-label="siderCollapsed ? item.label : undefined"
                        >
                          <component
                            :is="item.icon"
                            class="nav-item__icon"
                          />
                          <span
                            v-if="!siderCollapsed"
                            class="nav-item__label"
                          >
                            {{ item.label }}
                          </span>
                        </RouterLink>
                      </template>

                      <template v-else>
                        <TooltipProvider v-if="siderCollapsed && !isMobileNav">
                          <Tooltip>
                            <TooltipTrigger as-child>
                              <div class="nav-item nav-item--disabled">
                                <component
                                  :is="item.icon"
                                  class="nav-item__icon"
                                />
                              </div>
                            </TooltipTrigger>
                            <TooltipContent side="right">
                              {{ item.disabledReason || item.label }}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>

                        <div
                          v-else
                          class="nav-item nav-item--disabled"
                          :title="item.disabledReason || item.label"
                        >
                          <component
                            :is="item.icon"
                            class="nav-item__icon"
                          />
                          <span
                            v-if="!siderCollapsed"
                            class="nav-item__label"
                          >
                            {{ item.label }}
                          </span>
                        </div>
                      </template>
                    </div>
                  </div>
                </div>
              </template>
            </nav>
          </div>

          <!-- 侧边栏底部链接 -->
          <div
            v-if="siderWidth > 150"
            class="sider-footer"
          >
            <div class="flex-col-center gap-1.5 w-full text-xs text-muted-foreground">
              <span class="footer-text flex items-center gap-1">
                有更多功能建议请
                <a
                  href="/feedback"
                  target="_blank"
                  class="text-primary hover:underline text-[11px]"
                >
                  反馈
                </a>
              </span>
              <Separator class="my-0.5" />
              <span class="footer-text">
                <a
                  href="/about"
                  target="_blank"
                  class="text-primary hover:underline text-[11px]"
                >
                  关于本站
                </a>
              </span>
            </div>
          </div>
        </div>
      </aside>

      <!-- 右侧内容区域布局容器 -->
      <div class="content-layout-container">
        <!-- 全局加载动画 (覆盖内容区) -->
        <div
          v-if="isLoading"
          class="loading-container flex justify-center items-center py-24"
        >
          <Spin />
        </div>
        <!-- 实际内容区域 (加载完成且找到用户时显示) -->
        <div
          v-else-if="loadStatus === 'ready' && userInfo"
          class="viewer-scroll"
        >
          <div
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

  <!-- 注册/登录弹窗 -->
  <Dialog v-model:open="registerAndLoginModalVisiable">
    <DialogContent class="max-w-md p-4">
      <DialogHeader>
        <DialogTitle class="text-sm">注册 / 登录</DialogTitle>
      </DialogHeader>
      <div class="flex flex-col gap-3 py-2">
        <Alert
          size="sm"
          class="bg-primary/5 border-primary/20"
        >
          <AlertDescription>
            <div class="text-center text-xs">
              查积分、订单、棉花糖、投稿与点播记录，发一条 B 站弹幕即可一键登录。
            </div>
            <div class="flex justify-center mt-2">
              <Button @click="openAudienceEntry">
                {{ useAuth.isAuthed ? '进入用户中心' : 'B 站弹幕一键登录' }}
              </Button>
            </div>
          </AlertDescription>
        </Alert>

        <RegisterAndLogin
          closable
          @close="registerAndLoginModalVisiable = false"
        />
      </div>
    </DialogContent>
  </Dialog>

  <FanCardSubmitDialog
    v-model:open="fanCardDialogOpen"
    :streamer-id="userInfo?.id"
    :streamer-name="userInfo?.streamerInfo?.name || userInfo?.name"
    :streamer-avatar="siderAvatarUrl"
    :self-card-prompt="fanCardConfig?.selfCardPrompt"
  />
</template>

<style lang="stylus" scoped>
:root {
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
  transition: background-color 0.3s ease, border-color 0.3s ease;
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
}

.layout-header__logo {
  height: 24px;
  width: 24px;
}

.page-root {
  min-height: 100vh;
  background-color: var(--background);
  transition: background-color 0.3s ease;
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
.page-root.bg-host .user-sider {
  background-color: var(--card);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.page-root.bg-host.glass .layout-header,
.page-root.bg-host.glass .user-sider {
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
  height: calc(100vh - var(--vtsuru-header-height));
  background-color: var(--popover, var(--background));
  border-right: 1px solid var(--border, var(--border));
  transition: width 0.2s ease;
  z-index: 35;
  flex-shrink: 0;
}

.sider-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.sider-top {
  display: flex;
  justify-content: flex-end;
  padding: 8px;
}

.sider-collapse-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  color: var(--muted-foreground, var(--muted-foreground));
  display: flex;
  align-items: center;
  justify-content: center;
}

.sider-collapse-btn:hover {
  background-color: var(--brand-soft, var(--accent));
}

.sider-collapse-icon {
  width: 16px;
  height: 16px;
}

.sider-profile {
  padding: 8px;
}

.sider-avatar-button {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  position: relative;
  display: inline-block;
}

.sider-avatar-pendant {
  position: absolute;
  top: -15%;
  left: -15%;
  width: 130%;
  height: 130%;
  pointer-events: none;
}

.live-indicator-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #ef4444;
  display: inline-block;
}

.sider-scroll {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
}

.sider-nav {
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nav-group__header {
  padding: 4px 8px;
  font-size: 11px;
  color: var(--muted-foreground, var(--muted-foreground));
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  text-decoration: none;
  color: var(--muted-foreground, var(--muted-foreground));
  font-size: 13px;
  transition: all 0.15s ease;
}

.nav-item:hover {
  background-color: var(--brand-soft, var(--accent));
  color: var(--foreground, var(--foreground));
}

.nav-item.active {
  background-color: var(--brand-soft, var(--accent));
  color: var(--brand, var(--primary));
  font-weight: 500;
}

.nav-item--disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.nav-item__icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

/* 折叠状态下侧边栏元素水平居中对齐 */
.user-sider.collapsed .sider-top {
  justify-content: center;
  padding: 8px 0;
}

.user-sider.collapsed .sider-profile {
  display: flex;
  justify-content: center;
  padding: 8px 0;
}

.user-sider.collapsed .nav-item,
.sider-nav.collapsed .nav-item {
  justify-content: center;
  padding: 8px 0;
  gap: 0;
}

.user-sider.collapsed .nav-item__icon,
.sider-nav.collapsed .nav-item__icon {
  margin: 0 auto;
}

.sider-footer {
  padding: 8px;
  border-top: 1px solid var(--border, var(--border));
}

.content-layout-container {
  flex: 1;
  min-width: 0;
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
  min-height: 100%;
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
