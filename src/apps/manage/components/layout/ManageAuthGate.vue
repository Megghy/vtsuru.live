<script setup lang="ts">
import { Eye } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { enterDemoMode, isLoadingAccount } from '@/api/account'
import HomeEmojiBackdrop from '@/apps/web/components/HomeEmojiBackdrop.vue'
import RegisterAndLogin from '@/domains/auth/RegisterAndLogin.vue'
import { currentAPIKey, setSelectedAPIKey } from '@/shared/config'
import BrandLoader from '@/shared/components/BrandLoader.vue'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { getUserErrorMessage, toast } from '@/shared/utils'
import { buildBiliAuthRoute } from '@/shared/utils/authRedirect'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import VtsuruLogo from '@/assets/svgs/ic_vtuber.svg?component'

const route = useRoute()
const router = useRouter()
const biliAuth = useBiliAuth()
const showAPISwitchDialog = ref(false)
const showSiteLogin = ref(false)
const enteringDemo = ref(false)
const isUserWorkspace = computed(() => route.meta.workspace === 'user')
const initialAuthTab = computed<'login' | 'register'>(() =>
  route.query.tab === 'register' ? 'register' : 'login',
)
const pending = computed(() => isLoadingAccount.value || (isUserWorkspace.value && !biliAuth.sessionLoaded))
let loadingTimer: number | null = null

watch(
  pending,
  (loading) => {
    if (loading) {
      showAPISwitchDialog.value = false
      loadingTimer = window.setTimeout(() => {
        if (pending.value && currentAPIKey.value === 'main') {
          showAPISwitchDialog.value = true
        }
      }, 3000)
      return
    }

    if (loadingTimer) {
      clearTimeout(loadingTimer)
      loadingTimer = null
    }
    showAPISwitchDialog.value = false
  },
  { immediate: true },
)

async function switchToBackupAPI() {
  await setSelectedAPIKey('failover')
  showAPISwitchDialog.value = false
  location.reload()
}

async function handleEnterDemo() {
  if (enteringDemo.value) return
  enteringDemo.value = true
  try {
    const res = await enterDemoMode()
    if (!res.ok) {
      toast.error(getUserErrorMessage(res.message, '暂时无法进入体验模式'))
    }
  } finally {
    enteringDemo.value = false
  }
}
</script>

<template>
  <main
    class="relative grid min-h-screen min-w-0 place-items-center box-border overflow-x-hidden py-12 px-5 isolation-isolate bg-background text-foreground max-[480px]:place-items-start max-[480px]:pt-6 max-[480px]:px-3 max-[480px]:pb-10"
  >
    <HomeEmojiBackdrop />

    <section
      v-if="!pending"
      class="relative z-1 w-[min(100%,520px)] min-w-0 grid gap-[18px]"
      aria-labelledby="auth-title"
    >
      <header class="text-center">
        <VtsuruLogo class="size-[72px] mx-auto text-[var(--brand)] max-[480px]:size-[58px]" />
        <p class="mt-3 mb-1.5 text-muted-foreground text-xs font-bold tracking-normal">VTSURU CENTER</p>
        <h1
          id="auth-title"
          class="m-0 text-foreground text-[28px] font-bold leading-tight tracking-tight"
        >
          {{ isUserWorkspace ? '观众个人中心' : '登录或创建账号' }}
        </h1>
        <p class="mt-2 mb-0 text-muted-foreground text-sm leading-relaxed text-center">
          {{
            isUserWorkspace
              ? '用B站发一条弹幕即可一键登录，查看积分、订单、提问箱、投稿与点播记录。'
              : '主播使用本站账号管理直播工具，观众可直接用B站弹幕一键登录。'
          }}
        </p>
      </header>

      <div
        v-if="isUserWorkspace"
        class="flex justify-center gap-2 flex-wrap"
      >
        <Button
          variant="brand"
          size="default"
          class="font-semibold"
          @click="router.push(buildBiliAuthRoute(route.fullPath))"
        >
          B站弹幕一键登录
        </Button>
        <Button
          v-if="!showSiteLogin"
          variant="ghost"
          size="default"
          @click="showSiteLogin = true"
        >
          使用账号密码登录
        </Button>
      </div>

      <div
        v-if="!isUserWorkspace || showSiteLogin"
        class="min-w-0 p-5 box-border border border-border rounded-lg bg-[color-mix(in_srgb,var(--popover)_94%,transparent)] shadow-[0_18px_52px_color-mix(in_srgb,var(--foreground)_10%,transparent)] backdrop-blur-md"
      >
        <RegisterAndLogin :initial-tab="initialAuthTab" />
      </div>

      <Alert
        v-if="!isUserWorkspace"
        class="bg-brand/5 border-brand/25"
      >
        <AlertTitle class="flex items-center gap-1.5">
          <Eye class="size-4 text-brand" />
          <span>想先看看后台功能？</span>
        </AlertTitle>
        <AlertDescription class="text-muted-foreground mt-1 space-y-2">
          <p>免注册进入只读体验后台，完整浏览歌单、日程、提问箱、积分商城、OBS 场景与数据分析等全部模块。</p>
          <div>
            <Button
              size="xs"
              variant="brand"
              :disabled="enteringDemo"
              @click="handleEnterDemo"
            >
              {{ enteringDemo ? '正在进入体验模式...' : '免注册体验后台' }}
            </Button>
          </div>
        </AlertDescription>
      </Alert>

      <Alert
        v-if="!isUserWorkspace"
        class="bg-muted/30 border-border"
      >
        <AlertTitle>不是主播？</AlertTitle>
        <AlertDescription class="text-muted-foreground mt-1 space-y-2">
          <p>查积分、订单、提问箱和投稿记录，用B站发一条弹幕即可一键登录。</p>
          <div>
            <Button
              size="xs"
              variant="outline"
              @click="router.push(buildBiliAuthRoute('/manage/user/points'))"
            >
              B站弹幕一键登录
            </Button>
          </div>
        </AlertDescription>
      </Alert>

      <Button
        variant="outline"
        as-child
        class="min-w-28 mx-auto"
      >
        <a href="/">回到主页</a>
      </Button>
    </section>

    <section
      v-else
      class="relative z-1 w-[min(100%,520px)] min-w-0 grid justify-items-center gap-5 p-7 box-border border border-border rounded-lg bg-[color-mix(in_srgb,var(--popover)_94%,transparent)] shadow-[0_18px_52px_color-mix(in_srgb,var(--foreground)_10%,transparent)] backdrop-blur-md"
      aria-live="polite"
    >
      <div class="py-6">
        <BrandLoader
          size="lg"
          sublabel="正在请求账户数据..."
        />
      </div>

      <Alert
        v-if="showAPISwitchDialog"
        class="w-full border-warning/50 bg-warning/10 text-warning-foreground"
      >
        <AlertTitle>加载时间较长</AlertTitle>
        <AlertDescription class="text-muted-foreground mt-1 space-y-2.5">
          <p>当前服务响应较慢，是否切换到备用线路？</p>
          <div class="flex justify-end gap-2">
            <Button
              size="xs"
              variant="ghost"
              @click="showAPISwitchDialog = false"
            >
              继续等待
            </Button>
            <Button
              size="xs"
              variant="brand"
              @click="switchToBackupAPI"
            >
              切换到备用线路
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </section>
  </main>
</template>
