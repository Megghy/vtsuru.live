<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { isDevAutoLoginSuppressed, isLoadingAccount, useAccount } from '@/api/account'
import { cookie } from '@/api/auth'
import { useLoadingBarStore } from '@/app/store/useLoadingBarStore'
import BrandLoader from '@/shared/components/BrandLoader.vue'
import { useDialog, useLoadingBar, useMessage, useNotification } from '@/shared/utils'

const accountInfo = useAccount()
const route = useRoute()

// 在父组件 setup 顶层同步注入全局依赖，避免子组件比父组件 onMounted 更早读取时缺失
window.$loadingBar = useLoadingBar()
window.$message = useMessage()
window.$notification = useNotification()
window.$dialog = useDialog()
useLoadingBarStore().setLoadingBar(window.$loadingBar)

const routeLayout = computed(() =>
  route.matched.reduce<NonNullable<typeof route.meta.layout>>(
    (current, record) => record.meta.layout ?? current,
    'none',
  ),
)

const isTransparentRoute = computed(() => {
  if (route.matched.length === 0) {
    return typeof document !== 'undefined' && document.documentElement.classList.contains('transparent-shell')
  }
  return routeLayout.value === 'obs' || Boolean(route.meta.transparent)
})

const isWorkspaceRoute = computed(() => {
  if (route.matched.length > 0) {
    if (route.name === 'live-dashboard') return true
    return routeLayout.value === 'manage' || routeLayout.value === 'client' || routeLayout.value === 'open-live'
  }
  if (typeof window === 'undefined') return false
  const pathname = window.location.pathname
  if (pathname === '/org/join') return false
  return (
    pathname === '/manage' ||
    pathname.startsWith('/manage/') ||
    pathname === '/org' ||
    pathname.startsWith('/org/') ||
    pathname === '/client' ||
    pathname.startsWith('/client/') ||
    pathname === '/open-live' ||
    pathname.startsWith('/open-live/') ||
    pathname === '/live-dashboard'
  )
})

const hasAuthQueryToken = computed(() => {
  if (!route.query.token) return false
  if (route.matched.length > 0) {
    return route.name !== 'join' && route.name !== 'org-join'
  }
  if (typeof window === 'undefined') return true
  return window.location.pathname !== '/join' && window.location.pathname !== '/org/join'
})

const hasPendingDevAutoLogin = computed(
  () =>
    import.meta.env.DEV &&
    !isDevAutoLoginSuppressed() &&
    Boolean(
      import.meta.env.VITE_DEV_LOGIN_TOKEN?.trim() ||
        (import.meta.env.VITE_DEV_LOGIN_NAME?.trim() && import.meta.env.VITE_DEV_LOGIN_PASSWORD),
    ),
)

// 仅在显式携带账号 token 登录，或进入依赖站内账号会话的工作台布局时阻塞等待账号回包；
// 公开主页（/@:id）、首页、文档、商店及 OBS 浮层直接渲染，不因已登录 cookie 串行等待鉴权而白屏。
const requiresAccountGate = computed(() => {
  if (hasAuthQueryToken.value) return true
  if (!cookie.value?.cookie && !hasPendingDevAutoLogin.value) return false
  return isWorkspaceRoute.value
})

const shouldWaitAccount = computed(() => requiresAccountGate.value && isLoadingAccount.value && !(accountInfo.value.id > 0))
</script>

<template>
  <div
    v-if="shouldWaitAccount"
    class="flex-center min-h-screen w-full"
  >
    <BrandLoader
      v-if="!isTransparentRoute"
      size="lg"
      show-wordmark
    />
  </div>
  <slot v-else />
</template>
