<script setup lang="ts">
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Download,
  FileSpreadsheet,
  Filter,
  Info,
  ListFilter,
  RefreshCw,
  Search,
  Settings,
  SquarePlus,
  Star,
  Trash2,
  TriangleAlert,
  Upload,
  UserRoundSearch,
} from 'lucide-vue-next'
import { format } from 'date-fns'
import { saveAs } from 'file-saver'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { useAccount } from '@/api/account'
import {
  FAN_RELATION_STAGES,
  type FanTagCountItem,
  getFanList,
  getRelationStageLabel,
} from '@/api/fanProfile'
import type {
  RequestBatchAdjustItem,
  SettingPoint,
} from '@/api/generated/model'
import { EventDataTypes } from '@/api/generated/model'
import {
  getApiPointGetAllUsers,
  postApiPointBatchAdjustPoints,
  postApiPointBatchDeleteUser,
  postApiPointDeleteUser,
  postApiPointGivePoint,
  postApiPointReset,
  postApiPointSeasonReset,
} from '@/api/generated/point/point'
import {
  batchAdjustPointsByFilter,
  EMPTY_OPEN_ID,
  fetchPointUsers,
  getGuardLevelLabel,
  getPointUserKey,
  getPointUserStableKey,
  GUARD_FILTER_OPTIONS,
  MAX_FILTER_BATCH_ADJUST,
  MAX_MANUAL_BATCH_ADJUST,
  type PointUserItem,
} from '@/api/point-batch'
import { formatNumber, formatTime } from '@/apps/manage/composables/formatters'
import { useApiAction } from '@/apps/manage/composables/useApiAction'
import FanProfileDetailSheet from '@/apps/manage/pages/fan/FanProfileDetailSheet.vue'
import BiliUserSelector from '@/shared/components/BiliUserSelector.vue'
import { usePersistedStorage } from '@/shared/storage/persist'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { formatUserError, getUserErrorMessage, objectsToCSV, useMessage } from '@/shared/utils'

import PointBatchGrantDialog from './PointBatchGrantDialog.vue'
import PointUserDetailCard from './PointUserDetailCard.vue'
import { useFilteredBatchPreview, usePointUserFilters } from './usePointUserFilters'

type UserSortKey = 'updateAt_desc' | 'point_desc' | 'point_asc' | 'order_desc'

interface PointUserSettings {
  onlyAuthed: boolean
  sortBy?: UserSortKey
}

interface ParsedCsvAdjustRow {
  rawTarget: string
  uId?: number
  oId?: string
  delta: number
  reason?: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const props = defineProps<{
  pointSetting?: SettingPoint
  refreshTick?: number
}>()
const emit = defineEmits<{
  openSourceSettings: []
  ordersChanged: []
}>()

const message = useMessage()
const accountInfo = useAccount()
const route = useRoute()

const fanSheetOpen = ref(false)
const fanSheetOuid = ref<string | undefined>()
const fanSheetUid = ref<number | undefined>()

function openFanSheet(user: PointUserItem) {
  const info = user.info
  fanSheetOuid.value = info?.openId && info.openId !== emptyOpenId ? info.openId : undefined
  fanSheetUid.value = info?.userId && info.userId > 0 ? info.userId : undefined
  fanSheetOpen.value = true
}

const settings = usePersistedStorage<PointUserSettings>('Settings.Point.Users', {
  onlyAuthed: false,
  sortBy: 'updateAt_desc',
})

// 多维筛选状态（复用共享 composable）
const filters = usePointUserFilters(settings.value.onlyAuthed ? 'authed' : 'all')
const {
  keyword: searchKeyword,
  debouncedKeyword: debouncedSearchKeyword,
  authFilter,
  guardFilter,
  minPoint: minPointFilter,
  maxPoint: maxPointFilter,
  activeWithinDays: activeWithinDaysFilter,
  checkInWithinDays: checkInWithinDaysFilter,
  orderFilter,
  fanStage: fanStageFilter,
  fanTag: fanTagFilter,
  onlyStarred: onlyStarredFilter,
  showAdvanced: showAdvancedFilters,
  criteria: currentFilterCriteria,
  advancedCount: advancedFilterCount,
  hasAnyActiveFilter,
} = filters
const fanTags = ref<FanTagCountItem[]>([])

watch(authFilter, (val) => {
  settings.value.onlyAuthed = val === 'authed'
})

const pn = ref(1)
const ps = ref(25)
const serverTotal = ref(0)

const showDetailSheet = ref(false)
const showGivePointModal = ref(false)
const showBatchGrantDialog = ref(false)
const showBatchAdjustModal = ref(false)
const showCsvImportModal = ref(false)
const showResetAllPointsModal = ref(false)
const showSeasonResetModal = ref(false)
const isExporting = ref(false)

// 跨页多选映射与「全选全部筛选结果」模式
const selectedUsersMap = ref<Record<string, PointUserItem>>({})
const selectedUserKeys = computed(() => Object.keys(selectedUsersMap.value))
const selectAllFilteredMode = ref(false)
const excludedFilteredKeys = ref<string[]>([])

const effectiveSelectedCount = computed(() =>
  selectAllFilteredMode.value
    ? Math.max(0, serverTotal.value - excludedFilteredKeys.value.length)
    : selectedUserKeys.value.length,
)

const batchAdjustDelta = ref(0)
const batchAdjustReason = ref('')
const isBatchAdjusting = ref(false)
const batchAdjustErrors = ref<string[]>([])

const batchPreviewState = useFilteredBatchPreview({
  enabled: computed(() => showBatchAdjustModal.value && selectAllFilteredMode.value),
  criteria: currentFilterCriteria,
  delta: batchAdjustDelta,
  reason: batchAdjustReason,
  excludeKeys: excludedFilteredKeys,
})

const csvText = ref('')
const csvDefaultReason = ref('')
const csvFileInputRef = ref<HTMLInputElement>()
const csvSubmitting = ref(false)
const csvResultSummary = ref<{ succeededCount: number; failedCount: number } | null>(null)
const csvResultErrors = ref<string[]>([])

const seasonCarryOverPercent = ref(20)
const seasonNameInput = ref('')
const seasonUpdateSetting = ref(true)
const { loading: isLoading, run } = useApiAction()
const hasLoadedOnce = ref(false)
isLoading.value = true

// 单人积分调整表单
const presetTargetUser = ref<PointUserItem | null>(null)
const addPointCount = ref(0)
const addPointReason = ref('')
const addPointTarget = ref<number>()
const selectedTargetUserName = ref<string>()

const resetConfirmText = ref('')
const RESET_CONFIRM_TEXT = '我确认删除'

const users = ref<PointUserItem[]>([])
const listStale = ref(false)

const pointSourceOptions = [
  { type: EventDataTypes.Guard, label: '上舰' },
  { type: EventDataTypes.SC, label: 'Superchat' },
  { type: EventDataTypes.Gift, label: '礼物' },
] as const

const emptyOpenId = EMPTY_OPEN_ID

type PointUserTargetParams = { authId: number } | { uId: number } | { oId: string }

function getPointUserTargetParams(user: PointUserItem): PointUserTargetParams | null {
  const info = user.info
  if (!info) return null
  if (info.id > 0) return { authId: info.id }
  if (info.userId > 0) return { uId: info.userId }
  if (info.openId && info.openId !== emptyOpenId) return { oId: info.openId }
  return null
}

const enabledPointSources = computed(() => {
  const allowType = props.pointSetting?.allowType ?? []
  return pointSourceOptions.filter((source) => allowType.includes(source.type)).map((source) => source.label)
})

const pointSourceText = computed(() => {
  if (!props.pointSetting) return '加载中'
  return enabledPointSources.value.length > 0 ? enabledPointSources.value.join('、') : '未启用'
})

const hasPaymentPointSource = computed(() => {
  const allowType = props.pointSetting?.allowType ?? []
  return allowType.includes(EventDataTypes.SC) || allowType.includes(EventDataTypes.Gift)
})

const pointSourceAlertType = computed(() => {
  if (!props.pointSetting) return 'info'
  return hasPaymentPointSource.value ? 'info' : 'warning'
})

const pointSourceHelpText = computed(() => {
  if (!props.pointSetting) return '正在读取当前积分来源。'
  if (hasPaymentPointSource.value) return '只有启用的来源会写入积分记录。'
  return 'SC / 礼物未启用时，送礼记录不会生成积分用户。'
})

const totalPages = computed(() => Math.max(1, Math.ceil(serverTotal.value / ps.value)))

const pageStats = computed(() => {
  const totalPoints = users.value.reduce((sum, u) => sum + u.point, 0)
  const avgPoints = users.value.length > 0 ? totalPoints / users.value.length : 0
  return {
    matchedTotal: serverTotal.value,
    pageAuthed: users.value.filter((u) => u.isAuthed).length,
    pagePoints: Number(totalPoints.toFixed(1)),
    pageOrders: users.value.reduce((sum, u) => sum + ((u.orderCount || 0) > 0 ? u.orderCount || 0 : 0), 0),
    pageAvgPoints: Number(avgPoints.toFixed(1)),
  }
})

const currentUser = ref<PointUserItem>()

function resetAllFilters() {
  filters.reset()
}

function resolveSortParams(sortKey?: UserSortKey): { sortBy: string; sortDesc: boolean } {
  switch (sortKey) {
    case 'point_desc':
      return { sortBy: 'point', sortDesc: true }
    case 'point_asc':
      return { sortBy: 'point', sortDesc: false }
    case 'order_desc':
      return { sortBy: 'orderCount', sortDesc: true }
    case 'updateAt_desc':
    default:
      return { sortBy: 'updateAt', sortDesc: true }
  }
}

let fetchSeq = 0

async function refresh() {
  const seq = ++fetchSeq
  isLoading.value = true
  try {
    const sort = resolveSortParams(settings.value.sortBy)
    const res = await fetchPointUsers({
      ...currentFilterCriteria.value,
      page: pn.value,
      pageSize: ps.value,
      sortBy: sort.sortBy,
      sortDesc: sort.sortDesc,
    })
    if (seq !== fetchSeq) return
    if (res.code === 200) {
      users.value = res.data ?? []
      serverTotal.value = res.total ?? users.value.length
      listStale.value = false
      const maxPage = Math.max(1, Math.ceil(serverTotal.value / ps.value))
      if (pn.value > maxPage) {
        pn.value = maxPage
      }
    } else {
      users.value = []
      serverTotal.value = 0
      listStale.value = true
      message.error(getUserErrorMessage(res.message, '获取用户失败'))
    }
  } catch (err) {
    if (seq === fetchSeq) {
      users.value = []
      serverTotal.value = 0
      listStale.value = true
      message.error(getUserErrorMessage(err, '获取用户失败'))
    }
  } finally {
    if (seq === fetchSeq) {
      isLoading.value = false
      hasLoadedOnce.value = true
    }
  }
}

watch(searchKeyword, () => {
  fetchSeq += 1
  listStale.value = true
  if (selectAllFilteredMode.value) {
    selectAllFilteredMode.value = false
    excludedFilteredKeys.value = []
    batchPreviewState.invalidate()
  }
})

watch(filters.filterSources, () => {
  fetchSeq += 1
  listStale.value = true
  users.value = []
  serverTotal.value = 0
  if (selectAllFilteredMode.value) {
    selectAllFilteredMode.value = false
    excludedFilteredKeys.value = []
    batchPreviewState.invalidate()
  }
  if (pn.value !== 1) {
    pn.value = 1
  } else {
    void refresh()
  }
})

watch([() => settings.value.sortBy, ps], () => {
  if (pn.value !== 1) {
    pn.value = 1
  } else {
    void refresh()
  }
})

watch(pn, () => {
  void refresh()
})

watch(
  () => props.refreshTick,
  (next, prev) => {
    if (next !== prev) void refresh()
  },
)

function openGivePointForUser(user: PointUserItem | null) {
  presetTargetUser.value = user
  addPointCount.value = 0
  addPointReason.value = ''
  addPointTarget.value = undefined
  selectedTargetUserName.value = undefined
  showGivePointModal.value = true
}

const canSubmitGivePoint = computed(() => {
  if (!addPointCount.value || addPointCount.value === 0) return false
  if (presetTargetUser.value) {
    return getPointUserTargetParams(presetTargetUser.value) !== null
  }
  return Boolean(addPointTarget.value && addPointTarget.value > 0)
})

async function givePoint() {
  if (addPointCount.value === 0) {
    message.error('积分数量不能为 0')
    return
  }

  let targetParams: PointUserTargetParams | null = null
  if (presetTargetUser.value) {
    targetParams = getPointUserTargetParams(presetTargetUser.value)
  } else if (addPointTarget.value && addPointTarget.value > 0) {
    targetParams = { uId: addPointTarget.value }
  }

  if (!targetParams) {
    message.error('请选择有效目标用户')
    return
  }

  const delta = addPointCount.value
  const data = await run(
    () =>
      postApiPointGivePoint({
        ...(targetParams as any),
        count: delta,
        reason: addPointReason.value || '',
      }),
    { fail: '调整积分失败' },
  )

  if (data) {
    const userName =
      presetTargetUser.value?.info?.name ||
      data?.userName ||
      selectedTargetUserName.value ||
      `UID: ${addPointTarget.value}`
    const action = delta > 0 ? '给予' : '扣除'
    message.success(`成功为 ${userName} ${action}了 ${Math.abs(delta)} 积分`)

    showGivePointModal.value = false
    presetTargetUser.value = null
    addPointCount.value = 0
    addPointReason.value = ''
    addPointTarget.value = undefined
    selectedTargetUserName.value = undefined
    void refresh()
  }
}

async function deleteUser(user: PointUserItem) {
  const params = getPointUserTargetParams(user)
  if (!params) {
    message.error('无法识别积分用户')
    return
  }

  if (
    await run(() => postApiPointDeleteUser(params as any), {
      success: '已删除',
      fail: '删除失败',
    })
  ) {
    const key = getPointUserKey(user)
    if (selectedUsersMap.value[key]) {
      const copy = { ...selectedUsersMap.value }
      delete copy[key]
      selectedUsersMap.value = copy
    }
    void refresh()
  }
}

function handleDetailUserUpdated(payload: { point: number; updateAt: number }) {
  if (!currentUser.value) return
  const key = getPointUserKey(currentUser.value)
  users.value = users.value.map((u) => (getPointUserKey(u) === key ? { ...u, ...payload } : u))
  currentUser.value = { ...currentUser.value, ...payload }
}

function isUserSelected(user: PointUserItem): boolean {
  const stableKey = getPointUserStableKey(user)
  if (!stableKey) return false
  if (selectAllFilteredMode.value) {
    return !excludedFilteredKeys.value.includes(stableKey)
  }
  return Boolean(selectedUsersMap.value[stableKey])
}

const selectablePageUsers = computed(() => users.value.filter((u) => getPointUserStableKey(u) !== null))

const isAllPageSelected = computed(
  () => selectablePageUsers.value.length > 0 && selectablePageUsers.value.every((u) => isUserSelected(u)),
)

function toggleUserSelection(user: PointUserItem, checked: boolean) {
  const stableKey = getPointUserStableKey(user)
  if (!stableKey) return
  if (selectAllFilteredMode.value) {
    if (checked) {
      excludedFilteredKeys.value = excludedFilteredKeys.value.filter((k) => k !== stableKey)
    } else if (!excludedFilteredKeys.value.includes(stableKey)) {
      excludedFilteredKeys.value = [...excludedFilteredKeys.value, stableKey]
    }
    return
  }
  const next = { ...selectedUsersMap.value }
  if (checked) {
    next[stableKey] = user
  } else {
    delete next[stableKey]
  }
  selectedUsersMap.value = next
}

function toggleSelectAllPage(checked: boolean) {
  const pageKeys = selectablePageUsers.value
    .map((u) => ({ user: u, key: getPointUserStableKey(u)! }))
  if (selectAllFilteredMode.value) {
    const keysOnly = pageKeys.map((x) => x.key)
    if (checked) {
      const pageSet = new Set(keysOnly)
      excludedFilteredKeys.value = excludedFilteredKeys.value.filter((k) => !pageSet.has(k))
    } else {
      const next = new Set(excludedFilteredKeys.value)
      keysOnly.forEach((k) => next.add(k))
      excludedFilteredKeys.value = [...next]
    }
    return
  }
  const next = { ...selectedUsersMap.value }
  if (checked) {
    for (const { user, key } of pageKeys) {
      next[key] = user
    }
  } else {
    for (const { key } of pageKeys) {
      delete next[key]
    }
  }
  selectedUsersMap.value = next
}

function enableSelectAllFiltered() {
  if (isLoading.value || listStale.value || serverTotal.value <= 0) return
  selectedUsersMap.value = {}
  excludedFilteredKeys.value = []
  selectAllFilteredMode.value = true
}

function clearSelection() {
  selectedUsersMap.value = {}
  selectAllFilteredMode.value = false
  excludedFilteredKeys.value = []
  batchPreviewState.invalidate()
}

async function batchDeleteSelectedUsers() {
  const selectedUsers = Object.values(selectedUsersMap.value)
  const payloads = selectedUsers
    .map((u) => getPointUserTargetParams(u))
    .filter((p): p is PointUserTargetParams => p !== null)

  if (!payloads.length) {
    message.warning('所选用户均无法识别删除标识')
    return
  }

  const deletedCount = await run(() => postApiPointBatchDeleteUser(payloads), {
    fail: '批量删除用户失败',
  })
  if (deletedCount !== null) {
    clearSelection()
    message.success(`已批量删除 ${deletedCount} 位用户`)
    void refresh()
  }
}

const manualInsufficientCount = computed(() => {
  if (selectAllFilteredMode.value || batchAdjustDelta.value >= 0) return 0
  return Object.values(selectedUsersMap.value).filter((u) => u.point + batchAdjustDelta.value < 0).length
})

const batchPreviewSummary = computed(() => {
  const count = selectAllFilteredMode.value
    ? (batchPreviewState.preview.value?.matchedCount ?? effectiveSelectedCount.value)
    : selectedUserKeys.value.length
  const insufficient = selectAllFilteredMode.value
    ? (batchPreviewState.preview.value?.insufficientCount ?? 0)
    : manualInsufficientCount.value
  const eligible = selectAllFilteredMode.value
    ? (batchPreviewState.preview.value?.eligibleCount ?? 0)
    : Math.max(0, count - insufficient)
  const totalDelta = selectAllFilteredMode.value
    ? (batchPreviewState.preview.value?.totalDelta ?? 0)
    : Number((eligible * batchAdjustDelta.value).toFixed(2))
  return { count, eligible, insufficient, totalDelta }
})

const batchExceedsLimit = computed(() =>
  selectAllFilteredMode.value
    ? batchPreviewSummary.value.count > MAX_FILTER_BATCH_ADJUST
    : selectedUserKeys.value.length > MAX_MANUAL_BATCH_ADJUST,
)

const canConfirmBatchAdjust = computed(() => {
  if (isBatchAdjusting.value) return false
  if (!batchAdjustDelta.value || batchAdjustDelta.value === 0) return false
  if (batchExceedsLimit.value) return false
  if (selectAllFilteredMode.value) {
    return batchPreviewState.ready.value && batchPreviewSummary.value.eligible > 0
  }
  return batchPreviewSummary.value.eligible > 0
})

function openBatchAdjustModal() {
  batchAdjustDelta.value = 10
  batchAdjustReason.value = ''
  batchAdjustErrors.value = []
  showBatchAdjustModal.value = true
}

async function submitBatchAdjust() {
  if (!canConfirmBatchAdjust.value) return

  isBatchAdjusting.value = true
  batchAdjustErrors.value = []
  try {
    if (selectAllFilteredMode.value) {
      const res = await batchAdjustPointsByFilter({
        filter: currentFilterCriteria.value,
        delta: batchAdjustDelta.value,
        reason: batchAdjustReason.value.trim() || null,
        excludeKeys: excludedFilteredKeys.value.length > 0 ? excludedFilteredKeys.value : null,
        dryRun: false,
      })
      batchAdjustErrors.value = res.errors ?? []
      if (res.succeededCount > 0) {
        clearSelection()
      }
      if (res.failedCount > 0) {
        message.warning(`批量调分完成：成功 ${res.succeededCount} 人，失败 ${res.failedCount} 人；已清空选择以防重复提交`)
      } else {
        message.success(`已为 ${res.succeededCount} 位用户${batchAdjustDelta.value > 0 ? '发放' : '扣除'}积分`)
        showBatchAdjustModal.value = false
      }
      void refresh()
      return
    }

    const items: RequestBatchAdjustItem[] = []
    for (const user of Object.values(selectedUsersMap.value)) {
      const target = getPointUserTargetParams(user)
      if (!target) continue
      items.push({
        authId: 'authId' in target ? target.authId : null,
        uId: 'uId' in target ? target.uId : null,
        oId: 'oId' in target ? target.oId : null,
        name: user.info?.name || null,
        delta: batchAdjustDelta.value,
        reason: batchAdjustReason.value.trim() || null,
      })
    }
    if (!items.length) {
      message.warning('未找到可识别的目标用户')
      return
    }

    const res = await postApiPointBatchAdjustPoints({
      items,
      defaultReason: batchAdjustReason.value.trim() || null,
    })
    if (res.code === 200 && res.data) {
      const { succeededCount, failedCount, errors } = res.data
      batchAdjustErrors.value = errors ?? []
      if (succeededCount > 0) {
        clearSelection()
      }
      if (failedCount > 0) {
        message.warning(`批量调分完成：成功 ${succeededCount} 人，失败 ${failedCount} 人；已清空选择以防重复提交`)
      } else {
        message.success(`已为 ${succeededCount} 位用户${batchAdjustDelta.value > 0 ? '发放' : '扣除'}积分`)
        showBatchAdjustModal.value = false
      }
      void refresh()
    } else {
      message.error(getUserErrorMessage(res.message, '批量调分失败'))
    }
  } catch (err) {
    message.error(getUserErrorMessage(err, '批量调分失败'))
  } finally {
    isBatchAdjusting.value = false
  }
}

function parseCsvFields(line: string): string[] {
  const delimiter = line.includes('\t') && !line.includes(',') ? '\t' : ','
  const fields: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      fields.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  fields.push(current.trim())
  return fields
}

const STRICT_NUMBER_RE = /^[+-]?\d+(\.\d+)?$/

const parsedCsvPreview = computed(() => {
  const valid: ParsedCsvAdjustRow[] = []
  const invalid: string[] = []
  const lines = csvText.value
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const cols = parseCsvFields(line)
    if (i === 0 && /^(uid|openid|用户|id)/i.test(cols[0] ?? '')) continue
    const rawTarget = cols[0] ?? ''
    const rawDelta = cols[1] ?? ''
    const deltaNum = STRICT_NUMBER_RE.test(rawDelta) ? Number(rawDelta) : Number.NaN
    const reason = cols.slice(2).join(',').trim() || undefined

    if (!rawTarget || !Number.isFinite(deltaNum) || deltaNum === 0) {
      invalid.push(`第 ${i + 1} 行格式无效：${line}`)
      continue
    }
    if (/^\d+$/.test(rawTarget)) {
      const uid = Number(rawTarget)
      if (uid > 0) {
        valid.push({ rawTarget, uId: uid, delta: deltaNum, reason })
      } else {
        invalid.push(`第 ${i + 1} 行 UID 无效：${rawTarget}`)
      }
    } else if (UUID_RE.test(rawTarget)) {
      valid.push({ rawTarget, oId: rawTarget, delta: deltaNum, reason })
    } else {
      invalid.push(`第 ${i + 1} 行无法识别 UID 或开放平台 ID：${rawTarget}`)
    }
  }
  return { valid, invalid }
})

function openCsvImportModal() {
  csvText.value = ''
  csvDefaultReason.value = ''
  csvResultSummary.value = null
  csvResultErrors.value = []
  showCsvImportModal.value = true
}

async function handleCsvFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    csvText.value = await file.text()
  } catch (err) {
    message.error(getUserErrorMessage(err, '读取文件失败'))
  }
}

async function submitCsvAdjust() {
  const rows = parsedCsvPreview.value.valid
  if (!rows.length) {
    message.warning('没有可导入的有效调分记录')
    return
  }
  if (rows.length > 500) {
    message.warning('单次最多导入 500 条记录，请分批处理')
    return
  }

  csvSubmitting.value = true
  csvResultSummary.value = null
  csvResultErrors.value = []
  try {
    const res = await postApiPointBatchAdjustPoints({
      items: rows.map((r) => ({
        uId: r.uId ?? null,
        oId: r.oId ?? null,
        delta: r.delta,
        reason: r.reason ?? null,
      })),
      defaultReason: csvDefaultReason.value.trim() || null,
    })
    if (res.code === 200 && res.data) {
      const { succeededCount, failedCount, errors } = res.data
      csvResultSummary.value = { succeededCount, failedCount }
      csvResultErrors.value = errors ?? []
      if (succeededCount > 0) {
        // 已执行的批次立即清空输入，避免部分失败后误点重试导致成功项重复调分
        csvText.value = ''
      }
      if (failedCount > 0) {
        message.warning(`导入完成：成功 ${succeededCount} 条，失败 ${failedCount} 条；已清空输入框以防重复提交`)
      } else {
        message.success(`成功导入 ${succeededCount} 条积分调整`)
        showCsvImportModal.value = false
      }
      void refresh()
    } else {
      message.error(getUserErrorMessage(res.message, 'CSV 导入调分失败'))
    }
  } catch (err) {
    message.error(getUserErrorMessage(err, 'CSV 导入调分失败'))
  } finally {
    csvSubmitting.value = false
  }
}

function openSeasonResetModal() {
  seasonNameInput.value = props.pointSetting?.seasonName ?? ''
  const defaultRate = props.pointSetting?.defaultCarryOverRate ?? 0.2
  seasonCarryOverPercent.value = Math.round(defaultRate * 100)
  seasonUpdateSetting.value = true
  showSeasonResetModal.value = true
}

async function submitSeasonReset() {
  const rate = Math.max(0, Math.min(100, seasonCarryOverPercent.value)) / 100
  const data = await run(
    () =>
      postApiPointSeasonReset({
        carryOverRate: rate,
        seasonName: seasonNameInput.value.trim() || undefined,
        updateSeasonSetting: seasonUpdateSetting.value,
      }),
    { fail: '赛季结算失败' },
  )
  if (data) {
    message.success(
      `赛季结算完成：影响 ${data.affectedUsers} 人，结算前 ${Number(data.totalBefore.toFixed(1))} -> 结算后 ${Number(data.totalAfter.toFixed(1))}`,
    )
    showSeasonResetModal.value = false
    clearSelection()
    void refresh()
  }
}

async function resetAllPoints() {
  if (resetConfirmText.value !== RESET_CONFIRM_TEXT) {
    message.error(`请输入"${RESET_CONFIRM_TEXT}"以确认操作`)
    return
  }

  if (await run(() => postApiPointReset(), { success: '已重置所有用户积分', fail: '重置失败' })) {
    resetConfirmText.value = ''
    showResetAllPointsModal.value = false
    clearSelection()
    pn.value = 1
    void refresh()
  }
}

async function exportData() {
  isExporting.value = true
  try {
    const res = await getApiPointGetAllUsers()
    if (res.code !== 200 || !res.data) {
      message.error(getUserErrorMessage(res.message, '获取导出数据失败'))
      return
    }
    const kw = debouncedSearchKeyword.value.trim().toLowerCase()
    const exportList = res.data.filter((user) => {
      if (settings.value.onlyAuthed && !user.isAuthed) return false
      if (!kw) return true
      return (
        user.info?.name?.toLowerCase().includes(kw) === true ||
        user.info?.userId?.toString().includes(kw) === true ||
        user.info?.openId?.toLowerCase().includes(kw) === true
      )
    })
    const text = objectsToCSV(
      exportList.map((user) => ({
        用户ID: user.info?.userId || user.info?.openId || '',
        用户名: user.info?.name || '未知',
        认证状态: user.isAuthed ? '已认证' : '未认证',
        积分: Number(user.point.toFixed(1)),
        订单数量: user.orderCount || 0,
        最后更新时间: user.updateAt > 0 ? format(user.updateAt, 'yyyy-MM-dd HH:mm:ss') : '',
      })),
    )

    const BOM = new Uint8Array([0xef, 0xbb, 0xbf])
    const utf8encoder = new TextEncoder()
    const utf8array = utf8encoder.encode(text)

    saveAs(
      new Blob([BOM, utf8array], { type: 'text/csv;charset=utf-8;' }),
      `用户积分_${format(Date.now(), 'yyyy-MM-dd_HHmm')}_${accountInfo.value?.name ?? ''}.csv`,
    )

    message.success(`已导出 ${exportList.length} 位用户`)
  } catch (error) {
    message.error(formatUserError('导出失败', error))
  } finally {
    isExporting.value = false
  }
}

watch(
  () => route.query.keyword,
  (kw) => {
    if (typeof kw === 'string' && kw.trim()) {
      filters.setKeywordImmediate(kw.trim())
      pn.value = 1
    }
  },
  { immediate: true },
)

onMounted(() => {
  void refresh()
  void getFanList({ page: 1, pageSize: 1 })
    .then((res) => {
      if (res.code === 200 && res.data?.allTags) {
        fanTags.value = res.data.allTags
      }
    })
    .catch(() => {})
})
</script>

<template>
  <div class="space-y-3.5">
    <!-- 紧凑统计栏 -->
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
      <Card v-reveal="'pop'">
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">匹配用户</span>
          <span class="text-lg font-bold font-mono text-foreground">{{ formatNumber(pageStats.matchedTotal) }}</span>
        </CardContent>
      </Card>
      <Card v-reveal="'pop'">
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">本页已认证</span>
          <span class="text-lg font-bold font-mono text-emerald-500">{{ pageStats.pageAuthed }}</span>
        </CardContent>
      </Card>
      <Card v-reveal="'pop'">
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">本页总积分</span>
          <span class="text-lg font-bold font-mono text-primary">{{ formatNumber(pageStats.pagePoints) }}</span>
        </CardContent>
      </Card>
      <Card v-reveal="'pop'">
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">本页订单数</span>
          <span class="text-lg font-bold font-mono text-blue-500">{{ formatNumber(pageStats.pageOrders) }}</span>
        </CardContent>
      </Card>
      <Card v-reveal="'pop'" class="col-span-2 sm:col-span-1">
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">本页平均积分</span>
          <span class="text-lg font-bold font-mono text-foreground">{{ formatNumber(pageStats.pageAvgPoints) }}</span>
        </CardContent>
      </Card>
    </div>

    <!-- 积分来源提示 -->
    <Alert
      variant="warning"
      class="border py-2.5"
      :class="
        pointSourceAlertType === 'warning'
          ? 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400'
          : 'border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400'
      "
    >
      <div class="flex-between flex-wrap gap-2 w-full">
        <div>
          <span class="text-xs font-semibold block">当前积分来源：{{ pointSourceText }}</span>
          <span class="text-[11px] text-muted-foreground mt-0.5 block">{{ pointSourceHelpText }}</span>
        </div>
        <Button
          size="xs"
          variant="outline"
          class="gap-1"
          @click="emit('openSourceSettings')"
        >
          <Settings class="size-3.5" />
          <span>来源设置</span>
        </Button>
      </div>
    </Alert>

    <!-- 工具栏与多维筛选 -->
    <div class="bg-card p-3 rounded-lg border border-border space-y-2.5">
      <div class="flex-between gap-2.5 flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          <div class="relative w-52">
            <Search class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
            <Input
              v-model="searchKeyword"
              placeholder="搜索用户名 / UID / 标签"
              class="pl-8"
            />
          </div>

          <Select v-model="authFilter">
            <SelectTrigger class="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部认证</SelectItem>
              <SelectItem value="authed">仅已认证</SelectItem>
              <SelectItem value="unauthed">仅未认证</SelectItem>
            </SelectContent>
          </Select>

          <Select v-model="guardFilter">
            <SelectTrigger class="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in GUARD_FILTER_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            :model-value="settings.sortBy ?? 'updateAt_desc'"
            @update:model-value="settings.sortBy = $event as UserSortKey"
          >
            <SelectTrigger class="w-36">
              <ListFilter class="size-3.5 mr-1 text-muted-foreground shrink-0" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="updateAt_desc">最近活跃</SelectItem>
              <SelectItem value="point_desc">积分从高到低</SelectItem>
              <SelectItem value="point_asc">积分从低到高</SelectItem>
              <SelectItem value="order_desc">订单最多</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            class="gap-1"
            @click="showAdvancedFilters = !showAdvancedFilters"
          >
            <Filter class="size-3.5" />
            <span>高级筛选</span>
            <Badge
              v-if="advancedFilterCount > 0"
              variant="secondary"
              size="xs"
              class="font-mono"
            >
              {{ advancedFilterCount }}
            </Badge>
            <ChevronUp v-if="showAdvancedFilters" class="size-3.5" />
            <ChevronDown v-else class="size-3.5" />
          </Button>

          <Button
            v-if="hasAnyActiveFilter"
            variant="ghost"
            size="xs"
            @click="resetAllFilters"
          >
            重置筛选
          </Button>

          <SimpleTooltip
            content="支持按大航海、积分区间、活跃/签到、订单与粉丝标签组合筛选，并可跨页多选或一键全选全部匹配用户批量发放积分。"
          >
            <Info class="size-3.5 text-muted-foreground/70 cursor-help" />
          </SimpleTooltip>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <Button
            class="gap-1"
            @click="showBatchGrantDialog = true"
          >
            <Coins class="size-3.5" />
            <span>批量发积分</span>
          </Button>
          <Button
            variant="outline"
            class="gap-1"
            :loading="isLoading"
            @click="refresh"
          >
            <RefreshCw class="size-3.5" />
            <span class="hidden sm:inline">刷新</span>
          </Button>
          <Button
            variant="outline"
            class="gap-1"
            @click="openGivePointForUser(null)"
          >
            <SquarePlus class="size-3.5" />
            <span>单人调分</span>
          </Button>
          <Button
            variant="outline"
            class="gap-1"
            @click="openCsvImportModal"
          >
            <FileSpreadsheet class="size-3.5" />
            <span>CSV 导入</span>
          </Button>
          <Button
            variant="outline"
            class="gap-1"
            :loading="isExporting"
            @click="exportData"
          >
            <Download class="size-3.5" />
            <span class="hidden sm:inline">导出 CSV</span>
          </Button>
          <Button
            variant="outline"
            class="gap-1 text-amber-600 dark:text-amber-400"
            @click="openSeasonResetModal"
          >
            <span>赛季结算</span>
          </Button>
          <Button
            variant="destructive"
            class="gap-1"
            @click="showResetAllPointsModal = true"
          >
            <Trash2 class="size-3.5" />
            <span class="hidden sm:inline">重置全部</span>
          </Button>
        </div>
      </div>

      <!-- 高级筛选面板 -->
      <div
        v-if="showAdvancedFilters"
        class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2.5 border-t border-border/70"
      >
        <FormField label="最低积分">
          <NumberField
            :model-value="minPointFilter"
            :show-buttons="false"
            placeholder="不限"
            @update:model-value="minPointFilter = $event === undefined || Number.isNaN($event) ? undefined : $event"
          />
        </FormField>

        <FormField label="最高积分">
          <NumberField
            :model-value="maxPointFilter"
            :show-buttons="false"
            placeholder="不限"
            @update:model-value="maxPointFilter = $event === undefined || Number.isNaN($event) ? undefined : $event"
          />
        </FormField>

        <FormField label="最近活跃">
          <Select v-model="activeWithinDaysFilter">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">不限</SelectItem>
              <SelectItem value="7">近 7 天</SelectItem>
              <SelectItem value="30">近 30 天</SelectItem>
              <SelectItem value="90">近 90 天</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="近期签到">
          <Select v-model="checkInWithinDaysFilter">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">不限</SelectItem>
              <SelectItem value="7">近 7 天签到</SelectItem>
              <SelectItem value="30">近 30 天签到</SelectItem>
              <SelectItem value="90">近 90 天签到</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="兑换订单">
          <Select v-model="orderFilter">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">不限</SelectItem>
              <SelectItem value="has_orders">有过兑换</SelectItem>
              <SelectItem value="no_orders">未兑换</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="粉丝阶段">
          <Select v-model="fanStageFilter">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">不限阶段</SelectItem>
              <SelectItem
                v-for="s in FAN_RELATION_STAGES.filter((x) => x.value)"
                :key="s.value"
                :value="s.value"
              >
                {{ s.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="粉丝标签">
          <Select v-model="fanTagFilter">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">全部标签</SelectItem>
              <SelectItem
                v-for="t in fanTags"
                :key="t.tag"
                :value="t.tag"
              >
                {{ t.tag }} ({{ t.count }})
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <div class="col-span-2 sm:col-span-4 lg:col-span-7 flex items-center justify-between pt-0.5">
          <label class="flex items-center gap-1.5 cursor-pointer text-xs select-none">
            <Checkbox
              :checked="onlyStarredFilter"
              @update:checked="onlyStarredFilter = Boolean($event)"
            />
            <Star class="size-3.5 text-amber-500" />
            <span class="text-foreground">仅显示粉丝档案中标记为重点关注的观众</span>
          </label>
          <Button
            v-if="serverTotal > 0 && !selectAllFilteredMode"
            variant="secondary"
            size="xs"
            :disabled="isLoading || listStale"
            @click="enableSelectAllFiltered"
          >
            选中全部 {{ formatNumber(serverTotal) }} 位匹配用户
          </Button>
        </div>
      </div>
    </div>

    <!-- 批量选择条 -->
    <div
      v-if="effectiveSelectedCount > 0 || selectAllFilteredMode"
      class="flex-between flex-wrap gap-2 px-3.5 py-2 rounded-lg border border-primary/30 bg-primary/5 text-xs"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <span class="font-medium text-foreground tabular-nums">
          <template v-if="selectAllFilteredMode">
            已按当前筛选全选 {{ formatNumber(effectiveSelectedCount) }} 位用户
            <span v-if="excludedFilteredKeys.length > 0" class="text-muted-foreground font-normal">
              （已排除 {{ excludedFilteredKeys.length }} 人）
            </span>
          </template>
          <template v-else>
            已选择 {{ formatNumber(selectedUserKeys.length) }} 位用户
          </template>
        </span>
        <Button
          v-if="!selectAllFilteredMode && serverTotal > selectedUserKeys.length"
          variant="secondary"
          size="xs"
          :disabled="isLoading || listStale"
          @click="enableSelectAllFiltered"
        >
          选中全部 {{ formatNumber(serverTotal) }} 位匹配用户
        </Button>
        <Button
          variant="ghost"
          size="xs"
          @click="clearSelection"
        >
          取消选择
        </Button>
      </div>
      <div class="flex items-center gap-2">
        <Button
          variant="default"
          size="xs"
          :disabled="effectiveSelectedCount === 0"
          @click="openBatchAdjustModal"
        >
          <SquarePlus class="size-3.5 mr-1" />
          批量发分 / 扣分 ({{ formatNumber(effectiveSelectedCount) }})
        </Button>
        <Popconfirm
          v-if="!selectAllFilteredMode"
          positive-text="确认批量删除"
          negative-text="取消"
          @positive-click="batchDeleteSelectedUsers"
        >
          <template #trigger>
            <Button
              variant="destructive"
              size="xs"
              :loading="isLoading"
            >
              批量删除 ({{ selectedUserKeys.length }})
            </Button>
          </template>
          确定要批量删除已选择的 {{ selectedUserKeys.length }} 位积分用户吗？操作不可恢复。
        </Popconfirm>
      </div>
    </div>

    <!-- 用户表格 -->
    <Card v-reveal="'section'">
      <CardContent class="p-0">
        <MotionContentSwap
          :swap-key="isLoading && !hasLoadedOnce ? 'loading' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="isLoading && !hasLoadedOnce"
            variant="table"
            class="p-4"
          />
          <Empty
            v-else-if="users.length === 0"
            :description="settings.onlyAuthed ? '没有已认证的用户' : '没有匹配用户'"
            class="py-12"
          />
          <div v-else>
            <div class="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead class="w-10 px-3">
                      <Checkbox
                        :checked="isAllPageSelected"
                        @update:checked="(v) => toggleSelectAllPage(Boolean(v))"
                      />
                    </TableHead>
                    <TableHead class="w-20">认证</TableHead>
                    <TableHead>用户</TableHead>
                    <TableHead class="w-28 text-right">积分</TableHead>
                    <TableHead class="w-24 text-right">订单数</TableHead>
                    <TableHead class="w-44">最后更新于</TableHead>
                    <TableHead class="w-40 text-right pr-4">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow
                    v-for="(user, idx) in users"
                    :key="getPointUserKey(user, idx)"
                    v-reveal="'row'"
                    class="hover:bg-muted/30"
                  >
                    <TableCell class="px-3">
                      <Checkbox
                        :disabled="!getPointUserStableKey(user)"
                        :checked="isUserSelected(user)"
                        @update:checked="(v) => toggleUserSelection(user, Boolean(v))"
                      />
                    </TableCell>
                    <TableCell>
                      <Badge
                        :variant="user.isAuthed ? 'success' : 'secondary'"
                        size="xs"
                      >
                        {{ user.isAuthed ? '已认证' : '未认证' }}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div class="flex flex-col gap-0.5 text-xs">
                        <div class="flex items-center gap-1.5 flex-wrap">
                          <Star
                            v-if="user.isStarred"
                            class="size-3.5 text-amber-500 fill-amber-500 shrink-0"
                          />
                          <span class="font-medium text-foreground">{{ user.info?.name || '未知' }}</span>
                          <Badge
                            v-if="user.isActiveGuard && getGuardLevelLabel(user.guardLevel)"
                            variant="warning"
                            size="xs"
                          >
                            {{ getGuardLevelLabel(user.guardLevel) }}
                          </Badge>
                          <Badge
                            v-if="user.relationStage && getRelationStageLabel(user.relationStage)"
                            variant="outline"
                            size="xs"
                          >
                            {{ getRelationStageLabel(user.relationStage) }}
                          </Badge>
                          <Badge
                            v-for="tag in (user.fanTags ?? []).slice(0, 2)"
                            :key="tag"
                            variant="secondary"
                            size="xs"
                          >
                            {{ tag }}
                          </Badge>
                          <span
                            v-if="(user.fanTags?.length ?? 0) > 2"
                            class="text-[11px] text-muted-foreground"
                          >
                            +{{ user.fanTags!.length - 2 }}
                          </span>
                        </div>
                        <span class="text-[11px] text-muted-foreground font-mono">
                          {{
                            (user.info?.userId ?? 0) > 0
                              ? `UID ${user.info!.userId}`
                              : user.info?.openId && user.info.openId !== emptyOpenId
                                ? `OID ${user.info.openId.slice(0, 10)}...`
                                : '--'
                          }}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell class="text-right font-mono font-semibold text-foreground">
                      {{ formatNumber(Number(user.point.toFixed(1))) }}
                    </TableCell>
                    <TableCell class="text-right">
                      <span
                        v-if="!user.isAuthed"
                        class="text-muted-foreground text-[11px]"
                      >
                        未认证
                      </span>
                      <span
                        v-else-if="user.orderCount > 0"
                        class="font-mono"
                      >
                        {{ formatNumber(user.orderCount) }}
                      </span>
                      <span
                        v-else
                        class="text-muted-foreground text-[11px]"
                      >
                        0
                      </span>
                    </TableCell>
                    <TableCell class="text-muted-foreground text-xs">
                      {{ user.updateAt > 0 ? formatTime(user.updateAt) : '--' }}
                    </TableCell>
                    <TableCell class="text-right pr-4">
                      <div class="inline-flex items-center gap-1">
                        <Button
                          v-if="(user.info?.userId ?? 0) > 0 || (user.info?.openId && user.info.openId !== emptyOpenId)"
                          variant="ghost"
                          size="xs"
                          @click="openFanSheet(user)"
                        >
                          档案
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          :disabled="!getPointUserTargetParams(user)"
                          @click="openGivePointForUser(user)"
                        >
                          调分
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          class="text-primary hover:text-primary"
                          @click="((currentUser = user), (showDetailSheet = true))"
                        >
                          详情
                        </Button>
                        <Popconfirm
                          positive-text="删除"
                          negative-text="取消"
                          @positive-click="deleteUser(user)"
                        >
                          <template #trigger>
                            <Button
                              variant="ghost"
                              size="xs"
                              class="text-destructive hover:bg-destructive/10"
                            >
                              删除
                            </Button>
                          </template>
                          确定要删除「{{ user.info?.name || '该用户' }}」吗？记录将无法恢复
                        </Popconfirm>
                      </div>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <!-- 分页栏 -->
            <div class="flex-between px-4 py-3 border-t text-xs">
              <span class="text-muted-foreground">
                共 {{ serverTotal }} 位用户，第 {{ pn }} / {{ totalPages }} 页
              </span>
              <div class="flex items-center gap-2">
                <div class="w-28">
                  <Select
                    :model-value="String(ps)"
                    @update:model-value="((ps = Number($event)), (pn = 1))"
                  >
                    <SelectTrigger size="xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10 条/页</SelectItem>
                      <SelectItem value="25">25 条/页</SelectItem>
                      <SelectItem value="50">50 条/页</SelectItem>
                      <SelectItem value="100">100 条/页</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div class="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="xs"
                    :disabled="pn <= 1"
                    @click="pn--"
                  >
                    上一页
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    :disabled="pn >= totalPages"
                    @click="pn++"
                  >
                    下一页
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <!-- 用户详情抽屉 -->
    <Sheet v-model:open="showDetailSheet">
      <SheetContent
        side="right"
        class="w-full sm:max-w-3xl flex flex-col p-0 gap-0"
      >
        <SheetHeader class="px-5 py-3.5 border-b border-border/70 flex-row items-center justify-between gap-2 space-y-0">
          <SheetTitle class="text-sm font-semibold">
            用户详情 · {{ currentUser?.info?.name || '未知用户' }}
          </SheetTitle>
          <Button
            v-if="
              currentUser &&
              ((currentUser.info?.userId ?? 0) > 0 || (currentUser.info?.openId && currentUser.info.openId !== emptyOpenId))
            "
            variant="outline"
            size="xs"
            class="mr-6"
            @click="openFanSheet(currentUser)"
          >
            <UserRoundSearch class="size-3.5 mr-1" />
            粉丝档案
          </Button>
        </SheetHeader>
        <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
          <PointUserDetailCard
            v-if="currentUser"
            :key="getPointUserKey(currentUser)"
            :user="currentUser"
            @user-updated="handleDetailUserUpdated"
            @orders-changed="emit('ordersChanged')"
          />
        </div>
      </SheetContent>
    </Sheet>

    <!-- 单人积分调整弹窗 -->
    <Dialog v-model:open="showGivePointModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-sm">给予 / 扣除积分</DialogTitle>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <div
            v-if="presetTargetUser"
            class="flex-between p-2.5 rounded-lg border border-border bg-muted/30 text-xs"
          >
            <div>
              <span class="font-semibold text-foreground block">{{ presetTargetUser.info?.name || '未知用户' }}</span>
              <span class="text-muted-foreground font-mono text-[11px]">
                当前积分: {{ Number(presetTargetUser.point.toFixed(1)) }}
              </span>
            </div>
            <Button
              variant="ghost"
              size="xs"
              @click="presetTargetUser = null"
            >
              更换用户
            </Button>
          </div>

          <FormField
            v-else
            label="目标用户"
          >
            <BiliUserSelector
              v-model:value="addPointTarget"
              placeholder="请输入 B站用户 UID"
              @user-info-loaded="(userInfo) => (selectedTargetUserName = userInfo?.name)"
            />
          </FormField>

          <FormField
            label="积分数量"
            hint="正数为给予，负数为扣除"
          >
            <NumberField
              v-model="addPointCount"
              placeholder="输入要给予或扣除的积分"
              class="w-full"
            />
          </FormField>

          <FormField label="备注说明 (选填)">
            <Input
              v-model="addPointReason"
              placeholder="请输入备注"
              maxlength="100"
            />
          </FormField>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showGivePointModal = false"
          >
            取消
          </Button>
          <Button
            :loading="isLoading"
            :disabled="!canSubmitGivePoint"
            @click="givePoint"
          >
            {{ !addPointCount || addPointCount === 0 ? '确定' : addPointCount > 0 ? '确认给予' : '确认扣除' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 多选 / 按筛选批量调分弹窗 -->
    <Dialog v-model:open="showBatchAdjustModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-sm">
            批量调整积分 ({{ formatNumber(batchPreviewSummary.count) }} 位用户)
          </DialogTitle>
          <DialogDescription class="text-xs text-muted-foreground">
            {{
              selectAllFilteredMode
                ? '将为当前筛选条件下的全部匹配用户统一增减积分并写入流水。'
                : '将为已勾选的用户统一增减积分并写入流水。'
            }}
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <FormField
            label="每人增减积分"
            hint="正数发放，负数扣除（余额不足自动跳过）"
          >
            <template #extra>
              <div class="ml-auto flex items-center gap-1">
                <Button type="button" variant="outline" size="xs" @click="batchAdjustDelta = 10">+10</Button>
                <Button type="button" variant="outline" size="xs" @click="batchAdjustDelta = 50">+50</Button>
                <Button type="button" variant="outline" size="xs" @click="batchAdjustDelta = 100">+100</Button>
                <Button type="button" variant="outline" size="xs" @click="batchAdjustDelta = -10">-10</Button>
              </div>
            </template>
            <NumberField
              v-model="batchAdjustDelta"
              class="w-full"
            />
          </FormField>
          <FormField label="备注原因 (选填)">
            <Input
              v-model="batchAdjustReason"
              placeholder="例如：活动奖励发放"
              maxlength="100"
            />
          </FormField>

          <Alert
            v-if="batchAdjustDelta !== 0"
            :variant="batchPreviewState.failed.value || batchExceedsLimit || batchAdjustDelta < 0 ? 'warning' : 'default'"
            size="sm"
          >
            <AlertDescription class="space-y-1 text-xs tabular-nums">
              <div class="flex items-center justify-between gap-2">
                <span>目标人数：<strong>{{ formatNumber(batchPreviewSummary.count) }}</strong> 人</span>
                <span v-if="!selectAllFilteredMode || batchPreviewState.ready.value">
                  预计总变动：
                  <strong
                    :class="
                      batchPreviewSummary.totalDelta >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    "
                  >
                    {{ batchPreviewSummary.totalDelta > 0 ? '+' : '' }}{{ formatNumber(batchPreviewSummary.totalDelta) }}
                  </strong>
                  积分
                </span>
              </div>
              <div v-if="batchExceedsLimit" class="text-[11px] text-destructive">
                单次批量调整上限为 {{ selectAllFilteredMode ? MAX_FILTER_BATCH_ADJUST : MAX_MANUAL_BATCH_ADJUST }} 人，请缩小范围
              </div>
              <div v-else-if="batchPreviewState.loading.value" class="text-[11px] text-muted-foreground">
                正在核算命中与余额情况...
              </div>
              <div v-else-if="batchPreviewState.failed.value" class="text-[11px] text-destructive">
                核算失败，请稍后重试或缩小筛选范围
              </div>
              <div
                v-else-if="batchPreviewSummary.insufficient > 0"
                class="text-[11px] text-amber-600 dark:text-amber-400"
              >
                其中 {{ batchPreviewSummary.insufficient }} 人余额不足，扣分时将自动跳过
              </div>
            </AlertDescription>
          </Alert>

          <Alert
            v-if="batchAdjustErrors.length > 0"
            variant="warning"
            size="sm"
          >
            <AlertDescription class="space-y-0.5 max-h-24 overflow-y-auto text-xs text-destructive">
              <div v-for="(err, idx) in batchAdjustErrors.slice(0, 10)" :key="idx">
                {{ err }}
              </div>
            </AlertDescription>
          </Alert>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            :disabled="isBatchAdjusting"
            @click="showBatchAdjustModal = false"
          >
            取消
          </Button>
          <Button
            :loading="isBatchAdjusting"
            :disabled="!canConfirmBatchAdjust"
            @click="submitBatchAdjust"
          >
            {{ batchAdjustDelta >= 0 ? '确认批量发放' : '确认批量扣除' }} ({{ formatNumber(batchPreviewSummary.eligible) }} 人)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 多来源批量发放积分弹窗 -->
    <PointBatchGrantDialog
      v-model:open="showBatchGrantDialog"
      :fan-tags="fanTags"
      @adjusted="refresh"
    />

    <!-- CSV 批量导入调分弹窗 -->
    <Dialog v-model:open="showCsvImportModal">
      <DialogContent class="sm:max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle class="text-sm">CSV 批量导入调分</DialogTitle>
          <DialogDescription class="text-xs text-muted-foreground">
            每行格式：UID 或开放平台 ID, 积分变动值, 备注（可选），单次最多 500 条。
          </DialogDescription>
        </DialogHeader>

        <div class="flex-1 min-h-0 overflow-y-auto space-y-3 py-2 text-xs scrollbar-thin">
          <div class="flex items-center gap-2">
            <input
              ref="csvFileInputRef"
              type="file"
              accept=".csv,.txt"
              class="hidden"
              @change="handleCsvFileSelected"
            />
            <Button
              type="button"
              variant="outline"
              size="xs"
              @click="csvFileInputRef?.click()"
            >
              <Upload class="size-3.5 mr-1" />
              选择 CSV / TXT 文件
            </Button>
            <span class="text-muted-foreground">或直接在下方粘贴内容</span>
          </div>

          <Textarea
            v-model="csvText"
            placeholder="示例：&#10;123456, 50, 活动奖励&#10;789012, -10, 手动扣分"
            rows="5"
            class="font-mono text-xs"
          />

          <FormField label="默认备注（行内未填备注时使用）">
            <Input
              v-model="csvDefaultReason"
              placeholder="例如：直播活动结算"
              maxlength="100"
            />
          </FormField>

          <div
            v-if="parsedCsvPreview.valid.length || parsedCsvPreview.invalid.length"
            class="space-y-2"
          >
            <div class="flex items-center gap-2">
              <Badge
                variant="success"
                size="xs"
              >
                有效 {{ parsedCsvPreview.valid.length }} 条
              </Badge>
              <Badge
                v-if="parsedCsvPreview.invalid.length"
                variant="destructive"
                size="xs"
              >
                格式异常 {{ parsedCsvPreview.invalid.length }} 条
              </Badge>
            </div>

            <div
              v-if="parsedCsvPreview.valid.length"
              class="rounded border border-border/70 overflow-hidden"
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>目标</TableHead>
                    <TableHead class="w-24 text-right">变动</TableHead>
                    <TableHead>备注</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow
                    v-for="(row, idx) in parsedCsvPreview.valid.slice(0, 8)"
                    :key="`${row.rawTarget}-${idx}`"
                  >
                    <TableCell class="font-mono text-xs">{{ row.uId ? `UID ${row.uId}` : row.oId }}</TableCell>
                    <TableCell
                      class="text-right font-mono font-semibold text-xs"
                      :class="row.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'"
                    >
                      {{ row.delta >= 0 ? '+' : '' }}{{ row.delta }}
                    </TableCell>
                    <TableCell class="text-xs text-muted-foreground">
                      {{ row.reason || csvDefaultReason || '—' }}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
              <div
                v-if="parsedCsvPreview.valid.length > 8"
                class="px-3 py-1.5 bg-muted/30 text-[11px] text-muted-foreground text-center"
              >
                其余 {{ parsedCsvPreview.valid.length - 8 }} 条记录未展开
              </div>
            </div>

            <Alert
              v-if="parsedCsvPreview.invalid.length"
              variant="warning"
              size="sm"
            >
              <AlertDescription class="space-y-0.5 max-h-24 overflow-y-auto">
                <div
                  v-for="(err, idx) in parsedCsvPreview.invalid.slice(0, 5)"
                  :key="idx"
                >
                  {{ err }}
                </div>
              </AlertDescription>
            </Alert>
          </div>

          <Alert
            v-if="csvResultSummary"
            :variant="csvResultSummary.failedCount > 0 ? 'warning' : 'default'"
            size="sm"
          >
            <AlertDescription class="space-y-1">
              <div class="font-medium">
                上批导入结果：成功 {{ csvResultSummary.succeededCount }} 条，失败 {{ csvResultSummary.failedCount }} 条（输入框已清空，请仅粘贴修正后的失败记录重试）
              </div>
              <div
                v-if="csvResultErrors.length"
                class="space-y-0.5 max-h-24 overflow-y-auto text-destructive"
              >
                <div
                  v-for="(err, idx) in csvResultErrors.slice(0, 10)"
                  :key="idx"
                >
                  {{ err }}
                </div>
              </div>
            </AlertDescription>
          </Alert>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            :disabled="csvSubmitting"
            @click="showCsvImportModal = false"
          >
            取消
          </Button>
          <Button
            :loading="csvSubmitting"
            :disabled="parsedCsvPreview.valid.length === 0 || parsedCsvPreview.valid.length > 500"
            @click="submitCsvAdjust"
          >
            确认导入 ({{ parsedCsvPreview.valid.length }} 条)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 赛季结算 / 积分结转弹窗 -->
    <Dialog v-model:open="showSeasonResetModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-sm font-semibold">赛季结算与积分结转</DialogTitle>
          <DialogDescription class="text-xs text-muted-foreground">
            按指定比例保留全站所有观众当前积分（例如
            20%），清除溢出部分并写入「手动发放 / 退分」流水记录，同时保留用户账号与签到连续记录。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3.5 py-2 text-xs">
          <FormField label="新赛季 / 结算标识 (选填)">
            <Input
              v-model="seasonNameInput"
              placeholder="例如: 2026 夏日祭 S2"
              maxlength="64"
            />
          </FormField>

          <FormField label="积分结转比例 (%)">
            <template #extra>
              <div class="ml-auto flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  @click="seasonCarryOverPercent = 0"
                >
                  清零 0%
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  @click="seasonCarryOverPercent = 20"
                >
                  20%
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  @click="seasonCarryOverPercent = 50"
                >
                  50%
                </Button>
              </div>
            </template>
            <NumberField
              v-model="seasonCarryOverPercent"
              :min="0"
              :max="100"
            />
          </FormField>

          <label class="flex items-center gap-2 cursor-pointer">
            <Checkbox
              :checked="seasonUpdateSetting"
              @update:checked="seasonUpdateSetting = Boolean($event)"
            />
            <span>同步记录当前赛季名称与默认结转比例到积分规则</span>
          </label>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showSeasonResetModal = false"
          >
            取消
          </Button>
          <Button
            :loading="isLoading"
            @click="submitSeasonReset"
          >
            确认执行结算
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 重置所有用户积分弹窗 -->
    <Dialog v-model:open="showResetAllPointsModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-sm text-destructive flex items-center gap-2">
            <TriangleAlert class="size-5" />
            重置所有用户积分
          </DialogTitle>
          <DialogDescription class="text-xs text-destructive">
            此操作将清空所有用户的积分记录，无法恢复。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <p class="text-xs text-foreground">
            请输入 <strong class="text-destructive">"{{ RESET_CONFIRM_TEXT }}"</strong> 以确认操作
          </p>
          <Input
            v-model="resetConfirmText"
            placeholder="请输入确认文本"
          />
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showResetAllPointsModal = false"
          >
            取消
          </Button>
          <Button
            variant="destructive"
            :loading="isLoading"
            :disabled="resetConfirmText !== RESET_CONFIRM_TEXT"
            @click="resetAllPoints"
          >
            确认重置所有用户积分
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <FanProfileDetailSheet
      v-model:open="fanSheetOpen"
      :ouid="fanSheetOuid"
      :uid="fanSheetUid"
    />
  </div>
</template>
