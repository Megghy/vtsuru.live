<script setup lang="ts">
import { Cookie, Music, RefreshCw, Users } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import ClientPageHeader from '@/apps/client/components/ClientPageHeader.vue'
import FetcherLoginCard from '@/apps/client/components/fetcher/FetcherLoginCard.vue'
import BiliAccountManagerCard from '@/apps/client/components/settings/BiliAccountManagerCard.vue'
import NeteaseAccountCard from '@/apps/client/components/settings/NeteaseAccountCard.vue'
import { useBiliAccountManager } from '@/apps/client/store/useBiliAccountManager'
import { useBiliCookie } from '@/apps/client/store/useBiliCookie'
import { useNeteaseAccount } from '@/apps/client/store/useNeteaseAccount'
import { isTauri } from '@/shared/config'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'

const route = useRoute()
const router = useRouter()
const biliCookie = useBiliCookie()
const accountManager = useBiliAccountManager()
const neteaseAccount = useNeteaseAccount()
const inTauri = isTauri()

type TabKey = 'main' | 'pool' | 'music'

function resolveTabKey(val: unknown): TabKey {
  if (val === 'pool' || val === 'music' || val === 'main') return val
  return 'main'
}

// 从 query 确定默认激活的 tab
const activeTab = ref<TabKey>(resolveTabKey(route.query.tab))

watch(
  () => route.query.tab,
  (val) => {
    if (val === 'pool' || val === 'main' || val === 'music') {
      activeTab.value = val
    }
  },
)

onMounted(() => {
  if (!neteaseAccount.initialized) {
    void neteaseAccount.refreshStatus(false)
  }
})

function onTabChange(val: string | number) {
  const next = resolveTabKey(val)
  activeTab.value = next
  void router.replace({
    query: {
      ...route.query,
      tab: next,
    },
  })
}

// 批量检测所有账号（主号 + 多账号池 + 音乐凭据）
const isCheckingAll = ref(false)
async function handleCheckAll() {
  if (isCheckingAll.value) return
  isCheckingAll.value = true
  try {
    const tasks: Array<Promise<unknown>> = [neteaseAccount.refreshStatus(true)]
    if (inTauri) {
      tasks.push(biliCookie.check(), accountManager.checkAllAccounts())
    }
    await Promise.allSettled(tasks)
  } finally {
    isCheckingAll.value = false
  }
}

const mainCookieBadge = computed(() => {
  if (!biliCookie.hasBiliCookie) {
    return {
      text: '主号未登录',
      class: 'border-destructive/40 text-destructive bg-destructive/10',
    }
  }
  if (biliCookie.isCookieValid) {
    return {
      text: `主号有效 (${biliCookie.userInfo?.name || '已登录'})`,
      class: 'border-emerald-500/40 text-emerald-600 bg-emerald-500/10',
    }
  }
  return {
    text: '主号需重新验证',
    class: 'border-amber-500/40 text-amber-600 bg-amber-500/10',
  }
})

const neteaseBadge = computed(() => {
  if (neteaseAccount.isLoggedIn) {
    return {
      text: `网易云有效 (${neteaseAccount.status.nickname || '已登录'})`,
      class: 'border-emerald-500/40 text-emerald-600 bg-emerald-500/10',
    }
  }
  if (neteaseAccount.status.loggedIn) {
    return {
      text: '网易云需重登',
      class: 'border-amber-500/40 text-amber-600 bg-amber-500/10',
    }
  }
  return {
    text: '网易云未登录',
    class: 'border-border text-muted-foreground bg-muted/40',
  }
})

const poolCountBadge = computed(() => {
  const count = accountManager.accounts.length
  return `${count} 个自动化账号`
})
</script>

<template>
  <div class="flex flex-col gap-3.5 client-readable pb-8">
    <!-- 标头卡片 -->
    <Card
      v-reveal="'section'"
      class="p-3"
    >
      <ClientPageHeader
        title="账号与凭据"
        description="统一管理主播 B 站主凭据、自动化多账号池以及本地音乐平台账号凭据"
      >
        <template #actions>
          <div class="flex items-center gap-2 flex-wrap justify-end">
            <Badge
              variant="outline"
              size="xs"
              :class="mainCookieBadge.class"
            >
              {{ mainCookieBadge.text }}
            </Badge>
            <Badge
              variant="outline"
              size="xs"
              :class="neteaseBadge.class"
            >
              {{ neteaseBadge.text }}
            </Badge>
            <Button
              variant="outline"
              size="xs"
              class="gap-1.5"
              :disabled="isCheckingAll"
              @click="handleCheckAll"
            >
              <RefreshCw
                class="size-3.5"
                :class="{ 'animate-spin': isCheckingAll }"
              />
              <span>一键巡检所有凭据</span>
            </Button>
          </div>
        </template>
      </ClientPageHeader>
    </Card>

    <Alert
      v-if="!inTauri"
      v-reveal="'fade'"
      variant="warning"
      size="sm"
    >
      <AlertDescription>
        当前处于网页模式，B 站账号扫码登录与本地直连巡检仅支持在桌面客户端中进行。
      </AlertDescription>
    </Alert>

    <!-- Tab 分页导航 -->
    <Tabs
      :model-value="activeTab"
      class="w-full mt-0.5"
      @update:model-value="onTabChange"
    >
      <TabsList class="grid w-full max-w-xl grid-cols-3">
        <TabsTrigger
          value="main"
          class="gap-1.5"
        >
          <Cookie class="size-3.5" />
          <span>主播主凭据</span>
        </TabsTrigger>
        <TabsTrigger
          value="pool"
          class="gap-1.5"
        >
          <Users class="size-3.5" />
          <span>多账号管理池</span>
          <span class="text-[10px] text-muted-foreground ml-1"> ({{ accountManager.accounts.length }}) </span>
        </TabsTrigger>
        <TabsTrigger
          value="music"
          class="gap-1.5"
        >
          <Music class="size-3.5" />
          <span>音乐平台凭据</span>
        </TabsTrigger>
      </TabsList>

      <!-- Tab 1: 主播主凭据 -->
      <TabsContent
        value="main"
        class="pt-3 space-y-3 mt-0"
      >
        <div
          v-reveal="'fade'"
          class="p-3 bg-muted/40 rounded-lg border border-border/60 text-xs text-muted-foreground flex items-center justify-between"
        >
          <div>
            <span class="font-medium text-foreground mr-1.5">主播核心凭据:</span>
            用于直播管理（开播/关播/改标题分区）、房间禁言、获取弹幕流以及本地 B 站音频检索与直解。
          </div>
          <Badge
            variant="outline"
            size="xs"
            class="border-border"
          >
            单例凭据
          </Badge>
        </div>

        <FetcherLoginCard
          v-reveal="'section'"
          class="client-readable"
        />
      </TabsContent>

      <!-- Tab 2: 多账号管理池 -->
      <TabsContent
        value="pool"
        class="pt-3 space-y-3 mt-0"
      >
        <div
          v-reveal="'fade'"
          class="p-3 bg-muted/40 rounded-lg border border-border/60 text-xs text-muted-foreground flex items-center justify-between"
        >
          <div>
            <span class="font-medium text-foreground mr-1.5">自动化账号池:</span>
            可添加任意多个 B 站账号，用于欢迎进场、感谢礼物、自动回复、定时弹幕等自动化操作的分流与代发。
          </div>
          <Badge
            variant="outline"
            size="xs"
            class="border-border"
          >
            {{ poolCountBadge }}
          </Badge>
        </div>

        <BiliAccountManagerCard v-reveal="'section'" />
      </TabsContent>

      <!-- Tab 3: 音乐平台凭据 -->
      <TabsContent
        value="music"
        class="pt-3 space-y-3 mt-0"
      >
        <div
          v-reveal="'fade'"
          class="p-3 bg-muted/40 rounded-lg border border-border/60 text-xs text-muted-foreground flex items-center justify-between"
        >
          <div>
            <span class="font-medium text-foreground mr-1.5">本机音乐凭据:</span>
            登录个人音乐平台账号后，点歌搜索、高音质播流、歌词下载及私密歌单导入将优先走本机直连，不占用全站公共凭据。
          </div>
          <Badge
            variant="outline"
            size="xs"
            class="border-border"
          >
            本地加密存储
          </Badge>
        </div>

        <NeteaseAccountCard v-reveal="'section'" />
      </TabsContent>
    </Tabs>
  </div>
</template>
