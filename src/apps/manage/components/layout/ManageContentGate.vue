<script setup lang="ts">
import { Info, Mail, MessageSquare } from 'lucide-vue-next'
import { computed, nextTick, onErrorCaptured, onUnmounted, ref, useTemplateRef, watch, watchEffect } from 'vue'
import type { RouteLocationNormalizedLoadedGeneric } from 'vue-router'
import { RouterView, useRoute } from 'vue-router'

import { logoutAccount } from '@/api/account'
import { postApiAccountSendVerifyEmail } from '@/api/generated/account/account'
import type { ResponseAccountInfo } from '@/api/generated/model'
import AccountSecurityPanel from '@/apps/account/components/AccountSecurityPanel.vue'
import ManageDanmakuStatusBanner from '@/apps/manage/components/event-fetcher/ManageDanmakuStatusBanner.vue'
import { useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import BrandLoader from '@/shared/components/BrandLoader.vue'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Separator } from '@/shared/ui/separator'
import { Tag } from '@/shared/ui/tag'
import { useMessage } from '@/shared/utils'

const props = defineProps<{
  accountInfo: ResponseAccountInfo
}>()

const message = useMessage()
const route = useRoute()
const canResendEmail = ref(false)
const countdownSeconds = ref(0)
const routeError = ref<string | null>(null)
const renderEpoch = ref(0)
const keepAliveNameSet = new Set<string>()
const keepAliveNames = ref<string[]>([])
const manageViewEl = useTemplateRef<HTMLElement>('manageViewEl')
let routeEnterAnim: Animation | null = null
let timer: ReturnType<typeof setInterval> | null = null

function syncKeepAliveComponents() {
  let changed = false
  for (const record of route.matched) {
    if (!record.meta?.keepAlive) continue
    const comp = record.components?.default as { name?: string; __name?: string } | undefined
    const name = comp?.name || comp?.__name
    if (name && !keepAliveNameSet.has(name)) {
      keepAliveNameSet.add(name)
      changed = true
    }
  }
  if (changed) {
    keepAliveNames.value = Array.from(keepAliveNameSet)
  }
}

function resolveRouteComponentKey(viewRoute: RouteLocationNormalizedLoadedGeneric) {
  // 非 keepAlive 路由按 path 区分实例，避免同页 query 同步（如 ?page= / ?tab=）触发整页卸载重载
  const baseKey = viewRoute.meta.keepAlive ? String(viewRoute.name ?? viewRoute.path) : viewRoute.path
  return `${baseKey}:${renderEpoch.value}`
}

watch(
  () => route.fullPath,
  () => {
    routeError.value = null
    syncKeepAliveComponents()
  },
  { immediate: true },
)

watch(
  () => route.path,
  async (nextPath, prevPath) => {
    if (!prevPath || nextPath === prevPath) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    await nextTick()
    const el = manageViewEl.value
    if (!el || typeof el.animate !== 'function') return
    routeEnterAnim?.cancel()
    routeEnterAnim = el.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 5px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: 165,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    )
  },
)

onErrorCaptured((err, _instance, info) => {
  console.error('[ManageContentGate] Route render error:', info, err)
  routeError.value = err instanceof Error ? err.message : String(err)
  return false
})

function retryRouteRender() {
  routeError.value = null
  renderEpoch.value += 1
}

const { workspace } = useManageWorkspace()
const isEmailWaitPreview = computed(() => {
  if (!('preview' in route.query)) return false
  const raw = route.query.preview
  const text = String(Array.isArray(raw) ? raw[0] : (raw ?? ''))
  return text === '' || text === '1' || text === 'email' || text === 'verify'
})
const displayEmail = computed(() => props.accountInfo.bindEmail || 'you@example.com')
const showDashboard = computed(
  () => workspace.value === 'streamer' && props.accountInfo.isEmailVerified && !isEmailWaitPreview.value,
)
const showBindEmail = computed(
  () => workspace.value === 'streamer' && !props.accountInfo.bindEmail && !isEmailWaitPreview.value,
)
const showEmailWait = computed(() => workspace.value === 'streamer' && !showDashboard.value && !showBindEmail.value)

function updateCountdown() {
  const remain = Math.max(0, Math.ceil(((props.accountInfo?.nextSendEmailTime ?? 0) - Date.now()) / 1000))
  countdownSeconds.value = remain
  canResendEmail.value = remain <= 0
}

function clearCountdownTimer() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

watchEffect(() => {
  if (isEmailWaitPreview.value) {
    clearCountdownTimer()
    canResendEmail.value = true
    return
  }
  if (props.accountInfo?.isEmailVerified === false) {
    updateCountdown()
    if (!timer) {
      timer = setInterval(updateCountdown, 1000)
    }
    return
  }
  clearCountdownTimer()
  canResendEmail.value = false
})

onUnmounted(() => {
  routeEnterAnim?.cancel()
  routeEnterAnim = null
  clearCountdownTimer()
})

async function resendEmail() {
  if (isEmailWaitPreview.value) {
    message.info('预览模式，不会发送邮件')
    return
  }
  try {
    const data = await postApiAccountSendVerifyEmail()
    if (data.code !== 200) {
      message.error(`发送失败: ${data.message}`)
      return
    }
    canResendEmail.value = false
    message.success('发送成功, 请检查你的邮箱. 如果没有收到, 请检查垃圾邮件')
    props.accountInfo.nextSendEmailTime = Date.now() + 1000 * 60
    updateCountdown()
  } catch (err) {
    console.error(err)
    message.error(`发送失败: ${String(err)}`)
  }
}
</script>

<template>
  <div class="content-gate flex flex-1 flex-col min-h-full">
    <RouterView
      v-if="showDashboard"
      v-slot="{ Component, route: viewRoute }"
    >
      <div
        class="manage-page"
        :class="viewRoute.meta.pageWidth ? `manage-page--${viewRoute.meta.pageWidth}` : undefined"
      >
        <ManageDanmakuStatusBanner v-if="viewRoute.meta.danmaku" />
        <Alert
          v-if="routeError"
          variant="destructive"
          class="my-4"
        >
          <AlertTitle>页面加载或渲染失败</AlertTitle>
          <AlertDescription class="mt-2 flex flex-col gap-3">
            <span class="text-xs break-all">{{ routeError }}</span>
            <div>
              <Button
                variant="outline"
                size="xs"
                @click="retryRouteRender"
              >
                重试渲染
              </Button>
            </div>
          </AlertDescription>
        </Alert>
        <div
          ref="manageViewEl"
          class="manage-page__view flex-1 min-w-0 flex flex-col"
        >
          <KeepAlive :include="keepAliveNames">
            <Suspense>
              <component
                :is="Component"
                v-if="Component && !routeError"
                :key="resolveRouteComponentKey(viewRoute)"
              />
              <template #fallback>
                <div class="flex-center min-h-[40vh] w-full">
                  <BrandLoader size="md" />
                </div>
              </template>
            </Suspense>
          </KeepAlive>
        </div>
      </div>
    </RouterView>

    <template v-else-if="showBindEmail">
      <div class="manage-page manage-page--md">
        <Alert
          variant="info"
          class="mb-3"
        >
          <AlertTitle>绑定邮箱后使用主播后台</AlertTitle>
          <AlertDescription>
            主播功能需要已验证的邮箱。绑定后我们会发送验证邮件，完成验证即可进入后台。
          </AlertDescription>
        </Alert>
        <AccountSecurityPanel />
      </div>
    </template>

    <template v-else-if="showEmailWait">
      <div class="manage-page manage-page--md manage-page--center flex-center p-6">
        <Card class="w-full max-w-lg p-6">
          <CardContent class="flex flex-col items-center text-center p-0 space-y-4">
            <div class="size-12 rounded-full bg-primary/10 flex-center text-primary">
              <Mail class="size-7" />
            </div>
            <div>
              <h2 class="text-lg font-semibold text-foreground">请查收验证邮件</h2>
              <p class="text-xs text-muted-foreground mt-1 max-w-sm">
                注册时已向
                <strong class="text-primary font-medium">{{ displayEmail }}</strong>
                发送验证链接，打开邮件中的链接即可进入后台
              </p>
            </div>

            <Alert
              variant="warning"
              class="text-left"
            >
              <Info class="size-4 shrink-0" />
              <AlertDescription class="ml-2">
                如果长时间未收到邮件，请检查垃圾邮件文件夹，或点击下方按钮重新发送
              </AlertDescription>
            </Alert>

            <div class="flex items-center gap-2 pt-2">
              <Button
                :disabled="!canResendEmail"
                class="gap-1.5"
                @click="resendEmail"
              >
                <Mail class="size-4" />
                重新发送验证邮件
              </Button>
              <Tag
                v-if="!canResendEmail"
                type="warning"
                round
              >
                {{ countdownSeconds }}s 后可重新发送
              </Tag>
            </div>

            <Separator class="my-4 w-4/5" />

            <Popconfirm
              positive-text="退出登录"
              negative-text="取消"
              @positive-click="logoutAccount"
            >
              <template #trigger>
                <Button
                  variant="outline"
                  class="gap-1.5"
                >
                  <MessageSquare class="size-4" />
                  切换账号
                </Button>
              </template>
              确定要登出当前账号吗？
            </Popconfirm>
          </CardContent>
        </Card>
      </div>
    </template>
  </div>
</template>
