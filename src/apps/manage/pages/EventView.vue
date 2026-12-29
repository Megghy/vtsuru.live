<script setup lang="ts">
import { format } from 'date-fns'
import { saveAs } from 'file-saver'
import {
  ArrowRightLeft,
  Download,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  User,
} from 'lucide-vue-next'
import { computed, defineAsyncComponent, onUnmounted, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import {
  createManualGuardEvent,
  deleteGuardEvent as apiDeleteGuardEvent,
  queryDanmakuEvents,
  type UnifiedDanmakuDto,
} from '@/api/danmakuEvents'
import { getApiHistoryGuardsList, getApiHistoryGuardsStats } from '@/api/generated/history/history'
import { EventDataTypes } from '@/api/generated/model'
import EventFetcherStatusCard from '@/apps/manage/components/event-fetcher/EventFetcherStatusCard.vue'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { AVATAR_URL, isTauri } from '@/shared/config'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { DateRangePicker } from '@/shared/ui/date-picker'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, getUserErrorMessage, GuidUtils, useMessage } from '@/shared/utils'
import { buildCsvContent } from '@/shared/utils/csv'

interface GuardMemberModel {
  guardOUId: string
  username: string
  guardLevel: string
  accompanyDays: number
  isActive: boolean
  lastUpdateTime: string
}

interface GuardStatsModel {
  totalCount: number
  governorCount: number
  admiralCount: number
  captainCount: number
  avgAccompanyDays: number
  maxAccompanyDays: number
  lastUpdateTime: string
}

const MAX_SPAN_MS = 90 * 24 * 60 * 60 * 1000
const PAGE_LIMIT = 100

const EVENT_TYPE_OPTIONS = [
  { value: String(EventDataTypes.Guard), type: EventDataTypes.Guard, label: '上舰' },
  { value: String(EventDataTypes.SC), type: EventDataTypes.SC, label: 'SC' },
  { value: String(EventDataTypes.Gift), type: EventDataTypes.Gift, label: '礼物' },
  { value: String(EventDataTypes.Message), type: EventDataTypes.Message, label: '弹幕' },
  { value: String(EventDataTypes.Enter), type: EventDataTypes.Enter, label: '进房' },
  { value: String(EventDataTypes.Like), type: EventDataTypes.Like, label: '点赞' },
  { value: String(EventDataTypes.Follow), type: EventDataTypes.Follow, label: '关注' },
] as const

const accountInfo = useAccount()
const message = useMessage()
const inDesktopClient = isTauri()
const reconcileSheetOpen = ref(false)
const manualGuardOpen = ref(false)
const AsyncGuardReconcilePanel = inDesktopClient
  ? defineAsyncComponent(() => import('@/apps/client/components/fans/GuardReconcilePanel.vue'))
  : null

// 时间范围（默认近 7 天，避免全量弹幕流首屏跨度过大）
function computePresetRange(preset: 'today' | '7d' | 'thisMonth' | 'lastMonth'): [number, number] {
  const now = new Date()
  if (preset === 'today') {
    return [new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), now.getTime()]
  }
  if (preset === '7d') {
    return [new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime(), now.getTime()]
  }
  if (preset === 'lastMonth') {
    return [
      new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(),
      new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999).getTime(),
    ]
  }
  return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), now.getTime()]
}

const initialRange = computePresetRange('7d')
const selectedDate = ref<[number, number]>(initialRange)
const activeQueryWindow = ref<[number, number]>(initialRange)
const datePreset = ref<'today' | '7d' | 'thisMonth' | 'lastMonth' | ''>('7d')
const startDateInput = ref(format(initialRange[0], 'yyyy-MM-dd'))
const endDateInput = ref(format(initialRange[1], 'yyyy-MM-dd'))

function setDateRangePreset(preset: 'today' | '7d' | 'thisMonth' | 'lastMonth') {
  const [start, end] = computePresetRange(preset)
  datePreset.value = preset
  selectedDate.value = [start, end]
  startDateInput.value = format(start, 'yyyy-MM-dd')
  endDateInput.value = format(end, 'yyyy-MM-dd')
}

function handleDateInputChange() {
  if (!startDateInput.value || !endDateInput.value) return
  const s = new Date(`${startDateInput.value}T00:00:00`).getTime()
  const e = new Date(`${endDateInput.value}T23:59:59.999`).getTime()
  if (Number.isNaN(s) || Number.isNaN(e)) return
  const [minTs, maxTs] = s <= e ? [s, e] : [e, s]
  if (maxTs - minTs > MAX_SPAN_MS) {
    message.warning('单次时间跨度上限为 90 天，已自动截取结束日期前 90 天')
    const clampedStart = maxTs - MAX_SPAN_MS + 1000
    startDateInput.value = format(clampedStart, 'yyyy-MM-dd')
    endDateInput.value = format(maxTs, 'yyyy-MM-dd')
    datePreset.value = ''
    selectedDate.value = [clampedStart, maxTs]
    return
  }
  datePreset.value = ''
  selectedDate.value = [minTs, maxTs]
}

// 筛选条件
const selectedTypeValues = ref<string[]>([])
const paidOnly = ref(false)
const keywordInput = ref('')
const keywordApplied = ref('')
const userFilterInput = ref('')
const userFilterApplied = ref<{ uid?: number; ouid?: string; uname?: string }>({})

// 列表与游标状态
const events = ref<UnifiedDanmakuDto[]>([])
const nextCursor = ref<string | null>(null)
const hasMore = ref(false)
const isLoading = ref(false)
const isLoadingMore = ref(false)
const deletingEventId = ref<string | null>(null)
const displayMode = ref<'column' | 'grid'>('column')
const exportType = ref<'csv' | 'json'>('csv')

const selectedTypes = computed<number[]>(() =>
  selectedTypeValues.value
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n >= 0),
)

const isOnlyGuardSelected = computed(
  () => selectedTypes.value.length === 1 && selectedTypes.value[0] === EventDataTypes.Guard,
)

const hasActiveSearchFilter = computed(
  () =>
    Boolean(keywordInput.value.trim()) ||
    Boolean(keywordApplied.value) ||
    Boolean(userFilterInput.value.trim()) ||
    Object.keys(userFilterApplied.value).length > 0,
)

function isGuidText(text: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)
}

function parseUserFilter(text: string): { uid?: number; ouid?: string; uname?: string } {
  const t = text.trim()
  if (!t) return {}
  if (/^\d+$/.test(t)) {
    const uid = Number(t)
    if (!Number.isFinite(uid) || uid <= 0) {
      throw new Error('UID 无效')
    }
    return { uid }
  }
  if (isGuidText(t)) {
    return { ouid: t }
  }
  return { uname: t }
}

async function applySearchFilters() {
  try {
    userFilterApplied.value = parseUserFilter(userFilterInput.value)
    keywordApplied.value = keywordInput.value.trim()
    await fetchData(true)
  } catch (e) {
    message.error(getUserErrorMessage(e, '筛选条件无效'))
  }
}

async function clearSearchFilters() {
  keywordInput.value = ''
  keywordApplied.value = ''
  userFilterInput.value = ''
  userFilterApplied.value = {}
  await fetchData(true)
}

function selectAllEventTypes() {
  if (selectedTypeValues.value.length > 0) {
    selectedTypeValues.value = []
  }
}

function handleTypeGroupUpdate(val: unknown) {
  if (Array.isArray(val)) {
    selectedTypeValues.value = val.map(String)
  }
}

const eventSummary = computed(() => {
  const list = events.value
  const uniqueUsers = new Set(list.map((e) => e.ouid || (e.uid > 0 ? String(e.uid) : e.uName))).size
  const totalPrice = list.reduce((sum, e) => sum + (Number(e.price) || 0), 0)
  const totalNum = list.reduce((sum, e) => sum + (Number(e.num) || 0), 0)
  return {
    count: list.length,
    uniqueUsers,
    totalPrice: Math.round(totalPrice * 100) / 100,
    totalNum,
  }
})

let fetchGen = 0
let activeAbort: AbortController | null = null

onUnmounted(() => {
  activeAbort?.abort()
})

async function fetchData(reset = false) {
  if (!accountInfo.value?.isBiliVerified) return

  if (reset) {
    activeAbort?.abort()
    const abort = new AbortController()
    activeAbort = abort
    const gen = ++fetchGen
    const windowSnapshot: [number, number] =
      datePreset.value === 'today' || datePreset.value === '7d' || datePreset.value === 'thisMonth'
        ? computePresetRange(datePreset.value)
        : [selectedDate.value[0], selectedDate.value[1]]
    activeQueryWindow.value = windowSnapshot
    isLoading.value = true
    isLoadingMore.value = false
    nextCursor.value = null
    hasMore.value = false
    try {
      const page = await queryDanmakuEvents(
        {
          startMs: windowSnapshot[0],
          endMs: windowSnapshot[1],
          types: selectedTypes.value.length > 0 ? selectedTypes.value : undefined,
          paidOnly: paidOnly.value || undefined,
          keyword: keywordApplied.value || undefined,
          uid: userFilterApplied.value.uid,
          ouid: userFilterApplied.value.ouid,
          uname: userFilterApplied.value.uname,
          limit: PAGE_LIMIT,
          order: 'desc',
        },
        { signal: abort.signal },
      )
      if (gen !== fetchGen) return
      events.value = page.items
      nextCursor.value = page.nextCursor ?? null
      hasMore.value = Boolean(page.hasMore && page.nextCursor)
    } catch (err) {
      if (gen !== fetchGen) return
      if (err instanceof Error && err.name === 'QueryRequestError' && 'kind' in err && err.kind === 'aborted') {
        return
      }
      message.error(formatUserError('获取事件失败', err))
      events.value = []
      nextCursor.value = null
      hasMore.value = false
    } finally {
      if (gen === fetchGen) isLoading.value = false
    }
    return
  }

  if (isLoading.value || isLoadingMore.value || !hasMore.value || !nextCursor.value) return
  const gen = fetchGen
  const abort = new AbortController()
  activeAbort = abort
  isLoadingMore.value = true
  try {
    const page = await queryDanmakuEvents(
      {
        startMs: activeQueryWindow.value[0],
        endMs: activeQueryWindow.value[1],
        types: selectedTypes.value.length > 0 ? selectedTypes.value : undefined,
        paidOnly: paidOnly.value || undefined,
        keyword: keywordApplied.value || undefined,
        uid: userFilterApplied.value.uid,
        ouid: userFilterApplied.value.ouid,
        uname: userFilterApplied.value.uname,
        cursor: nextCursor.value,
        limit: PAGE_LIMIT,
        order: 'desc',
      },
      { signal: abort.signal },
    )
    if (gen !== fetchGen) return
    if (page.items.length > 0) {
      const seen = new Set(events.value.map((item) => item.eventId))
      const appended = page.items.filter((item) => !seen.has(item.eventId))
      events.value = [...events.value, ...appended]
    }
    nextCursor.value = page.nextCursor ?? null
    hasMore.value = Boolean(page.hasMore && page.nextCursor)
  } catch (err) {
    if (gen !== fetchGen) return
    if (err instanceof Error && err.name === 'QueryRequestError' && 'kind' in err && err.kind === 'aborted') {
      return
    }
    message.error(formatUserError('加载更多事件失败', err))
  } finally {
    if (gen === fetchGen) isLoadingMore.value = false
  }
}

watch(
  [() => accountInfo.value?.isBiliVerified, selectedDate, selectedTypeValues, paidOnly],
  ([verified]) => {
    if (!verified) return
    void fetchData(true)
  },
  { immediate: true, deep: true },
)

// 手动补录上舰记录
const manualGuardUname = ref('')
const manualGuardUserKey = ref('')
const manualGuardMsg = ref<'舰长' | '提督' | '总督'>('舰长')
const manualGuardTime = ref('')
const manualGuardNum = ref<number>(1)
const manualGuardPrice = ref<number | undefined>(undefined)
const manualGuardLoading = ref(false)

async function addManualGuard() {
  if (manualGuardLoading.value) return

  const uname = manualGuardUname.value.trim()
  if (!uname) {
    message.error('请填写用户名')
    return
  }

  const userKey = manualGuardUserKey.value.trim()
  if (!userKey) {
    message.error('请填写 UID 或 OUID')
    return
  }

  let uid: number | undefined
  let ouid: string | undefined
  try {
    const parsed = parseUserFilter(userKey)
    if ('uid' in parsed) uid = parsed.uid
    if ('ouid' in parsed) ouid = parsed.ouid
  } catch (e) {
    message.error(getUserErrorMessage(e, '用户标识格式无效'))
    return
  }

  if (!uid && !ouid) {
    message.error('请填写有效的数字 UID 或 UUID 格式 OUID')
    return
  }

  const num = manualGuardNum.value ?? 1
  if (num <= 0) {
    message.error('数量须大于 0')
    return
  }

  manualGuardLoading.value = true
  try {
    const timeVal = manualGuardTime.value ? new Date(manualGuardTime.value).getTime() : undefined
    await createManualGuardEvent({
      uid,
      ouid,
      uname,
      msg: manualGuardMsg.value,
      time: timeVal,
      num,
      price: manualGuardPrice.value ?? undefined,
    })
    message.success('已补录上舰记录')
    manualGuardUname.value = ''
    manualGuardUserKey.value = ''
    await fetchData(true)
  } catch (e) {
    message.error(formatUserError('补录失败', e))
  } finally {
    manualGuardLoading.value = false
  }
}

async function handleDeleteGuard(item: UnifiedDanmakuDto) {
  if (!item.eventId || deletingEventId.value) return
  deletingEventId.value = item.eventId
  try {
    await apiDeleteGuardEvent(item.eventId)
    events.value = events.value.filter((e) => e.eventId !== item.eventId)
    message.success('已删除上舰记录')
  } catch (err) {
    message.error(formatUserError('删除失败', err))
  } finally {
    deletingEventId.value = null
  }
}

function eventTypeMeta(type: number): {
  label: string
  variant: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning'
} {
  switch (type) {
    case EventDataTypes.Guard:
      return { label: '上舰', variant: 'default' }
    case EventDataTypes.SC:
      return { label: 'SC', variant: 'warning' }
    case EventDataTypes.Gift:
      return { label: '礼物', variant: 'success' }
    case EventDataTypes.Message:
      return { label: '弹幕', variant: 'secondary' }
    case EventDataTypes.Enter:
      return { label: '进房', variant: 'outline' }
    case EventDataTypes.Like:
      return { label: '点赞', variant: 'outline' }
    case EventDataTypes.Follow:
      return { label: '关注', variant: 'outline' }
    case EventDataTypes.SCDel:
      return { label: 'SC撤回', variant: 'destructive' }
    default:
      return { label: `类型 ${type}`, variant: 'outline' }
  }
}

function guardLevelLabel(level: number): string {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  if (level === 3) return '舰长'
  return ''
}

function resolveAvatar(item: UnifiedDanmakuDto): string {
  if (item.avatar) return item.avatar
  if (item.uid > 0) return AVATAR_URL + item.uid
  return ''
}

function formatEventTime(ts: number, pattern = 'yyyy-MM-dd HH:mm:ss'): string {
  const normalized = ts > 0 && ts < 1e12 ? ts * 1000 : ts
  return format(normalized, pattern)
}

function displayUserId(item: UnifiedDanmakuDto): string {
  if (item.uid > 0) return String(item.uid)
  if (item.ouid && GuidUtils.isGuidFromUserId(item.ouid)) {
    return String(GuidUtils.guidToLong(item.ouid))
  }
  return item.ouid || '—'
}

function getScColor(price: number): string {
  if (price >= 2000) return '#ab1a32'
  if (price >= 1000) return '#e54d4d'
  if (price >= 500) return '#e09443'
  if (price >= 100) return '#c99801'
  if (price >= 50) return '#427d9e'
  return '#2a60b2'
}

function getGuardColor(price: number): string {
  if (price >= 15998) return 'rgb(122, 4, 35)'
  if (price >= 1598) return 'rgb(157, 155, 255)'
  if (price >= 138) return 'rgb(104, 136, 241)'
  return '#3b82f6'
}

function formatContentSummary(item: UnifiedDanmakuDto): string {
  if (item.type === EventDataTypes.Guard) {
    const level = item.msg || guardLevelLabel(item.guardLevel) || '舰长'
    return item.num > 1 ? `${level} ×${item.num}` : level
  }
  if (item.type === EventDataTypes.Gift) {
    const base = item.num > 1 ? `${item.msg || '礼物'} ×${item.num}` : item.msg || '礼物'
    return item.mysteryBoxName ? `${base}（${item.mysteryBoxName}）` : base
  }
  if (item.type === EventDataTypes.Enter) return item.msg || '进入直播间'
  if (item.type === EventDataTypes.Like) return item.msg || '为主播点赞'
  if (item.type === EventDataTypes.Follow) return item.msg || '关注了直播间'
  return item.msg || ''
}

function exportData() {
  if (events.value.length === 0) return
  if (hasMore.value) {
    message.warning('当前导出的是已加载的记录；如需更多记录请先点击底部加载更多')
  }

  const fileName = [
    format(Date.now(), 'yyyyMMdd_HHmmss'),
    format(activeQueryWindow.value[0], 'yyyyMMdd'),
    format(activeQueryWindow.value[1], 'yyyyMMdd'),
    accountInfo.value?.id ?? 'user',
  ].join('_') + `.${exportType.value}`

  if (exportType.value === 'json') {
    const payload = JSON.stringify(events.value, null, 2)
    saveAs(new Blob([payload], { type: 'application/json;charset=utf-8' }), fileName)
    return
  }

  const csv = buildCsvContent(
    ['eventId', 'time', 'type', 'uName', 'uid', 'ouid', 'num', 'price', 'guardLevel', 'fansMedalName', 'fansMedalLevel', 'mysteryBoxName', 'msg'],
    events.value.map((v) => [
      v.eventId,
      formatEventTime(v.ts),
      eventTypeMeta(v.type).label,
      v.uName,
      v.uid || '',
      v.ouid || '',
      v.num,
      v.price,
      guardLevelLabel(v.guardLevel),
      v.fansMedalName || '',
      v.fansMedalLevel || '',
      v.mysteryBoxName || '',
      v.msg || '',
    ]),
  )
  saveAs(new Blob([csv], { type: 'text/csv;charset=utf-8' }), fileName)
}

// 当前在舰用户
const guardList = ref<GuardMemberModel[]>([])
const guardStats = ref<GuardStatsModel | null>(null)
const guardListLoading = ref(false)
const guardPaginationPage = ref(1)
const guardPaginationPageSize = ref(20)

const paginatedGuardList = computed(() => {
  const start = (guardPaginationPage.value - 1) * guardPaginationPageSize.value
  return guardList.value.slice(start, start + guardPaginationPageSize.value)
})

const totalGuardPages = computed(() => Math.ceil(guardList.value.length / guardPaginationPageSize.value) || 1)

async function loadGuardList() {
  guardListLoading.value = true
  try {
    const [listResponse, statsResponse] = await Promise.all([
      getApiHistoryGuardsList({ activeOnly: true }),
      getApiHistoryGuardsStats(),
    ])

    if (listResponse.code === 200) {
      guardList.value = listResponse.data
    } else {
      message.error(formatUserError('加载舰长列表失败', listResponse.message))
    }

    if (statsResponse.code === 200) {
      guardStats.value = statsResponse.data
    } else {
      message.error(formatUserError('加载舰长统计失败', statsResponse.message))
    }
  } catch (err) {
    message.error(formatUserError('加载舰长数据失败', err))
  } finally {
    guardListLoading.value = false
  }
}

function onTabChange(value: string | number) {
  if (value === 'current-captains' && guardList.value.length === 0) {
    void loadGuardList()
  }
}
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader title="直播事件记录" />

    <EventFetcherStatusCard />

    <!-- 未认证提示 -->
    <Card
      v-if="!accountInfo?.isBiliVerified"
      class="p-6 space-y-4"
    >
      <p class="text-xs text-muted-foreground leading-relaxed">
        绑定 B站身份码并连接采集端后，可在此检索与导出全量弹幕、礼物、醒目留言与大航海记录。
      </p>

      <div class="pt-4 border-t border-border flex flex-wrap justify-center gap-2">
        <Button @click="$router.push({ name: 'manage-index', query: { tab: 'info', action: 'bind-bili' } })">
          绑定身份码
        </Button>
        <Button
          variant="outline"
          @click="$router.push({ name: 'client-download' })"
        >
          下载桌面客户端
        </Button>
        <Button
          variant="outline"
          @click="$router.push({ name: 'docs-article', params: { slug: ['getting-started', 'client-guide'] } })"
        >
          查看使用指南
        </Button>
      </div>
    </Card>

    <!-- 已认证主体内容 -->
    <Card
      v-else
      class="p-4"
    >
      <Tabs
        default-value="history"
        @update:model-value="onTabChange"
      >
        <div class="flex-between flex-wrap gap-2 mb-4">
          <TabsList>
            <TabsTrigger value="history">事件时间流</TabsTrigger>
            <TabsTrigger value="current-captains">当前在舰用户</TabsTrigger>
          </TabsList>

          <div class="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="xs"
              @click="manualGuardOpen = !manualGuardOpen"
            >
              <Plus class="size-3.5 mr-1" />
              补录上舰
            </Button>
            <Button
              v-if="inDesktopClient"
              variant="outline"
              size="xs"
              @click="reconcileSheetOpen = true"
            >
              <ArrowRightLeft class="size-3.5 mr-1" />
              B站流水对账
            </Button>
          </div>
        </div>

        <!-- Tab 1: 事件时间流 -->
        <TabsContent
          value="history"
          class="space-y-4"
        >
          <!-- 第一行：时间窗与事件类型多选 -->
          <div class="flex flex-col gap-2.5">
            <div class="flex-between flex-wrap gap-2">
              <div class="flex items-center gap-2 flex-wrap">
                <ToggleGroup
                  :model-value="datePreset"
                  type="single"
                  @update:model-value="(val) => { if (val === 'today' || val === '7d' || val === 'thisMonth' || val === 'lastMonth') setDateRangePreset(val) }"
                >
                  <ToggleGroupItem value="today">今日</ToggleGroupItem>
                  <ToggleGroupItem value="7d">近 7 天</ToggleGroupItem>
                  <ToggleGroupItem value="thisMonth">本月</ToggleGroupItem>
                  <ToggleGroupItem value="lastMonth">上月</ToggleGroupItem>
                </ToggleGroup>

                <DateRangePicker
                  v-model:start="startDateInput"
                  v-model:end="endDateInput"
                  size="sm"
                  @update:start="handleDateInputChange"
                  @update:end="handleDateInputChange"
                />

                <label class="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none px-1.5">
                  <Checkbox
                    :checked="paidOnly"
                    @update:checked="paidOnly = $event"
                  />
                  <span>仅付费</span>
                </label>
              </div>

              <!-- 导出工具 -->
              <div class="flex items-center gap-2">
                <ToggleGroup
                  v-model="exportType"
                  type="single"
                >
                  <ToggleGroupItem value="csv">CSV</ToggleGroupItem>
                  <ToggleGroupItem value="json">JSON</ToggleGroupItem>
                </ToggleGroup>

                <Button
                  variant="outline"
                  :disabled="events.length === 0 || isLoading || isLoadingMore"
                  @click="exportData"
                >
                  <Download class="size-3.5 mr-1" />
                  导出
                </Button>
              </div>
            </div>

            <!-- 第二行：全事件类型切换 + 关键词 / 用户检索 -->
            <div class="flex-between flex-wrap gap-2">
              <div class="flex items-center gap-1.5 flex-wrap">
                <Button
                  :variant="selectedTypeValues.length === 0 ? 'default' : 'outline'"
                  size="xs"
                  @click="selectAllEventTypes"
                >
                  全部
                </Button>

                <ToggleGroup
                  :model-value="selectedTypeValues"
                  type="multiple"
                  size="xs"
                  @update:model-value="handleTypeGroupUpdate"
                >
                  <ToggleGroupItem
                    v-for="opt in EVENT_TYPE_OPTIONS"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              <div class="flex items-center gap-1.5 flex-wrap">
                <div class="relative w-44">
                  <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    v-model="keywordInput"
                    placeholder="搜索弹幕 / 礼物 / 留言"
                    class="pl-8"
                    @keyup.enter="applySearchFilters"
                  />
                </div>

                <Input
                  v-model="userFilterInput"
                  placeholder="UID / OUID / 用户名"
                  class="w-44"
                  @keyup.enter="applySearchFilters"
                />

                <Button
                  variant="outline"
                  @click="applySearchFilters"
                >
                  筛选
                </Button>

                <Button
                  v-if="hasActiveSearchFilter"
                  variant="ghost"
                  class="text-muted-foreground"
                  @click="clearSearchFilters"
                >
                  重置
                </Button>
              </div>
            </div>
          </div>

          <!-- 手动补录上舰记录面板 -->
          <div
            v-if="manualGuardOpen || isOnlyGuardSelected"
            class="p-3 rounded-lg border border-border bg-muted/20 space-y-2.5"
          >
            <div class="flex-between flex-wrap gap-2">
              <div class="text-xs font-semibold text-foreground">补录上舰流水记录</div>
              <Button
                v-if="manualGuardOpen && !isOnlyGuardSelected"
                variant="ghost"
                size="xs"
                @click="manualGuardOpen = false"
              >
                收起
              </Button>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <Input
                v-model="manualGuardUname"
                placeholder="用户名"
                class="w-32"
              />
              <Input
                v-model="manualGuardUserKey"
                placeholder="UID 或 OUID"
                class="w-44"
              />

              <div class="w-28">
                <Select v-model="manualGuardMsg">
                  <SelectTrigger class="w-full">
                    <SelectValue placeholder="等级" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="舰长">舰长</SelectItem>
                    <SelectItem value="提督">提督</SelectItem>
                    <SelectItem value="总督">总督</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Input
                v-model="manualGuardTime"
                type="datetime-local"
                class="w-48"
              />
              <NumberField
                v-model="manualGuardNum"
                :min="1"
                placeholder="数量"
                class="w-20"
                :show-buttons="false"
              />
              <NumberField
                v-model="manualGuardPrice"
                :min="0"
                placeholder="价格(可选)"
                class="w-28"
                :show-buttons="false"
              />

              <Button
                variant="default"
                :loading="manualGuardLoading"
                :disabled="isLoading || isLoadingMore"
                @click="addManualGuard"
              >
                添加记录
              </Button>
            </div>
          </div>

          <!-- 统计与视图切换条 -->
          <div class="flex-between flex-wrap gap-2 text-xs">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-muted-foreground tabular-nums">
                已加载 {{ eventSummary.count }} 条{{ hasMore ? '（可继续加载）' : '' }}
              </span>
              <Badge
                variant="secondary"
                size="sm"
                class="py-0.5 tabular-nums"
              >
                人数 {{ eventSummary.uniqueUsers }}
              </Badge>
              <Badge
                v-if="eventSummary.totalPrice > 0 || paidOnly"
                variant="outline"
                size="sm"
                class="py-0.5 font-medium tabular-nums"
              >
                金额合计 ¥{{ eventSummary.totalPrice }}
              </Badge>
              <Badge
                v-if="isOnlyGuardSelected"
                variant="outline"
                size="sm"
                class="py-0.5 tabular-nums"
              >
                数量合计 {{ eventSummary.totalNum }}
              </Badge>
            </div>

            <div class="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="刷新列表"
                :disabled="isLoading"
                @click="fetchData(true)"
              >
                <RefreshCw
                  class="size-3.5"
                  :class="{ 'animate-spin': isLoading }"
                />
              </Button>

              <ToggleGroup
                v-model="displayMode"
                type="single"
              >
                <ToggleGroupItem
                  value="column"
                  aria-label="表格视图"
                >
                  <List class="size-3.5" />
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="grid"
                  aria-label="卡片视图"
                >
                  <LayoutGrid class="size-3.5" />
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>

          <!-- 内容区 -->
          <MotionContentSwap
            :swap-key="isLoading && events.length === 0 ? 'loading' : 'ready'"
            variant="fade"
          >
            <PageSkeleton
              v-if="isLoading && events.length === 0"
              :variant="displayMode === 'grid' ? 'cards' : 'table'"
              :columns="4"
              :count="displayMode === 'grid' ? 10 : 8"
            />

            <Empty
              v-else-if="events.length === 0"
              description="当前筛选条件下暂无事件记录"
            />

            <!-- 表格视图 -->
            <div
              v-else-if="displayMode === 'column'"
              class="space-y-3"
            >
              <div class="rounded-md border border-border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead class="w-40">时间</TableHead>
                      <TableHead class="w-20">类型</TableHead>
                      <TableHead class="min-w-44">观众</TableHead>
                      <TableHead>内容</TableHead>
                      <TableHead class="w-24 text-right">金额</TableHead>
                      <TableHead class="w-16 text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow
                      v-for="item in events"
                      :key="item.eventId"
                      v-reveal="'row'"
                    >
                      <TableCell class="font-mono text-muted-foreground tabular-nums whitespace-nowrap">
                        {{ formatEventTime(item.ts) }}
                      </TableCell>
                      <TableCell>
                        <Badge
                          :variant="eventTypeMeta(item.type).variant"
                          size="xs"
                        >
                          {{ eventTypeMeta(item.type).label }}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div class="flex items-center gap-2 min-w-0">
                          <Avatar class="size-6 border border-border">
                            <AvatarImage
                              v-if="resolveAvatar(item)"
                              :src="resolveAvatar(item)"
                              :alt="item.uName"
                            />
                            <AvatarFallback class="bg-muted text-muted-foreground">
                              <User class="size-3.5" />
                            </AvatarFallback>
                          </Avatar>
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5 flex-wrap">
                              <span class="font-medium text-foreground truncate max-w-36">{{ item.uName }}</span>
                              <Badge
                                v-if="item.fansMedalName && item.fansMedalLevel > 0"
                                :variant="item.isWearingMedal ? 'secondary' : 'outline'"
                                size="xs"
                                class="tabular-nums"
                              >
                                {{ item.fansMedalName }} {{ item.fansMedalLevel }}
                              </Badge>
                              <Badge
                                v-if="item.guardLevel > 0 && item.type !== EventDataTypes.Guard"
                                variant="outline"
                                size="xs"
                              >
                                {{ guardLevelLabel(item.guardLevel) }}
                              </Badge>
                            </div>
                            <div class="text-[11px] font-mono text-muted-foreground truncate max-w-44">
                              {{ displayUserId(item) }}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell class="max-w-md">
                        <div class="flex items-center gap-1.5 flex-wrap">
                          <img
                            v-if="item.isEmoji && item.emojiUrl"
                            :src="item.emojiUrl"
                            :alt="item.msg || '表情'"
                            referrerpolicy="no-referrer"
                            loading="lazy"
                            class="h-6 max-w-16 object-contain rounded"
                          />
                          <span class="text-foreground break-all">{{ formatContentSummary(item) }}</span>
                        </div>
                      </TableCell>
                      <TableCell class="text-right tabular-nums whitespace-nowrap">
                        <span
                          v-if="item.price > 0"
                          class="text-[11px] px-1.5 py-0.5 rounded-full text-white font-mono font-semibold"
                          :style="{
                            backgroundColor:
                              item.type === EventDataTypes.Guard ? getGuardColor(item.price) : getScColor(item.price),
                          }"
                        >
                          ¥{{ item.price }}
                        </span>
                        <span
                          v-else
                          class="text-muted-foreground"
                        >
                          —
                        </span>
                      </TableCell>
                      <TableCell class="text-right">
                        <AlertDialog v-if="item.type === EventDataTypes.Guard && item.eventId">
                          <AlertDialogTrigger as-child>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label="删除上舰记录"
                              class="text-destructive hover:bg-destructive/10"
                              :disabled="deletingEventId === item.eventId"
                            >
                              <Trash2 class="size-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent class="sm:max-w-md">
                            <AlertDialogHeader>
                              <AlertDialogTitle>删除上舰记录？</AlertDialogTitle>
                              <AlertDialogDescription class="text-xs">
                                确定删除「{{ item.uName }}」的该条上舰记录？
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>取消</AlertDialogCancel>
                              <AlertDialogAction
                                class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                @click="handleDeleteGuard(item)"
                              >
                                确认删除
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div
                v-if="hasMore"
                class="pt-2 flex justify-center"
              >
                <Button
                  size="xs"
                  variant="outline"
                  :loading="isLoadingMore"
                  @click="fetchData(false)"
                >
                  加载更多
                </Button>
              </div>
            </div>

            <!-- 卡片网格视图 -->
            <div
              v-else
              class="space-y-4"
            >
              <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                <div
                  v-for="item in events"
                  :key="item.eventId"
                  v-reveal="'card'"
                  class="group relative p-3 rounded-lg border border-border bg-card/60 flex flex-col items-center text-center space-y-1.5 hover:border-brand/40 transition-colors min-h-[164px]"
                >
                  <!-- 删除上舰按钮 -->
                  <div
                    v-if="item.type === EventDataTypes.Guard && item.eventId"
                    class="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <AlertDialog>
                      <AlertDialogTrigger as-child>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          class="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          aria-label="删除上舰记录"
                          :disabled="deletingEventId === item.eventId"
                        >
                          <Trash2 class="size-3.5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent class="sm:max-w-md">
                        <AlertDialogHeader>
                          <AlertDialogTitle>删除上舰记录？</AlertDialogTitle>
                          <AlertDialogDescription class="text-xs">
                            确定删除「{{ item.uName }}」的该条上舰记录？
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction
                            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            @click="handleDeleteGuard(item)"
                          >
                            确认删除
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>

                  <Avatar class="size-11 border border-border">
                    <AvatarImage
                      v-if="resolveAvatar(item)"
                      :src="resolveAvatar(item)"
                      :alt="item.uName"
                    />
                    <AvatarFallback class="bg-muted text-muted-foreground">
                      <User class="size-4" />
                    </AvatarFallback>
                  </Avatar>

                  <div class="flex items-center gap-1 flex-wrap justify-center">
                    <Badge
                      :variant="eventTypeMeta(item.type).variant"
                      size="xs"
                    >
                      {{ eventTypeMeta(item.type).label }}
                    </Badge>
                    <span
                      v-if="item.price > 0"
                      class="text-[10px] px-1.5 py-0.5 rounded-full text-white font-mono font-bold tabular-nums"
                      :style="{
                        backgroundColor:
                          item.type === EventDataTypes.Guard ? getGuardColor(item.price) : getScColor(item.price),
                      }"
                    >
                      ¥{{ item.price }}
                    </span>
                  </div>

                  <div class="font-semibold text-xs truncate max-w-full text-foreground">
                    {{ item.uName }}
                  </div>

                  <div class="text-[10px] text-muted-foreground tabular-nums">
                    {{ formatEventTime(item.ts, 'yyyy-MM-dd HH:mm') }}
                  </div>

                  <div class="pt-0.5 flex flex-col items-center gap-1 max-w-full">
                    <img
                      v-if="item.isEmoji && item.emojiUrl"
                      :src="item.emojiUrl"
                      :alt="item.msg || '表情'"
                      referrerpolicy="no-referrer"
                      loading="lazy"
                      class="h-7 object-contain rounded"
                    />
                    <div
                      v-else
                      class="text-[11px] text-muted-foreground line-clamp-2 px-1 break-all"
                    >
                      {{ formatContentSummary(item) }}
                    </div>
                  </div>
                </div>
              </div>

              <div
                v-if="hasMore"
                class="pt-2 flex justify-center"
              >
                <Button
                  size="xs"
                  variant="outline"
                  :loading="isLoadingMore"
                  @click="fetchData(false)"
                >
                  加载更多
                </Button>
              </div>
            </div>
          </MotionContentSwap>
        </TabsContent>

        <!-- Tab 2: 当前在舰用户面板 -->
        <TabsContent
          value="current-captains"
          class="space-y-4"
        >
          <MotionContentSwap
            :swap-key="guardListLoading && guardList.length === 0 ? 'loading' : 'ready'"
            variant="fade"
          >
            <PageSkeleton
              v-if="guardListLoading && guardList.length === 0"
              variant="table"
            />
            <div
              v-else
              class="space-y-4"
            >
              <div
                v-if="guardStats"
                class="grid grid-cols-2 sm:grid-cols-4 gap-3"
              >
                <Card
                  v-reveal="'pop'"
                  class="p-3"
                >
                  <div class="text-[11px] text-muted-foreground">舰长总数</div>
                  <div class="text-xl font-bold font-mono text-foreground mt-0.5 tabular-nums">
                    {{ guardStats.totalCount }}
                  </div>
                </Card>
                <Card
                  v-reveal="'pop'"
                  class="p-3"
                >
                  <div class="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-[#ff6b9d]" />
                    <span>总督</span>
                  </div>
                  <div class="text-xl font-bold font-mono text-[#ff6b9d] mt-0.5 tabular-nums">
                    {{ guardStats.governorCount }}
                  </div>
                </Card>
                <Card
                  v-reveal="'pop'"
                  class="p-3"
                >
                  <div class="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-[#c59aff]" />
                    <span>提督</span>
                  </div>
                  <div class="text-xl font-bold font-mono text-[#c59aff] mt-0.5 tabular-nums">
                    {{ guardStats.admiralCount }}
                  </div>
                </Card>
                <Card
                  v-reveal="'pop'"
                  class="p-3"
                >
                  <div class="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-[#00d1ff]" />
                    <span>舰长</span>
                  </div>
                  <div class="text-xl font-bold font-mono text-[#00d1ff] mt-0.5 tabular-nums">
                    {{ guardStats.captainCount }}
                  </div>
                </Card>
              </div>

              <div class="flex justify-end">
                <Button
                  size="xs"
                  variant="outline"
                  :loading="guardListLoading"
                  @click="loadGuardList"
                >
                  <RefreshCw class="size-3.5 mr-1" />
                  刷新在舰列表
                </Button>
              </div>

              <div class="rounded-md border border-border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>OUID / UID</TableHead>
                      <TableHead>用户名</TableHead>
                      <TableHead>等级</TableHead>
                      <TableHead class="text-right">陪伴天数</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow
                      v-if="guardList.length === 0"
                      class="text-center"
                    >
                      <TableCell
                        colspan="4"
                        class="py-8 text-muted-foreground"
                      >
                        暂无在舰用户记录
                      </TableCell>
                    </TableRow>
                    <TableRow
                      v-for="row in paginatedGuardList"
                      :key="row.guardOUId"
                      v-reveal="'row'"
                    >
                      <TableCell class="font-mono font-bold">
                        {{
                          GuidUtils.isGuidFromUserId(row.guardOUId)
                            ? GuidUtils.guidToLong(row.guardOUId)
                            : row.guardOUId
                        }}
                      </TableCell>
                      <TableCell>
                        {{ row.username }}
                      </TableCell>
                      <TableCell>
                        <span
                          class="text-xs font-bold"
                          :style="{
                            color:
                              row.guardLevel === '总督'
                                ? '#ff6b9d'
                                : row.guardLevel === '提督'
                                  ? '#c59aff'
                                  : '#00d1ff',
                          }"
                        >
                          {{ row.guardLevel }}
                        </span>
                      </TableCell>
                      <TableCell class="text-right font-mono text-muted-foreground tabular-nums">
                        {{ row.accompanyDays }} 天
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div
                v-if="guardList.length > guardPaginationPageSize"
                class="flex-between text-xs text-muted-foreground pt-2"
              >
                <span>共 {{ guardList.length }} 位在舰用户</span>
                <div class="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    :disabled="guardPaginationPage <= 1"
                    @click="guardPaginationPage--"
                  >
                    上一页
                  </Button>
                  <span class="px-2 font-mono tabular-nums">{{ guardPaginationPage }} / {{ totalGuardPages }}</span>
                  <Button
                    size="xs"
                    variant="outline"
                    :disabled="guardPaginationPage >= totalGuardPages"
                    @click="guardPaginationPage++"
                  >
                    下一页
                  </Button>
                </div>
              </div>
            </div>
          </MotionContentSwap>
        </TabsContent>
      </Tabs>
    </Card>

    <Sheet
      v-if="inDesktopClient && AsyncGuardReconcilePanel"
      v-model:open="reconcileSheetOpen"
    >
      <SheetContent class="sm:max-w-3xl w-full overflow-y-auto scrollbar-thin">
        <SheetHeader class="mb-3">
          <SheetTitle>舰长事件对账与补录</SheetTitle>
          <SheetDescription>
            从 B站主播后台拉取大航海收礼流水，核对缺失与疑似改名记录并同步到事件列表
          </SheetDescription>
        </SheetHeader>
        <component
          :is="AsyncGuardReconcilePanel"
          :initial-start-date="startDateInput"
          :initial-end-date="endDateInput"
          @synced="fetchData(true)"
        />
      </SheetContent>
    </Sheet>
  </div>
</template>
