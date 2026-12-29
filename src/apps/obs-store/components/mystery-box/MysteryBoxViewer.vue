<script setup lang="ts">
import { CloudDownload, Dices, Plus, RotateCcw, Search, Undo2 } from 'lucide-vue-next'
import { computed, onUnmounted, ref, shallowRef, toRaw, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'
import { getMysteryBoxPeriodSummary } from '@/api/liveInsights'
import { OBS_ACCENT_PRESETS, OBS_WIDGET_THEME_OPTIONS } from '@/apps/obs-store/components/shared/theme'
import type { ObsWidgetTheme } from '@/apps/obs-store/components/shared/theme'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import { createEventDeduper, useObsBridge, useObsChannelParam } from '@/apps/obs-store/sync'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError } from '@/shared/utils'

import { useLiveTracking } from '../../sync/useLiveTracking'
import { useObsWorkbench } from '../../sync/previewContext'
import ObsLiveStatus from '../store/ObsLiveStatus.vue'
import MysteryBoxDisplay from './MysteryBoxDisplay.vue'
import { applyMysteryBoxPull, DEFAULT_MYSTERY_BOX_STATE, formatYuan, roundYuan, trimMysteryBoxStats } from './types'
import type {
  MysteryBoxAction,
  MysteryBoxGiftStat,
  MysteryBoxLastPull,
  MysteryBoxPeriod,
  MysteryBoxState,
  MysteryBoxUserStat,
  MysteryBoxViewMode,
} from './types'

interface UndoSnapshot {
  totalOpens: number
  totalCost: number
  totalValue: number
  giftStats: MysteryBoxGiftStat[]
  userStats: MysteryBoxUserStat[]
  lastPull: MysteryBoxLastPull | null
  savedAt: number
}

const props = defineProps<{ channelId?: string }>()
const account = useAccount()
const danmakuClient = useDanmakuClient()

const channelId = useObsChannelParam(() => props.channelId)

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
} = useObsBridge<MysteryBoxState, MysteryBoxAction>({
  componentId: 'mystery-box',
  channelId,
  defaultState: DEFAULT_MYSTERY_BOX_STATE,
  role: 'controller',
})

const autoTrackEvents = useLiveTracking('mystery-box', channelId)
const eventDeduper = createEventDeduper(500)
const queryCooldownMap = new Map<string, number>()
let noIdEventSeq = 0

const selectedPeriod = ref<MysteryBoxPeriod>(state.value.activePeriod ?? 'session')
const isPullingCloud = ref(false)
const undoSnapshot = shallowRef<UndoSnapshot | null>(null)
let cloudSyncSeq = 0

function toPlainGiftStat(g: MysteryBoxGiftStat): MysteryBoxGiftStat {
  const raw = toRaw(g)
  return {
    name: raw.name,
    count: raw.count,
    totalValue: raw.totalValue,
  }
}

function toPlainUserStat(u: MysteryBoxUserStat): MysteryBoxUserStat {
  const raw = toRaw(u)
  return {
    key: raw.key,
    uname: raw.uname,
    uface: raw.uface,
    opens: raw.opens,
    totalCost: raw.totalCost,
    totalValue: raw.totalValue,
    netProfit: raw.netProfit,
    lastPullAt: raw.lastPullAt,
  }
}

function toPlainLastPull(p: MysteryBoxLastPull | null): MysteryBoxLastPull | null {
  if (!p) return null
  const raw = toRaw(p)
  return {
    id: raw.id,
    uname: raw.uname,
    boxName: raw.boxName,
    giftName: raw.giftName,
    num: raw.num,
    cost: raw.cost,
    value: raw.value,
    profit: raw.profit,
    timestamp: raw.timestamp,
  }
}

function toPlainUndoSnapshot(snap: UndoSnapshot): UndoSnapshot {
  const raw = toRaw(snap)
  return {
    totalOpens: raw.totalOpens,
    totalCost: raw.totalCost,
    totalValue: raw.totalValue,
    giftStats: toRaw(raw.giftStats).map(toPlainGiftStat),
    userStats: toRaw(raw.userStats).map(toPlainUserStat),
    lastPull: toPlainLastPull(raw.lastPull),
    savedAt: raw.savedAt,
  }
}

function getUndoKey(uid: number, ch: string) {
  return `vtsuru:mystery-box:undo:u${uid}:${ch}`
}

function loadUndoSnapshot(uid: number, ch: string) {
  try {
    const raw = localStorage.getItem(getUndoKey(uid, ch))
    undoSnapshot.value = raw ? toPlainUndoSnapshot(JSON.parse(raw) as UndoSnapshot) : null
  } catch {
    undoSnapshot.value = null
  }
}

watch(
  [() => account.value.id, channelId],
  ([uid, ch]) => {
    cloudSyncSeq++
    isPullingCloud.value = false
    loadUndoSnapshot(uid, ch)
  },
  { immediate: true },
)

const manualUname = ref('热心观众')
const manualBoxName = ref('心动盲盒')
const manualGiftName = ref('告白气球')
const manualNum = ref(1)
const manualBoxUnitCost = ref(15)
const manualTotalValue = ref(52)

const parsedKeywords = computed(() =>
  state.value.boxKeywords
    .split(/[,，\n]/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean),
)

const parsedQueryKeywords = computed(() =>
  (state.value.queryKeywords ?? '')
    .split(/[,，\n]/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean),
)

const netProfit = computed(() => roundYuan(state.value.totalValue - state.value.totalCost))

function recordPull(input: {
  userKey: string
  uname: string
  uface?: string
  boxName: string
  giftName: string
  num: number
  cost: number
  value: number
}) {
  const { patch, pull } = applyMysteryBoxPull(state.value, input)
  updateStateDebounced(patch, 300)
  sendAction({ type: 'PULL_FLASH', pull })
  return pull
}

function dispatchUserQuery(userKey: string, uname: string) {
  const users = state.value.userStats
  if (!users.length) return false
  const sorted = users.toSorted((a, b) => b.netProfit - a.netProfit || b.totalValue - a.totalValue)
  const idx = sorted.findIndex((u) => u.key === userKey || u.uname === uname)
  if (idx < 0) return false
  const user = sorted[idx]
  sendAction({
    type: 'QUERY_USER_RESULT',
    result: {
      id: `q-${Date.now()}`,
      uname: user.uname,
      uface: user.uface,
      opens: user.opens,
      totalCost: user.totalCost,
      totalValue: user.totalValue,
      netProfit: user.netProfit,
      rank: idx + 1,
      totalUsers: sorted.length,
    },
  })
  return true
}

function handleIncomingEvent(event: EventModel) {
  if (!autoTrackEvents.value) return

  // 弹幕自助查询个人盲盒盈亏
  if (event.type === EventDataTypes.Message) {
    const kws = parsedQueryKeywords.value
    if (!kws.length) return
    const text = (event.msg ?? '').trim().toLowerCase()
    if (!text || !kws.some((kw) => text.includes(kw))) return
    const userKey = event.ouid || String(event.uid || event.uname)
    const lastTs = queryCooldownMap.get(userKey) ?? 0
    if (Date.now() - lastTs < 8000) return
    if (dispatchUserQuery(userKey, event.uname || '')) {
      queryCooldownMap.set(userKey, Date.now())
    }
    return
  }

  if (event.type !== EventDataTypes.Gift) return

  const key = event.eventId
    ? `id:${event.eventId}`
    : `noid:${event.type}:${event.uid}:${event.time}:${event.msg}:${event.price}:${event.num}:${++noIdEventSeq}`
  if (eventDeduper.hasOrAdd(key)) return

  const rawBoxName = event.mystery_box_name?.trim() || ''
  const rawGiftName = event.msg?.trim() || ''
  const keywords = parsedKeywords.value

  const matchedByBoxField =
    rawBoxName.length > 0 && (keywords.length === 0 || keywords.some((kw) => rawBoxName.toLowerCase().includes(kw)))
  const matchedByKeyword = !matchedByBoxField && keywords.some((kw) => rawGiftName.toLowerCase().includes(kw))

  if (!matchedByBoxField && !matchedByKeyword) return

  const num = Math.max(1, Math.trunc(event.num || 1))
  const unitCost =
    typeof event.mystery_box_price === 'number' && event.mystery_box_price > 0
      ? event.mystery_box_price
      : state.value.fallbackBoxPrice
  const cost = roundYuan(unitCost * num)
  const value = roundYuan(Math.max(0, event.price || 0))

  recordPull({
    userKey: event.ouid || String(event.uid || event.uname),
    uname: event.uname || '神秘观众',
    uface: event.uface,
    boxName: rawBoxName || rawGiftName || '盲盒',
    giftName: rawGiftName || '盲盒礼物',
    num,
    cost,
    value,
  })
}

async function syncFromCloudPeriod() {
  const seq = ++cloudSyncSeq
  const reqAccountId = account.value.id
  const reqChannelId = channelId.value
  const reqPeriod = selectedPeriod.value
  isPullingCloud.value = true
  try {
    const data = await getMysteryBoxPeriodSummary({
      period: reqPeriod,
      boxKeywords: state.value.boxKeywords || undefined,
      fallbackBoxPrice: state.value.fallbackBoxPrice,
    })
    if (
      seq !== cloudSyncSeq ||
      account.value.id !== reqAccountId ||
      channelId.value !== reqChannelId ||
      selectedPeriod.value !== reqPeriod
    ) {
      return
    }
    if (!data) {
      toast.warning('未获取到云端盲盒汇总数据')
      return
    }
    const rawGifts = Array.isArray(data.giftStats) ? data.giftStats : []
    const rawUsers = Array.isArray(data.userStats) ? data.userStats : []
    const trimmed = trimMysteryBoxStats(
      rawGifts.map((g) => ({
        name: g.name,
        count: g.count,
        totalValue: g.totalValue,
      })),
      rawUsers.map((u) => ({
        key: u.key,
        uname: u.uname,
        uface: u.uface ?? undefined,
        opens: u.opens,
        totalCost: u.totalCost,
        totalValue: u.totalValue,
        netProfit: u.netProfit,
      })),
    )
    void updateState({
      activePeriod: reqPeriod,
      totalOpens: data.totalOpens ?? 0,
      totalCost: data.totalCost ?? 0,
      totalValue: data.totalValue ?? 0,
      giftStats: trimmed.giftStats,
      userStats: trimmed.userStats,
    })
    toast.success(`已拉取云端盲盒汇总（共 ${data.totalOpens ?? 0} 盒，${rawUsers.length} 位观众）`)
  } catch (err) {
    if (seq === cloudSyncSeq && account.value.id === reqAccountId && channelId.value === reqChannelId) {
      toast.error(formatUserError('拉取云端盲盒汇总失败', err))
    }
  } finally {
    if (seq === cloudSyncSeq) {
      isPullingCloud.value = false
    }
  }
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

const workbench = useObsWorkbench()
if (workbench) {
  workbench.simulate = (kind) => {
    if (kind === 'gift') {
      const uname = SIM_USERS[Math.floor(Math.random() * SIM_USERS.length)]
      const sample = SIM_POOL[Math.floor(Math.random() * SIM_POOL.length)]
      recordPull({
        userKey: `sim:${uname}`,
        uname,
        boxName: sample.boxName,
        giftName: sample.giftName,
        num: 1,
        cost: sample.unitCost,
        value: sample.value,
      })
      return
    }
    if (kind === 'danmaku') {
      const first = state.value.userStats[0]
      if (first) {
        dispatchUserQuery(first.key, first.uname)
      } else {
        sendAction({
          type: 'QUERY_USER_RESULT',
          result: {
            id: crypto.randomUUID(),
            uname: '测试观众',
            opens: 3,
            totalCost: 45,
            totalValue: 68,
            netProfit: 23,
            rank: 1,
            totalUsers: 6,
          },
        })
      }
      return
    }
    return false
  }
}

onUnmounted(() => {
  if (workbench) workbench.simulate = undefined
  danmakuClient.offEvent('all', handleIncomingEvent)
})

const SIM_USERS = ['星野梦', '摸鱼舰长', '北极小企鹅', '欧气满满', '晚风起', '奶茶三分糖']
const SIM_POOL = [
  { boxName: '心动盲盒', unitCost: 15, giftName: '小花花', value: 1 },
  { boxName: '心动盲盒', unitCost: 15, giftName: '粉丝团灯牌', value: 6 },
  { boxName: '心动盲盒', unitCost: 15, giftName: '奶茶', value: 10 },
  { boxName: '心动盲盒', unitCost: 15, giftName: '告白气球', value: 52 },
  { boxName: '星光盲盒', unitCost: 5, giftName: '棒棒糖', value: 2 },
  { boxName: '星光盲盒', unitCost: 5, giftName: '牛哇牛哇', value: 10 },
  { boxName: '至尊盲盒', unitCost: 100, giftName: '浪漫城堡', value: 288 },
  { boxName: '至尊盲盒', unitCost: 100, giftName: '星愿水晶球', value: 52 },
]

function simulatePull() {
  const uname = SIM_USERS[Math.floor(Math.random() * SIM_USERS.length)]
  const sample = SIM_POOL[Math.floor(Math.random() * SIM_POOL.length)]
  const pull = recordPull({
    userKey: `sim:${uname}`,
    uname,
    boxName: sample.boxName,
    giftName: sample.giftName,
    num: 1,
    cost: sample.unitCost,
    value: sample.value,
  })
  toast.success(`${pull.uname} 开出 ${pull.giftName} (${formatYuan(pull.profit, true)})`)
}

function simulateQuery() {
  const first = state.value.userStats[0]
  if (!first) {
    toast.info('当前暂无观众拆盒记录，请先模拟拆一发')
    return
  }
  dispatchUserQuery(first.key, first.uname)
  toast.success(`已弹出 ${first.uname} 的个人盲盒战绩卡`)
}

function submitManualPull() {
  const num = Math.max(1, Math.trunc(Number(manualNum.value) || 1))
  const unitCost = Math.max(0, Number(manualBoxUnitCost.value) || 0)
  const value = Math.max(0, Number(manualTotalValue.value) || 0)
  const uname = manualUname.value.trim() || '热心观众'
  const pull = recordPull({
    userKey: `manual:${uname}`,
    uname,
    boxName: manualBoxName.value.trim() || '盲盒',
    giftName: manualGiftName.value.trim() || '未知礼物',
    num,
    cost: roundYuan(unitCost * num),
    value,
  })
  toast.success(`已记录：${pull.uname} ${formatYuan(pull.profit, true)}`)
}

function resetStats() {
  if (state.value.totalOpens > 0 || state.value.userStats.length > 0) {
    const snap = toPlainUndoSnapshot({
      totalOpens: state.value.totalOpens,
      totalCost: state.value.totalCost,
      totalValue: state.value.totalValue,
      giftStats: state.value.giftStats,
      userStats: state.value.userStats,
      lastPull: state.value.lastPull,
      savedAt: Date.now(),
    })
    undoSnapshot.value = snap
    try {
      localStorage.setItem(getUndoKey(account.value.id, channelId.value), JSON.stringify(snap))
    } catch {
      // 忽略本地存储失败
    }
  }

  void updateState({
    totalOpens: 0,
    totalCost: 0,
    totalValue: 0,
    giftStats: [],
    userStats: [],
    lastPull: null,
  })
  sendAction({ type: 'RESET' })
  toast.success('已清空盲盒盈亏统计（可随时点击撤销恢复）')
}

function restoreLastCleared() {
  const snap = undoSnapshot.value
  if (!snap) return
  const plain = toPlainUndoSnapshot(snap)
  void updateState({
    totalOpens: plain.totalOpens,
    totalCost: plain.totalCost,
    totalValue: plain.totalValue,
    giftStats: plain.giftStats,
    userStats: plain.userStats,
    lastPull: plain.lastPull,
  })
  undoSnapshot.value = null
  try {
    localStorage.removeItem(getUndoKey(account.value.id, channelId.value))
  } catch {
    // 忽略
  }
  toast.success('已撤销最近一次清空并恢复数据')
}
</script>

<template>
  <ObsWidgetWorkbench
    component-id="mystery-box"
    title="盲盒拆盒与盈亏统计"
    version="v2.0"
    obs-path="/obs-store/mystery-box"
    recommended-size="380×360 px"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="360"
    @update:channel-id="channelId = $event"
    @retry="retry"
  >
    <template #controls>
      <ObsLiveStatus />
      <SettingRow
        v-model="autoTrackEvents"
        title="自动追踪盲盒礼物与弹幕查战绩"
        description="实时统计盲盒盈亏；观众发送关键词弹幕自动在 OBS 弹出个人战绩卡"
        :badge="danmakuClient.connected ? '已连线' : undefined"
        type="switch"
        variant="card"
      />

      <!-- 多周期云端拉取 -->
      <div class="rounded-md border border-border bg-card p-2.5 space-y-2">
        <div class="text-xs font-semibold text-foreground">云端多周期汇总同步</div>
        <div class="flex items-center gap-2">
          <Select
            :model-value="selectedPeriod"
            @update:model-value="(v) => (selectedPeriod = v as MysteryBoxPeriod)"
          >
            <SelectTrigger class="flex-1 min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="session">当前场次</SelectItem>
              <SelectItem value="day">今日累计</SelectItem>
              <SelectItem value="week">本周累计</SelectItem>
              <SelectItem value="month">本月累计</SelectItem>
              <SelectItem value="year">今年累计</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="secondary"
            class="gap-1.5 shrink-0"
            :disabled="isPullingCloud"
            @click="syncFromCloudPeriod"
          >
            <CloudDownload class="size-3.5" />
            {{ isPullingCloud ? '拉取中...' : '拉取汇总' }}
          </Button>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <div class="rounded-md border border-border bg-card p-2 text-center">
          <div class="text-[11px] text-muted-foreground">拆盒数</div>
          <div class="text-sm font-semibold tabular-nums text-foreground">{{ state.totalOpens }}</div>
        </div>
        <div class="rounded-md border border-border bg-card p-2 text-center">
          <div class="text-[11px] text-muted-foreground">总投入</div>
          <div class="text-sm font-semibold tabular-nums text-foreground">{{ formatYuan(state.totalCost) }}</div>
        </div>
        <div class="rounded-md border border-border bg-card p-2 text-center">
          <div class="text-[11px] text-muted-foreground">净盈亏</div>
          <div
            class="text-sm font-semibold tabular-nums"
            :class="netProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'"
          >
            {{ formatYuan(netProfit, true) }}
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <Button
          class="flex-1 gap-1.5"
          @click="simulatePull"
        >
          <Dices class="size-3.5" />
          模拟拆一发
        </Button>
        <Button
          variant="outline"
          class="gap-1.5"
          @click="simulateQuery"
        >
          <Search class="size-3.5" />
          模拟查战绩
        </Button>
        <Popconfirm
          title="确定清空盲盒盈亏统计？"
          description="清空前会自动保留本地快照，可通过「撤销清空」一键恢复"
          ok-text="确认清空"
          cancel-text="取消"
          @confirm="resetStats"
        >
          <template #trigger>
            <Button
              variant="outline"
              class="gap-1.5"
            >
              <RotateCcw class="size-3.5" />
              清空
            </Button>
          </template>
        </Popconfirm>
      </div>

      <Button
        v-if="undoSnapshot"
        variant="secondary"
        class="w-full gap-1.5"
        @click="restoreLastCleared"
      >
        <Undo2 class="size-3.5" />
        撤销最近一次清空（{{ undoSnapshot.totalOpens }} 盒）
      </Button>

      <Separator />

      <div class="space-y-2.5">
        <div class="text-xs font-semibold text-foreground">手动记一笔</div>
        <div class="grid grid-cols-2 gap-2">
          <FormField
            v-model="manualUname"
            label="观众昵称"
            placeholder="例如：星野梦"
            class="min-w-0"
          />
          <FormField
            v-model="manualBoxName"
            label="盲盒名称"
            placeholder="例如：心动盲盒"
            class="min-w-0"
          />
          <FormField
            v-model="manualGiftName"
            label="开出礼物"
            placeholder="例如：告白气球"
            class="min-w-0"
          />
          <FormField
            label="数量"
            class="min-w-0"
          >
            <NumberField
              v-model="manualNum"
              :min="1"
              :max="999"
            />
          </FormField>
          <FormField
            label="单盒成本 (元)"
            class="min-w-0"
          >
            <NumberField
              v-model="manualBoxUnitCost"
              :min="0"
              :step="1"
            />
          </FormField>
          <FormField
            label="开出总价 (元)"
            class="min-w-0"
          >
            <NumberField
              v-model="manualTotalValue"
              :min="0"
              :step="1"
            />
          </FormField>
        </div>
        <Button
          variant="secondary"
          class="w-full gap-1.5"
          @click="submitManualPull"
        >
          <Plus class="size-3.5" />
          记入统计并触发飘字
        </Button>
      </div>
    </template>

    <template #preview>
      <MysteryBoxDisplay
        :channel-id="channelId"
        :user-id="account.id"
        inline-mode
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <FormField
          label="组件标题"
          :model-value="state.title"
          placeholder="盲盒盈亏统计"
          class="min-w-0"
          @update:model-value="(val) => updateStateDebounced({ title: String(val ?? '') })"
        />

        <FormField
          label="显示视图"
          class="min-w-0"
        >
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-2"
            :model-value="state.viewMode"
            @update:model-value="(val) => val && updateState({ viewMode: val as MysteryBoxViewMode })"
          >
            <ToggleGroupItem value="full">完整视图</ToggleGroupItem>
            <ToggleGroupItem value="compact">紧凑视图</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          label="视觉主题"
          class="min-w-0"
        >
          <Select
            :model-value="state.theme"
            @update:model-value="(val) => updateState({ theme: val as ObsWidgetTheme })"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in OBS_WIDGET_THEME_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField
          label="强调色"
          class="min-w-0"
        >
          <ColorPicker
            :model-value="state.accentColor"
            :show-alpha="false"
            :swatches="OBS_ACCENT_PRESETS"
            @update:model-value="(val) => updateState({ accentColor: val })"
          />
        </FormField>

        <FormField
          label="显示字体"
          class="min-w-0"
        >
          <GoogleFontPicker
            :model-value="state.fontFamily || null"
            :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
            @update:model-value="(val) => updateState({ fontFamily: val || '' })"
          />
        </FormField>

        <FormField
          label="回退单盒价格 (元)"
          description="当礼物未携带盲盒原价字段时使用此单价计算投入"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.fallbackBoxPrice"
            :min="0"
            :step="1"
            @update:model-value="(val) => updateStateDebounced({ fallbackBoxPrice: Math.max(0, Number(val) || 0) })"
          />
        </FormField>

        <FormField
          label="欧气大爆高亮阈值 (元)"
          description="单次开出礼物价值达到此金额且盈利时触发金色大爆横幅"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.highValueThresholdYuan ?? 50"
            :min="1"
            :step="10"
            @update:model-value="(val) => updateStateDebounced({ highValueThresholdYuan: Math.max(1, Number(val) || 50) })"
          />
        </FormField>

        <FormField
          label="定时播报欧皇/非酋间隔 (秒)"
          description="填 0 关闭自动播报；建议 30–60 秒"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.autoRotateRankSec ?? 0"
            :min="0"
            :max="600"
            :step="10"
            @update:model-value="(val) => updateStateDebounced({ autoRotateRankSec: Math.max(0, Number(val) || 0) })"
          />
        </FormField>

        <FormField
          label="盲盒名关键词过滤"
          description="多个关键词用逗号分隔；留空则自动匹配所有带盲盒字段的礼物"
          :model-value="state.boxKeywords"
          placeholder="留空匹配全部，或填：心动盲盒,星光盲盒"
          class="min-w-0"
          @update:model-value="(val) => updateStateDebounced({ boxKeywords: String(val ?? '') })"
        />

        <FormField
          label="弹幕自助查询关键词"
          description="观众发弹幕包含任一关键词时弹出个人战绩卡（8 秒冷却间隔）"
          :model-value="state.queryKeywords ?? ''"
          placeholder="查盲盒,欧非,我的盲盒"
          class="min-w-0"
          @update:model-value="(val) => updateStateDebounced({ queryKeywords: String(val ?? '') })"
        />

        <SettingRow
          title="显示欧皇榜 / 非酋榜"
          description="按个人累计净盈亏展示前 2 名欧皇与非酋"
          type="switch"
          variant="compact"
          :model-value="state.showRankings"
          @update:model-value="(val) => updateState({ showRankings: Boolean(val) })"
        />

        <SettingRow
          title="显示出货礼物统计"
          description="展示开出总价值最高的 4 种礼物数量与总额"
          type="switch"
          variant="compact"
          :model-value="state.showGiftStats"
          @update:model-value="(val) => updateState({ showGiftStats: Boolean(val) })"
        />

        <SettingRow
          title="浅色直播背景适配"
          description="浅色背景时自动切换高对比度卡片与暗色文字"
          type="switch"
          variant="compact"
          :model-value="Boolean(state.lightBackdrop)"
          @update:model-value="(val) => updateState({ lightBackdrop: Boolean(val) })"
        />
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
