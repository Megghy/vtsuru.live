<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import { format } from 'date-fns'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Filter,
  Radio,
  RefreshCw,
  Search,
  Send,
  Star,
  UserCheck,
  Users,
  X,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import {
  FAN_RELATION_STAGES,
  type FanListItem,
  type FanTagCountItem,
  getFanList,
  getRelationStageLabel,
} from '@/api/fanProfile'
import { getApiLiveGetAll } from '@/api/generated/live/live'
import type { RequestBatchAdjustItem, ResponseLiveInfoModel } from '@/api/generated/model'
import { EventDataTypes } from '@/api/generated/model'
import { postApiPointBatchAdjustPoints } from '@/api/generated/point/point'
import {
  batchAdjustPointsByFilter,
  collectIdentityAliases,
  fetchLiveAudience,
  fetchPointUsers,
  findMatchingRecipientKey,
  getGuardLevelLabel,
  getPointUserKey,
  getPointUserStableKey,
  GUARD_FILTER_OPTIONS,
  type GuardFilterValue,
  type LiveAudienceItem,
  MAX_FILTER_BATCH_ADJUST,
  MAX_MANUAL_BATCH_ADJUST,
  normalizeOpenId,
  type PointBatchRecipient,
  type PointUserItem,
  removeRecipientByAliases,
  upsertRecipient,
} from '@/api/point-batch'
import { type ActiveGuardMemberItem, fetchActiveGuardMembers } from '@/api/point-grants'
import { formatNumber } from '@/apps/manage/composables/formatters'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Spin } from '@/shared/ui/spin'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { useFilteredBatchPreview, usePointUserFilters } from './usePointUserFilters'

const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{
  fanTags?: FanTagCountItem[]
}>()

const emit = defineEmits<{
  adjusted: []
}>()

type SourceTab = 'points' | 'guards' | 'fans' | 'live'

const activeTab = ref<SourceTab>('points')
const delta = ref<number>(10)
const reason = ref('')
const submitting = ref(false)
const showSelectedPreview = ref(false)
const submitResult = ref<{ succeededCount: number; failedCount: number; errors: string[] } | null>(null)

// 显式多选名单（按跨来源身份别名去重合并）
const recipientsMap = ref<Record<string, PointBatchRecipient>>({})
const recipientList = computed(() => Object.values(recipientsMap.value))

// 积分用户「全选全部筛选结果」模式（互斥于显式名单）
const filterAllMode = ref(false)
const excludedFilterKeys = ref<string[]>([])

// 可用粉丝标签（优先父级传入，未传时由粉丝接口补齐）
const internalFanTags = ref<FanTagCountItem[]>([])
const availableFanTags = computed(() =>
  props.fanTags && props.fanTags.length > 0 ? props.fanTags : internalFanTags.value,
)

// ==================== Tab 1: 积分用户 ====================
const ptFilters = usePointUserFilters('all')
const ptPage = ref(1)
const ptPageSize = 30
const ptTotal = ref(0)
const ptUsers = ref<PointUserItem[]>([])
const ptLoading = ref(false)
const ptStale = ref(false)

const ptTotalPages = computed(() => Math.max(1, Math.ceil(ptTotal.value / ptPageSize)))

const filterPreviewState = useFilteredBatchPreview({
  enabled: computed(() => open.value && filterAllMode.value),
  criteria: ptFilters.criteria,
  delta,
  reason,
  excludeKeys: excludedFilterKeys,
})

let ptSeq = 0
async function loadPointUsers() {
  const seq = ++ptSeq
  ptLoading.value = true
  try {
    const res = await fetchPointUsers({
      ...ptFilters.criteria.value,
      page: ptPage.value,
      pageSize: ptPageSize,
      sortBy: 'point',
      sortDesc: true,
    })
    if (seq !== ptSeq) return
    if (res.code === 200) {
      ptUsers.value = res.data ?? []
      ptTotal.value = res.total ?? ptUsers.value.length
      ptStale.value = false
    } else {
      ptUsers.value = []
      ptTotal.value = 0
      ptStale.value = true
      toast.error(getUserErrorMessage(res.message, '加载积分用户失败'))
    }
  } catch (err) {
    if (seq === ptSeq) {
      ptUsers.value = []
      ptTotal.value = 0
      ptStale.value = true
      toast.error(getUserErrorMessage(err, '加载积分用户失败'))
    }
  } finally {
    if (seq === ptSeq) ptLoading.value = false
  }
}

// 原始关键词一变化立即失效在途请求、旧列表与筛选全选状态，防止 260ms 防抖窗口内误提交旧条件
watch(ptFilters.keyword, () => {
  if (!open.value) return
  ptSeq += 1
  if (filterAllMode.value) {
    exitFilterAllMode()
  }
  ptStale.value = true
  ptUsers.value = []
  ptTotal.value = 0
})

watch(ptFilters.filterSources, () => {
  if (!open.value) return
  ptSeq += 1
  if (filterAllMode.value) {
    exitFilterAllMode()
  }
  ptStale.value = true
  ptUsers.value = []
  ptTotal.value = 0
  if (ptPage.value !== 1) {
    ptPage.value = 1
  } else {
    void loadPointUsers()
  }
})

watch(ptPage, () => {
  if (!open.value) return
  ptSeq += 1
  ptStale.value = true
  ptUsers.value = []
  void loadPointUsers()
})

function pointUserToRecipient(user: PointUserItem): PointBatchRecipient | null {
  const info = user.info
  if (!info) return null
  const authId = info.id > 0 ? info.id : null
  const uId = info.userId > 0 ? info.userId : null
  const oId = normalizeOpenId(info.openId)
  const aliases = collectIdentityAliases({ authId, uId, oId })
  if (!aliases.length) return null
  return {
    key: aliases[0],
    aliases,
    authId,
    uId,
    oId,
    name: info.name || (uId ? `UID ${uId}` : '未知观众'),
    currentPoint: user.point,
    guardLevel: user.guardLevel,
    isActiveGuard: user.isActiveGuard,
    sourceLabel: '积分用户',
  }
}

function isPointUserChecked(user: PointUserItem): boolean {
  const stableKey = getPointUserStableKey(user)
  if (!stableKey) return false
  if (filterAllMode.value) {
    return !excludedFilterKeys.value.includes(stableKey)
  }
  const rec = pointUserToRecipient(user)
  return rec ? findMatchingRecipientKey(recipientsMap.value, rec.aliases) !== null : false
}

function togglePointUser(user: PointUserItem, checked: boolean) {
  const stableKey = getPointUserStableKey(user)
  if (!stableKey) return
  if (filterAllMode.value) {
    if (checked) {
      excludedFilterKeys.value = excludedFilterKeys.value.filter((k) => k !== stableKey)
    } else if (!excludedFilterKeys.value.includes(stableKey)) {
      excludedFilterKeys.value = [...excludedFilterKeys.value, stableKey]
    }
    return
  }
  const rec = pointUserToRecipient(user)
  if (!rec) return
  toggleRecipient(rec, checked)
}

function selectAllPointPage() {
  if (ptLoading.value || ptStale.value || ptUsers.value.length === 0) return
  if (filterAllMode.value) {
    const pageKeys = new Set(
      ptUsers.value.map((u) => getPointUserStableKey(u)).filter((k): k is string => k !== null),
    )
    excludedFilterKeys.value = excludedFilterKeys.value.filter((k) => !pageKeys.has(k))
    return
  }
  let next = recipientsMap.value
  for (const u of ptUsers.value) {
    const rec = pointUserToRecipient(u)
    if (rec) next = upsertRecipient(next, rec)
  }
  recipientsMap.value = next
}

function enableFilterAllMode() {
  if (ptLoading.value || ptStale.value || ptTotal.value === 0) return
  recipientsMap.value = {}
  excludedFilterKeys.value = []
  filterAllMode.value = true
}

function exitFilterAllMode() {
  filterAllMode.value = false
  excludedFilterKeys.value = []
  filterPreviewState.invalidate()
}

// ==================== Tab 2: 在舰成员 ====================
const guards = ref<ActiveGuardMemberItem[]>([])
const guardsLoaded = ref(false)
const guardsLoading = ref(false)
const guardSearch = ref('')
const guardLevelFilter = ref<'all' | '总督' | '提督' | '舰长'>('all')

async function loadGuards() {
  guardsLoading.value = true
  try {
    guards.value = await fetchActiveGuardMembers(true)
    guardsLoaded.value = true
  } catch (err) {
    guards.value = []
    toast.error(getUserErrorMessage(err, '加载在舰成员失败'))
  } finally {
    guardsLoading.value = false
  }
}

const filteredGuards = computed(() => {
  const kw = guardSearch.value.trim().toLowerCase()
  return guards.value.filter((g) => {
    if (guardLevelFilter.value !== 'all' && g.guardLevel !== guardLevelFilter.value) return false
    if (!kw) return true
    return g.username.toLowerCase().includes(kw) || g.guardOUId.toLowerCase().includes(kw)
  })
})

function guardToRecipient(g: ActiveGuardMemberItem): PointBatchRecipient | null {
  const oId = normalizeOpenId(g.guardOUId)
  const aliases = collectIdentityAliases({ oId })
  if (!aliases.length) return null
  const levelNum = g.guardLevel === '总督' ? 1 : g.guardLevel === '提督' ? 2 : g.guardLevel === '舰长' ? 3 : 0
  return {
    key: aliases[0],
    aliases,
    oId,
    name: g.username || '在舰观众',
    guardLevel: levelNum,
    isActiveGuard: g.isActive,
    sourceLabel: '在舰成员',
  }
}

function isGuardChecked(g: ActiveGuardMemberItem): boolean {
  if (filterAllMode.value) return false
  const rec = guardToRecipient(g)
  return rec ? findMatchingRecipientKey(recipientsMap.value, rec.aliases) !== null : false
}

function selectAllFilteredGuards() {
  if (guardsLoading.value || filteredGuards.value.length === 0) return
  exitFilterAllMode()
  let next = recipientsMap.value
  for (const g of filteredGuards.value) {
    const rec = guardToRecipient(g)
    if (rec) next = upsertRecipient(next, rec)
  }
  recipientsMap.value = next
}

// ==================== Tab 3: 粉丝档案 ====================
const fanKeyword = ref('')
const fanViewFilter = ref<string>('all')
const fanStageFilter = ref<string>('__all__')
const fanTagFilter = ref<string>('__all__')
const fanPage = ref(1)
const fanPageSize = 50
const fanTotal = ref(0)
const fanItems = ref<FanListItem[]>([])
const fanLoading = ref(false)
const fanLoaded = ref(false)
const fanStale = ref(false)

const fanTotalPages = computed(() => Math.max(1, Math.ceil(fanTotal.value / fanPageSize)))

let fanSeq = 0
async function loadFans() {
  const seq = ++fanSeq
  fanLoading.value = true
  try {
    const res = await getFanList({
      keyword: fanKeyword.value.trim() || undefined,
      filter: fanViewFilter.value,
      stage: fanStageFilter.value !== '__all__' ? fanStageFilter.value : undefined,
      tag: fanTagFilter.value !== '__all__' ? fanTagFilter.value : undefined,
      page: fanPage.value,
      pageSize: fanPageSize,
    })
    if (seq !== fanSeq) return
    if (res.code === 200 && res.data) {
      fanItems.value = res.data.items
      fanTotal.value = res.data.total
      fanStale.value = false
      if (res.data.allTags.length > 0) {
        internalFanTags.value = res.data.allTags
      }
      fanLoaded.value = true
    } else {
      fanItems.value = []
      fanTotal.value = 0
      fanStale.value = true
      toast.error(getUserErrorMessage(res.message, '加载粉丝档案失败'))
    }
  } catch (err) {
    if (seq === fanSeq) {
      fanItems.value = []
      fanTotal.value = 0
      fanStale.value = true
      toast.error(getUserErrorMessage(err, '加载粉丝档案失败'))
    }
  } finally {
    if (seq === fanSeq) fanLoading.value = false
  }
}

const debouncedLoadFans = useDebounceFn(() => {
  if (fanPage.value !== 1) {
    fanPage.value = 1
  } else {
    void loadFans()
  }
}, 260)

watch([fanKeyword, fanViewFilter, fanStageFilter, fanTagFilter], () => {
  if (open.value && activeTab.value === 'fans') {
    fanSeq += 1
    fanStale.value = true
    fanItems.value = []
    fanTotal.value = 0
    debouncedLoadFans()
  }
})

watch(fanPage, () => {
  if (open.value && activeTab.value === 'fans') {
    fanSeq += 1
    fanStale.value = true
    fanItems.value = []
    void loadFans()
  }
})

function fanToRecipient(fan: FanListItem): PointBatchRecipient | null {
  const uId = fan.uId && fan.uId > 0 ? fan.uId : null
  const oId = normalizeOpenId(fan.canonicalOUId)
  const aliases = collectIdentityAliases({ uId, oId })
  if (!aliases.length) return null
  return {
    key: aliases[0],
    aliases,
    uId,
    oId,
    name: fan.nickname || fan.latestKnownName || (uId ? `UID ${uId}` : '粉丝'),
    guardLevel: fan.guardLevel,
    isActiveGuard: fan.isActiveGuard,
    sourceLabel: '粉丝档案',
  }
}

function isFanChecked(fan: FanListItem): boolean {
  if (filterAllMode.value) return false
  const rec = fanToRecipient(fan)
  return rec ? findMatchingRecipientKey(recipientsMap.value, rec.aliases) !== null : false
}

function selectAllFansPage() {
  if (fanLoading.value || fanStale.value || fanItems.value.length === 0) return
  exitFilterAllMode()
  let next = recipientsMap.value
  for (const fan of fanItems.value) {
    const rec = fanToRecipient(fan)
    if (rec) next = upsertRecipient(next, rec)
  }
  recipientsMap.value = next
}

// ==================== Tab 4: 直播场次观众 ====================
const lives = ref<ResponseLiveInfoModel[]>([])
const livesLoaded = ref(false)
const livesLoading = ref(false)
const selectedLiveId = ref<string>('')
const loadedLiveQueryKey = ref<string>('')
const liveAudience = ref<LiveAudienceItem[]>([])
const liveAudienceLoading = ref(false)
const liveStale = ref(false)
const liveKeyword = ref('')
const liveGuardFilter = ref<GuardFilterValue>('all')
const liveEventTypes = ref<number[]>([
  EventDataTypes.Message,
  EventDataTypes.Gift,
  EventDataTypes.Guard,
  EventDataTypes.SC,
])

const LIVE_EVENT_TYPE_OPTIONS = [
  { type: EventDataTypes.Message, label: '弹幕' },
  { type: EventDataTypes.Gift, label: '礼物' },
  { type: EventDataTypes.Guard, label: '上舰' },
  { type: EventDataTypes.SC, label: 'SC' },
] as const

const currentLiveQueryKey = computed(
  () => `${selectedLiveId.value}|${liveGuardFilter.value}|${liveKeyword.value.trim()}|${liveEventTypes.value.join(',')}`,
)

async function loadLives() {
  livesLoading.value = true
  try {
    const res = await getApiLiveGetAll()
    if (res.code === 200 && res.data) {
      lives.value = res.data.slice(0, 60)
      livesLoaded.value = true
      if (!selectedLiveId.value && lives.value.length > 0) {
        selectedLiveId.value = lives.value[0].liveId
      }
    } else {
      toast.error(getUserErrorMessage(res.message, '获取直播场次失败'))
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '获取直播场次失败'))
  } finally {
    livesLoading.value = false
  }
}

let liveSeq = 0
async function loadLiveAudience() {
  if (!selectedLiveId.value) {
    liveAudience.value = []
    liveStale.value = false
    loadedLiveQueryKey.value = ''
    return
  }
  const seq = ++liveSeq
  const qKey = currentLiveQueryKey.value
  liveAudienceLoading.value = true
  try {
    const res = await fetchLiveAudience({
      liveId: selectedLiveId.value,
      types: liveEventTypes.value.length > 0 ? liveEventTypes.value : undefined,
      keyword: liveKeyword.value.trim() || undefined,
      guardFilter: liveGuardFilter.value,
    })
    if (seq === liveSeq) {
      liveAudience.value = res.items
      liveStale.value = false
      loadedLiveQueryKey.value = qKey
    }
  } catch (err) {
    if (seq === liveSeq) {
      liveAudience.value = []
      liveStale.value = true
      toast.error(getUserErrorMessage(err, '获取场次互动观众失败'))
    }
  } finally {
    if (seq === liveSeq) liveAudienceLoading.value = false
  }
}

const debouncedLoadLiveAudience = useDebounceFn(() => {
  void loadLiveAudience()
}, 260)

watch([selectedLiveId, liveGuardFilter], () => {
  liveSeq += 1
  liveStale.value = true
  liveAudience.value = []
  if (open.value && activeTab.value === 'live' && selectedLiveId.value) {
    void loadLiveAudience()
  }
})

watch(liveKeyword, () => {
  liveSeq += 1
  liveStale.value = true
  liveAudience.value = []
  if (open.value && activeTab.value === 'live' && selectedLiveId.value) {
    debouncedLoadLiveAudience()
  }
})

function toggleLiveEventType(type: number, checked: boolean) {
  if (checked) {
    if (!liveEventTypes.value.includes(type)) {
      liveEventTypes.value = [...liveEventTypes.value, type]
    }
  } else {
    liveEventTypes.value = liveEventTypes.value.filter((t) => t !== type)
  }
  liveSeq += 1
  liveStale.value = true
  liveAudience.value = []
  if (selectedLiveId.value) void loadLiveAudience()
}

function liveAudienceToRecipient(item: LiveAudienceItem): PointBatchRecipient | null {
  const authId = item.authId && item.authId > 0 ? item.authId : null
  const uId = item.uId && item.uId > 0 ? item.uId : null
  const oId = normalizeOpenId(item.ouId)
  const aliases = collectIdentityAliases({ authId, uId, oId })
  if (!aliases.length) return null
  return {
    key: aliases[0],
    aliases,
    authId,
    uId,
    oId,
    name: item.name || (uId ? `UID ${uId}` : '直播观众'),
    currentPoint: item.currentPoint,
    guardLevel: item.guardLevel,
    isActiveGuard: item.isActiveGuard,
    sourceLabel: '直播场次',
  }
}

function isLiveAudienceChecked(item: LiveAudienceItem): boolean {
  if (filterAllMode.value) return false
  const rec = liveAudienceToRecipient(item)
  return rec ? findMatchingRecipientKey(recipientsMap.value, rec.aliases) !== null : false
}

function selectAllLiveAudience() {
  if (liveAudienceLoading.value || liveStale.value || liveAudience.value.length === 0) return
  exitFilterAllMode()
  let next = recipientsMap.value
  for (const item of liveAudience.value) {
    const rec = liveAudienceToRecipient(item)
    if (rec) next = upsertRecipient(next, rec)
  }
  recipientsMap.value = next
}

// ==================== 公共选人操作与统计 ====================
function toggleRecipient(rec: PointBatchRecipient, checked: boolean) {
  exitFilterAllMode()
  recipientsMap.value = checked
    ? upsertRecipient(recipientsMap.value, rec)
    : removeRecipientByAliases(recipientsMap.value, rec.aliases)
}

function removeRecipient(key: string) {
  const next = { ...recipientsMap.value }
  delete next[key]
  recipientsMap.value = next
}

function clearAllRecipients() {
  recipientsMap.value = {}
  exitFilterAllMode()
}

const effectiveTargetCount = computed(() => {
  if (filterAllMode.value) {
    if (filterPreviewState.preview.value) return filterPreviewState.preview.value.matchedCount
    return Math.max(0, ptTotal.value - excludedFilterKeys.value.length)
  }
  return recipientList.value.length
})

const estimatedInsufficientCount = computed(() => {
  if (delta.value >= 0) return 0
  if (filterAllMode.value) {
    return filterPreviewState.preview.value?.insufficientCount ?? 0
  }
  return recipientList.value.filter(
    (r) => typeof r.currentPoint === 'number' && r.currentPoint + delta.value < 0,
  ).length
})

const effectiveEligibleCount = computed(() => {
  if (filterAllMode.value) {
    return filterPreviewState.preview.value?.eligibleCount ?? 0
  }
  return Math.max(0, effectiveTargetCount.value - estimatedInsufficientCount.value)
})

const totalDeltaPreview = computed(() => {
  if (!delta.value || delta.value === 0) return 0
  if (filterAllMode.value) {
    return filterPreviewState.preview.value?.totalDelta ?? 0
  }
  return Number((effectiveEligibleCount.value * delta.value).toFixed(2))
})

const exceedsManualLimit = computed(() => !filterAllMode.value && recipientList.value.length > MAX_MANUAL_BATCH_ADJUST)
const exceedsFilterLimit = computed(() => filterAllMode.value && effectiveTargetCount.value > MAX_FILTER_BATCH_ADJUST)

const canSubmit = computed(() => {
  if (submitting.value) return false
  if (!delta.value || delta.value === 0) return false
  if (effectiveTargetCount.value <= 0) return false
  if (exceedsManualLimit.value || exceedsFilterLimit.value) return false
  if (filterAllMode.value) {
    return filterPreviewState.ready.value && effectiveEligibleCount.value > 0
  }
  return effectiveEligibleCount.value > 0
})

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    submitResult.value = null
    void loadPointUsers()
    if (!availableFanTags.value.length && !fanLoaded.value) {
      void getFanList({ page: 1, pageSize: 1 }).then((res) => {
        if (res.code === 200 && res.data?.allTags) {
          internalFanTags.value = res.data.allTags
        }
      })
    }
  },
  { immediate: true },
)

watch(activeTab, (tab) => {
  if (!open.value) return
  if (tab === 'guards' && !guardsLoaded.value) {
    void loadGuards()
  } else if (tab === 'fans' && !fanLoaded.value) {
    void loadFans()
  } else if (tab === 'live') {
    if (!livesLoaded.value) {
      void loadLives()
    } else if (selectedLiveId.value && loadedLiveQueryKey.value !== currentLiveQueryKey.value) {
      void loadLiveAudience()
    }
  }
})

async function handleSubmit() {
  if (!canSubmit.value) return

  submitting.value = true
  submitResult.value = null
  try {
    if (filterAllMode.value) {
      const res = await batchAdjustPointsByFilter({
        filter: ptFilters.criteria.value,
        delta: delta.value,
        reason: reason.value.trim() || null,
        excludeKeys: excludedFilterKeys.value.length > 0 ? excludedFilterKeys.value : null,
        dryRun: false,
      })
      submitResult.value = {
        succeededCount: res.succeededCount,
        failedCount: res.failedCount,
        errors: res.errors ?? [],
      }
      if (res.succeededCount > 0) {
        clearAllRecipients()
      }
      if (res.failedCount === 0) {
        toast.success(`已为 ${res.succeededCount} 位用户${delta.value > 0 ? '发放' : '扣除'}积分`)
        reason.value = ''
        open.value = false
      } else {
        toast.warning(`批量调整完成：成功 ${res.succeededCount} 人，失败 ${res.failedCount} 人；已清空选择以防重复提交`)
      }
      emit('adjusted')
      return
    }

    const items: RequestBatchAdjustItem[] = recipientList.value.map((r) => ({
      authId: r.authId ?? null,
      uId: !r.authId ? (r.uId ?? null) : null,
      oId: !r.authId && !r.uId ? (r.oId ?? null) : null,
      name: r.name || null,
      delta: delta.value,
      reason: reason.value.trim() || null,
    }))
    const res = await postApiPointBatchAdjustPoints({
      items,
      defaultReason: reason.value.trim() || (delta.value > 0 ? '批量发放积分' : '批量扣除积分'),
    })
    if (res.code === 200 && res.data) {
      const { succeededCount, failedCount, errors } = res.data
      submitResult.value = { succeededCount, failedCount, errors: errors ?? [] }
      if (succeededCount > 0) {
        clearAllRecipients()
      }
      if (failedCount === 0) {
        toast.success(`已为 ${succeededCount} 位用户${delta.value > 0 ? '发放' : '扣除'}积分`)
        reason.value = ''
        open.value = false
      } else {
        toast.warning(`批量调整完成：成功 ${succeededCount} 人，失败 ${failedCount} 人；已清空选择以防重复提交`)
      }
      emit('adjusted')
    } else {
      toast.error(getUserErrorMessage(res.message, '批量调整积分失败'))
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '批量调整积分失败'))
  } finally {
    submitting.value = false
  }
}

function formatLiveOption(live: ResponseLiveInfoModel): string {
  const date = live.startAt > 0 ? format(live.startAt, 'MM-dd HH:mm') : ''
  const status = live.isFinish ? '' : '[直播中] '
  return `${status}${date} · ${live.title || '无标题'} (${live.interactionCount} 互动)`
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-3xl max-h-[90vh] flex flex-col">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-sm font-semibold">
          <Coins class="size-4 text-primary" />
          批量发放 / 调整积分
        </DialogTitle>
        <DialogDescription class="text-xs text-muted-foreground">
          支持从积分用户、在舰成员、粉丝档案或指定直播场次筛选并多选观众，统一增减积分。
        </DialogDescription>
      </DialogHeader>

      <div class="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto scrollbar-thin pr-1">
        <!-- 来源切换 -->
        <Tabs
          v-model="activeTab"
          class="w-full"
        >
          <TabsList class="w-full grid grid-cols-4">
            <TabsTrigger value="points" class="gap-1.5">
              <Users class="size-3.5" />
              <span>积分用户</span>
            </TabsTrigger>
            <TabsTrigger value="guards" class="gap-1.5">
              <Crown class="size-3.5" />
              <span>在舰成员</span>
            </TabsTrigger>
            <TabsTrigger value="fans" class="gap-1.5">
              <UserCheck class="size-3.5" />
              <span>粉丝档案</span>
            </TabsTrigger>
            <TabsTrigger value="live" class="gap-1.5">
              <Radio class="size-3.5" />
              <span>直播场次</span>
            </TabsTrigger>
          </TabsList>

          <!-- Tab 1: 积分用户 -->
          <TabsContent value="points" class="pt-2.5 space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative flex-1 min-w-44">
                <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  v-model="ptFilters.keyword.value"
                  placeholder="搜索昵称 / UID / 标签"
                  class="pl-8"
                />
              </div>
              <div class="w-28">
                <Select v-model="ptFilters.authFilter.value">
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部认证</SelectItem>
                    <SelectItem value="authed">已认证</SelectItem>
                    <SelectItem value="unauthed">未认证</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div class="w-36">
                <Select v-model="ptFilters.guardFilter.value">
                  <SelectTrigger class="w-full">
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
              </div>
              <Button
                variant="outline"
                class="gap-1"
                @click="ptFilters.showAdvanced.value = !ptFilters.showAdvanced.value"
              >
                <Filter class="size-3.5" />
                <span>更多筛选</span>
                <Badge
                  v-if="ptFilters.advancedCount.value > 0"
                  variant="secondary"
                  size="xs"
                  class="font-mono"
                >
                  {{ ptFilters.advancedCount.value }}
                </Badge>
                <ChevronUp v-if="ptFilters.showAdvanced.value" class="size-3.5" />
                <ChevronDown v-else class="size-3.5" />
              </Button>
            </div>

            <!-- 展开高级筛选 -->
            <div
              v-if="ptFilters.showAdvanced.value"
              class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-lg border border-border/80 bg-muted/20"
            >
              <FormField label="最低积分">
                <NumberField
                  :model-value="ptFilters.minPoint.value"
                  :show-buttons="false"
                  placeholder="不限"
                  @update:model-value="ptFilters.minPoint.value = $event === undefined || Number.isNaN($event) ? undefined : $event"
                />
              </FormField>
              <FormField label="最高积分">
                <NumberField
                  :model-value="ptFilters.maxPoint.value"
                  :show-buttons="false"
                  placeholder="不限"
                  @update:model-value="ptFilters.maxPoint.value = $event === undefined || Number.isNaN($event) ? undefined : $event"
                />
              </FormField>
              <FormField label="最近活跃">
                <Select v-model="ptFilters.activeWithinDays.value">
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
                <Select v-model="ptFilters.checkInWithinDays.value">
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
                <Select v-model="ptFilters.orderFilter.value">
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
              <FormField label="关系阶段">
                <Select v-model="ptFilters.fanStage.value">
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
                <Select v-model="ptFilters.fanTag.value">
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">全部标签</SelectItem>
                    <SelectItem
                      v-for="t in availableFanTags"
                      :key="t.tag"
                      :value="t.tag"
                    >
                      {{ t.tag }} ({{ t.count }})
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <div class="flex items-end justify-between gap-2 pb-1">
                <label class="flex items-center gap-1.5 text-xs cursor-pointer select-none">
                  <Checkbox
                    :checked="ptFilters.onlyStarred.value"
                    @update:checked="ptFilters.onlyStarred.value = Boolean($event)"
                  />
                  <span>仅重点关注</span>
                </label>
                <Button variant="ghost" size="xs" @click="ptFilters.reset()">重置</Button>
              </div>
            </div>

            <!-- 积分用户操作栏 -->
            <div class="flex-between flex-wrap gap-2 text-xs">
              <span class="text-muted-foreground tabular-nums">
                匹配 {{ formatNumber(ptTotal) }} 位用户，第 {{ ptPage }}/{{ ptTotalPages }} 页
              </span>
              <div class="flex items-center gap-1.5 flex-wrap">
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="ptLoading || ptStale || ptUsers.length === 0"
                  @click="selectAllPointPage"
                >
                  全选本页 ({{ ptUsers.length }})
                </Button>
                <Button
                  v-if="!filterAllMode && ptTotal > 0"
                  variant="secondary"
                  size="xs"
                  :disabled="ptLoading || ptStale"
                  @click="enableFilterAllMode"
                >
                  选中全部匹配 ({{ formatNumber(ptTotal) }})
                </Button>
                <Button
                  v-else-if="filterAllMode"
                  variant="ghost"
                  size="xs"
                  @click="exitFilterAllMode"
                >
                  取消全选匹配
                </Button>
                <Button variant="outline" size="xs" :disabled="ptLoading || ptPage <= 1" @click="ptPage--">
                  上一页
                </Button>
                <Button variant="outline" size="xs" :disabled="ptLoading || ptPage >= ptTotalPages" @click="ptPage++">
                  下一页
                </Button>
              </div>
            </div>

            <!-- 积分用户列表 -->
            <div class="rounded-lg border border-border/80 bg-muted/15">
              <Spin :show="ptLoading">
                <ScrollArea class="h-52">
                  <div v-if="ptUsers.length === 0" class="py-10">
                    <Empty description="暂无匹配的积分用户" />
                  </div>
                  <div v-else class="divide-y divide-border/50">
                    <label
                      v-for="(u, idx) in ptUsers"
                      :key="getPointUserKey(u, idx)"
                      class="flex-between gap-2 px-3 py-2 text-xs transition-colors"
                      :class="getPointUserStableKey(u) ? 'cursor-pointer hover:bg-accent/30' : 'opacity-60'"
                    >
                      <div class="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          :disabled="!getPointUserStableKey(u)"
                          :checked="isPointUserChecked(u)"
                          @update:checked="(v) => togglePointUser(u, Boolean(v))"
                        />
                        <Star
                          v-if="u.isStarred"
                          class="size-3.5 text-amber-500 fill-amber-500 shrink-0"
                        />
                        <span class="font-medium text-foreground truncate">{{ u.info?.name || '未知观众' }}</span>
                        <Badge
                          v-if="u.isActiveGuard && getGuardLevelLabel(u.guardLevel)"
                          variant="warning"
                          size="xs"
                        >
                          {{ getGuardLevelLabel(u.guardLevel) }}
                        </Badge>
                        <Badge
                          v-if="u.relationStage && getRelationStageLabel(u.relationStage)"
                          variant="outline"
                          size="xs"
                        >
                          {{ getRelationStageLabel(u.relationStage) }}
                        </Badge>
                        <Badge
                          v-for="tag in (u.fanTags ?? []).slice(0, 2)"
                          :key="tag"
                          variant="secondary"
                          size="xs"
                        >
                          {{ tag }}
                        </Badge>
                      </div>
                      <div class="flex items-center gap-2.5 shrink-0 tabular-nums">
                        <span class="text-[11px] text-muted-foreground font-mono">
                          {{ (u.info?.userId ?? 0) > 0 ? `UID ${u.info!.userId}` : u.isAuthed ? '已认证' : '未认证' }}
                        </span>
                        <span class="font-mono font-semibold text-foreground min-w-14 text-right">
                          {{ formatNumber(Number(u.point.toFixed(1))) }} 分
                        </span>
                      </div>
                    </label>
                  </div>
                </ScrollArea>
              </Spin>
            </div>
          </TabsContent>

          <!-- Tab 2: 在舰成员 -->
          <TabsContent value="guards" class="pt-2.5 space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative flex-1 min-w-44">
                <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  v-model="guardSearch"
                  placeholder="搜索在舰昵称"
                  class="pl-8"
                />
              </div>
              <div class="w-28">
                <Select v-model="guardLevelFilter">
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部等级</SelectItem>
                    <SelectItem value="总督">总督</SelectItem>
                    <SelectItem value="提督">提督</SelectItem>
                    <SelectItem value="舰长">舰长</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                variant="outline"
                size="xs"
                :disabled="guardsLoading || filteredGuards.length === 0"
                @click="selectAllFilteredGuards"
              >
                全选当前 ({{ filteredGuards.length }})
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                :disabled="guardsLoading"
                aria-label="刷新在舰成员"
                @click="loadGuards"
              >
                <RefreshCw class="size-3.5" :class="{ 'animate-spin': guardsLoading }" />
              </Button>
            </div>

            <div class="rounded-lg border border-border/80 bg-muted/15">
              <Spin :show="guardsLoading">
                <ScrollArea class="h-52">
                  <div v-if="filteredGuards.length === 0" class="py-10">
                    <Empty description="暂无匹配的在舰成员" />
                  </div>
                  <div v-else class="divide-y divide-border/50">
                    <label
                      v-for="g in filteredGuards"
                      :key="g.guardOUId"
                      class="flex-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-accent/30 transition-colors"
                    >
                      <div class="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          :checked="isGuardChecked(g)"
                          @update:checked="(v) => {
                            const rec = guardToRecipient(g)
                            if (rec) toggleRecipient(rec, Boolean(v))
                          }"
                        />
                        <span class="font-medium text-foreground truncate">{{ g.username }}</span>
                      </div>
                      <div class="flex items-center gap-2 shrink-0 tabular-nums">
                        <Badge variant="warning" size="xs">{{ g.guardLevel }}</Badge>
                        <span v-if="g.accompanyDays > 0" class="text-[11px] text-muted-foreground">
                          陪伴 {{ g.accompanyDays }} 天
                        </span>
                      </div>
                    </label>
                  </div>
                </ScrollArea>
              </Spin>
            </div>
          </TabsContent>

          <!-- Tab 3: 粉丝档案 -->
          <TabsContent value="fans" class="pt-2.5 space-y-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative flex-1 min-w-40">
                <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  v-model="fanKeyword"
                  placeholder="搜索昵称 / 备注 / UID"
                  class="pl-8"
                />
              </div>
              <div class="w-28">
                <Select v-model="fanViewFilter">
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部粉丝</SelectItem>
                    <SelectItem value="starred">重点关注</SelectItem>
                    <SelectItem value="guard">当前在舰</SelectItem>
                    <SelectItem value="profiled">已建档案</SelectItem>
                    <SelectItem value="self">已填名片</SelectItem>
                    <SelectItem value="dormant">沉睡老粉</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div class="w-28">
                <Select v-model="fanStageFilter">
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">全部阶段</SelectItem>
                    <SelectItem
                      v-for="s in FAN_RELATION_STAGES.filter((x) => x.value)"
                      :key="s.value"
                      :value="s.value"
                    >
                      {{ s.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div class="w-32">
                <Select v-model="fanTagFilter">
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">全部标签</SelectItem>
                    <SelectItem
                      v-for="t in availableFanTags"
                      :key="t.tag"
                      :value="t.tag"
                    >
                      {{ t.tag }} ({{ t.count }})
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div class="flex-between flex-wrap gap-2 text-xs">
              <span class="text-muted-foreground tabular-nums">
                匹配 {{ formatNumber(fanTotal) }} 位粉丝，第 {{ fanPage }}/{{ fanTotalPages }} 页
              </span>
              <div class="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="fanLoading || fanStale || fanItems.length === 0"
                  @click="selectAllFansPage"
                >
                  全选本页 ({{ fanItems.length }})
                </Button>
                <Button variant="outline" size="xs" :disabled="fanLoading || fanPage <= 1" @click="fanPage--">
                  上一页
                </Button>
                <Button variant="outline" size="xs" :disabled="fanLoading || fanPage >= fanTotalPages" @click="fanPage++">
                  下一页
                </Button>
              </div>
            </div>

            <div class="rounded-lg border border-border/80 bg-muted/15">
              <Spin :show="fanLoading">
                <ScrollArea class="h-52">
                  <div v-if="fanItems.length === 0" class="py-10">
                    <Empty description="暂无匹配的粉丝档案" />
                  </div>
                  <div v-else class="divide-y divide-border/50">
                    <label
                      v-for="fan in fanItems"
                      :key="fan.canonicalOUId"
                      class="flex-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-accent/30 transition-colors"
                    >
                      <div class="flex items-center gap-2 min-w-0">
                        <Checkbox
                          :checked="isFanChecked(fan)"
                          @update:checked="(v) => {
                            const rec = fanToRecipient(fan)
                            if (rec) toggleRecipient(rec, Boolean(v))
                          }"
                        />
                        <Star
                          v-if="fan.isStarred"
                          class="size-3.5 text-amber-500 fill-amber-500 shrink-0"
                        />
                        <span class="font-medium text-foreground truncate">
                          {{ fan.nickname || fan.latestKnownName || '未知粉丝' }}
                        </span>
                        <Badge
                          v-if="fan.isActiveGuard && getGuardLevelLabel(fan.guardLevel)"
                          variant="warning"
                          size="xs"
                        >
                          {{ getGuardLevelLabel(fan.guardLevel) }}
                        </Badge>
                        <Badge
                          v-if="fan.relationStage && getRelationStageLabel(fan.relationStage)"
                          variant="outline"
                          size="xs"
                        >
                          {{ getRelationStageLabel(fan.relationStage) }}
                        </Badge>
                        <Badge
                          v-for="tag in fan.tags.slice(0, 2)"
                          :key="tag"
                          variant="secondary"
                          size="xs"
                        >
                          {{ tag }}
                        </Badge>
                      </div>
                      <span class="text-[11px] text-muted-foreground font-mono shrink-0">
                        {{ fan.uId ? `UID ${fan.uId}` : `OID ${fan.canonicalOUId.slice(0, 8)}...` }}
                      </span>
                    </label>
                  </div>
                </ScrollArea>
              </Spin>
            </div>
          </TabsContent>

          <!-- Tab 4: 直播场次 -->
          <TabsContent value="live" class="pt-2.5 space-y-2.5">
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div class="sm:col-span-7">
                <Select v-model="selectedLiveId" :disabled="livesLoading">
                  <SelectTrigger class="w-full">
                    <SelectValue placeholder="选择直播场次" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      v-for="live in lives"
                      :key="live.liveId"
                      :value="live.liveId"
                    >
                      {{ formatLiveOption(live) }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div class="sm:col-span-5 flex items-center gap-2">
                <div class="relative flex-1 min-w-0">
                  <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    v-model="liveKeyword"
                    placeholder="搜索场次观众"
                    class="pl-8"
                  />
                </div>
                <div class="w-32 shrink-0">
                  <Select v-model="liveGuardFilter">
                    <SelectTrigger class="w-full">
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
                </div>
              </div>
            </div>

            <div class="flex-between flex-wrap gap-2 text-xs">
              <div class="flex items-center gap-3 flex-wrap">
                <span class="text-muted-foreground">互动类型：</span>
                <label
                  v-for="opt in LIVE_EVENT_TYPE_OPTIONS"
                  :key="opt.type"
                  class="flex items-center gap-1.5 cursor-pointer select-none"
                >
                  <Checkbox
                    :checked="liveEventTypes.includes(opt.type)"
                    @update:checked="(v) => toggleLiveEventType(opt.type, Boolean(v))"
                  />
                  <span>{{ opt.label }}</span>
                </label>
              </div>
              <div class="flex items-center gap-1.5">
                <span class="text-muted-foreground tabular-nums">共 {{ liveAudience.length }} 人</span>
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="liveAudienceLoading || liveStale || liveAudience.length === 0"
                  @click="selectAllLiveAudience"
                >
                  全选当前 ({{ liveAudience.length }})
                </Button>
              </div>
            </div>

            <div class="rounded-lg border border-border/80 bg-muted/15">
              <Spin :show="livesLoading || liveAudienceLoading">
                <ScrollArea class="h-52">
                  <div v-if="!selectedLiveId" class="py-10">
                    <Empty description="请先选择一场直播" />
                  </div>
                  <div v-else-if="liveAudience.length === 0" class="py-10">
                    <Empty description="该场次下暂无匹配的互动观众" />
                  </div>
                  <div v-else class="divide-y divide-border/50">
                    <label
                      v-for="item in liveAudience"
                      :key="item.ouId"
                      class="flex-between gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-accent/30 transition-colors"
                    >
                      <div class="flex items-center gap-2 min-w-0">
                        <Checkbox
                          :checked="isLiveAudienceChecked(item)"
                          @update:checked="(v) => {
                            const rec = liveAudienceToRecipient(item)
                            if (rec) toggleRecipient(rec, Boolean(v))
                          }"
                        />
                        <span class="font-medium text-foreground truncate">{{ item.name }}</span>
                        <Badge
                          v-if="item.isActiveGuard && getGuardLevelLabel(item.guardLevel)"
                          variant="warning"
                          size="xs"
                        >
                          {{ getGuardLevelLabel(item.guardLevel) }}
                        </Badge>
                      </div>
                      <div class="flex items-center gap-2 shrink-0 text-[11px] text-muted-foreground tabular-nums">
                        <span v-if="item.danmakuCount > 0">弹幕 {{ item.danmakuCount }}</span>
                        <span v-if="item.giftCount > 0">礼物 {{ item.giftCount }}</span>
                        <span v-if="item.guardCount > 0">上舰 {{ item.guardCount }}</span>
                        <span v-if="item.scCount > 0">SC {{ item.scCount }}</span>
                        <span v-if="item.totalPrice > 0" class="font-mono text-amber-600 dark:text-amber-400">
                          ¥{{ Number(item.totalPrice.toFixed(1)) }}
                        </span>
                        <span class="font-mono text-foreground font-medium">
                          {{ formatNumber(Number(item.currentPoint.toFixed(1))) }} 分
                        </span>
                      </div>
                    </label>
                  </div>
                </ScrollArea>
              </Spin>
            </div>
          </TabsContent>
        </Tabs>

        <!-- 已选摘要条 -->
        <div class="rounded-lg border border-border/80 bg-muted/25 px-3 py-2 space-y-2">
          <div class="flex-between flex-wrap gap-2 text-xs">
            <div class="flex items-center gap-2 flex-wrap">
              <Badge v-if="filterAllMode" variant="default" size="xs">
                按当前积分筛选全选 · {{ formatNumber(effectiveTargetCount) }} 人
              </Badge>
              <Badge v-else variant="secondary" size="xs" class="tabular-nums">
                已选 {{ formatNumber(recipientList.length) }} 人
              </Badge>
              <span
                v-if="filterAllMode && excludedFilterKeys.length > 0"
                class="text-[11px] text-muted-foreground"
              >
                （已手动排除 {{ excludedFilterKeys.length }} 人）
              </span>
              <span
                v-if="exceedsManualLimit"
                class="text-[11px] text-destructive font-medium"
              >
                手动名单单次最多 {{ MAX_MANUAL_BATCH_ADJUST }} 人，请删减或改用「选中全部匹配」
              </span>
              <span
                v-else-if="exceedsFilterLimit"
                class="text-[11px] text-destructive font-medium"
              >
                按筛选批量单次最多 {{ MAX_FILTER_BATCH_ADJUST }} 人，请缩小筛选范围
              </span>
            </div>
            <div class="flex items-center gap-1.5">
              <Button
                v-if="!filterAllMode && recipientList.length > 0"
                variant="ghost"
                size="xs"
                @click="showSelectedPreview = !showSelectedPreview"
              >
                {{ showSelectedPreview ? '收起名单' : '查看已选' }}
              </Button>
              <Button
                v-if="effectiveTargetCount > 0"
                variant="ghost"
                size="xs"
                @click="clearAllRecipients"
              >
                清空已选
              </Button>
            </div>
          </div>

          <div
            v-if="!filterAllMode && showSelectedPreview && recipientList.length > 0"
            class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto scrollbar-thin pt-1 border-t border-border/50"
          >
            <Badge
              v-for="r in recipientList.slice(0, 60)"
              :key="r.key"
              variant="outline"
              size="xs"
              class="gap-1 pr-1"
            >
              <span class="max-w-28 truncate">{{ r.name }}</span>
              <button
                type="button"
                class="text-muted-foreground hover:text-foreground"
                aria-label="移除该用户"
                @click="removeRecipient(r.key)"
              >
                <X class="size-3" />
              </button>
            </Badge>
            <span
              v-if="recipientList.length > 60"
              class="text-[11px] text-muted-foreground self-center"
            >
              其余 {{ recipientList.length - 60 }} 人未展开
            </span>
          </div>
        </div>

        <!-- 发放/扣除积分配置 -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField
            label="每人变动积分"
            hint="正数发放，负数扣除（余额不足自动跳过）"
            required
          >
            <template #extra>
              <div class="ml-auto flex items-center gap-1">
                <Button type="button" variant="outline" size="xs" @click="delta = 10">+10</Button>
                <Button type="button" variant="outline" size="xs" @click="delta = 50">+50</Button>
                <Button type="button" variant="outline" size="xs" @click="delta = 100">+100</Button>
                <Button type="button" variant="outline" size="xs" @click="delta = -10">-10</Button>
              </div>
            </template>
            <NumberField
              :model-value="delta"
              @update:model-value="delta = $event ?? 0"
            />
          </FormField>

          <FormField label="备注说明（选填）">
            <Input
              v-model="reason"
              maxlength="100"
              placeholder="例如：月度舰长回馈 / 直播活动奖励"
            />
          </FormField>
        </div>

        <!-- 发放前总积分汇总确认条 -->
        <Alert
          v-if="effectiveTargetCount > 0 && delta !== 0"
          :variant="filterPreviewState.failed.value || delta < 0 ? 'warning' : 'default'"
          size="sm"
        >
          <AlertDescription class="flex-between flex-wrap gap-2 text-xs tabular-nums">
            <div class="flex items-center gap-3 flex-wrap">
              <span>
                目标人数：<strong class="text-foreground">{{ formatNumber(effectiveTargetCount) }}</strong> 人
              </span>
              <span>
                每人变动：
                <strong :class="delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'">
                  {{ delta > 0 ? '+' : '' }}{{ delta }}
                </strong>
              </span>
              <span v-if="!filterAllMode || filterPreviewState.ready.value">
                预计总变动：
                <strong :class="totalDeltaPreview >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'">
                  {{ totalDeltaPreview > 0 ? '+' : '' }}{{ formatNumber(totalDeltaPreview) }}
                </strong>
                积分
              </span>
            </div>
            <span v-if="filterPreviewState.loading.value" class="text-[11px] text-muted-foreground">
              正在核算人数与总额...
            </span>
            <span v-else-if="filterPreviewState.failed.value" class="text-[11px] text-destructive">
              核算失败，请重试或缩小筛选范围
            </span>
            <span
              v-else-if="estimatedInsufficientCount > 0"
              class="text-[11px] text-amber-600 dark:text-amber-400 font-medium"
            >
              其中 {{ estimatedInsufficientCount }} 人余额不足，扣分时将跳过
            </span>
          </AlertDescription>
        </Alert>

        <!-- 提交结果（存在失败项时展示） -->
        <Alert
          v-if="submitResult && submitResult.failedCount > 0"
          variant="warning"
          size="sm"
        >
          <AlertDescription class="space-y-1 text-xs">
            <div class="font-medium">
              执行完成：成功 {{ submitResult.succeededCount }} 人，失败 {{ submitResult.failedCount }} 人
              <span v-if="submitResult.succeededCount > 0">（已清空当前名单以防重复提交）</span>
            </div>
            <div
              v-if="submitResult.errors.length > 0"
              class="max-h-24 overflow-y-auto space-y-0.5 text-destructive"
            >
              <div v-for="(err, idx) in submitResult.errors.slice(0, 10)" :key="idx">
                {{ err }}
              </div>
            </div>
          </AlertDescription>
        </Alert>
      </div>

      <DialogFooter class="pt-2 border-t border-border/60">
        <Button variant="outline" :disabled="submitting" @click="open = false">
          取消
        </Button>
        <Button :disabled="!canSubmit" :loading="submitting" @click="handleSubmit">
          <Check v-if="submitting" class="size-3.5 mr-1" />
          <Send v-else class="size-3.5 mr-1" />
          {{ delta >= 0 ? '确认批量发放' : '确认批量扣除' }} ({{ formatNumber(effectiveEligibleCount) }} 人)
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
