<script setup lang="ts">
import { BookOpen, Bot, ChevronLeft, ChevronRight, ExternalLink, House, LogOut, Menu, Radio, Search, Settings, SlidersHorizontal, UserPlus, UserRound } from 'lucide-vue-next'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { exitDemoMode, isDemoAccount, leaveDemoToRegister, useAccount } from '@/api/account'
import { useAssistantStore } from '@/domains/assistant/store/useAssistantStore'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { resolveAccountPublicRouteId } from '@/domains/user-page/publicLinks'
import NotificationsPopover from '@/apps/manage/components/NotificationsPopover.vue'
import { useManageShell } from '@/apps/manage/composables/useManageShell'
import { WORKSPACE_LABELS, useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import ThemeToggleButton from '@/shared/components/ThemeToggleButton.vue'
import { useCommandPalette } from '@/shared/composables/useCommandPalette'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Button } from '@/shared/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import logoUrl from '@/assets/svgs/ic_vtuber.svg?url'

const props = defineProps<{
  accountName?: string
}>()

const account = useAccount()
const biliAuth = useBiliAuth()
const displayName = computed(() => props.accountName || account.value.name || '账户')
const router = useRouter()
const route = useRoute()
const assistant = useAssistantStore()
const { isMobileSider, siderCollapsed, mobileSiderOpen, toggleSider } = useManageShell()
const { openPalette } = useCommandPalette()
const { workspace } = useManageWorkspace()

const toggleButtonIcon = computed(() => {
  if (isMobileSider.value) return Menu
  return siderCollapsed.value ? ChevronRight : ChevronLeft
})

const toggleButtonLabel = computed(() => {
  if (isMobileSider.value) return mobileSiderOpen.value ? '关闭导航菜单' : '打开导航菜单'
  return siderCollapsed.value ? '展开侧栏' : '收起侧栏'
})

const pageTitle = computed(() => {
  const title = route.meta?.title
  return typeof title === 'string' && title.trim() ? title : ''
})

function openAssistant() {
  assistant.open({
    routeName: route.name?.toString() ?? '',
    title: (route.meta?.title as string) ?? route.name?.toString() ?? '管理后台',
    path: route.path,
  })
}

const publicRouteId = computed(() => resolveAccountPublicRouteId(account.value))
const avatarUrl = computed(() =>
  account.value.isBiliVerified
    ? account.value.streamerInfo?.faceUrl || account.value.faceUrl || ''
    : account.value.faceUrl || '',
)

function handleLogout() {
  if (isDemoAccount.value) {
    exitDemoMode()
    return
  }
  void biliAuth.signOut()
}

function handleDemoRegister() {
  leaveDemoToRegister((to) => void router.push(to))
}

</script>

<template>
  <header
    class="h-[var(--vtsuru-header-height)] px-3 max-[600px]:px-2 flex-between gap-3 max-[600px]:gap-2 bg-card border-b border-border box-border"
  >
    <div class="min-w-0 flex items-center gap-2.5 max-[600px]:gap-1.5">
      <SimpleTooltip :content="toggleButtonLabel">
        <Button
          variant="outline"
          size="icon-xs"
          :aria-label="toggleButtonLabel"
          @click="toggleSider"
        >
          <component
            :is="toggleButtonIcon"
            class="size-4 block"
          />
        </Button>
      </SimpleTooltip>
      <img
        class="size-[22px] rounded-md shrink-0"
        :src="logoUrl"
        alt="VTSURU"
        decoding="async"
      />
      <div class="text-[15px] font-bold tracking-tight text-foreground whitespace-nowrap max-[600px]:hidden">
        VTSURU CENTER
      </div>
      <div
        class="py-0.5 px-1.5 rounded-md bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-bold whitespace-nowrap"
      >
        {{ WORKSPACE_LABELS[workspace] }}
      </div>
      <div
        v-if="pageTitle"
        class="min-w-0 text-xs leading-tight font-semibold text-foreground whitespace-nowrap truncate max-[600px]:hidden"
      >
        <span class="mr-1.5 text-muted-foreground font-normal">·</span>
        {{ pageTitle }}
      </div>
    </div>

    <div class="flex items-center gap-2.5 max-[600px]:gap-1.5 shrink-0">
      <SimpleTooltip content="快捷跳转与命令面板 (Ctrl+K)">
        <Button
          variant="outline"
          size="xs"
          class="gap-1.5 text-muted-foreground"
          aria-label="打开命令面板 (Ctrl+K)"
          @click="openPalette"
        >
          <Search class="size-3.5" />
          <span class="max-[750px]:hidden">搜索</span>
          <kbd
            class="max-[750px]:hidden pointer-events-none inline-flex h-4 select-none items-center rounded border bg-muted px-1 font-mono text-[10px] font-medium text-muted-foreground"
          >
            Ctrl+K
          </kbd>
        </Button>
      </SimpleTooltip>

      <Button
        variant="brand"
        size="xs"
        class="gap-1.5"
        aria-label="助手"
        @click="openAssistant"
      >
        <Bot class="size-3.5" />
        <span class="max-[600px]:hidden">助手</span>
      </Button>

      <NotificationsPopover v-if="workspace === 'streamer'" />

      <SimpleTooltip content="使用文档">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="使用文档"
          @click="router.push({ name: 'docs-index' })"
        >
          <BookOpen class="size-4" />
        </Button>
      </SimpleTooltip>

      <ThemeToggleButton />

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="xs" class="gap-1.5" :aria-label="displayName + '的账户菜单'">
            <Avatar class="size-5 shrink-0 border border-border/60">
              <AvatarImage
                v-if="avatarUrl"
                :src="avatarUrl"
                :alt="displayName"
                referrerpolicy="no-referrer"
              />
              <AvatarFallback class="bg-brand-soft text-brand text-[11px] font-semibold">
                {{ Array.from(displayName)[0] }}
              </AvatarFallback>
            </Avatar>
            <span class="max-w-28 truncate max-[750px]:hidden">{{ displayName }}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem @select="router.push({ name: 'manage-index' })"><House />控制台首页</DropdownMenuItem>
          <DropdownMenuItem @select="router.push({ name: 'manage-index', query: { tab: 'setting' } })"><SlidersHorizontal />主播功能与设置</DropdownMenuItem>
          <DropdownMenuItem @select="router.push({ name: 'bili-user-points' })"><UserRound />观众中心 / 积分</DropdownMenuItem>
          <DropdownMenuItem @select="router.push({ name: 'bili-user-settings' })"><Settings />观众账户设置</DropdownMenuItem>
          <DropdownMenuItem @select="router.push({ name: 'live-dashboard' })"><Radio />实时中控台</DropdownMenuItem>
          <DropdownMenuItem
            :disabled="!publicRouteId"
            @select="router.push({ name: 'user-index', params: { id: publicRouteId } })"
          >
            <ExternalLink />查看公开主页
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            v-if="isDemoAccount"
            @select="handleDemoRegister"
          >
            <UserPlus />注册账号
          </DropdownMenuItem>
          <DropdownMenuItem class="text-destructive" @select="handleLogout">
            <LogOut />{{ isDemoAccount ? '退出体验模式' : '退出登录' }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </header>
</template>
