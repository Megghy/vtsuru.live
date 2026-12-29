<script setup lang="ts">
import { saveAs } from 'file-saver'
import {
  ArrowLeft,
  Cake,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns2,
  Download,
  Eye,
  EyeOff,
  IdCard,
  Inbox,
  LayoutList,
  Loader2,
  Lock,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Tag,
  Upload,
  X,
} from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import {
  batchUpdateFanProfiles,
  exportFanProfiles,
  FAN_RELATION_STAGES,
  type FanDetailResponse,
  type FanListItem,
  type FanOverviewStats,
  type FanReminderItem,
  type FanTagCountItem,
  getFanList,
  toggleFanStar,
} from '@/api/fanProfile'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import { getUserErrorMessage } from '@/shared/utils'
import { onAssistantProposalExecuted } from '@/domains/assistant/events/assistantEvents'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { useFanProfileAiJobs } from '@/shared/composables/useFanProfileAiJobs'
import { broadcastFanProfileSync, useFanProfileSyncListener } from '@/shared/composables/useFanProfileSync'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import BatchImportFanDialog from './BatchImportFanDialog.vue'
import CreateManualFanDialog from './CreateManualFanDialog.vue'
import ExtractLiveFactsDialog from './ExtractLiveFactsDialog.vue'
import FanCardSettingsDialog from './FanCardSettingsDialog.vue'
import FanCompactListPane, { type FanFilterType, type FanSortType } from './FanCompactListPane.vue'
import FanListRow from './FanListRow.vue'
import FanProfileWorkspace from './FanProfileWorkspace.vue'
import PendingFactsInboxDialog from './PendingFactsInboxDialog.vue'
import { invalidateCachedFanDetail } from './useFanDetailCache'

const route = useRoute()
const router = useRouter()
const { privacyMode, togglePrivacyMode } = useFanPrivacy()
const aiJobs = useFanProfileAiJobs()

// 持久化视图模式：默认窄栏分栏模式，支持切换至全宽列表 ↔ 独立详情页
const viewMode = usePersistedStorage<'split' | 'list'>('vtsuru:fan:view-mode', 'split')

const runningExtractCount = computed(
  () => aiJobs.runningJobs.value.filter((job) => job.kind === 'extract-live').length,
)

aiJobs.onJobFinished((job) => {
  if (job.status === 'succeeded') {
    invalidateCachedFanDetail()
    scheduleFetchList()
  }
})

const loading = ref(false)
const exporting = ref(false)
const keyword = ref('')
const filter = ref<FanFilterType>('all')
const tagFilter = ref<string>('__all__')
const stageFilter = ref<string>('__all__')
const sort = ref<FanSortType>('lastActive')
const page = ref(1)
const pageSize = 30
const revealedBirthdays = ref<Record<string, boolean>>({})
const remindersExpanded = ref(false)

const stats = ref<FanOverviewStats>({
  totalProfiles: 0,
  starredCount: 0,
  upcomingBirthdays: 0,
  pendingFactsCount: 0,
  openTodosCount: 0,
  selfSubmittedCount: 0,
  activeGuardsCount: 0,
  dormantOldFansCount: 0,
})
const total = ref(0)
const items = ref<FanListItem[]>([])
const reminders = ref<FanReminderItem[]>([])
const allTags = ref<FanTagCountItem[]>([])
const enableSelfCard = ref(true)
const selfCardPrompt = ref('')

const todayReminders = computed(() => reminders.value.filter((r) => r.daysUntil === 0))
const visibleReminders = computed(() =>
  remindersExpanded.value ? reminders.value : reminders.value.slice(0, 5),
)

// 列表模式下的分段 Tab 配置（合并统计数字，消除重复指标条）
const listFilterTabs = computed<Array<{ value: FanFilterType; label: string; count?: number }>>(() => [
  { value: 'all', label: '全部' },
  { value: 'starred', label: '重点', count: stats.value.starredCount },
  { value: 'todo', label: '待办', count: stats.value.openTodosCount },
  { value: 'self', label: '名片', count: stats.value.selfSubmittedCount },
  { value: 'birthday', label: '生日', count: stats.value.upcomingBirthdays },
  { value: 'pending', label: '待确认', count: stats.value.pendingFactsCount },
  { value: 'guard', label: '在舰', count: stats.value.activeGuardsCount },
  { value: 'dormant', label: '沉睡', count: stats.value.dormantOldFansCount },
  { value: 'profiled', label: '已建档', count: stats.value.totalProfiles },
])

// 批量选择与批处理栏（列表模式）
const selectedOuids = ref<Set<string>>(new Set())
const batchSubmitting = ref(false)
const batchTagInput = ref('')
const batchStageValue = ref<string>('__keep__')

const allPageSelected = computed(
  () => items.value.length > 0 && items.value.every((f) => selectedOuids.value.has(f.canonicalOUId)),
)

function toggleRowSelect(ouid: string, checked: boolean) {
  const next = new Set(selectedOuids.value)
  if (checked) next.add(ouid)
  else next.delete(ouid)
  selectedOuids.value = next
}

function toggleSelectPage(checked: boolean) {
  const next = new Set(selectedOuids.value)
  for (const fan of items.value) {
    if (checked) next.add(fan.canonicalOUId)
    else next.delete(fan.canonicalOUId)
  }
  selectedOuids.value = next
}

function clearSelection() {
  selectedOuids.value = new Set()
}

// 辅助功能弹窗状态
const createDialogOpen = ref(false)
const batchImportDialogOpen = ref(false)
const inboxDialogOpen = ref(false)
const cardSettingsOpen = ref(false)
const extractDialogOpen = ref(false)

// 路由参数与当前选中粉丝
const workspaceRef = ref<InstanceType<typeof FanProfileWorkspace> | null>(null)
const pendingUid = ref<number | undefined>()
const autoSelectedOuid = ref<string | undefined>()
const mobileDetailVisible = ref(false)

const routeOuid = computed(() => {
  const raw = route.params.ouid
  const text = Array.isArray(raw) ? raw[0] : raw
  return text?.trim() || undefined
})

const activeOuid = computed(() => {
  if (routeOuid.value) return routeOuid.value
  if (viewMode.value === 'split' && !pendingUid.value) {
    return autoSelectedOuid.value
  }
  return undefined
})

const activeUid = computed(() => (routeOuid.value ? undefined : pendingUid.value))

const isStandaloneDetail = computed(
  () => viewMode.value === 'list' && Boolean(routeOuid.value || pendingUid.value),
)

const selectedIndex = computed(() => {
  if (!activeOuid.value) return -1
  return items.value.findIndex((i) => i.canonicalOUId === activeOuid.value)
})

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

async function fetchList() {
  loading.value = true
  try {
    const res = await getFanList({
      keyword: keyword.value.trim() || undefined,
      filter: filter.value,
      tag: tagFilter.value !== '__all__' ? tagFilter.value : undefined,
      stage: stageFilter.value !== '__all__' ? stageFilter.value : undefined,
      sort: sort.value,
      page: page.value,
      pageSize,
    })
    if (res.code === 200 && res.data) {
      stats.value = res.data.stats
      total.value = res.data.total
      items.value = res.data.items
      reminders.value = res.data.upcomingReminders
      allTags.value = res.data.allTags ?? []
      enableSelfCard.value = res.data.enableSelfCard
      selfCardPrompt.value = res.data.selfCardPrompt ?? ''

      // 分栏模式首次进入或当前自动选中项不在列表时，默认预览第一位
      if (!routeOuid.value && !pendingUid.value) {
        const stillExists =
          autoSelectedOuid.value &&
          res.data.items.some((item) => item.canonicalOUId === autoSelectedOuid.value)
        if (!stillExists) {
          autoSelectedOuid.value = res.data.items[0]?.canonicalOUId
        }
      }
    } else {
      toast.error(getUserErrorMessage(res.message, '获取粉丝列表失败'))
    }
  } finally {
    loading.value = false
  }
}

let fetchCoalesceTimer: ReturnType<typeof setTimeout> | undefined
function scheduleFetchList() {
  clearTimeout(fetchCoalesceTimer)
  fetchCoalesceTimer = setTimeout(() => {
    void fetchList()
  }, 60)
}

useFanProfileSyncListener((ev) => {
  invalidateCachedFanDetail(ev.canonicalOUId)
  scheduleFetchList()
})

async function selectFan(ouid?: string, uid?: number | null, pushHistory = false) {
  if (ouid && ouid === activeOuid.value && (!isStandaloneDetail.value ? viewMode.value === 'split' : true)) {
    mobileDetailVisible.value = true
    return
  }
  const canLeave = await (workspaceRef.value?.confirmLeave() ?? Promise.resolve(true))
  if (!canLeave) return

  if (ouid) {
    pendingUid.value = undefined
    autoSelectedOuid.value = ouid
    mobileDetailVisible.value = true
    const nav = pushHistory ? router.push : router.replace
    await nav({ name: 'manage-fans', params: { ouid } })
  } else if (uid && uid > 0) {
    pendingUid.value = uid
    mobileDetailVisible.value = true
    await router.replace({ name: 'manage-fans' })
  }
}

async function backToList() {
  const canLeave = await (workspaceRef.value?.confirmLeave() ?? Promise.resolve(true))
  if (!canLeave) return
  pendingUid.value = undefined
  mobileDetailVisible.value = false
  if (routeOuid.value) {
    await router.push({ name: 'manage-fans' })
  }
}

async function stepDetail(delta: number) {
  const target = items.value[selectedIndex.value + delta]
  if (!target) return
  await selectFan(target.canonicalOUId, target.uId, false)
}

async function handleViewModeChange(val: unknown) {
  const next = String(val ?? '') as 'split' | 'list'
  if (next !== 'split' && next !== 'list') return
  if (next === viewMode.value) return

  if (next === 'list' && routeOuid.value) {
    // 从分栏切到全宽列表时，返回全宽列表视图（保留筛选与分页）
    const canLeave = await (workspaceRef.value?.confirmLeave() ?? Promise.resolve(true))
    if (!canLeave) return
    pendingUid.value = undefined
    viewMode.value = 'list'
    await router.replace({ name: 'manage-fans' })
    return
  }

  viewMode.value = next
  if (next === 'split' && !routeOuid.value && !autoSelectedOuid.value && items.value.length > 0) {
    autoSelectedOuid.value = items.value[0].canonicalOUId
  }
}

function switchStandaloneToSplit() {
  viewMode.value = 'split'
  mobileDetailVisible.value = true
}

function handleResolvedOuid(resolved: string) {
  pendingUid.value = undefined
  autoSelectedOuid.value = resolved
  if (routeOuid.value !== resolved) {
    void router.replace({ name: 'manage-fans', params: { ouid: resolved } })
  }
}

function resetFilters() {
  keyword.value = ''
  filter.value = 'all'
  stageFilter.value = '__all__'
  tagFilter.value = '__all__'
  sort.value = 'lastActive'
  page.value = 1
}

function toggleRevealBirthday(ouid: string) {
  if (privacyMode.value) {
    toast.info('当前处于防露屏模式，关闭后可单独展开生日')
    return
  }
  revealedBirthdays.value[ouid] = !revealedBirthdays.value[ouid]
}

async function handleToggleStar(fan: FanListItem) {
  const next = !fan.isStarred
  fan.isStarred = next
  const res = await toggleFanStar({
    oUId: fan.canonicalOUId,
    uId: fan.uId ?? undefined,
    latestKnownName: fan.latestKnownName || undefined,
    isStarred: next,
  })
  if (res.code === 200) {
    stats.value.starredCount = Math.max(0, stats.value.starredCount + (next ? 1 : -1))
    invalidateCachedFanDetail(fan.canonicalOUId)
    broadcastFanProfileSync('updated', fan.canonicalOUId)
    if (fan.canonicalOUId === activeOuid.value) {
      void workspaceRef.value?.reload()
    }
    toast.success(next ? `已将「${fan.displayName}」设为重点粉丝` : `已取消「${fan.displayName}」的重点粉丝`)
  } else {
    fan.isStarred = !next
    toast.error(getUserErrorMessage(res.message, '重点粉丝设置失败'))
  }
}

async function runBatchUpdate(payload: {
  isStarred?: boolean
  addTags?: string[]
  relationStage?: string
}) {
  const ids = [...selectedOuids.value]
  if (ids.length === 0 || batchSubmitting.value) return
  batchSubmitting.value = true
  try {
    const res = await batchUpdateFanProfiles({
      canonicalOUIds: ids,
      ...payload,
    })
    if (res.code === 200) {
      toast.success(`已批量更新 ${res.data ?? ids.length} 位粉丝档案`)
      batchTagInput.value = ''
      batchStageValue.value = '__keep__'
      clearSelection()
      invalidateCachedFanDetail()
      broadcastFanProfileSync('batch')
      scheduleFetchList()
    } else {
      toast.error(getUserErrorMessage(res.message, '批量更新失败'))
    }
  } finally {
    batchSubmitting.value = false
  }
}

function handleBatchAddTag() {
  const raw = batchTagInput.value
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (raw.length === 0) return
  void runBatchUpdate({ addTags: raw })
}

function handleBatchStageChange(val: unknown) {
  const stage = String(val ?? '__keep__')
  batchStageValue.value = stage
  if (stage === '__keep__') return
  void runBatchUpdate({ relationStage: stage === '__clear__' ? '' : stage })
}

function handleManualCreated(created: FanDetailResponse) {
  scheduleFetchList()
  void selectFan(created.canonicalOUId, created.uId ?? undefined, viewMode.value === 'list')
}

async function handleExportBackup() {
  if (exporting.value) return
  exporting.value = true
  try {
    const res = await exportFanProfiles()
    if (res.code === 200 && res.data) {
      const json = JSON.stringify(res.data, null, 2)
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
      const dateTag = new Date().toISOString().slice(0, 10)
      saveAs(blob, `vtsuru-fan-profiles-${dateTag}.json`)
      toast.success(`已导出 ${res.data.count} 份粉丝档案备份`)
    } else {
      toast.error(getUserErrorMessage(res.message, '导出失败'))
    }
  } finally {
    exporting.value = false
  }
}

function handleCardSettingsSaved(payload: { enableSelfCard: boolean; selfCardPrompt: string }) {
  enableSelfCard.value = payload.enableSelfCard
  selfCardPrompt.value = payload.selfCardPrompt
}

function handleOpenFanFromInbox(ouid: string, uid?: number | null) {
  inboxDialogOpen.value = false
  void selectFan(ouid, uid, viewMode.value === 'list')
}

function handleFilterUpdate(next: FanFilterType) {
  filter.value = next
  if (next === 'birthday') {
    sort.value = 'birthday'
  }
}

watch([filter, tagFilter, stageFilter, sort], () => {
  page.value = 1
  void fetchList()
})

watch(page, () => {
  void fetchList()
})

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(keyword, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    void fetchList()
  }, 300)
})

// 兼容旧的 ?ouid= / ?uid= 直达链接，自动规范化到 /manage/fans/:ouid
watch(
  () => [route.query.ouid, route.query.uid],
  ([rawOuid, rawUid]) => {
    const qOuid = typeof rawOuid === 'string' ? rawOuid.trim() : undefined
    const qUid = typeof rawUid === 'string' ? Number(rawUid) : undefined
    if (qOuid) {
      pendingUid.value = undefined
      autoSelectedOuid.value = qOuid
      mobileDetailVisible.value = true
      void router.replace({ name: 'manage-fans', params: { ouid: qOuid }, query: {} })
    } else if (qUid && qUid > 0) {
      pendingUid.value = qUid
      mobileDetailVisible.value = true
      void router.replace({ name: 'manage-fans', query: {} })
    }
  },
  { immediate: true },
)

let offAssistantProposal: (() => void) | null = null
onMounted(async () => {
  await Promise.all([fetchList(), aiJobs.syncJobs()])
  offAssistantProposal = onAssistantProposalExecuted('fan', () => {
    invalidateCachedFanDetail()
    scheduleFetchList()
  })
})
onUnmounted(() => {
  offAssistantProposal?.()
  clearTimeout(searchTimer)
  clearTimeout(fetchCoalesceTimer)
})
</script>

<template>
  <div class="space-y-3 w-full min-w-0">
    <!-- 顶部页头：主操作聚焦 + 低频工具收口 -->
    <ManagePageHeader
      title="粉丝档案"
      subtitle="粉丝名片、手记待办、粉丝线索与互动档案"
    >
      <template #action>
        <div class="flex flex-wrap items-center gap-1.5 max-w-full min-w-0">
          <Button variant="outline" @click="cardSettingsOpen = true">
            <IdCard class="size-3.5" />
            粉丝自填名片
            <Badge variant="secondary">{{ enableSelfCard ? '开启' : '关闭' }}</Badge>
          </Button>
          <ToggleGroup
            type="single"
            :model-value="viewMode"
            @update:model-value="handleViewModeChange"
          >
            <SimpleTooltip content="分栏工作台（左侧窄列表 + 右侧常驻详情）">
              <ToggleGroupItem
                value="split"
                aria-label="分栏视图"
                class="gap-1 px-2.5"
              >
                <Columns2 class="size-3.5" />
                <span>分栏</span>
              </ToggleGroupItem>
            </SimpleTooltip>
            <SimpleTooltip content="全宽列表（适合批量操作与完整对比，点选进入独立详情页）">
              <ToggleGroupItem
                value="list"
                aria-label="列表视图"
                class="gap-1 px-2.5"
              >
                <LayoutList class="size-3.5" />
                <span>列表</span>
              </ToggleGroupItem>
            </SimpleTooltip>
          </ToggleGroup>

          <AssistantTriggerButton
            label="AI 整理线索"
            tooltip="让 AI 汇总待确认线索、管理约定待办或批量更新粉丝备注与标签"
            :prompt="stats.pendingFactsCount > 0 ? `请帮我查看目前待确认的 ${stats.pendingFactsCount} 条粉丝线索，按置信度整理并提出采纳/忽略建议。` : '请帮我盘点粉丝档案里近期生日提醒、待办事项和重点粉丝动态。'"
            entity-type="fan"
            entity-label="粉丝档案"
            :extra="{
              pendingFactsCount: String(stats.pendingFactsCount),
              openTodosCount: String(stats.openTodosCount),
              upcomingBirthdays: String(stats.upcomingBirthdays),
            }"
          />

          <Button
            :variant="stats.pendingFactsCount > 0 ? 'secondary' : 'outline'"
            @click="inboxDialogOpen = true"
          >
            <Inbox class="size-3.5 mr-1.5 text-brand" />
            待确认线索
            <Badge
              v-if="stats.pendingFactsCount > 0"
              variant="default"
              class="ml-1 text-[10px] px-1.5 py-0 tabular-nums"
            >
              {{ stats.pendingFactsCount }}
            </Badge>
          </Button>

          <Button
            variant="outline"
            @click="extractDialogOpen = true"
          >
            <Loader2
              v-if="runningExtractCount > 0"
              class="size-3.5 mr-1.5 animate-spin text-brand"
            />
            <Sparkles
              v-else
              class="size-3.5 mr-1.5 text-brand"
            />
            直播线索
            <Badge
              v-if="runningExtractCount > 0"
              variant="secondary"
              class="ml-1 text-[10px] px-1.5 py-0 tabular-nums"
            >
              {{ runningExtractCount }}
            </Badge>
          </Button>

          <SimpleTooltip :content="privacyMode ? '关闭防露屏模式' : '开启防露屏模式（隐藏生日、消费与隐私备注）'">
            <Button
              :variant="privacyMode ? 'secondary' : 'outline'"
              :aria-label="privacyMode ? '关闭防露屏模式' : '开启防露屏模式'"
              @click="togglePrivacyMode"
            >
              <EyeOff
                v-if="privacyMode"
                class="size-3.5 mr-1.5 text-amber-500"
              />
              <Eye
                v-else
                class="size-3.5 mr-1.5"
              />
              {{ privacyMode ? '防露屏中' : '防露屏' }}
            </Button>
          </SimpleTooltip>

          <Button
            variant="outline"
            @click="createDialogOpen = true"
          >
            <Plus class="size-3.5 mr-1.5" />
            添加粉丝
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <span class="inline-flex">
                <SimpleTooltip content="更多工具与数据管理">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="更多工具"
                  >
                    <MoreHorizontal class="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              class="w-48"
            >
              <DropdownMenuItem @click="batchImportDialogOpen = true">
                <Upload class="size-3.5 mr-2" />
                批量导入 (Excel / CSV)
              </DropdownMenuItem>
              <DropdownMenuItem
                :disabled="exporting"
                @click="handleExportBackup"
              >
                <Loader2
                  v-if="exporting"
                  class="size-3.5 mr-2 animate-spin"
                />
                <Download
                  v-else
                  class="size-3.5 mr-2"
                />
                导出 JSON 备份
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                :disabled="loading"
                @click="fetchList"
              >
                <RefreshCw
                  class="size-3.5 mr-2"
                  :class="{ 'animate-spin': loading }"
                />
                刷新粉丝列表
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </template>
    </ManagePageHeader>

    <!-- 合并后的单行生日 / 纪念日提醒条（仅存在提醒且不在独立详情页时展示） -->
    <div
      v-if="reminders.length > 0 && !isStandaloneDetail"
      class="rounded-lg border px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
      :class="
        todayReminders.length > 0
          ? 'border-primary/35 bg-primary/5'
          : 'border-border bg-card'
      "
    >
      <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
        <Cake
          class="size-3.5 shrink-0"
          :class="todayReminders.length > 0 ? 'text-rose-500' : 'text-amber-500'"
        />
        <span class="font-medium text-foreground shrink-0">
          {{ todayReminders.length > 0 ? `今日 ${todayReminders.length} 位生日/纪念日` : `近期节点 (${reminders.length})` }}
        </span>
        <Badge
          v-if="todayReminders.length > 0"
          variant="outline"
          class="text-[10px] gap-1 text-muted-foreground"
        >
          <Lock class="size-2.5" />
          仅主播可见
        </Badge>

        <Button
          v-for="r in visibleReminders"
          :key="`${r.profileId}-${r.kind}-${r.title}`"
          type="button"
          size="xs"
          variant="outline"
          class="rounded-full px-2.5 gap-1.5 bg-background/80"
          @click="selectFan(r.canonicalOUId, r.uId, viewMode === 'list')"
        >
          <span class="font-medium text-foreground">{{ privacyMode ? '•••' : r.displayName }}</span>
          <span class="text-[11px] text-muted-foreground">
            {{ r.kind === 'birthday' ? '生日' : r.years ? `${r.title || '纪念日'} ${r.years}周年` : r.title || '纪念日' }}
            {{ privacyMode && r.kind === 'birthday' ? '••/••' : r.dateLabel }}
          </span>
          <Badge
            :variant="r.daysUntil === 0 ? 'default' : 'secondary'"
            class="text-[10px] px-1 py-0 tabular-nums"
          >
            {{ r.daysUntil === 0 ? '今天' : `${r.daysUntil}天` }}
          </Badge>
        </Button>
      </div>

      <Button
        v-if="reminders.length > 5"
        size="xs"
        variant="ghost"
        class="text-muted-foreground shrink-0"
        @click="remindersExpanded = !remindersExpanded"
      >
        {{ remindersExpanded ? '收起' : `展开全部 (${reminders.length})` }}
        <ChevronUp
          v-if="remindersExpanded"
          class="size-3 ml-1"
        />
        <ChevronDown
          v-else
          class="size-3 ml-1"
        />
      </Button>
    </div>

    <!-- ==================== 视图一：窄栏分栏模式（默认） ==================== -->
    <div
      v-if="viewMode === 'split'"
      class="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-3 lg:min-h-[480px]"
      :class="reminders.length > 0 ? 'lg:h-[calc(100dvh-240px)]' : 'lg:h-[calc(100dvh-196px)]'"
    >
      <div
        class="min-h-0 h-[520px] lg:h-full"
        :class="{ 'hidden lg:block': mobileDetailVisible && activeOuid }"
      >
        <FanCompactListPane
          :items="items"
          :total="total"
          :page="page"
          :total-pages="totalPages"
          :loading="loading"
          :selected-ouid="activeOuid"
          :stats="stats"
          :all-tags="allTags"
          :keyword="keyword"
          :filter="filter"
          :stage-filter="stageFilter"
          :tag-filter="tagFilter"
          :sort="sort"
          @update:keyword="keyword = $event"
          @update:filter="handleFilterUpdate"
          @update:stage-filter="stageFilter = $event"
          @update:tag-filter="tagFilter = $event"
          @update:sort="sort = $event"
          @update:page="page = $event"
          @select="(ouid, uid) => selectFan(ouid, uid, false)"
          @toggle-star="handleToggleStar"
          @reset-filters="resetFilters"
        />
      </div>

      <div
        class="min-w-0 min-h-0 flex flex-col gap-2 lg:h-full"
        :class="{ 'hidden lg:flex': !mobileDetailVisible && !activeOuid }"
      >
        <!-- 移动端返回窄列表入口 -->
        <div
          v-if="mobileDetailVisible"
          class="flex lg:hidden items-center justify-between"
        >
          <Button
            size="xs"
            variant="outline"
            @click="mobileDetailVisible = false"
          >
            <ArrowLeft class="size-3.5 mr-1" />
            返回粉丝列表
          </Button>
        </div>

        <div class="flex-1 min-h-0">
          <FanProfileWorkspace
            ref="workspaceRef"
            :ouid="activeOuid"
            :uid="activeUid"
            variant="split"
            :has-prev="selectedIndex > 0"
            :has-next="selectedIndex >= 0 && selectedIndex < items.length - 1"
            @prev="stepDetail(-1)"
            @next="stepDetail(1)"
            @updated="scheduleFetchList"
            @resolved-ouid="handleResolvedOuid"
          />
        </div>
      </div>
    </div>

    <!-- ==================== 视图二 A：列表模式 -> 独立详情工作台 ==================== -->
    <template v-else-if="isStandaloneDetail">
      <div class="flex-between gap-2 flex-wrap rounded-lg border border-border bg-card px-3 py-2">
        <div class="flex items-center gap-2">
          <Button
            size="xs"
            variant="ghost"
            @click="backToList"
          >
            <ArrowLeft class="size-3.5 mr-1" />
            返回粉丝列表
          </Button>
          <span
            v-if="selectedIndex >= 0"
            class="text-xs text-muted-foreground tabular-nums"
          >
            当前列表第 {{ selectedIndex + 1 }} / {{ items.length }} 位
          </span>
        </div>

        <div class="flex items-center gap-1.5">
          <template v-if="selectedIndex >= 0">
            <Button
              size="xs"
              variant="outline"
              :disabled="selectedIndex <= 0"
              @click="stepDetail(-1)"
            >
              <ChevronLeft class="size-3.5 mr-0.5" />
              上一位
            </Button>
            <Button
              size="xs"
              variant="outline"
              :disabled="selectedIndex >= items.length - 1"
              @click="stepDetail(1)"
            >
              下一位
              <ChevronRight class="size-3.5 ml-0.5" />
            </Button>
          </template>
          <Button
            size="xs"
            variant="secondary"
            @click="switchStandaloneToSplit"
          >
            <Columns2 class="size-3.5 mr-1" />
            展开侧栏列表
          </Button>
        </div>
      </div>

      <FanProfileWorkspace
        ref="workspaceRef"
        :ouid="routeOuid"
        :uid="pendingUid"
        variant="standalone"
        @updated="scheduleFetchList"
        @resolved-ouid="handleResolvedOuid"
      />
    </template>

    <!-- ==================== 视图二 B：全宽列表模式 ==================== -->
    <template v-else>
      <!-- 单排筛选与搜索区（统计数字直接融入分段 Tabs） -->
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <Tabs
            :model-value="filter"
            class="max-w-full min-w-0 overflow-x-auto scrollbar-thin"
            @update:model-value="handleFilterUpdate(String($event ?? 'all') as FanFilterType)"
          >
            <TabsList>
              <TabsTrigger
                v-for="tab in listFilterTabs"
                :key="tab.value"
                :value="tab.value"
                class="gap-1"
              >
                <span>{{ tab.label }}</span>
                <span
                  v-if="tab.count !== undefined && tab.count > 0"
                  class="text-[10px] text-muted-foreground tabular-nums"
                >
                  {{ tab.count }}
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <div class="relative flex-1 min-w-[200px]">
            <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              v-model="keyword"
              class="pl-8 pr-7"
              placeholder="搜索称呼、昵称、喜好、标签、备注或 UID..."
            />
            <Button
              v-if="keyword"
              type="button"
              variant="ghost"
              size="none"
              aria-label="清空搜索"
              class="size-5 rounded-sm absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              @click="keyword = ''"
            >
              <X class="size-3" />
            </Button>
          </div>

          <Select v-model="stageFilter">
            <SelectTrigger class="w-32">
              <SelectValue placeholder="关系阶段" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部阶段</SelectItem>
              <SelectItem
                v-for="st in FAN_RELATION_STAGES.filter((s) => s.value)"
                :key="st.value"
                :value="st.value"
              >
                {{ st.label }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="tagFilter">
            <SelectTrigger class="w-36">
              <SelectValue placeholder="标签筛选" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部标签</SelectItem>
              <SelectItem
                v-for="t in allTags"
                :key="t.tag"
                :value="t.tag"
              >
                {{ t.tag }} ({{ t.count }})
              </SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="sort">
            <SelectTrigger class="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="lastActive">最近活跃</SelectItem>
              <SelectItem value="price">累计消费</SelectItem>
              <SelectItem value="lives">参与场次</SelectItem>
              <SelectItem value="interacts">累计互动</SelectItem>
              <SelectItem value="birthday">生日临近</SelectItem>
              <SelectItem value="updated">最近编辑</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <!-- 多选批量操作工具条 -->
      <div
        v-if="selectedOuids.size > 0"
        class="rounded-lg border border-primary/40 bg-primary/5 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div class="flex items-center gap-2">
          <span class="font-semibold text-foreground tabular-nums">已选择 {{ selectedOuids.size }} 位粉丝</span>
          <Button
            size="xs"
            variant="ghost"
            @click="toggleSelectPage(true)"
          >
            全选当页
          </Button>
          <Button
            size="xs"
            variant="ghost"
            class="text-muted-foreground"
            @click="clearSelection"
          >
            <X class="size-3 mr-0.5" />
            取消选择
          </Button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="secondary"
            :disabled="batchSubmitting"
            @click="runBatchUpdate({ isStarred: true })"
          >
            <Star class="size-3 mr-1 text-amber-500 fill-amber-400" />
            批量设为重点
          </Button>
          <Button
            size="xs"
            variant="outline"
            :disabled="batchSubmitting"
            @click="runBatchUpdate({ isStarred: false })"
          >
            取消重点
          </Button>

          <Select
            :model-value="batchStageValue"
            @update:model-value="handleBatchStageChange"
          >
            <SelectTrigger class="w-32">
              <SelectValue placeholder="批量设置阶段" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__keep__">批量设置阶段</SelectItem>
              <SelectItem
                v-for="st in FAN_RELATION_STAGES.filter((s) => s.value)"
                :key="st.value"
                :value="st.value"
              >
                设为：{{ st.label }}
              </SelectItem>
              <SelectItem value="__clear__">清除阶段分级</SelectItem>
            </SelectContent>
          </Select>

          <div class="flex items-center gap-1">
            <Input
              v-model="batchTagInput"
              class="w-36"
              placeholder="输入标签回车添加..."
              @keydown.enter.prevent="handleBatchAddTag"
            />
            <Button
              size="xs"
              variant="secondary"
              :disabled="!batchTagInput.trim() || batchSubmitting"
              @click="handleBatchAddTag"
            >
              <Tag class="size-3 mr-1" />
              加标签
            </Button>
          </div>
        </div>
      </div>

      <!-- 全宽粉丝列表 -->
      <Card class="overflow-hidden">
        <div
          v-if="items.length > 0"
          class="px-4 py-2 border-b border-border bg-muted/20 flex-between text-[11px] text-muted-foreground"
        >
          <label class="flex items-center gap-2 cursor-pointer select-none">
            <Checkbox
              :model-value="allPageSelected"
              @update:model-value="toggleSelectPage(Boolean($event))"
            />
            <span class="tabular-nums">当页全选（共 {{ total }} 位符合条件）</span>
          </label>
          <span class="hidden sm:inline">点击任意行进入完整档案工作台</span>
        </div>

        <MotionContentSwap
          :swap-key="loading && items.length === 0 ? 'loading' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="loading && items.length === 0"
            variant="rows"
            :count="6"
            class="p-4"
          />

          <div
            v-else-if="items.length > 0"
            class="divide-y divide-border"
          >
            <FanListRow
              v-for="fan in items"
              :key="fan.canonicalOUId"
              v-reveal="'row'"
              :fan="fan"
              :selected="selectedOuids.has(fan.canonicalOUId)"
              :birthday-revealed="!!revealedBirthdays[fan.canonicalOUId]"
              @open="selectFan(fan.canonicalOUId, fan.uId, true)"
              @toggle-select="toggleRowSelect(fan.canonicalOUId, $event)"
              @toggle-star="handleToggleStar(fan)"
              @toggle-birthday="toggleRevealBirthday(fan.canonicalOUId)"
            />
          </div>

          <div
            v-else
            class="p-10"
          >
            <Empty description="当前条件下暂无粉丝数据" />
          </div>
        </MotionContentSwap>

        <div
          v-if="total > pageSize"
          class="px-4 py-2.5 border-t border-border flex-between text-xs text-muted-foreground"
        >
          <span class="tabular-nums">共 {{ total }} 位粉丝，第 {{ page }} / {{ totalPages }} 页</span>
          <div class="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              :disabled="page <= 1"
              @click="page--"
            >
              上一页
            </Button>
            <Button
              variant="outline"
              size="xs"
              :disabled="page >= totalPages"
              @click="page++"
            >
              下一页
            </Button>
          </div>
        </div>
      </Card>
    </template>

    <!-- 全局辅助弹窗 -->
    <CreateManualFanDialog
      v-model:open="createDialogOpen"
      @created="handleManualCreated"
    />

    <BatchImportFanDialog
      v-model:open="batchImportDialogOpen"
      @imported="scheduleFetchList"
    />

    <PendingFactsInboxDialog
      v-model:open="inboxDialogOpen"
      @changed="scheduleFetchList"
      @open-fan="handleOpenFanFromInbox"
    />

    <FanCardSettingsDialog
      v-model:open="cardSettingsOpen"
      :enable-self-card="enableSelfCard"
      :self-card-prompt="selfCardPrompt"
      @saved="handleCardSettingsSaved"
    />

    <ExtractLiveFactsDialog
      v-model:open="extractDialogOpen"
      @changed="scheduleFetchList"
    />
  </div>
</template>
