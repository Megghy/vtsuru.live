<script setup lang="ts">
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CalendarDays,
  Coins,
  Crown,
  ExternalLink,
  FileClock,
  FileSpreadsheet,
  FolderTree,
  Globe,
  LogOut,
  Package,
  Pencil,
  Radio,
  RefreshCw,
  Shield,
  Trash2,
  Tv,
  UserCheck,
  Users,
} from 'lucide-vue-next'
import type { Component } from 'vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isLoggedIn } from '@/api/account'
import { postApiOrgOrgIdDissolve, postApiOrgOrgIdLeave } from '@/api/generated/org/org'
import { unwrapOk } from '@/api/query'
import PointOrderManage from '@/domains/points/PointOrderManage.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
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
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { Textarea } from '@/shared/ui/textarea'
import { toast } from '@/shared/utils'

import { postOrgRenameLegacy, postOrgUpdate } from '../api'
import OrgAdminGate from '../components/OrgAdminGate.vue'
import OrgAuditTab from '../components/OrgAuditTab.vue'
import OrgPointManage from '../components/OrgPointManage.vue'
import OrgAnalyzeTab from '../components/tabs/OrgAnalyzeTab.vue'
import OrgGuardsTab from '../components/tabs/OrgGuardsTab.vue'
import OrgLivesTab from '../components/tabs/OrgLivesTab.vue'
import OrgMembersTab from '../components/tabs/OrgMembersTab.vue'
import OrgMonthlyReportTab from '../components/tabs/OrgMonthlyReportTab.vue'
import OrgScheduleTab from '../components/tabs/OrgScheduleTab.vue'
import OrgSettingsTab from '../components/tabs/OrgSettingsTab.vue'
import OrgStreamersTab from '../components/tabs/OrgStreamersTab.vue'
import { provideOrgContext } from '../composables/useOrgContext'
import { provideOrgGroups } from '../composables/useOrgGroups'
import { provideOrgLives } from '../composables/useOrgLives'
import { provideOrgStreamers } from '../composables/useOrgStreamers'
import { roleLabel } from '../utils'

const VALID_TABS = ['analyze', 'report', 'lives', 'guards', 'streamers', 'members', 'schedule', 'points', 'shipping', 'settings', 'audit'] as const
type OrgTab = (typeof VALID_TABS)[number]

interface NavItem {
  value: OrgTab
  label: string
  icon: Component
  badge?: number
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const route = useRoute()
const router = useRouter()

const orgId = computed(() => {
  const n = Number(route.params.orgId)
  return Number.isInteger(n) && n > 0 ? n : 0
})

const ctx = provideOrgContext(orgId)
const {
  orgInfo,
  orgName,
  myRole,
  isOrgOwner,
  canViewRevenue,
  canManageOrders,
  canManagePoints,
  canViewAudit,
  canManageOrg,
  allowedGroupIds,
  loadingOrgInfo,
  orgError,
  refreshTick,
  loadOrgInfo,
  bumpRefresh,
} = ctx

const groupsStore = provideOrgGroups(ctx)
const streamersStore = provideOrgStreamers(ctx)
const livesStore = provideOrgLives(ctx)

const activeTab = ref<OrgTab>(resolveInitialTab())
const showEditModal = ref(false)
const savingEdit = ref(false)
const editOrgName = ref('')
const editOrgDescription = ref('')

const showDissolveDialog = ref(false)
const dissolveConfirmInput = ref('')
const dissolving = ref(false)

function resolveInitialTab(): OrgTab {
  const raw = String(route.query.tab || '').trim()
  return (VALID_TABS as readonly string[]).includes(raw) ? (raw as OrgTab) : 'analyze'
}

const navGroups = computed<NavGroup[]>(() => {
  const groups: NavGroup[] = [
    {
      label: '运营数据',
      items: [
        { value: 'analyze', label: '数据分析', icon: BarChart3 },
        { value: 'report', label: '月度考核', icon: FileSpreadsheet },
        {
          value: 'lives',
          label: '直播记录',
          icon: Tv,
          badge: orgInfo.value?.liveStreamerCount ? orgInfo.value.liveStreamerCount : undefined,
        },
        { value: 'guards', label: '大航海', icon: Crown },
      ],
    },
    {
      label: '团队与主播',
      items: [
        { value: 'streamers', label: '主播管理', icon: UserCheck },
        { value: 'members', label: '成员管理', icon: Users },
        { value: 'schedule', label: '联合日程', icon: CalendarDays },
      ],
    },
  ]

  const pointItems: NavItem[] = []
  if (canManagePoints.value) pointItems.push({ value: 'points', label: '积分管理', icon: Coins })
  if (canManageOrders.value) pointItems.push({ value: 'shipping', label: '订单与发货', icon: Package })
  if (pointItems.length > 0) {
    groups.push({ label: '积分与履约', items: pointItems })
  }

  const orgItems: NavItem[] = []
  if (canManageOrg.value) orgItems.push({ value: 'settings', label: '公开页与推送', icon: Globe })
  if (canViewAudit.value) orgItems.push({ value: 'audit', label: '操作审计', icon: FileClock })
  if (orgItems.length > 0) {
    groups.push({ label: '组织治理', items: orgItems })
  }

  return groups
})

const flatNavItems = computed(() => navGroups.value.flatMap((g) => g.items))

function onTabChange(val: OrgTab) {
  activeTab.value = val
  router.replace({ query: { ...route.query, tab: val } })
}

watch(
  () => route.query.tab,
  () => {
    const t = resolveInitialTab()
    if (t !== activeTab.value) activeTab.value = t
  },
)

async function reload(triggerChildren = false) {
  if (!isLoggedIn.value) return
  const ok = await loadOrgInfo()
  if (!ok) return
  await Promise.all([groupsStore.load(), streamersStore.load()])
  if (triggerChildren) bumpRefresh()
}

watch(
  [isLoggedIn, orgId],
  async ([loggedIn], [, prevOrgId]) => {
    const switchedOrg = Boolean(prevOrgId && prevOrgId !== orgId.value)
    if (switchedOrg) {
      ctx.reset()
      groupsStore.reset()
      streamersStore.streamers.value = []
      livesStore.reset()
    }
    if (!loggedIn) return
    await reload(switchedOrg)
  },
  { immediate: true },
)

watch(streamersStore.includeAll, () => {
  if (orgInfo.value) void streamersStore.load()
})

async function saveOrgInfo() {
  const name = editOrgName.value.trim()
  if (!name) {
    toast.warning('请输入组织名称')
    return
  }
  savingEdit.value = true
  try {
    try {
      unwrapOk(
        await postOrgUpdate(orgId.value, {
          name,
          description: editOrgDescription.value.trim() || undefined,
        }),
        '更新失败',
      )
    } catch {
      unwrapOk(await postOrgRenameLegacy(orgId.value, { name }), '重命名失败')
    }
    toast.success('组织信息已更新')
    showEditModal.value = false
    await loadOrgInfo()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '更新失败')
  } finally {
    savingEdit.value = false
  }
}

async function handleLeaveOrg() {
  try {
    unwrapOk(await postApiOrgOrgIdLeave(orgId.value), '退出失败')
    toast.success('已退出组织')
    router.push({ name: 'org-index' })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '退出失败')
  }
}

async function handleDissolveOrg() {
  if (dissolveConfirmInput.value.trim() !== orgName.value) {
    toast.warning('请输入正确的组织名称以确认解散')
    return
  }
  dissolving.value = true
  try {
    unwrapOk(await postApiOrgOrgIdDissolve(orgId.value), '解散失败')
    toast.success('组织已解散')
    showDissolveDialog.value = false
    router.push({ name: 'org-index' })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '解散失败')
  } finally {
    dissolving.value = false
  }
}

function openEditModal() {
  editOrgName.value = orgInfo.value?.name || ''
  editOrgDescription.value = orgInfo.value?.description || ''
  showEditModal.value = true
}

function openDissolveDialog() {
  dissolveConfirmInput.value = ''
  showDissolveDialog.value = true
}
</script>

<template>
  <div class="w-full max-w-[1380px] mx-auto px-3 sm:px-5 py-4 space-y-4">
    <MotionContentSwap
      :swap-key="loadingOrgInfo && !orgInfo ? 'loading' : orgError ? 'error' : orgInfo ? 'ready' : 'idle'"
      variant="fade"
    >
      <PageSkeleton
        v-if="loadingOrgInfo && !orgInfo"
        variant="detail"
        :count="3"
      />

      <Alert
        v-else-if="orgError"
        variant="destructive"
        class="max-w-lg mx-auto"
      >
        <AlertTitle>无法访问该组织</AlertTitle>
        <AlertDescription class="space-y-3 mt-1">
          <p class="m-0">{{ orgError }}</p>
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              @click="router.push({ name: 'org-index' })"
            >
              返回组织列表
            </Button>
            <Button
              variant="outline"
              size="xs"
              @click="reload(true)"
            >
              重试
            </Button>
          </div>
        </AlertDescription>
      </Alert>

      <div
        v-else-if="orgInfo"
        class="space-y-4"
      >
        <!-- 顶部紧凑公会信息栏 -->
        <header
          v-reveal="'section'"
          class="rounded-lg border border-border/80 bg-card px-4 py-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
        >
        <div class="flex items-start sm:items-center gap-3 min-w-0">
          <SimpleTooltip content="返回组织列表">
            <Button
              variant="ghost"
              size="icon-sm"
              class="shrink-0"
              aria-label="返回组织列表"
              @click="router.push({ name: 'org-index' })"
            >
              <ArrowLeft class="size-4" />
            </Button>
          </SimpleTooltip>

          <div class="size-9 rounded-lg bg-primary/10 text-primary flex-center shrink-0 border border-primary/20">
            <Building2 class="size-4" />
          </div>

          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center gap-2 flex-wrap">
              <h1 class="text-sm font-semibold text-foreground m-0 truncate max-w-[260px] sm:max-w-md">
                {{ orgName }}
              </h1>
              <Badge
                variant="secondary"
                size="xs"
              >
                {{ roleLabel(myRole ?? 2) }}
              </Badge>
              <Badge
                v-if="orgInfo.liveStreamerCount && orgInfo.liveStreamerCount > 0"
                variant="outline"
                size="xs"
                class="text-emerald-600 border-emerald-500/40 bg-emerald-500/10 gap-1"
              >
                <Radio class="size-3 animate-pulse" />
                {{ orgInfo.liveStreamerCount }} 人在播
              </Badge>
              <Badge
                v-if="canViewRevenue"
                variant="outline"
                size="xs"
                class="text-muted-foreground gap-1 hidden sm:inline-flex"
              >
                <Shield class="size-3" />
                营收可见
              </Badge>
              <Badge
                v-if="allowedGroupIds.length > 0"
                variant="outline"
                size="xs"
                class="text-amber-600 border-amber-500/30 gap-1"
              >
                <FolderTree class="size-3" />
                分组视角 ({{ allowedGroupIds.map((id) => groupsStore.groupNameById(id) || `#${id}`).join(' / ') }})
              </Badge>
            </div>
            <div class="flex items-center gap-3 flex-wrap text-[11px] text-muted-foreground">
              <span
                v-if="orgInfo.description"
                class="truncate max-w-md"
              >
                {{ orgInfo.description }}
              </span>
              <span class="font-mono tabular-nums">
                ID {{ orgInfo.id }} · 主播 {{ orgInfo.streamerCount ?? streamersStore.activeCount.value }} · 成员 {{ orgInfo.memberCount ?? '-' }}
              </span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1.5 flex-wrap pl-10 lg:pl-0 shrink-0">
          <Button
            v-if="orgInfo.isPublic"
            variant="outline"
            size="xs"
            class="gap-1.5"
            as="a"
            :href="`/o/${orgInfo.slug || orgInfo.id}`"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink class="size-3.5" />
            公开页
          </Button>

          <Button
            v-if="canManageOrg"
            variant="outline"
            size="xs"
            class="gap-1.5"
            @click="openEditModal"
          >
            <Pencil class="size-3.5" />
            编辑资料
          </Button>

          <Button
            variant="outline"
            size="xs"
            class="gap-1.5"
            :loading="loadingOrgInfo"
            @click="reload(true)"
          >
            <RefreshCw class="size-3.5" />
            刷新
          </Button>

          <Popconfirm
            v-if="!isOrgOwner"
            title="确定要退出该组织吗？"
            positive-text="确认退出"
            negative-text="取消"
            @positive-click="handleLeaveOrg"
          >
            <template #trigger>
              <Button
                variant="ghost"
                size="xs"
                class="text-destructive hover:bg-destructive/10 gap-1"
              >
                <LogOut class="size-3.5" />
                退出
              </Button>
            </template>
            退出后将无法继续查看组织数据，如果你同时是该组织主播，绑定也会自动解除。
          </Popconfirm>

          <Button
            v-if="isOrgOwner"
            variant="ghost"
            size="xs"
            class="text-destructive hover:bg-destructive/10 gap-1"
            @click="openDissolveDialog"
          >
            <Trash2 class="size-3.5" />
            解散
          </Button>
        </div>
      </header>

      <!-- 移动端横向滚动导航 -->
      <nav
        aria-label="组织模块导航"
        class="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin"
      >
        <Button
          v-for="item in flatNavItems"
          :key="item.value"
          :variant="activeTab === item.value ? 'default' : 'outline'"
          size="xs"
          class="gap-1.5 shrink-0"
          @click="onTabChange(item.value)"
        >
          <component
            :is="item.icon"
            class="size-3.5"
          />
          <span>{{ item.label }}</span>
          <Badge
            v-if="item.badge"
            variant="secondary"
            size="xs"
            class="font-mono"
          >
            {{ item.badge }}
          </Badge>
        </Button>
      </nav>

      <!-- 主工作台：桌面端左导航 + 右工作区 -->
      <div class="flex flex-col lg:flex-row items-start gap-4">
        <aside
          aria-label="组织模块导航"
          class="hidden lg:block w-52 shrink-0 rounded-lg border border-border/80 bg-card p-2.5 space-y-4 sticky top-4"
        >
          <div
            v-for="group in navGroups"
            :key="group.label"
            class="space-y-1"
          >
            <div class="px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
              {{ group.label }}
            </div>
            <button
              v-for="item in group.items"
              :key="item.value"
              type="button"
              class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer border-0 text-left"
              :class="
                activeTab === item.value
                  ? 'bg-primary/10 text-primary'
                  : 'bg-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              "
              @click="onTabChange(item.value)"
            >
              <component
                :is="item.icon"
                class="size-3.5 shrink-0"
              />
              <span class="truncate flex-1">{{ item.label }}</span>
              <Badge
                v-if="item.badge"
                variant="outline"
                size="xs"
                class="text-emerald-600 border-emerald-500/40 bg-emerald-500/10 font-mono"
              >
                {{ item.badge }}
              </Badge>
            </button>
          </div>
        </aside>

        <main class="flex-1 min-w-0 w-full">
          <MotionContentSwap
            :swap-key="activeTab"
            variant="fade"
          >
            <OrgAnalyzeTab v-if="activeTab === 'analyze'" />
            <OrgMonthlyReportTab v-else-if="activeTab === 'report'" />
            <OrgLivesTab v-else-if="activeTab === 'lives'" />
            <OrgGuardsTab v-else-if="activeTab === 'guards'" />
            <OrgStreamersTab v-else-if="activeTab === 'streamers'" />
            <OrgMembersTab v-else-if="activeTab === 'members'" />
            <OrgScheduleTab v-else-if="activeTab === 'schedule'" />

            <template v-else-if="activeTab === 'points'">
              <OrgPointManage
                v-if="canManagePoints"
                :org-id="orgId"
              />
              <OrgAdminGate
                v-else
                feature="积分管理"
              />
            </template>

            <template v-else-if="activeTab === 'shipping'">
              <PointOrderManage
                v-if="canManageOrders"
                :org-id="orgId"
                :org-name="orgName"
                :refresh-tick="refreshTick"
                :streamer-options="streamersStore.pointManagedOptions.value"
              />
              <OrgAdminGate
                v-else
                feature="订单与发货管理"
              />
            </template>

            <template v-else-if="activeTab === 'settings'">
              <OrgSettingsTab v-if="canManageOrg" />
              <OrgAdminGate
                v-else
                feature="公开页与通知推送"
              />
            </template>

            <template v-else-if="activeTab === 'audit'">
              <OrgAuditTab v-if="canViewAudit" />
              <OrgAdminGate
                v-else
                feature="操作审计"
              />
            </template>
          </MotionContentSwap>
        </main>
      </div>
      </div>
    </MotionContentSwap>

    <!-- 编辑组织信息弹窗 -->
    <Dialog v-model:open="showEditModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑组织信息</DialogTitle>
        </DialogHeader>
        <div class="space-y-3 py-1">
          <FormField
            label="组织名称"
            required
          >
            <Input
              v-model="editOrgName"
              placeholder="请输入组织名称"
              maxlength="100"
              @keyup.enter="saveOrgInfo"
            />
          </FormField>
          <FormField
            label="组织简介"
            description="最多 500 字"
          >
            <Textarea
              v-model="editOrgDescription"
              placeholder="简要介绍组织的定位或协作范围"
              :rows="3"
              maxlength="500"
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            @click="showEditModal = false"
          >
            取消
          </Button>
          <Button
            :loading="savingEdit"
            @click="saveOrgInfo"
          >
            保存更改
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 解散组织二次确认弹窗 -->
    <AlertDialog v-model:open="showDissolveDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>解散组织「{{ orgName }}」</AlertDialogTitle>
          <AlertDialogDescription>
            解散后所有成员关系、主播授权、邀请链接、分组和审计日志都会立即清除且无法恢复。请输入组织名称
            <strong class="text-foreground font-mono">{{ orgName }}</strong> 以确认。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Input
          v-model="dissolveConfirmInput"
          :placeholder="`请输入 ${orgName}`"
          class="font-mono"
        />
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="dissolving">取消</AlertDialogCancel>
          <AlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            :disabled="dissolving || dissolveConfirmInput.trim() !== orgName"
            @click.prevent="handleDissolveOrg"
          >
            确认解散
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
