<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { saveAs } from 'file-saver'
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Gift,
  Minus,
  Play,
  Plus,
  RotateCw,
  Send,
  Trash2,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'
import type { ResponseBasePointGoodsModel } from '@/api/generated/model'
import { getApiPointGetGoods } from '@/api/generated/point/point'
import { manualGrantRewards } from '@/api/point-grants'
import ObsChannelSwitcher from '@/apps/obs-store/components/store/ObsChannelSwitcher.vue'
import {
  createEventDeduper,
  OBS_SYNC_CHANNEL_HINT,
  parseObsSyncChannel,
  useObsBridge,
  useObsChannelParam,
} from '@/apps/obs-store/sync'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import ObsPreviewBackdropControl from '@/shared/obs/ObsPreviewBackdropControl.vue'
import ObsPreviewBackdropLayer from '@/shared/obs/ObsPreviewBackdropLayer.vue'
import ObsQuickPushButton from '@/shared/obs/ObsQuickPushButton.vue'
import { buildObsSourceUrl } from '@/shared/obs/obsUrl'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { formatUserError } from '@/shared/utils'
import { buildCsvContent } from '@/shared/utils/csv'

import { useObsWorkbench } from '../../sync/previewContext'
import { useLiveTracking } from '../../sync/useLiveTracking'
import ObsLiveStatus from '../store/ObsLiveStatus.vue'
import { DEFAULT_WHEEL_STATE, DEFAULT_WHEEL_TIERS, WHEEL_PRESETS } from './types'
import type {
  WheelAction,
  WheelDisplayMode,
  WheelMatchMode,
  WheelPrizeRarity,
  WheelQueueItem,
  WheelRedemptionRecord,
  WheelSegment,
  WheelSpinRecord,
  WheelState,
  WheelTheme,
  WheelTierConfig,
  WheelTriggerEvent,
} from './types'
import WheelDisplay from './WheelDisplay.vue'
import { computeSpinTargetAngle, pickWeightedIndexWithStock } from './wheelPhysics'

const SEGMENT_PALETTE = ['#f43f5e', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#06b6d4', '#ec4899', '#6366f1']

const { copy, isSupported: isCopySupported } = useClipboard()
const account = useAccount()
const danmakuClient = useDanmakuClient()

const props = defineProps<{ channelId?: string }>()
const channelId = useObsChannelParam(() => props.channelId)
const channelDraft = ref(channelId.value)
const copied = ref(false)
const previewBg = ref<'checker' | 'light' | 'dark' | 'transparent'>('checker')
const isSpinningLock = ref(false)
const activePanelTab = ref<'pool' | 'tiers' | 'records'>('pool')
let spinLockTimer: ReturnType<typeof setTimeout> | undefined
let activeSpinOpId = 0

const autoTrackEvents = useLiveTracking('wheel', channelId)
const eventDeduper = createEventDeduper(500)

// 待抽队列与中奖核销记录仅存本地，避免超出 OBS Sync 64KB 上限
const drawQueue = ref<WheelQueueItem[]>([])
const redemptionRecords = ref<WheelRedemptionRecord[]>([])
const cumulativeByUserTier = new Map<string, number>()

// 积分商城商品（用于绑定奖项一键核销发奖）
const pointGoods = ref<ResponseBasePointGoodsModel[]>([])
const grantingRecordIds = ref<Set<string>>(new Set())

function isRecordGranted(record: WheelRedemptionRecord): boolean {
  return Boolean(record.granted || record.status === 'granted')
}

function getStorageKey(uid: number, ch: string) {
  return `vtsuru:wheel:local:u${uid}:${ch}`
}

function getTotalPendingQueueCount(list: WheelQueueItem[] = drawQueue.value): number {
  return list.reduce((sum, item) => sum + Math.max(1, Math.trunc(item.remainingCount ?? 1)), 0)
}

function loadLocalData(uid: number, ch: string) {
  try {
    const raw = localStorage.getItem(getStorageKey(uid, ch))
    if (!raw) {
      drawQueue.value = []
      redemptionRecords.value = []
      return
    }
    const parsed = JSON.parse(raw) as {
      queue?: WheelQueueItem[]
      records?: WheelRedemptionRecord[]
    }
    drawQueue.value = Array.isArray(parsed.queue)
      ? parsed.queue.map((q) => ({
          ...q,
          remainingCount: Math.max(1, Math.trunc(q.remainingCount ?? 1)),
        }))
      : []
    redemptionRecords.value = Array.isArray(parsed.records)
      ? parsed.records.map((r) => ({
          ...r,
          granted: Boolean(r.granted || r.status === 'granted'),
        }))
      : []
  } catch {
    drawQueue.value = []
    redemptionRecords.value = []
  }
}

function persistLocalData() {
  try {
    localStorage.setItem(
      getStorageKey(account.value.id, channelId.value),
      JSON.stringify({
        queue: drawQueue.value,
        records: redemptionRecords.value.slice(0, 300),
      }),
    )
  } catch {
    // 忽略本地存储空间不足
  }
}

function clearSpinLock() {
  if (spinLockTimer) {
    clearTimeout(spinLockTimer)
    spinLockTimer = undefined
  }
  isSpinningLock.value = false
}

const {
  state,
  updateState,
  updateStateDebounced,
  sendAction,
  currentHash,
  isSyncing,
  lastSyncError,
  hasPendingChanges,
  retry,
} = useObsBridge<WheelState, WheelAction>({
  componentId: 'wheel',
  channelId,
  defaultState: DEFAULT_WHEEL_STATE,
  role: 'controller',
})

watch(
  [() => account.value.id, channelId],
  ([uid, val]) => {
    channelDraft.value = val
    activeSpinOpId++
    clearSpinLock()
    cumulativeByUserTier.clear()
    loadLocalData(uid, val)
  },
  { immediate: true },
)

const tiers = computed<WheelTierConfig[]>(() =>
  state.value.tiers?.length ? state.value.tiers : DEFAULT_WHEEL_TIERS,
)

const activeTier = computed<WheelTierConfig | null>(() => {
  const list = tiers.value
  return list.find((t) => t.id === state.value.activeTierId) ?? list[0] ?? null
})

const totalPendingQueueCount = computed(() => getTotalPendingQueueCount())

function enqueueWheelEntry(entry: Omit<WheelQueueItem, 'id' | 'remainingCount'>, count = 1) {
  const addCount = Math.max(1, Math.trunc(count))
  const existing = drawQueue.value.find((q) => q.userKey === entry.userKey && q.tierId === entry.tierId)
  if (existing) {
    existing.remainingCount = Math.max(1, Math.trunc(existing.remainingCount ?? 1)) + addCount
    existing.uname = entry.uname
    existing.tierName = entry.tierName
    existing.triggerSummary = entry.triggerSummary
    if (entry.uid) existing.uid = entry.uid
    if (entry.ouid) existing.ouid = entry.ouid
    return
  }
  drawQueue.value.push({
    ...entry,
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    remainingCount: addCount,
  })
}

function syncQueueCountToObs() {
  persistLocalData()
  const total = getTotalPendingQueueCount()
  if ((state.value.pendingQueueCount ?? 0) !== total) {
    void updateStateDebounced({ pendingQueueCount: total }, 250)
  }
}

function selectActiveTier(tierId: string) {
  const found = tiers.value.find((t) => t.id === tierId)
  if (!found) return
  void updateState({
    activeTierId: found.id,
    segments: structuredClone(found.segments),
  })
}

function updateActiveSegments(nextSegments: WheelSegment[], debounced = false) {
  const currentTierId = activeTier.value?.id
  const nextTiers = tiers.value.map((tier) =>
    tier.id === currentTierId ? { ...tier, segments: nextSegments } : tier,
  )
  if (debounced) {
    updateStateDebounced({ segments: nextSegments, tiers: nextTiers })
  } else {
    void updateState({ segments: nextSegments, tiers: nextTiers })
  }
}

function addTier() {
  if (tiers.value.length >= 10) {
    toast.warning('最多支持配置 10 个抽奖档位')
    return
  }
  const idx = tiers.value.length + 1
  const newTier: WheelTierConfig = {
    id: `tier-${Date.now()}`,
    name: `T${idx} 自定义档位`,
    enabled: true,
    minYuan: idx * 50,
    matchMode: 'single',
    events: ['gift', 'sc', 'guard'],
    minMedalLevel: 0,
    useStockProb: false,
    segments: structuredClone(state.value.segments),
  }
  const nextTiers = [...tiers.value, newTier]
  void updateState({
    tiers: nextTiers,
    activeTierId: newTier.id,
    segments: structuredClone(newTier.segments),
  })
}

function patchTier(tierId: string, patch: Partial<WheelTierConfig>, debounced = false) {
  const nextTiers = tiers.value.map((t) => (t.id === tierId ? { ...t, ...patch } : t))
  if (debounced) {
    updateStateDebounced({ tiers: nextTiers })
  } else {
    void updateState({ tiers: nextTiers })
  }
}

function toggleTierEvent(tier: WheelTierConfig, ev: WheelTriggerEvent) {
  const exists = tier.events.includes(ev)
  const next = exists ? tier.events.filter((e) => e !== ev) : [...tier.events, ev]
  patchTier(tier.id, { events: next.length ? next : ['gift'] })
}

function removeTier(tierId: string) {
  if (tiers.value.length <= 1) {
    toast.warning('至少保留 1 个抽奖档位')
    return
  }
  if (drawQueue.value.some((q) => q.tierId === tierId && Math.max(1, Math.trunc(q.remainingCount ?? 1)) > 0)) {
    toast.warning('该档位仍有待抽队列记录，请先处理或移除相关队列项后再删除')
    return
  }
  const nextTiers = tiers.value.filter((t) => t.id !== tierId)
  const fallback = nextTiers[0]
  void updateState({
    tiers: nextTiers,
    activeTierId: fallback.id,
    segments: structuredClone(fallback.segments),
  })
}

const themeOptions: { label: string; value: WheelTheme }[] = [
  { label: '经典', value: 'classic' },
  { label: '霓虹', value: 'neon' },
  { label: '糖果', value: 'pastel' },
]

function onPreviewBgChange(val: unknown) {
  if (val === 'checker' || val === 'light' || val === 'dark' || val === 'transparent') {
    previewBg.value = val
  }
}

function onThemeChange(val: unknown) {
  if (val === 'classic' || val === 'neon' || val === 'pastel') {
    void updateState({ theme: val })
  }
}

const obsAbsoluteUrl = computed(() =>
  buildObsSourceUrl({
    path: '/obs-store/wheel',
    host: window.location.origin,
    credential: 'public-id',
    userId: account.value.id,
    params: { channel: channelId.value },
  }),
)

async function executeSpin(options?: {
  queueItem?: WheelQueueItem
  tierOverride?: WheelTierConfig
}) {
  if (isSpinningLock.value) return
  const reqUid = account.value.id
  const reqCh = channelId.value
  const tier = options?.tierOverride ?? activeTier.value
  const poolSegments = tier ? tier.segments : state.value.segments
  if (poolSegments.length === 0) {
    toast.warning('请至少保留一个奖池选项')
    return
  }

  const targetIndex = pickWeightedIndexWithStock(poolSegments, Boolean(tier?.useStockProb))
  if (targetIndex < 0) {
    toast.warning('当前档位所有限量奖项库存均已抽完')
    return
  }

  const winnerSeg = poolSegments[targetIndex]
  if (typeof winnerSeg.stock === 'number' && winnerSeg.stock <= 0) {
    toast.warning('当前选中奖项库存已抽完，请重试')
    return
  }

  const currentAngle = state.value.lastSpin?.targetAngleDeg ?? 0
  const targetAngleDeg = computeSpinTargetAngle(
    currentAngle,
    poolSegments,
    targetIndex,
    state.value.proportionalAngles,
    6,
    0.2 + Math.random() * 0.6,
  )

  const spin: WheelSpinRecord = {
    spinId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    targetIndex,
    winnerLabel: winnerSeg.label,
    targetAngleDeg,
    durationMs: Math.max(1500, state.value.durationMs || 4500),
    startedAt: Date.now(),
    tierId: tier?.id,
    tierName: tier?.name,
    winnerUser: options?.queueItem?.uname,
    winnerRarity: winnerSeg.rarity ?? 'normal',
    displayMode: state.value.displayMode ?? 'wheel',
  }

  // 自动扣减限量库存
  const nextSegments = poolSegments.map((seg, idx) =>
    idx === targetIndex && typeof seg.stock === 'number' && seg.stock > 0
      ? { ...seg, stock: seg.stock - 1 }
      : seg,
  )
  const nextTiers = tier
    ? tiers.value.map((t) => (t.id === tier.id ? { ...t, segments: nextSegments } : t))
    : state.value.tiers
  const nextPendingCount = Math.max(0, getTotalPendingQueueCount() - (options?.queueItem ? 1 : 0))

  clearSpinLock()
  const opId = ++activeSpinOpId
  isSpinningLock.value = true
  let committed = false

  try {
    await updateState({
      activeTierId: tier?.id ?? state.value.activeTierId,
      segments: nextSegments,
      tiers: nextTiers,
      pendingQueueCount: nextPendingCount,
      lastSpin: spin,
    })

    if (opId !== activeSpinOpId || account.value.id !== reqUid || channelId.value !== reqCh) {
      return
    }

    if (lastSyncError.value || hasPendingChanges.value) {
      toast.error('同步开奖库存与状态失败，已中止本次开奖，请重试')
      return
    }

    if (options?.queueItem) {
      const queueId = options.queueItem.id
      const idx = drawQueue.value.findIndex((q) => q.id === queueId)
      if (idx >= 0) {
        const target = drawQueue.value[idx]
        const rem = Math.max(1, Math.trunc(target.remainingCount ?? 1))
        if (rem > 1) {
          target.remainingCount = rem - 1
        } else {
          drawQueue.value.splice(idx, 1)
        }
      }
    }

    redemptionRecords.value.unshift({
      id: `rec-${spin.spinId}`,
      spinId: spin.spinId,
      createdAt: Date.now(),
      tierName: tier?.name || '默认奖池',
      winnerUser: options?.queueItem?.uname || '现场手抽',
      uid: options?.queueItem?.uid,
      ouid: options?.queueItem?.ouid,
      prizeLabel: winnerSeg.label,
      rarity: winnerSeg.rarity ?? 'normal',
      linkedGoodsId: winnerSeg.linkedGoodsId ?? null,
      linkedGoodsName: winnerSeg.linkedGoodsName,
      granted: false,
      status: 'pending',
    })
    persistLocalData()

    sendAction({ type: 'SPIN', spin })

    committed = true
    spinLockTimer = setTimeout(() => {
      if (opId !== activeSpinOpId) return
      spinLockTimer = undefined
      isSpinningLock.value = false
    }, spin.durationMs + 150)
  } finally {
    if (!committed && opId === activeSpinOpId) {
      clearSpinLock()
    }
  }
}

function triggerManualSpin() {
  void executeSpin()
}

function drawNextFromQueue() {
  const nextItem = drawQueue.value[0]
  if (!nextItem) {
    toast.info('待抽队列为空')
    return
  }
  const matchedTier = tiers.value.find((t) => t.id === nextItem.tierId) ?? activeTier.value ?? undefined
  void executeSpin({ queueItem: nextItem, tierOverride: matchedTier })
}

function removeQueueItem(id: string) {
  drawQueue.value = drawQueue.value.filter((item) => item.id !== id)
  syncQueueCountToObs()
}

function resetRotation() {
  if (isSpinningLock.value) return
  activeSpinOpId++
  clearSpinLock()
  void updateState({ lastSpin: null })
  sendAction({ type: 'RESET_ROTATION' })
}

function addSegment() {
  const nextIndex = state.value.segments.length
  const next: WheelSegment = {
    id: `${Date.now()}-${nextIndex}`,
    label: `选项 ${nextIndex + 1}`,
    color: SEGMENT_PALETTE[nextIndex % SEGMENT_PALETTE.length],
    weight: 1,
    rarity: 'normal',
  }
  updateActiveSegments([...state.value.segments, next])
}

function removeSegment(id: string) {
  if (state.value.segments.length <= 2) {
    toast.warning('转盘至少保留 2 个选项')
    return
  }
  updateActiveSegments(state.value.segments.filter((s) => s.id !== id))
}

function patchSegment(id: string, patch: Partial<WheelSegment>) {
  updateActiveSegments(
    state.value.segments.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    true,
  )
}

function bindSegmentGoods(segId: string, goodsIdRaw: unknown) {
  const raw = String(goodsIdRaw ?? '')
  if (!raw || raw === 'none') {
    patchSegment(segId, { linkedGoodsId: null, linkedGoodsName: undefined })
    return
  }
  const goodsId = Number(raw)
  const found = pointGoods.value.find((g) => g.id === goodsId)
  patchSegment(segId, {
    linkedGoodsId: goodsId,
    linkedGoodsName: found?.name ?? `商品 #${goodsId}`,
  })
}

function applyPreset(key: string) {
  const preset = WHEEL_PRESETS[key]
  if (!preset) return
  const nextSegs = structuredClone(preset.segments)
  const currentTierId = activeTier.value?.id
  const nextTiers = tiers.value.map((t) => (t.id === currentTierId ? { ...t, segments: nextSegs } : t))
  void updateState({
    title: preset.title,
    segments: nextSegs,
    tiers: nextTiers,
  })
  toast.success(`已应用预设：${preset.name}`)
}

// 直播事件自动分档入队
function handleIncomingEvent(event: EventModel) {
  if (!autoTrackEvents.value) return
  const kind: WheelTriggerEvent | null =
    event.type === EventDataTypes.Gift
      ? 'gift'
      : event.type === EventDataTypes.SC
        ? 'sc'
        : event.type === EventDataTypes.Guard
          ? 'guard'
          : null
  if (!kind) return

  const key = event.eventId || `${event.type}:${event.uid || event.ouid}:${event.time}:${event.msg}:${event.price}`
  if (eventDeduper.hasOrAdd(key)) return

  const price = Math.max(0, Number(event.price ?? 0))
  if (price <= 0) return

  const userKey = event.ouid || String(event.uid || event.uname)
  const medalLevel = Number(event.fans_medal_level ?? 0)
  const giftName = (event.msg ?? '').toLowerCase()

  const enabledTiers = tiers.value
    .filter((t) => t.enabled && t.events.includes(kind))
    .filter((t) => (t.minMedalLevel ?? 0) <= medalLevel)
    .filter((t) => {
      if (kind !== 'gift' || !t.giftKeyword?.trim()) return true
      return giftName.includes(t.giftKeyword.trim().toLowerCase())
    })
    .toSorted((a, b) => b.minYuan - a.minYuan)

  // 优先匹配单次达标的最高档
  const singleMatch = enabledTiers.find((t) => t.matchMode === 'single' && price >= t.minYuan)
  if (singleMatch) {
    enqueueWheelEntry(
      {
        tierId: singleMatch.id,
        tierName: singleMatch.name,
        userKey,
        uid: event.uid || undefined,
        ouid: event.ouid || undefined,
        uname: event.uname || '神秘观众',
        triggerSummary: `${kind === 'guard' ? '上舰' : kind === 'sc' ? 'SC' : event.msg || '礼物'} ¥${price}`,
        createdAt: Date.now(),
      },
      1,
    )
    syncQueueCountToObs()
    return
  }

  // 累计模式按整数分累加并达标入队，避免浮点误差
  const priceCents = Math.round(price * 100)
  for (const tier of enabledTiers.filter((t) => t.matchMode === 'cumulative' && t.minYuan > 0)) {
    const minCents = Math.round(tier.minYuan * 100)
    if (minCents <= 0) continue
    const accKey = `${userKey}:${tier.id}`
    const totalCents = (cumulativeByUserTier.get(accKey) ?? 0) + priceCents
    const awarded = Math.floor(totalCents / minCents)
    cumulativeByUserTier.set(accKey, totalCents - awarded * minCents)
    if (awarded > 0) {
      enqueueWheelEntry(
        {
          tierId: tier.id,
          tierName: tier.name,
          userKey,
          uid: event.uid || undefined,
          ouid: event.ouid || undefined,
          uname: event.uname || '神秘观众',
          triggerSummary: `累计满 ¥${tier.minYuan}`,
          createdAt: Date.now(),
        },
        awarded,
      )
      syncQueueCountToObs()
    }
  }
}

function simulateLiveEntry() {
  const tier = activeTier.value ?? tiers.value[0]
  if (!tier) return
  enqueueWheelEntry(
    {
      tierId: tier.id,
      tierName: tier.name,
      userKey: `sim-user-${Date.now()}`,
      uname: '星野舰长',
      triggerSummary: `模拟投喂 ¥${tier.minYuan}`,
      createdAt: Date.now(),
    },
    1,
  )
  syncQueueCountToObs()
  toast.success(`已模拟入队：星野舰长（${tier.name}）`)
}

async function grantRecordToPointStore(record: WheelRedemptionRecord) {
  if (isRecordGranted(record)) {
    toast.info('该记录已发放过积分奖励，无法重复发放')
    return
  }
  if (grantingRecordIds.value.has(record.id)) return
  if (!record.linkedGoodsId) {
    toast.warning('该奖项尚未绑定积分商城商品，请先在「奖池选项」中绑定商品')
    return
  }
  if (!record.uid && !record.ouid) {
    toast.warning('该记录缺少观众 UID/OUID（现场手抽无法自动下发），请改用手动核销')
    return
  }
  const targetStorageKey = getStorageKey(account.value.id, channelId.value)
  const recordId = record.id
  const nextSet = new Set(grantingRecordIds.value)
  nextSet.add(recordId)
  grantingRecordIds.value = nextSet
  try {
    await manualGrantRewards({
      goodsId: record.linkedGoodsId,
      quantity: 1,
      remark: `大转盘中奖直发：${record.tierName} - ${record.prizeLabel}`,
      recipients: [
        {
          uId: record.uid,
          ouId: record.ouid,
          name: record.winnerUser,
        },
      ],
    })
    const currentStorageKey = getStorageKey(account.value.id, channelId.value)
    if (currentStorageKey === targetStorageKey) {
      const liveRecord = redemptionRecords.value.find((r) => r.id === recordId)
      if (liveRecord) {
        liveRecord.granted = true
        if (liveRecord.status !== 'done') liveRecord.status = 'granted'
      } else {
        record.granted = true
        if (record.status !== 'done') record.status = 'granted'
      }
      persistLocalData()
    } else {
      try {
        const raw = localStorage.getItem(targetStorageKey)
        if (raw) {
          const parsed = JSON.parse(raw) as {
            queue?: WheelQueueItem[]
            records?: WheelRedemptionRecord[]
          }
          if (Array.isArray(parsed.records)) {
            const stored = parsed.records.find((r) => r.id === recordId)
            if (stored) {
              stored.granted = true
              if (stored.status !== 'done') stored.status = 'granted'
              localStorage.setItem(targetStorageKey, JSON.stringify(parsed))
            }
          }
        }
      } catch {
        // 忽略本地存储空间不足或 JSON 解析失败
      }
    }
    toast.success(`已向 ${record.winnerUser} 发放「${record.linkedGoodsName || record.prizeLabel}」至待领奖励`)
  } catch (err) {
    toast.error(formatUserError('发放积分待领奖励失败', err))
  } finally {
    const doneSet = new Set(grantingRecordIds.value)
    doneSet.delete(recordId)
    grantingRecordIds.value = doneSet
  }
}

function toggleRecordDone(record: WheelRedemptionRecord) {
  if (record.status === 'done') {
    record.status = isRecordGranted(record) ? 'granted' : 'pending'
  } else {
    record.status = 'done'
  }
  persistLocalData()
}

function exportRecordsCsv() {
  if (!redemptionRecords.value.length) {
    toast.info('暂无中奖核销记录可导出')
    return
  }
  const header = ['时间', '档位', '中奖观众', 'OUID', '奖品', '稀有度', '状态']
  const rows = redemptionRecords.value.map((r) => [
    new Date(r.createdAt).toLocaleString('zh-CN'),
    r.tierName,
    r.winnerUser,
    r.ouid || r.uid || '',
    r.prizeLabel,
    r.rarity === 'surprise' ? '惊喜大奖' : r.rarity === 'priority' ? '优先核销' : '常规',
    r.status === 'done' ? '已核销' : isRecordGranted(r) ? '已发积分奖励' : '待处理',
  ])
  const csv = buildCsvContent(header, rows)
  saveAs(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `wheel-redemptions-${channelId.value}.csv`)
  toast.success('已导出中奖核销表 CSV')
}

async function copyObsUrl() {
  if (!isCopySupported.value) {
    toast.warning('当前环境不支持剪贴板，请手动复制')
    return
  }
  await copy(obsAbsoluteUrl.value)
  copied.value = true
  toast.success('已复制 OBS 源链接')
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

function openPopoutWindow() {
  const url = `/obs-store/wheel-manage?channel=${encodeURIComponent(channelId.value)}`
  window.open(url, 'VtsuruWheelPopout', 'width=640,height=780,menubar=no,toolbar=no,location=no,status=no')
}

function changeChannel() {
  const next = parseObsSyncChannel(channelDraft.value)
  if (!next) {
    toast.error(OBS_SYNC_CHANNEL_HINT)
    return
  }
  channelId.value = next
  channelDraft.value = next
}

watch(
  autoTrackEvents,
  async (enabled) => {
    if (enabled) {
      danmakuClient.onEvent('all', handleIncomingEvent)
      try {
        await danmakuClient.ensureOpenlive()
      } catch {
        toast.warning('未连接直播间，请先在弹幕机或中控台连接')
      }
    } else {
      danmakuClient.offEvent('all', handleIncomingEvent)
    }
  },
  { immediate: true },
)

async function loadPointGoods(uid: number) {
  if (!uid || uid <= 0) return
  try {
    const res = await getApiPointGetGoods({ id: String(uid) })
    if (res.code === 200 && Array.isArray(res.data)) {
      pointGoods.value = res.data
    }
  } catch {
    // 未开通积分商城时忽略
  }
}

watch(
  () => account.value.id,
  (uid) => {
    if (uid > 0) void loadPointGoods(uid)
  },
  { immediate: true },
)

onMounted(() => {
  if (account.value.id > 0) void loadPointGoods(account.value.id)
})

onBeforeUnmount(() => {
  if (workbench) workbench.simulate = undefined
  activeSpinOpId++
  clearSpinLock()
  danmakuClient.offEvent('all', handleIncomingEvent)
})

const workbench = useObsWorkbench()
if (workbench) {
  workbench.simulate = (kind) => {
    if (kind !== 'gift' && kind !== 'sc' && kind !== 'guard') return
    const tier = activeTier.value ?? tiers.value[0]
    if (!tier) return
    const summaryMap = { gift: '模拟礼物 ¥10', sc: '模拟 SC ¥30', guard: '模拟上舰 ¥198' } as const
    enqueueWheelEntry(
      {
        tierId: tier.id,
        tierName: tier.name,
        userKey: `sim-user-${Date.now()}`,
        uname: '测试观众',
        triggerSummary: summaryMap[kind],
        createdAt: Date.now(),
      },
      1,
    )
    syncQueueCountToObs()
  }
}
</script>

<template>
  <div class="space-y-4">
    <Card class="p-4">
      <CardContent class="p-0 space-y-3">
        <!-- 头部控制栏 -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="font-semibold text-sm">分档抽奖与跑马灯转盘</span>
              <Badge
                variant="secondary"
                size="xs"
              >
                v2.0
              </Badge>
            </div>
            <div class="text-xs text-muted-foreground mt-0.5">
              <span v-if="lastSyncError">同步失败，请重试</span>
              <span v-else-if="isSyncing">正在同步状态...</span>
              <span v-else-if="hasPendingChanges">有修改尚未保存</span>
              <span v-else-if="currentHash">已同步</span>
              <span v-else>就绪</span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <ObsChannelSwitcher
              v-if="!workbench"
              v-model="channelDraft"
              @submit="changeChannel"
            />
            <Button
              v-if="lastSyncError"
              variant="secondary"
              :disabled="isSyncing"
              @click="retry"
            >
              重试
            </Button>
            <ObsQuickPushButton
              v-if="!workbench"
              default-source-name="VTsuru 分档抽奖转盘"
              :url="obsAbsoluteUrl"
              :width="Math.max(480, state.sizePx + 60)"
              :height="Math.max(540, state.sizePx + 120)"
              :fit-canvas="false"
            />
            <Button
              variant="secondary"
              class="gap-1.5"
              @click="openPopoutWindow"
            >
              <ExternalLink class="size-4" />
              独立控制台
            </Button>
            <Button
              v-if="!workbench"
              class="gap-1.5"
              @click="copyObsUrl"
            >
              <Check
                v-if="copied"
                class="size-4"
              />
              <Copy
                v-else
                class="size-4"
              />
              复制 OBS 源链接
            </Button>
          </div>
        </div>

        <Separator />

        <!-- 主控制台 + 预览 -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="space-y-3">
            <ObsLiveStatus />

            <SettingRow
              title="自动监听直播间按档入队"
              description="按下方档位门槛与单次/累计规则自动排入待抽队列"
              variant="card"
            >
              <Switch
                :model-value="autoTrackEvents"
                @update:model-value="(val: boolean) => (autoTrackEvents = val)"
              />
            </SettingRow>

            <div class="rounded-lg border bg-muted/30 p-3.5 space-y-3">
              <div class="flex-between flex-wrap gap-2">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-medium text-muted-foreground">当前档位</span>
                  <Select
                    :model-value="activeTier?.id ?? ''"
                    @update:model-value="(v) => selectActiveTier(String(v))"
                  >
                    <SelectTrigger class="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="t in tiers"
                        :key="t.id"
                        :value="t.id"
                      >
                        {{ t.name }} (≥¥{{ t.minYuan }})
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div class="flex items-center gap-1">
                  <Button
                    v-for="(preset, key) in WHEEL_PRESETS"
                    :key="key"
                    size="xs"
                    variant="outline"
                    @click="applyPreset(String(key))"
                  >
                    {{ preset.name }}
                  </Button>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <Button
                  v-if="drawQueue.length > 0"
                  variant="brand"
                  size="lg"
                  class="flex-1 gap-1.5 font-semibold"
                  :disabled="isSpinningLock"
                  @click="drawNextFromQueue"
                >
                  <Play class="size-4" />
                  抽取队首 · {{ drawQueue[0].uname }} (余 {{ totalPendingQueueCount }})
                </Button>
                <Button
                  :variant="drawQueue.length > 0 ? 'secondary' : 'brand'"
                  size="lg"
                  class="flex-1 gap-1.5 font-semibold"
                  :disabled="isSpinningLock"
                  @click="triggerManualSpin"
                >
                  <Play class="size-4" />
                  {{ isSpinningLock ? '开奖中...' : '立即抽取（同步 OBS）' }}
                </Button>
                <SimpleTooltip content="复位角度与高亮">
                  <Button
                    variant="outline"
                    size="lg"
                    aria-label="复位角度与高亮"
                    :disabled="isSpinningLock"
                    @click="resetRotation"
                  >
                    <RotateCw class="size-4" />
                  </Button>
                </SimpleTooltip>
              </div>

              <!-- 待抽队列预览 -->
              <div class="rounded-md border bg-background p-2.5 space-y-2 text-xs">
                <div class="flex-between">
                  <span class="text-muted-foreground font-medium">
                    待抽队列 ({{ totalPendingQueueCount }})
                  </span>
                  <Button
                    size="xs"
                    variant="outline"
                    class="gap-1"
                    @click="simulateLiveEntry"
                  >
                    <Gift class="size-3" />
                    模拟观众入队
                  </Button>
                </div>
                <div
                  v-if="drawQueue.length > 0"
                  class="max-h-24 overflow-y-auto space-y-1"
                >
                  <div
                    v-for="item in drawQueue.slice(0, 8)"
                    :key="item.id"
                    class="flex-between gap-2 rounded bg-muted/40 px-2 py-1"
                  >
                    <div class="min-w-0 truncate">
                      <span class="font-medium">{{ item.uname }}</span>
                      <span
                        v-if="(item.remainingCount ?? 1) > 1"
                        class="ml-1 font-semibold tabular-nums"
                      >
                        ×{{ item.remainingCount }}
                      </span>
                      <span class="text-muted-foreground ml-1.5">{{ item.tierName }} · {{ item.triggerSummary }}</span>
                    </div>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label="移除队列项"
                      @click="removeQueueItem(item.id)"
                    >
                      <Minus class="size-3" />
                    </Button>
                  </div>
                </div>
                <div
                  v-else
                  class="text-muted-foreground text-[11px]"
                >
                  暂无排队观众，开启自动监听后礼物/SC/上舰达标将自动入队
                </div>
              </div>
            </div>

            <!-- 奖池 / 分档 / 核销 三标签 -->
            <Tabs
              v-model="activePanelTab"
              class="rounded-lg border bg-muted/30 p-3 space-y-2.5"
            >
              <TabsList class="grid w-full grid-cols-3">
                <TabsTrigger value="pool">奖池选项 ({{ state.segments.length }})</TabsTrigger>
                <TabsTrigger value="tiers">分档规则 ({{ tiers.length }})</TabsTrigger>
                <TabsTrigger value="records">中奖核销 ({{ redemptionRecords.length }})</TabsTrigger>
              </TabsList>

              <!-- Tab 1: 奖池选项 -->
              <TabsContent
                value="pool"
                class="space-y-2"
              >
                <div class="flex-between">
                  <span class="text-xs text-muted-foreground">支持设置库存上限、稀有度标记及关联积分商城商品</span>
                  <Button
                    size="xs"
                    variant="secondary"
                    class="gap-1"
                    @click="addSegment"
                  >
                    <Plus class="size-3.5" />
                    新增选项
                  </Button>
                </div>

                <div class="max-h-[280px] overflow-y-auto space-y-1.5 pr-1">
                  <div
                    v-for="seg in state.segments"
                    :key="seg.id"
                    class="space-y-2 rounded-md border bg-background px-2.5 py-2 text-xs"
                  >
                    <div class="flex items-center gap-1.5 min-w-0">
                      <Input
                        :model-value="seg.label"
                        class="flex-1 min-w-0"
                        placeholder="奖项名称"
                        @update:model-value="(val) => patchSegment(seg.id, { label: String(val) })"
                      />
                      <Select
                        :model-value="seg.rarity ?? 'normal'"
                        @update:model-value="(val) => patchSegment(seg.id, { rarity: val as WheelPrizeRarity })"
                      >
                        <SelectTrigger class="w-24 shrink-0">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="normal">常规</SelectItem>
                          <SelectItem value="priority">优先核销</SelectItem>
                          <SelectItem value="surprise">惊喜大奖</SelectItem>
                        </SelectContent>
                      </Select>
                      <SimpleTooltip content="删除选项">
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          class="shrink-0"
                          aria-label="删除选项"
                          @click="removeSegment(seg.id)"
                        >
                          <Minus class="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <ColorPicker
                        :model-value="seg.color"
                        class="w-24 shrink-0"
                        @update:model-value="(val) => patchSegment(seg.id, { color: val })"
                      />
                      <div class="flex items-center gap-1.5">
                        <span class="text-muted-foreground">权重</span>
                        <NumberField
                          :model-value="seg.weight"
                          :min="0.1"
                          :max="100"
                          :step="0.5"
                          class="w-20"
                          @update:model-value="(val) => patchSegment(seg.id, { weight: Number(val) > 0 ? Number(val) : 1 })"
                        />
                      </div>
                      <div class="flex items-center gap-1.5">
                        <span class="text-muted-foreground">库存</span>
                        <NumberField
                          :model-value="typeof seg.stock === 'number' ? seg.stock : undefined"
                          :min="0"
                          :max="9999"
                          placeholder="无限"
                          class="w-20"
                          @update:model-value="(val) => patchSegment(seg.id, { stock: val === undefined || val === null ? null : Math.max(0, Math.trunc(Number(val))) })"
                        />
                      </div>
                    </div>
                    <div
                      v-if="pointGoods.length > 0"
                      class="flex items-center gap-2"
                    >
                      <span class="text-[11px] text-muted-foreground shrink-0">核销商品</span>
                      <Select
                        :model-value="seg.linkedGoodsId ? String(seg.linkedGoodsId) : 'none'"
                        @update:model-value="(val) => bindSegmentGoods(seg.id, val)"
                      >
                        <SelectTrigger class="flex-1 min-w-0">
                          <SelectValue placeholder="不绑定积分商城商品" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">不绑定</SelectItem>
                          <SelectItem
                            v-for="g in pointGoods"
                            :key="g.id"
                            :value="String(g.id)"
                          >
                            {{ g.name }}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </TabsContent>

              <!-- Tab 2: T1-T10 分档规则 -->
              <TabsContent
                value="tiers"
                class="space-y-2"
              >
                <div class="flex-between">
                  <span class="text-xs text-muted-foreground">最多配置 10 个档位，支持单次达标或累计满额触发</span>
                  <Button
                    size="xs"
                    variant="secondary"
                    class="gap-1"
                    @click="addTier"
                  >
                    <Plus class="size-3.5" />
                    新增档位
                  </Button>
                </div>

                <div class="max-h-[280px] overflow-y-auto space-y-2 pr-1">
                  <div
                    v-for="tier in tiers"
                    :key="tier.id"
                    class="rounded-md border bg-background p-2.5 space-y-2 text-xs"
                  >
                    <div class="flex items-center gap-2">
                      <Input
                        :model-value="tier.name"
                        class="flex-1 min-w-0"
                        @update:model-value="(v) => patchTier(tier.id, { name: String(v) }, true)"
                      />
                      <Switch
                        :model-value="tier.enabled"
                        @update:model-value="(v: boolean) => patchTier(tier.id, { enabled: v })"
                      />
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label="删除档位"
                        @click="removeTier(tier.id)"
                      >
                        <Trash2 class="size-3.5 text-muted-foreground" />
                      </Button>
                    </div>

                    <div class="grid grid-cols-3 gap-2">
                      <FormField
                        label="门槛 (元)"
                        class="min-w-0"
                      >
                        <NumberField
                          :model-value="tier.minYuan"
                          :min="0.1"
                          :step="1"
                          @update:model-value="(v) => patchTier(tier.id, { minYuan: Math.max(0.1, Number(v) || 1) })"
                        />
                      </FormField>
                      <FormField
                        label="判定方式"
                        class="min-w-0"
                      >
                        <Select
                          :model-value="tier.matchMode"
                          @update:model-value="(v) => patchTier(tier.id, { matchMode: v as WheelMatchMode })"
                        >
                          <SelectTrigger class="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="single">单次达标</SelectItem>
                            <SelectItem value="cumulative">累计满额</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormField>
                      <FormField
                        label="最低牌子"
                        class="min-w-0"
                      >
                        <NumberField
                          :model-value="tier.minMedalLevel ?? 0"
                          :min="0"
                          :max="40"
                          @update:model-value="(v) => patchTier(tier.id, { minMedalLevel: Math.max(0, Number(v) || 0) })"
                        />
                      </FormField>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-1">
                        <Button
                          size="xs"
                          :variant="tier.events.includes('gift') ? 'secondary' : 'outline'"
                          @click="toggleTierEvent(tier, 'gift')"
                        >
                          礼物
                        </Button>
                        <Button
                          size="xs"
                          :variant="tier.events.includes('sc') ? 'secondary' : 'outline'"
                          @click="toggleTierEvent(tier, 'sc')"
                        >
                          SC
                        </Button>
                        <Button
                          size="xs"
                          :variant="tier.events.includes('guard') ? 'secondary' : 'outline'"
                          @click="toggleTierEvent(tier, 'guard')"
                        >
                          上舰
                        </Button>
                      </div>
                      <div class="flex items-center gap-2">
                        <span class="text-[11px] text-muted-foreground">按余量配概率</span>
                        <Switch
                          :model-value="Boolean(tier.useStockProb)"
                          @update:model-value="(v: boolean) => patchTier(tier.id, { useStockProb: v })"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </TabsContent>

              <!-- Tab 3: 中奖核销待办与积分直发 -->
              <TabsContent
                value="records"
                class="space-y-2"
              >
                <div class="flex-between">
                  <span class="text-xs text-muted-foreground">已绑定商品的中奖记录可一键直发至 VTsuru 积分待领奖励</span>
                  <Button
                    size="xs"
                    variant="outline"
                    class="gap-1"
                    @click="exportRecordsCsv"
                  >
                    <Download class="size-3" />
                    导出 CSV
                  </Button>
                </div>

                <div
                  v-if="redemptionRecords.length > 0"
                  class="max-h-[280px] overflow-y-auto space-y-1.5 pr-1"
                >
                  <div
                    v-for="rec in redemptionRecords"
                    :key="rec.id"
                    class="rounded-md border bg-background px-2.5 py-2 text-xs space-y-1.5"
                  >
                    <div class="flex-between gap-2">
                      <div class="min-w-0 truncate">
                        <span class="font-semibold">{{ rec.winnerUser }}</span>
                        <span class="text-muted-foreground mx-1">抽中</span>
                        <span class="font-semibold text-foreground">{{ rec.prizeLabel }}</span>
                      </div>
                      <Badge
                        :variant="rec.status === 'pending' && !isRecordGranted(rec) ? 'outline' : 'secondary'"
                        size="xs"
                      >
                        {{ rec.status === 'done' ? '已核销' : isRecordGranted(rec) ? '已发待领' : '待处理' }}
                      </Badge>
                    </div>
                    <div class="flex-between gap-2 text-[11px] text-muted-foreground">
                      <span>{{ rec.tierName }} · {{ new Date(rec.createdAt).toLocaleTimeString('zh-CN') }}</span>
                      <div class="flex items-center gap-1">
                        <Button
                          v-if="rec.linkedGoodsId && !isRecordGranted(rec) && rec.status === 'pending'"
                          size="xs"
                          variant="secondary"
                          class="gap-1"
                          :disabled="grantingRecordIds.has(rec.id)"
                          @click="grantRecordToPointStore(rec)"
                        >
                          <Send class="size-3" />
                          直发积分奖励
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          @click="toggleRecordDone(rec)"
                        >
                          {{ rec.status === 'done' ? '恢复待办' : '标记完成' }}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
                <div
                  v-else
                  class="py-6 text-center text-xs text-muted-foreground"
                >
                  暂无中奖记录
                </div>
              </TabsContent>
            </Tabs>
          </div>

          <!-- 右侧预览舞台 -->
          <div class="rounded-lg border bg-muted/30 p-3.5 flex flex-col">
            <div class="flex-between flex-wrap gap-2 mb-2">
              <span class="text-xs font-medium text-muted-foreground">OBS 画面实时预览</span>
              <div class="flex items-center gap-1.5">
                <ObsPreviewBackdropControl scope="obs-store" />
                <ToggleGroup
                  type="single"
                  size="xs"
                  :model-value="previewBg"
                  @update:model-value="onPreviewBgChange"
                >
                  <ToggleGroupItem value="checker">网格底</ToggleGroupItem>
                  <ToggleGroupItem value="light">浅色底</ToggleGroupItem>
                  <ToggleGroupItem value="dark">暗黑底</ToggleGroupItem>
                  <ToggleGroupItem value="transparent">透明底</ToggleGroupItem>
                </ToggleGroup>
              </div>
            </div>

            <div
              class="relative flex-1 min-h-[380px] rounded-md border flex-center overflow-hidden p-3"
              :class="{
                'bg-zinc-900': previewBg === 'dark',
                'bg-slate-100': previewBg === 'light',
                'bg-transparent': previewBg === 'transparent',
                'checker-bg': previewBg === 'checker',
              }"
            >
              <ObsPreviewBackdropLayer scope="obs-store" />
              <div class="relative z-10 w-full flex-center">
                <WheelDisplay
                  :channel-id="channelId"
                  inline-mode
                />
              </div>
            </div>
          </div>
        </div>

        <Separator />

        <!-- 外观与行为配置 -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <FormField
            label="展示形态"
            class="min-w-0"
          >
            <ToggleGroup
              type="single"
              class="w-full grid grid-cols-2"
              :model-value="state.displayMode ?? 'wheel'"
              @update:model-value="(v) => v && updateState({ displayMode: v as WheelDisplayMode })"
            >
              <ToggleGroupItem value="wheel">圆形大转盘</ToggleGroupItem>
              <ToggleGroupItem value="grid">逐灯跑马灯</ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          <FormField
            label="转盘标题"
            class="min-w-0"
          >
            <Input
              :model-value="state.title"
              @update:model-value="(v) => updateStateDebounced({ title: String(v) })"
            />
          </FormField>

          <FormField
            label="视觉风格"
            class="min-w-0"
          >
            <ToggleGroup
              type="single"
              class="w-full grid grid-cols-3"
              :model-value="state.theme"
              @update:model-value="onThemeChange"
            >
              <ToggleGroupItem
                v-for="opt in themeOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          <FormField
            label="指针 / 强调色"
            class="min-w-0"
          >
            <ColorPicker
              :model-value="state.pointerColor"
              @update:model-value="(v) => updateStateDebounced({ pointerColor: v })"
            />
          </FormField>

          <FormField
            label="字体"
            class="min-w-0"
          >
            <GoogleFontPicker
              :model-value="state.fontFamily || null"
              :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
              :show-preview="false"
              @update:model-value="updateState({ fontFamily: $event || '' })"
            />
          </FormField>

          <FormField
            label="开奖动画时长 (毫秒)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.durationMs"
              :min="1500"
              :max="12000"
              :step="500"
              @update:model-value="(v) => updateState({ durationMs: v ?? 4500 })"
            />
          </FormField>

          <FormField
            label="组件尺寸 (px)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.sizePx"
              :min="240"
              :max="640"
              :step="20"
              @update:model-value="(v) => updateState({ sizePx: v ?? 420 })"
            />
          </FormField>

          <div class="flex flex-col justify-end gap-2 pb-1 min-w-0 md:col-span-2">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <SettingRow
                title="按权重绘制扇区"
                variant="none"
              >
                <Switch
                  :model-value="state.proportionalAngles"
                  @update:model-value="(v: boolean) => updateState({ proportionalAngles: v })"
                />
              </SettingRow>
              <SettingRow
                title="开启哒哒与中奖音效"
                variant="none"
              >
                <Switch
                  :model-value="state.soundEnabled"
                  @update:model-value="(v: boolean) => updateState({ soundEnabled: v })"
                />
              </SettingRow>
              <SettingRow
                title="浅色背景适配"
                variant="none"
              >
                <Switch
                  :model-value="Boolean(state.lightBackdrop)"
                  @update:model-value="(v: boolean) => updateState({ lightBackdrop: v })"
                />
              </SettingRow>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  </div>
</template>

<style scoped>
.checker-bg {
  background-color: #202026;
  background-image:
    linear-gradient(45deg, #2b2b33 25%, transparent 25%), linear-gradient(-45deg, #2b2b33 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #2b2b33 75%), linear-gradient(-45deg, transparent 75%, #2b2b33 75%);
  background-size: 16px 16px;
  background-position:
    0 0,
    0 8px,
    8px -8px,
    -8px 0;
}
</style>
