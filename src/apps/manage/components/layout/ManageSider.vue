<script setup lang="ts">
import {
  ArrowLeftRight,
  Bookmark,
  Check,
  ChevronsUpDown,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Info as Info24Filled,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Monitor,
  MoreHorizontal,
  Palette,
  Settings,
  SlidersHorizontal,
  UserPlus,
  Users,
} from 'lucide-vue-next'
import { createReusableTemplate } from '@vueuse/core'
import { computed, ref, toRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import type { ResponseAccountInfo } from '@/api/generated/model'
import { fetchUserUnclaimedGrantCount, userUnclaimedGrantCount } from '@/api/point-grants'
import ManageSiderCustomizeSheet from '@/apps/manage/components/layout/ManageSiderCustomizeSheet.vue'
import WorkspaceSwitch from '@/apps/manage/components/layout/WorkspaceSwitch.vue'
import {
  type ManageNavGroupKey,
  type ManageNavItem,
  useManageNavigation,
} from '@/apps/manage/composables/useManageNavigation'
import { useManageShell } from '@/apps/manage/composables/useManageShell'
import { useManageWorkspace } from '@/apps/manage/composables/useManageWorkspace'
import { COMMUNITY_INFO } from '@/shared/config/community'
import { usePersistedStorage } from '@/shared/storage/persist'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Sheet, SheetContent } from '@/shared/ui/sheet'
import { SimpleTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { copyToClipboard, useMessage } from '@/shared/utils'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const props = defineProps<{
  accountInfo: ResponseAccountInfo
}>()

const [DefineSiderBody, ReuseSiderBody] = createReusableTemplate()
const [DefineNavRowActions, ReuseNavRowActions] = createReusableTemplate<{
  item: ManageNavItem
  inHiddenSection?: boolean
}>()
const [DefineNavItemRow, ReuseNavItemRow] = createReusableTemplate<{
  item: ManageNavItem
  inHiddenSection?: boolean
}>()

const message = useMessage()
const route = useRoute()
const router = useRouter()
const biliAuth = useBiliAuth()
const { workspace } = useManageWorkspace()
const { isMobileSider, siderCollapsed, mobileSiderOpen } = useManageShell()
const {
  isBiliVerified,
  userItems,
  streamerItems,
  streamerItemMap,
  siderStreamerGroups,
  favoriteMenuItems,
  isFavorite,
  isHidden,
  toggleFavorite,
  setItemHidden,
  recordRecent,
} = useManageNavigation(toRef(props, 'accountInfo'))

const collapsed = computed(() => !isMobileSider.value && siderCollapsed.value)
const siderWidth = 212
const siderCollapsedWidth = 56

const quickActions = [
  { name: 'manage-index', label: '面板', icon: LayoutDashboard },
  { name: 'manage-userPageBuilder', label: '主页装修', icon: Palette },
  { name: 'manage-obsSceneEditor', label: 'OBS 场景', icon: Clapperboard },
  { name: 'live-dashboard', label: '中控台', icon: SlidersHorizontal },
]

// 改为黑名单记录已折叠分组，避免全收起时被强制重置，同时默认自动展开未来新增分组
const collapsedGroups = usePersistedStorage<string[]>('vtsuru:settings:manage-sider-collapsed-groups', [])
const hiddenGroupExpanded = ref(false)
const hiddenPopoverOpen = ref(false)
const customizeSheetOpen = ref(false)

const switchConfirmOpen = ref(false)
const userDisplayName = computed(
  () => biliAuth.biliAuth.name || props.accountInfo.biliUserAuthInfo?.name || props.accountInfo.name || '账户',
)
const userAvatar = computed(() => biliAuth.biliAuth.avatar || '')

async function switchBiliAccount(key: string) {
  if (key === 'add') {
    mobileSiderOpen.value = false
    await router.push({ name: 'bili-auth', query: { redirect: route.fullPath } })
    return
  }
  const account = biliAuth.biliTokens.find((item) => String(item.id) === key)
  if (!account) return
  await biliAuth.setCurrentAuth(account.token)
  message.success(`已切换至 ${account.name || `UID ${account.uId}`}`)
}

function handleSwitchSiteAccount() {
  switchConfirmOpen.value = false
  void biliAuth.signOut({
    redirectTo: `/bili-auth?redirect=${encodeURIComponent(route.fullPath)}`,
  })
}

function handleSiderLogout() {
  void biliAuth.signOut()
}

const activeKey = computed(() => {
  if (route.name === 'manage-index' && route.query.tab === 'setting') {
    return 'manage-settings'
  }
  return (route.meta.parent as string) ?? route.name?.toString() ?? ''
})

watch(
  [activeKey, workspace],
  ([key, currentWorkspace]) => {
    if (currentWorkspace !== 'streamer') return
    if (key && streamerItemMap.value.has(key)) {
      recordRecent(key)
    }
  },
  { immediate: true },
)

watch(
  [workspace, () => biliAuth.biliAuth.id],
  async ([currentWorkspace, authId]) => {
    if (currentWorkspace !== 'user' || !authId) return
    try {
      const headers = Object.fromEntries(await biliAuth.getBiliAuthHeaders())
      await fetchUserUnclaimedGrantCount(headers, {
        shouldCommit: () => workspace.value === 'user' && biliAuth.biliAuth.id === authId,
      })
    } catch {
      // 忽略静默徽章轮询错误
    }
  },
  { immediate: true },
)

const baseItems = computed<ManageNavItem[]>(() => {
  if (workspace.value === 'user') return userItems
  return streamerItems.value.filter((item) => !item.hideInSiderList)
})

const hiddenStreamerItems = computed<ManageNavItem[]>(() => {
  if (workspace.value !== 'streamer') return []
  return siderStreamerGroups.value.flatMap((group) =>
    group.items.filter((item) => isHidden(item.key)),
  )
})

const hasActiveHiddenItem = computed(
  () =>
    workspace.value === 'streamer' &&
    hiddenStreamerItems.value.some((item) => item.key === activeKey.value),
)

watch(
  hasActiveHiddenItem,
  (active) => {
    if (active) {
      hiddenGroupExpanded.value = true
    }
  },
  { immediate: true },
)

type ManageNavGroup = {
  key: ManageNavGroupKey
  label: string
  items: ManageNavItem[]
  hint?: string
}

const groups = computed<ManageNavGroup[]>(() => {
  const items = baseItems.value
  if (workspace.value === 'user') {
    const userGroups: ManageNavGroup[] = [
      { key: 'group-user-assets', label: '资产与订单', items: items.filter((i) => i.group === 'user-assets') },
      { key: 'group-user-activity', label: '我的互动', items: items.filter((i) => i.group === 'user-activity') },
      { key: 'group-user-account', label: '账号', items: items.filter((i) => i.group === 'user-account') },
    ]
    return userGroups.filter((g) => g.items.length > 0)
  }

  const visibleItems = items.filter((item) => !isHidden(item.key))
  const visibleMap = new Map(visibleItems.map((i) => [i.key, i]))

  const favorites = (favoriteMenuItems.value ?? [])
    .map((k) => visibleMap.get(k))
    .filter((item): item is ManageNavItem => Boolean(item))

  const notFav = (i: ManageNavItem) => !isFavorite(i.key)
  const next: ManageNavGroup[] = []

  if (favorites.length) next.push({ key: 'group-favorites', label: '我的收藏', items: favorites })

  for (const group of siderStreamerGroups.value) {
    const groupItems = group.items.filter((item) => !isHidden(item.key) && notFav(item))
    if (groupItems.length === 0) continue
    next.push({
      key: `group-${group.id}`,
      label: group.label,
      items: groupItems,
      hint:
        group.id === 'danmaku'
          ? isBiliVerified.value
            ? '需要使用直播弹幕的功能'
            : '你尚未进行 Bilibili 认证, 请前往面板进行绑定'
          : undefined,
    })
  }

  return next
})

function isUserGroupKey(key: ManageNavGroupKey) {
  return key === 'group-user' || key.startsWith('group-user-')
}

function isGroupExpanded(key: ManageNavGroupKey) {
  return isUserGroupKey(key) || !(collapsedGroups.value ?? []).includes(key)
}

function toggleGroup(key: ManageNavGroupKey) {
  const list = collapsedGroups.value ?? []
  if (list.includes(key)) {
    collapsedGroups.value = list.filter((item) => item !== key)
  } else {
    collapsedGroups.value = [...list, key]
  }
}

function openCustomizeSheet() {
  hiddenPopoverOpen.value = false
  mobileSiderOpen.value = false
  customizeSheetOpen.value = true
}

function onClickPopoverHiddenItem(item: ManageNavItem) {
  hiddenPopoverOpen.value = false
  if (item.disabled) {
    onClickDisabledItem(item)
    return
  }
  if (item.to) {
    void go(item.to.name, item.to.query)
  }
}

function onClickNavItem(ev: MouseEvent, item: ManageNavItem) {
  if (item.disabled) {
    ev.preventDefault()
    ev.stopPropagation()
    return
  }
  if (workspace.value === 'streamer') {
    recordRecent(item.key)
  }
  mobileSiderOpen.value = false
}

function onClickDisabledItem(item: ManageNavItem) {
  const reason = item.disabledReason || '当前无法使用此功能'
  message.warning(reason)
  mobileSiderOpen.value = false
  if (!isBiliVerified.value) {
    void router.push({ name: 'manage-index', query: { tab: 'info', action: 'bind-bili' } })
  }
}

async function go(name: string, query?: Record<string, string>) {
  if (workspace.value === 'streamer' && streamerItemMap.value.has(name)) {
    recordRecent(name)
  }
  mobileSiderOpen.value = false
  await router.push({ name, query })
}

function openLiveDashboard() {
  if (!isBiliVerified.value) {
    message.warning('需要完成 Bilibili 认证后才能使用')
    mobileSiderOpen.value = false
    void router.push({ name: 'manage-index', query: { tab: 'info', action: 'bind-bili' } })
    return
  }
  void go('live-dashboard')
}
</script>

<template>
  <DefineNavRowActions v-slot="{ item, inHiddenSection }">
    <div
      v-if="!collapsed && workspace === 'streamer'"
      class="hidden group-hover/row:inline-flex group-focus-within/row:inline-flex items-center gap-0.5 shrink-0"
    >
      <template v-if="inHiddenSection">
        <SimpleTooltip
          content="取消隐藏"
          side="right"
        >
          <Button
            variant="ghost"
            size="none"
            class="size-5 inline-flex items-center justify-center rounded text-muted-foreground/70 hover:text-foreground transition-colors"
            aria-label="取消隐藏"
            @click.stop.prevent="setItemHidden(item.key, false)"
          >
            <Eye class="size-3" />
          </Button>
        </SimpleTooltip>
      </template>
      <template v-else>
        <SimpleTooltip
          :content="isFavorite(item.key) ? '取消收藏' : '收藏'"
          side="top"
        >
          <Button
            variant="ghost"
            size="none"
            class="size-5 inline-flex items-center justify-center rounded transition-colors"
            :class="isFavorite(item.key) ? 'text-amber-500 hover:text-amber-600' : 'text-muted-foreground/70 hover:text-foreground'"
            :aria-label="isFavorite(item.key) ? '取消收藏' : '收藏'"
            @click.stop.prevent="toggleFavorite(item.key)"
          >
            <Bookmark
              class="size-3"
              :class="isFavorite(item.key) ? 'fill-current' : ''"
            />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip
          v-if="!item.lockVisible"
          content="隐藏此栏"
          side="top"
        >
          <Button
            variant="ghost"
            size="none"
            class="size-5 inline-flex items-center justify-center rounded text-muted-foreground/70 hover:text-foreground transition-colors"
            aria-label="隐藏此栏"
            @click.stop.prevent="setItemHidden(item.key, true)"
          >
            <EyeOff class="size-3" />
          </Button>
        </SimpleTooltip>
      </template>
    </div>
  </DefineNavRowActions>

  <DefineNavItemRow v-slot="{ item, inHiddenSection }">
    <div class="group/row">
      <Tooltip :disabled="!collapsed">
        <TooltipTrigger as-child>
          <RouterLink
            v-if="!item.disabled && item.to"
            :to="item.to"
            class="h-[34px] rounded-[10px] px-2.5 flex items-center gap-2.5 no-underline text-foreground border transition-colors box-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgba(127,127,127,0.28)] focus-visible:outline-offset-2"
            :class="[
              activeKey === item.key
                ? 'bg-[rgba(127,127,127,0.12)] border-[rgba(127,127,127,0.18)]'
                : 'bg-transparent border-transparent hover:bg-[rgba(127,127,127,0.08)]',
              { 'p-0 justify-center': collapsed, 'text-muted-foreground': inHiddenSection && activeKey !== item.key },
            ]"
            :aria-current="activeKey === item.key ? 'page' : undefined"
            @click="(ev: any) => onClickNavItem(ev, item)"
          >
            <span class="relative inline-flex shrink-0">
              <component
                :is="item.icon"
                class="size-[18px] shrink-0"
              />
              <span
                v-if="collapsed && item.key === 'bili-user-grants' && userUnclaimedGrantCount > 0"
                class="absolute -top-1 -right-1 size-2 rounded-full bg-destructive"
              />
            </span>
            <span
              v-if="!collapsed"
              class="text-xs font-normal whitespace-nowrap overflow-hidden text-ellipsis flex-1 min-w-0"
              >{{ item.label }}</span
            >
            <span
              v-if="!collapsed && item.key === 'bili-user-grants' && userUnclaimedGrantCount > 0"
              class="px-1.5 py-0.5 rounded-full bg-destructive text-destructive-foreground text-[10px] leading-none font-mono tabular-nums shrink-0"
            >
              {{ userUnclaimedGrantCount > 99 ? '99+' : userUnclaimedGrantCount }}
            </span>

            <ReuseNavRowActions
              :item="item"
              :in-hidden-section="inHiddenSection"
            />
          </RouterLink>

          <div
            v-else
            class="h-[34px] rounded-[10px] px-2.5 flex items-center gap-2.5 text-foreground border border-transparent bg-transparent box-border opacity-50 cursor-pointer hover:bg-[rgba(127,127,127,0.08)] hover:opacity-70"
            :class="{ 'p-0 justify-center': collapsed }"
            role="button"
            @click="onClickDisabledItem(item)"
          >
            <span class="relative inline-flex shrink-0">
              <component
                :is="item.icon"
                class="size-[18px] shrink-0"
              />
              <span
                v-if="collapsed && item.key === 'bili-user-grants' && userUnclaimedGrantCount > 0"
                class="absolute -top-1 -right-1 size-2 rounded-full bg-destructive"
              />
            </span>
            <span
              v-if="!collapsed"
              class="text-xs font-normal whitespace-nowrap overflow-hidden text-ellipsis flex-1 min-w-0"
              >{{ item.label }}</span
            >
            <span
              v-if="!collapsed && item.key === 'bili-user-grants' && userUnclaimedGrantCount > 0"
              class="px-1.5 py-0.5 rounded-full bg-destructive text-destructive-foreground text-[10px] leading-none font-mono tabular-nums shrink-0"
            >
              {{ userUnclaimedGrantCount > 99 ? '99+' : userUnclaimedGrantCount }}
            </span>
            <ReuseNavRowActions
              :item="item"
              :in-hidden-section="inHiddenSection"
            />
          </div>
        </TooltipTrigger>
        <TooltipContent side="right">
          {{ item.disabled ? item.disabledReason || item.label : item.label }}
        </TooltipContent>
      </Tooltip>
    </div>
  </DefineNavItemRow>

  <DefineSiderBody>
    <div class="py-[9px] px-2.5 pb-1.5 flex flex-col gap-1.5">
      <WorkspaceSwitch
        block
        :collapsed="collapsed"
      />

      <DropdownMenu v-if="workspace === 'user' && (biliAuth.biliAuth.id || props.accountInfo.id)">
        <DropdownMenuTrigger as-child>
          <Button
            variant="secondary"
            class="h-[34px] w-full flex items-center gap-2"
            :class="collapsed ? 'justify-center p-0 w-8.5' : 'justify-between px-2'"
          >
            <span class="flex items-center gap-2 min-w-0">
              <Avatar class="size-5 shrink-0">
                <AvatarImage :src="userAvatar" />
                <AvatarFallback class="bg-brand-soft text-brand text-[11px] font-semibold">
                  {{ Array.from(userDisplayName)[0] }}
                </AvatarFallback>
              </Avatar>
              <span
                v-if="!collapsed"
                class="truncate text-xs font-normal"
                >{{ userDisplayName }}</span
              >
            </span>
            <ChevronsUpDown
              v-if="!collapsed"
              class="size-3.5 text-muted-foreground shrink-0"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          class="w-52"
        >
          <template v-if="!biliAuth.usesAccountIdentity">
            <DropdownMenuLabel class="text-[11px] text-muted-foreground font-normal">
              切换认证账号
            </DropdownMenuLabel>
            <DropdownMenuItem
              v-for="account in biliAuth.biliTokens"
              :key="account.id"
              :disabled="account.id === biliAuth.biliAuth.id"
              class="justify-between gap-2"
              @select="switchBiliAccount(String(account.id))"
            >
              <span class="truncate">{{ account.name || `UID ${account.uId}` }}</span>
              <Check
                v-if="account.id === biliAuth.biliAuth.id"
                class="size-3.5 text-brand shrink-0"
              />
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem @select="switchBiliAccount('add')">
              <UserPlus />
              添加 / 认证其他账号
            </DropdownMenuItem>
          </template>
          <template v-else>
            <DropdownMenuLabel class="flex flex-col gap-0.5 py-1.5">
              <span class="text-xs font-medium text-foreground truncate">{{ userDisplayName }}</span>
              <span class="text-[11px] font-normal text-muted-foreground">
                {{
                  props.accountInfo.biliUserAuthInfo
                    ? `UID ${props.accountInfo.biliUserAuthInfo.userId}`
                    : '未绑定 Bilibili 身份'
                }}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              v-if="props.accountInfo.biliUserAuthInfo"
              @select="switchConfirmOpen = true"
            >
              <ArrowLeftRight />
              切换 / 添加认证账号
            </DropdownMenuItem>
            <DropdownMenuItem
              v-else
              @select="switchBiliAccount('add')"
            >
              <UserPlus />
              绑定 Bilibili 账号
            </DropdownMenuItem>
          </template>
          <DropdownMenuItem @select="go('bili-user-settings')">
            <Settings />
            账户设置
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            class="text-destructive"
            @select="handleSiderLogout"
          >
            <LogOut />
            退出登录
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div
        v-if="workspace === 'streamer'"
        class="grid gap-1.5"
        :class="collapsed ? 'justify-items-center' : 'grid-cols-2'"
      >
        <SimpleTooltip
          v-for="action in quickActions"
          :key="action.name"
          :content="action.name === 'live-dashboard' && !isBiliVerified ? '中控台（需要完成 Bilibili 认证）' : action.label"
          :disabled="!collapsed && (action.name !== 'live-dashboard' || isBiliVerified)"
          side="right"
        >
          <Button
            :variant="activeKey === action.name ? 'brand' : 'secondary'"
            :size="collapsed ? 'icon-sm' : 'xs'"
            :class="{ 'w-full min-w-0 justify-start gap-1 px-2': !collapsed }"
            :aria-label="action.label"
            :aria-current="activeKey === action.name ? 'page' : undefined"
            @click="action.name === 'live-dashboard' ? openLiveDashboard() : go(action.name)"
          >
            <component :is="action.icon" class="size-3.5 shrink-0" />
            <span
              v-if="!collapsed"
              class="truncate"
              >{{ action.label }}</span
            >
          </Button>
        </SimpleTooltip>
      </div>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-thin">
      <nav
        class="py-1 px-2 pb-2.5"
        :class="{ 'px-1.5': collapsed }"
      >
        <template
          v-for="(g, gi) in groups"
          :key="g.key"
        >
          <div class="py-1.5">
            <div
              v-if="collapsed && gi > 0"
              class="h-px mx-5 my-1 bg-gradient-to-r from-transparent via-[rgba(127,127,127,0.18)] to-transparent"
            />
            <div
              v-if="!collapsed || g.key === 'group-danmaku'"
              :class="{ 'justify-center': collapsed }"
              class="flex-between gap-1.5 pt-0.5 px-1 pb-1.5"
            >
              <Button
                v-if="!collapsed"
                variant="ghost"
                size="xs"
                class="h-auto p-0 text-muted-foreground text-[11px] tracking-wider uppercase"
                :disabled="isUserGroupKey(g.key)"
                @click="toggleGroup(g.key)"
              >
                <span class="nav-group__label">{{ g.label }}</span>
                <span
                  v-if="!isUserGroupKey(g.key)"
                  class="inline-block opacity-80 transition-transform duration-150"
                  :class="isGroupExpanded(g.key) ? '-rotate-90' : 'rotate-90'"
                  >›</span
                >
              </Button>

              <Tooltip v-if="g.key === 'group-danmaku'">
                <TooltipTrigger as-child>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="可用性警告"
                  >
                    <component
                      :is="Info24Filled"
                      class="size-3.5"
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent
                  side="right"
                  class="max-w-xs p-3"
                >
                  <div class="font-medium text-destructive mb-1">可用性警告</div>
                  <div class="text-[11px] text-muted-foreground space-y-1">
                    <div>
                      当浏览器在后台运行时，定时器和 WebSocket 连接将受到严格限制，可能导致弹幕接收功能无法正常工作。
                    </div>
                    <div>建议尽量保持网页在前台运行，并关闭浏览器的“页面休眠/内存节省”功能。</div>
                  </div>
                </TooltipContent>
              </Tooltip>
            </div>

            <div
              v-show="collapsed || isUserGroupKey(g.key) || isGroupExpanded(g.key)"
              class="flex flex-col gap-0.5"
            >
              <ReuseNavItemRow
                v-for="item in g.items"
                :key="item.key"
                :item="item"
              />
            </div>
          </div>
        </template>

        <template v-if="workspace === 'streamer'">
          <div
            v-if="!collapsed && hiddenStreamerItems.length > 0"
            class="py-1.5"
          >
            <div class="flex-between gap-1.5 pt-0.5 px-1 pb-1.5">
              <Button
                variant="ghost"
                size="xs"
                class="h-auto p-0 text-muted-foreground text-[11px] tracking-wider"
                @click="hiddenGroupExpanded = !hiddenGroupExpanded"
              >
                <span class="inline-flex items-center gap-1.5">
                  <span>更多 ({{ hiddenStreamerItems.length }})</span>
                  <span
                    v-if="hasActiveHiddenItem && !hiddenGroupExpanded"
                    class="size-1.5 rounded-full bg-brand"
                  />
                </span>
                <span
                  class="inline-block opacity-80 transition-transform duration-150"
                  :class="hiddenGroupExpanded ? '-rotate-90' : 'rotate-90'"
                  >›</span
                >
              </Button>
            </div>

            <div
              v-show="hiddenGroupExpanded"
              class="flex flex-col gap-0.5"
            >
              <ReuseNavItemRow
                v-for="item in hiddenStreamerItems"
                :key="item.key"
                :item="item"
                :in-hidden-section="true"
              />
            </div>
          </div>

          <div
            v-if="collapsed"
            class="py-1.5 flex flex-col items-center gap-1"
          >
            <div class="h-px w-6 my-1 bg-gradient-to-r from-transparent via-[rgba(127,127,127,0.18)] to-transparent" />

            <Popover
              v-if="hiddenStreamerItems.length > 0"
              v-model:open="hiddenPopoverOpen"
            >
              <PopoverTrigger as-child>
                <span class="inline-flex">
                  <SimpleTooltip
                    :content="`更多已隐藏栏目 (${hiddenStreamerItems.length})`"
                    side="right"
                  >
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      class="relative text-muted-foreground hover:text-foreground"
                      :aria-label="`更多已隐藏栏目 (${hiddenStreamerItems.length})`"
                    >
                      <MoreHorizontal class="size-[18px]" />
                      <span
                        v-if="hasActiveHiddenItem"
                        class="absolute top-1 right-1 size-1.5 rounded-full bg-brand"
                      />
                    </Button>
                  </SimpleTooltip>
                </span>
              </PopoverTrigger>
              <PopoverContent
                side="right"
                align="end"
                class="w-52 p-1.5 space-y-1"
              >
                <div class="flex-between px-2 py-1 text-[11px] text-muted-foreground">
                  <span>已隐藏栏目 ({{ hiddenStreamerItems.length }})</span>
                </div>
                <div class="max-h-64 overflow-y-auto flex flex-col gap-0.5">
                  <button
                    v-for="item in hiddenStreamerItems"
                    :key="item.key"
                    type="button"
                    class="w-full rounded-md px-2 py-1.5 text-left text-xs flex items-center gap-2 transition-colors cursor-pointer"
                    :class="[
                      activeKey === item.key
                        ? 'bg-accent text-foreground font-medium'
                        : 'text-foreground hover:bg-muted/70',
                      { 'opacity-50': item.disabled },
                    ]"
                    @click="onClickPopoverHiddenItem(item)"
                  >
                    <component
                      :is="item.icon"
                      class="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <span class="truncate flex-1">{{ item.label }}</span>
                  </button>
                </div>
              </PopoverContent>
            </Popover>

            <SimpleTooltip
              content="自定义侧栏"
              side="right"
            >
              <Button
                variant="ghost"
                size="icon-sm"
                class="text-muted-foreground hover:text-foreground"
                aria-label="自定义侧栏"
                @click="openCustomizeSheet"
              >
                <SlidersHorizontal class="size-4" />
              </Button>
            </SimpleTooltip>
          </div>

          <div
            v-else
            class="pt-2 mt-1 border-t border-border/50"
          >
            <Button
              variant="ghost"
              size="xs"
              class="w-full justify-between px-2 text-muted-foreground hover:text-foreground"
              @click="openCustomizeSheet"
            >
              <span class="inline-flex items-center gap-2">
                <SlidersHorizontal class="size-3.5 shrink-0" />
                <span>自定义侧栏</span>
              </span>
              <span
                v-if="hiddenStreamerItems.length > 0"
                class="text-[11px] tabular-nums"
              >
                已隐藏 {{ hiddenStreamerItems.length }}
              </span>
            </Button>
          </div>
        </template>
      </nav>
    </div>

    <div
      class="border-t border-border py-2 flex flex-col gap-2"
      :class="collapsed ? 'items-center px-1.5' : 'px-2.5'"
    >
      <Tooltip :disabled="!collapsed">
        <TooltipTrigger as-child>
          <Button
            variant="outline"
            :size="collapsed ? 'icon-sm' : undefined"
            :class="collapsed ? 'justify-center' : 'w-full justify-between px-2.5'"
            :aria-label="collapsed ? '桌面客户端' : undefined"
            @click="go('client-download')"
          >
            <span class="flex items-center gap-2 min-w-0">
              <Monitor class="size-3.5 shrink-0 text-brand" />
              <span
                v-if="!collapsed"
                class="truncate"
              >
                桌面客户端
              </span>
            </span>
            <Download
              v-if="!collapsed"
              class="size-3.5 shrink-0 text-muted-foreground"
            />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">
          下载桌面客户端
        </TooltipContent>
      </Tooltip>

      <div
        v-if="!collapsed"
        class="flex items-center justify-around px-1 text-[11px] text-muted-foreground"
      >
        <button
          type="button"
          class="transition-colors hover:text-foreground cursor-pointer"
          @click="go('docs-index')"
        >
          文档
        </button>
        <button
          type="button"
          class="transition-colors hover:text-foreground cursor-pointer"
          @click="go('manage-feedback')"
        >
          工单
        </button>
        <Popover>
          <PopoverTrigger as-child>
            <button
              type="button"
              class="transition-colors hover:text-foreground cursor-pointer"
            >
              交流群
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="center"
            class="w-60 p-3 space-y-2.5"
          >
            <div class="flex items-center gap-2">
              <span class="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand/12 text-brand">
                <Users class="size-3.5" />
              </span>
              <div class="min-w-0">
                <div class="text-xs font-semibold text-foreground">{{ COMMUNITY_INFO.qqGroupName }}</div>
                <div class="text-xs font-mono tabular-nums text-brand">{{ COMMUNITY_INFO.qqGroupNumber }}</div>
              </div>
            </div>
            <div class="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="xs"
                class="flex-1 gap-1"
                @click="void copyToClipboard(COMMUNITY_INFO.qqGroupNumber, `已复制 QQ 群号 ${COMMUNITY_INFO.qqGroupNumber}`)"
              >
                <Copy class="size-3" />
                <span>复制群号</span>
              </Button>
              <Button
                as="a"
                size="xs"
                class="flex-1 gap-1"
                :href="COMMUNITY_INFO.qqGroupJoinUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>加入</span>
                <ExternalLink class="size-3" />
              </Button>
            </div>
            <div class="border-t border-border/70 pt-2">
              <button
                type="button"
                class="flex w-full items-center justify-between text-[11px] text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                @click="go('support')"
              >
                <span class="inline-flex items-center gap-1.5">
                  <LifeBuoy class="size-3 text-brand" />
                  <span>小 V 免费技术支持说明</span>
                </span>
                <span>›</span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
        <button
          type="button"
          class="transition-colors hover:text-foreground cursor-pointer"
          @click="go('about')"
        >
          关于
        </button>
      </div>
    </div>
  </DefineSiderBody>

  <Sheet
    v-if="isMobileSider"
    v-model:open="mobileSiderOpen"
  >
    <SheetContent
      side="left"
      class="w-[240px] p-0 flex flex-col gap-0 overflow-hidden bg-card"
    >
      <ReuseSiderBody />
    </SheetContent>
  </Sheet>

  <aside
    v-else
    class="h-full border-r border-border bg-card box-border flex flex-col overflow-hidden transition-[width] duration-200"
    :class="{ collapsed }"
    :style="{ width: collapsed ? `${siderCollapsedWidth}px` : `${siderWidth}px` }"
  >
    <ReuseSiderBody />
  </aside>

  <ManageSiderCustomizeSheet
    v-if="workspace === 'streamer'"
    v-model:open="customizeSheetOpen"
    :account-info="props.accountInfo"
  />

  <AlertDialog v-model:open="switchConfirmOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>切换或添加其他 B 站账号？</AlertDialogTitle>
        <AlertDialogDescription>
          当前使用站内账号登录，切换其他 B 站账号会先退出当前登录，再前往弹幕认证页。
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>取消</AlertDialogCancel>
        <AlertDialogAction @click="handleSwitchSiteAccount">继续切换</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
