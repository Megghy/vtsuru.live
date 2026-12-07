<script setup lang="ts">
import { saveAs } from 'file-saver'
import {
  AlertTriangle,
  Cake,
  ChevronDown,
  ChevronUp,
  Crown,
  Download,
  Eye,
  EyeOff,
  History,
  IdCard,
  Inbox,
  ListTodo,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Tag,
  Upload,
  Users,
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
import AssistantTriggerButton from '@/apps/assistant/components/AssistantTriggerButton.vue'
import { onAssistantProposalExecuted } from '@/apps/assistant/events/assistantEvents'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { useFanProfileAiJobs } from '@/shared/composables/useFanProfileAiJobs'
import { broadcastFanProfileSync, useFanProfileSyncListener } from '@/shared/composables/useFanProfileSync'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import BatchImportFanDialog from './BatchImportFanDialog.vue'
import CreateManualFanDialog from './CreateManualFanDialog.vue'
import ExtractLiveFactsDialog from './ExtractLiveFactsDialog.vue'
import FanCardSettingsDialog from './FanCardSettingsDialog.vue'
import FanListRow from './FanListRow.vue'
import FanProfileDetailSheet from './FanProfileDetailSheet.vue'
import PendingFactsInboxDialog from './PendingFactsInboxDialog.vue'

type FilterType =
  | 'all'
  | 'starred'
  | 'todo'
  | 'self'
  | 'birthday'
  | 'pending'
  | 'guard'
  | 'dormant'
  | 'profiled'

const route = useRoute()
const router = useRouter()
const { privacyMode, togglePrivacyMode } = useFanPrivacy()
const aiJobs = useFanProfileAiJobs()
const runningExtractCount = computed(
  () => aiJobs.runningJobs.value.filter((job) => job.kind === 'extract-live').length,
)

aiJobs.onJobFinished((job) => {
  if (job.status === 'succeeded') {
    void fetchList()
  }
})

const loading = ref(false)
const exporting = ref(false)
const keyword = ref('')
const filter = ref<FilterType>('all')
const tagFilter = ref<string>('__all__')
const stageFilter = ref<string>('__all__')
const sort = ref<'lastActive' | 'price' | 'lives' | 'interacts' | 'birthday' | 'updated'>('lastActive')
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

// 批量选择与批处理栏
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

// 弹窗状态：建档 / 情报收件箱 / 名片设置 / 单场挖掘
const createDialogOpen = ref(false)
const batchImportDialogOpen = ref(false)
const inboxDialogOpen = ref(false)
const cardSettingsOpen = ref(false)
const extractDialogOpen = ref(false)

// 详情抽屉与上下翻阅
const detailOpen = ref(false)
const selectedOuid = ref<string | undefined>()
const selectedUid = ref<number | undefined>()

const selectedIndex = computed(() => {
  if (!selectedOuid.value) return -1
  return items.value.findIndex((i) => i.canonicalOUId === selectedOuid.value)
})

function stepDetail(delta: number) {
  const target = items.value[selectedIndex.value + delta]
  if (!target) return
  selectedOuid.value = target.canonicalOUId
  selectedUid.value = target.uId ?? undefined
}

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
    } else {
      toast.error(res.message || '获取粉丝列表失败')
    }
  } finally {
    loading.value = false
  }
}

useFanProfileSyncListener(() => {
  void fetchList()
})

function openDetail(ouid?: string, uid?: number | null) {
  selectedOuid.value = ouid
  selectedUid.value = uid ?? undefined
  detailOpen.value = true
}

function applyStatFilter(target: FilterType) {
  filter.value = filter.value === target ? 'all' : target
  if (filter.value === 'birthday') sort.value = 'birthday'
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
    broadcastFanProfileSync('updated', fan.canonicalOUId)
    toast.success(next ? `已将「${fan.displayName}」设为重点粉丝` : `已取消「${fan.displayName}」的重点粉丝`)
  } else {
    fan.isStarred = !next
    toast.error(res.message || '星标操作失败')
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
      broadcastFanProfileSync('batch')
      void fetchList()
    } else {
      toast.error(res.message || '批量更新失败')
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
  void fetchList()
  openDetail(created.canonicalOUId, created.uId ?? undefined)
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
      toast.error(res.message || '导出失败')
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
  openDetail(ouid, uid)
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

let offAssistantProposal: (() => void) | null = null
onMounted(async () => {
  await Promise.all([fetchList(), aiJobs.syncJobs()])
  offAssistantProposal = onAssistantProposalExecuted('fan', () => {
    void fetchList()
  })
  const qOuid = typeof route.query.ouid === 'string' ? route.query.ouid : undefined
  const qUid = typeof route.query.uid === 'string' ? Number(route.query.uid) : undefined
  if (qOuid || (qUid && qUid > 0)) {
    openDetail(qOuid, qUid)
    void router.replace({ query: {} })
  }
})
onUnmounted(() => {
  offAssistantProposal?.()
})
</script>

<template>
  <div class="space-y-3 w-full min-w-0">
    <ManagePageHeader
      title="粉丝档案"
      subtitle="粉丝手记、自填名片、约定待办、生日提醒与直播中控台实时联动"
    >
      <template #action>
        <div class="flex flex-wrap items-center gap-1.5 max-w-full min-w-0">
          <AssistantTriggerButton
            label="AI 整理情报"
            tooltip="让 AI 汇总待确认粉丝情报、管理约定待办或批量更新粉丝备注与标签"
            :prompt="stats.pendingFactsCount > 0 ? `请帮我查看目前待确认的 ${stats.pendingFactsCount} 条粉丝情报，按置信度整理并提出采纳/忽略建议。` : '请帮我盘点粉丝档案里近期生日提醒、待办事项和重点粉丝动态。'"
            entity-type="fan"
            entity-label="粉丝档案"
            :extra="{
              pendingFactsCount: String(stats.pendingFactsCount),
              openTodosCount: String(stats.openTodosCount),
              upcomingBirthdays: String(stats.upcomingBirthdays),
            }"
            display-mode="dock"
          />

          <Button
            :variant="privacyMode ? 'secondary' : 'outline'"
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

          <Button
            variant="outline"
            @click="cardSettingsOpen = true"
          >
            <IdCard class="size-3.5 mr-1.5 text-primary" />
            名片邀请
            <Badge
              variant="secondary"
              class="ml-1 text-[10px] px-1.5 py-0"
            >
              {{ enableSelfCard ? '开启' : '关闭' }}
            </Badge>
          </Button>

          <Button
            variant="outline"
            @click="inboxDialogOpen = true"
          >
            <Inbox class="size-3.5 mr-1.5 text-brand" />
            情报审核
            <Badge
              v-if="stats.pendingFactsCount > 0"
              variant="default"
              class="ml-1 text-[10px] px-1.5 py-0 tabular-nums"
            >
              {{ stats.pendingFactsCount }}
            </Badge>
          </Button>

          <Button
            variant="secondary"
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
            直播挖掘
            <Badge
              v-if="runningExtractCount > 0"
              variant="outline"
              class="ml-1 text-[10px] px-1.5 py-0 tabular-nums"
            >
              {{ runningExtractCount }}
            </Badge>
          </Button>

          <Button
            variant="outline"
            @click="batchImportDialogOpen = true"
          >
            <Upload class="size-3.5 mr-1.5" />
            批量导入
          </Button>

          <Button
            variant="outline"
            @click="createDialogOpen = true"
          >
            <Plus class="size-3.5 mr-1.5" />
            添加粉丝
          </Button>

          <SimpleTooltip content="导出全量粉丝档案 JSON 备份">
            <Button
              variant="outline"
              size="icon"
              :disabled="exporting"
              @click="handleExportBackup"
            >
              <Loader2
                v-if="exporting"
                class="size-3.5 animate-spin"
              />
              <Download
                v-else
                class="size-3.5"
              />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="刷新列表">
            <Button
              variant="outline"
              size="icon"
              :disabled="loading"
              @click="fetchList"
            >
              <RefreshCw
                class="size-3.5"
                :class="{ 'animate-spin': loading }"
              />
            </Button>
          </SimpleTooltip>
        </div>
      </template>
    </ManagePageHeader>

    <!-- 今日生日 / 纪念日轻提醒条 -->
    <div
      v-if="todayReminders.length > 0"
      class="rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2"
    >
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <Cake class="size-4 text-rose-500 shrink-0" />
        <span class="font-semibold text-foreground">
          今天有 {{ todayReminders.length }} 位粉丝生日 / 纪念日
        </span>
        <Badge
          variant="outline"
          class="text-[10px] gap-1 text-muted-foreground"
        >
          <Lock class="size-2.5" />
          仅提醒主播
        </Badge>
        <button
          v-for="r in todayReminders"
          :key="`today-${r.profileId}-${r.kind}-${r.title}`"
          type="button"
          class="inline-flex items-center gap-1 rounded-full bg-background border border-border px-2.5 py-0.5 text-xs hover:bg-accent transition-colors"
          @click="openDetail(r.canonicalOUId, r.uId)"
        >
          <span class="font-medium">{{ privacyMode ? '•••' : r.displayName }}</span>
          <span class="text-muted-foreground">{{ r.kind === 'birthday' ? '生日' : r.title }}</span>
        </button>
      </div>
      <Button
        size="xs"
        variant="ghost"
        @click="applyStatFilter('birthday')"
      >
        查看近期生日 →
      </Button>
    </div>

    <!-- 紧凑指标速览条 + 可折叠近期提醒（大幅释放首屏列表高度） -->
    <div class="rounded-lg border border-border bg-card px-3 py-2 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 text-xs">
          <Button
            size="xs"
            :variant="filter === 'starred' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('starred')"
          >
            <Star class="size-3.5 mr-1 text-amber-500 fill-amber-400" />
            重点 {{ stats.starredCount }}
          </Button>
          <Button
            size="xs"
            :variant="filter === 'todo' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('todo')"
          >
            <ListTodo class="size-3.5 mr-1 text-amber-500" />
            待办 {{ stats.openTodosCount }}
          </Button>
          <Button
            size="xs"
            :variant="filter === 'self' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('self')"
          >
            <IdCard class="size-3.5 mr-1 text-primary" />
            自填名片 {{ stats.selfSubmittedCount }}
          </Button>
          <Button
            size="xs"
            :variant="filter === 'birthday' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('birthday')"
          >
            <Cake class="size-3.5 mr-1 text-rose-500" />
            30天生日 {{ stats.upcomingBirthdays }}
          </Button>
          <Button
            size="xs"
            :variant="filter === 'pending' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('pending')"
          >
            <AlertTriangle class="size-3.5 mr-1 text-brand" />
            待确认 {{ stats.pendingFactsCount }}
          </Button>
          <Button
            size="xs"
            :variant="filter === 'guard' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('guard')"
          >
            <Crown class="size-3.5 mr-1 text-amber-500" />
            在舰 {{ stats.activeGuardsCount }}
          </Button>
          <Button
            size="xs"
            :variant="filter === 'dormant' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('dormant')"
          >
            <History class="size-3.5 mr-1 text-muted-foreground" />
            沉睡老粉 {{ stats.dormantOldFansCount }}
          </Button>
          <Button
            size="xs"
            :variant="filter === 'profiled' ? 'default' : 'ghost'"
            class="tabular-nums"
            @click="applyStatFilter('profiled')"
          >
            <Users class="size-3.5 mr-1 text-muted-foreground" />
            已建档 {{ stats.totalProfiles }}
          </Button>
        </div>

        <Button
          v-if="reminders.length > 0"
          size="xs"
          variant="ghost"
          class="text-muted-foreground"
          @click="remindersExpanded = !remindersExpanded"
        >
          <Cake class="size-3 mr-1 text-amber-500" />
          近期节点 ({{ reminders.length }})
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

      <div
        v-if="reminders.length > 0 && (remindersExpanded || reminders.length <= 5)"
        class="pt-1.5 border-t border-border/60 flex flex-wrap items-center gap-1.5"
      >
        <button
          v-for="r in visibleReminders"
          :key="`${r.profileId}-${r.kind}-${r.title}`"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/30 hover:bg-muted px-2 py-0.5 text-xs transition-colors"
          @click="openDetail(r.canonicalOUId, r.uId)"
        >
          <span class="font-medium text-foreground">{{ privacyMode ? '•••' : r.displayName }}</span>
          <span class="text-muted-foreground">
            {{ r.kind === 'birthday' ? '生日' : r.years ? `${r.title || '纪念日'} ${r.years}周年` : r.title || '纪念日' }}
            {{ privacyMode && r.kind === 'birthday' ? '••/••' : r.dateLabel }}
          </span>
          <Badge
            :variant="r.daysUntil === 0 ? 'default' : 'secondary'"
            class="text-[10px] px-1.5 py-0 tabular-nums"
          >
            {{ r.daysUntil === 0 ? '今天' : `${r.daysUntil}天后` }}
          </Badge>
        </button>
      </div>
    </div>

    <!-- 筛选与搜索栏 -->
    <div class="flex flex-wrap items-center gap-2 min-w-0">
      <Tabs
        v-model="filter"
        class="max-w-full min-w-0 xl:w-auto overflow-x-auto scrollbar-thin"
      >
        <TabsList>
          <TabsTrigger value="all">全部</TabsTrigger>
          <TabsTrigger value="starred">重点</TabsTrigger>
          <TabsTrigger value="todo">有待办</TabsTrigger>
          <TabsTrigger value="self">自填名片</TabsTrigger>
          <TabsTrigger value="birthday">近期生日</TabsTrigger>
          <TabsTrigger value="pending">待确认</TabsTrigger>
          <TabsTrigger value="guard">在舰</TabsTrigger>
          <TabsTrigger value="dormant">沉睡</TabsTrigger>
        </TabsList>
      </Tabs>

      <div class="relative flex-1 min-w-[180px]">
        <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          v-model="keyword"
          class="pl-8"
          placeholder="搜索称呼、昵称、喜好、标签、备注或 UID..."
        />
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
          批量星标
        </Button>
        <Button
          size="xs"
          variant="outline"
          :disabled="batchSubmitting"
          @click="runBatchUpdate({ isStarred: false })"
        >
          取消星标
        </Button>

        <Select
          :model-value="batchStageValue"
          @update:model-value="handleBatchStageChange"
        >
          <SelectTrigger class="w-32">
            <SelectValue placeholder="批量设阶段..." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__keep__">批量设阶段...</SelectItem>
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

    <!-- 粉丝列表 -->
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
          <span>当页全选（共 {{ total }} 位符合条件）</span>
        </label>
        <span class="hidden sm:inline">点击任意行打开详细档案，支持抽屉内上下翻页</span>
      </div>

      <div
        v-if="loading && items.length === 0"
        class="p-4 space-y-2.5"
      >
        <Skeleton
          v-for="i in 6"
          :key="i"
          class="h-14 rounded-md"
        />
      </div>

      <div
        v-else-if="items.length > 0"
        class="divide-y divide-border"
      >
        <FanListRow
          v-for="fan in items"
          :key="fan.canonicalOUId"
          :fan="fan"
          :selected="selectedOuids.has(fan.canonicalOUId)"
          :birthday-revealed="!!revealedBirthdays[fan.canonicalOUId]"
          @open="openDetail(fan.canonicalOUId, fan.uId)"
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

    <CreateManualFanDialog
      v-model:open="createDialogOpen"
      @created="handleManualCreated"
    />

    <BatchImportFanDialog
      v-model:open="batchImportDialogOpen"
      @imported="fetchList"
    />

    <FanProfileDetailSheet
      v-model:open="detailOpen"
      :ouid="selectedOuid"
      :uid="selectedUid"
      :has-prev="selectedIndex > 0"
      :has-next="selectedIndex >= 0 && selectedIndex < items.length - 1"
      @prev="stepDetail(-1)"
      @next="stepDetail(1)"
      @updated="fetchList"
    />

    <PendingFactsInboxDialog
      v-model:open="inboxDialogOpen"
      @changed="fetchList"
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
      @changed="fetchList"
    />
  </div>
</template>
