<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { isLoadingAccount, useAccount } from '@/api/account'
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

const isTransparentRoute = computed(() => routeLayout.value === 'obs' || Boolean(route.meta.transparent))

// 仅在显式携带 token 登录，或进入依赖站内账号会话的工作台布局时阻塞等待账号回包；
// 公开主页（/@:id）、首页、文档、商店及 OBS 浮层直接渲染，不因已登录 cookie 串行等待鉴权而白屏。
const requiresAccountGate = computed(() => {
  if (route.query.token) return true
  if (!cookie.value?.cookie) return false
  if (route.name === 'live-dashboard') return true
  return routeLayout.value === 'manage' || routeLayout.value === 'client' || routeLayout.value === 'open-live'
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
