<script setup lang="ts">
import { ArrowUpRight, BookOpen, LogIn, Radio } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import OBSComponentStoreView from '@/apps/obs-store/pages/OBSComponentStoreView.vue'
import { getObsComponentById, obsComponentList } from '@/apps/obs-store/registry'
import { resolveObsStoreRoute } from '@/apps/obs-store/useObsStoreNavigation'
import vtb from '@/assets/svgs/ic_vtuber.svg'
import RegisterAndLogin from '@/domains/auth/RegisterAndLogin.vue'
import { usePublicPageSeo } from '@/domains/user-page/runtime/seo'
import ThemeToggleButton from '@/shared/components/ThemeToggleButton.vue'
import { firstQueryValue } from '@/shared/obs/obsUrl'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

const route = useRoute()
const router = useRouter()

const authDialogOpen = ref(false)
const authPromptReason = ref<string | undefined>()

const selectedComponent = computed(() => {
  const slug = firstQueryValue(route.query.component || route.query.active).trim()
  const item = getObsComponentById(slug)
  return item?.manageComponent && item.status !== 'planned' ? item : null
})

const seoTitle = computed(() =>
  selectedComponent.value
    ? `${selectedComponent.value.name} · OBS 组件商店 · VTsuru`
    : 'OBS 组件商店 · 免登录在线试玩 · VTsuru',
)

const availableComponentCount = obsComponentList.filter((item) => item.status !== 'planned').length

const seoDescription = computed(() =>
  selectedComponent.value
    ? `${selectedComponent.value.name}：${selectedComponent.value.shortDescription} 免登录在线交互试玩，登录后一键复制 OBS 浏览器源链接。`
    : `免登录在线试玩 VTsuru ${availableComponentCount} 款 OBS 直播组件：PNGtuber、3D 打字猫、物理大转盘、游戏手柄投屏、键鼠显示、耐久目标与事件播报。`,
)

const seoImage = computed(() => (typeof window !== 'undefined' ? `${window.location.origin}/docs-images/obs-store.png` : ''))

usePublicPageSeo({ title: seoTitle, description: seoDescription, image: seoImage })

function openAuthDialog(reason?: string) {
  authPromptReason.value = reason
  authDialogOpen.value = true
}

function handleAuthSuccess() {
  authDialogOpen.value = false
}

function goManageObsStore() {
  const component = selectedComponent.value?.id
  void router.push(resolveObsStoreRoute(component, true))
}
</script>

<template>
  <div class="min-h-screen bg-background text-foreground flex flex-col">
    <header class="sticky top-0 z-40 h-14 border-b border-border/80 bg-background/85 backdrop-blur-lg">
      <div class="mx-auto flex h-full w-full max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6">
        <div class="flex min-w-0 items-center gap-3">
          <RouterLink
            :to="{ name: 'index' }"
            class="inline-flex items-center gap-2 text-foreground no-underline shrink-0"
            aria-label="返回 VTsuru 首页"
          >
            <span class="flex size-8 items-center justify-center rounded-lg bg-brand/12 ring-1 ring-brand/25">
              <vtb class="size-5" />
            </span>
            <span class="text-sm font-bold tracking-tight">VTSURU</span>
          </RouterLink>
          <span
            aria-hidden="true"
            class="text-border"
          >
            /
          </span>
          <span class="truncate text-xs font-medium text-muted-foreground">
            {{ selectedComponent ? selectedComponent.name : 'OBS 组件商店' }}
          </span>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <Button
            variant="ghost"
            class="hidden md:inline-flex gap-1.5 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'docs-index' })"
          >
            <BookOpen class="size-3.5" />
            <span>文档</span>
          </Button>
          <Button
            variant="ghost"
            class="hidden md:inline-flex gap-1.5 text-muted-foreground hover:text-foreground"
            @click="router.push({ name: 'live-directory' })"
          >
            <Radio class="size-3.5" />
            <span>正在直播</span>
          </Button>
          <ThemeToggleButton variant="ghost" />
          <Button
            v-if="isLoggedIn"
            class="gap-1.5"
            @click="goManageObsStore"
          >
            <span>进入工作台</span>
            <ArrowUpRight class="size-3.5" />
          </Button>
          <Button
            v-else
            class="gap-1.5"
            @click="openAuthDialog('header')"
          >
            <LogIn class="size-3.5" />
            <span>登录 / 免费注册</span>
          </Button>
        </div>
      </div>
    </header>

    <main class="flex-1 min-w-0">
      <OBSComponentStoreView
        public-mode
        @request-login="openAuthDialog"
      />
    </main>

    <Dialog v-model:open="authDialogOpen">
      <DialogContent class="max-w-md p-4">
        <DialogHeader>
          <DialogTitle class="text-sm">登录 / 免费注册 VTsuru</DialogTitle>
          <DialogDescription class="text-xs">
            {{
              authPromptReason === 'copy_url' || authPromptReason === 'card_copy'
                ? '登录后即可保存组件配置，并生成可直接贴入 OBS 的浏览器源链接。'
                : '登录或免费注册后即可云端同步 OBS 组件配置并解锁全部直播工具。'
            }}
          </DialogDescription>
        </DialogHeader>
        <div class="py-1">
          <RegisterAndLogin
            closable
            initial-tab="register"
            @close="authDialogOpen = false"
            @success="handleAuthSuccess"
          />
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
