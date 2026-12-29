<script setup lang="ts">
import {
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import { getApiHistoryFans, getApiHistoryGuardsStats } from '@/api/generated/history/history'
import { EventDataTypes, GuardLevel } from '@/api/generated/model'
import { OBS_WIDGET_THEME_OPTIONS } from '@/apps/obs-store/components/shared/theme'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import { createEventDeduper, useObsBridge, useObsChannelParam } from '@/apps/obs-store/sync'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { fetchOfficialLiveStats } from '@/shared/services/officialLiveStats'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError } from '@/shared/utils'

import { useLiveTracking } from '../../sync/useLiveTracking'
import { useObsWorkbench } from '../../sync/previewContext'
import ObsLiveStatus from '../store/ObsLiveStatus.vue'
import GoalDisplay from './GoalDisplay.vue'
import { computeGoalEventDelta, formatDeltaSecondsLabel, getCountdownClockState } from './goalEngine'
import { DEFAULT_GOAL_STATE, SAMPLE_GOAL_TIME_RULES } from './types'
import type {
  GoalAction,
  GoalMetric,
  GoalMilestone,
  GoalMode,
  GoalState,
  GoalTheme,
  GoalTimeRule,
  GoalTimeRuleTrigger,
} from './types'

const account = useAccount()
const danmakuClient = useDanmakuClient()

const props = defineProps<{ channelId?: string }>()
const channelId = useObsChannelParam(() => props.channelId)

const autoTrackEvents = useLiveTracking('goal', channelId)
const isSyncingExternal = ref(false)
const eventDeduper = createEventDeduper(500)
const nowMs = ref(Date.now())
let clockTimer: ReturnType<typeof setInterval> | undefined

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
} = useObsBridge<GoalState, GoalAction>({
  componentId: 'goal',
  channelId,
  defaultState: DEFAULT_GOAL_STATE,
  role: 'controller',
})

function syncClockTimer() {
  const shouldTick = state.value.mode !== 'goal' && !state.value.countdownPaused
  if (shouldTick) {
    nowMs.value = Date.now()
    if (clockTimer === undefined) {
      clockTimer = setInterval(() => {
        nowMs.value = Date.now()
      }, 500)
    }
  } else if (clockTimer !== undefined) {
    clearInterval(clockTimer)
    clockTimer = undefined
  }
}

watch([() => state.value.mode, () => state.value.countdownPaused], syncClockTimer, { immediate: true })

const modeOptions: { label: string; value: GoalMode }[] = [
  { label: '目标+耐久', value: 'combo' },
  { label: '仅目标', value: 'goal' },
  { label: '仅耐久', value: 'subathon' },
]

const metricOptions: { label: string; value: GoalMetric; defaultUnit: string; defaultTitle: string }[] = [
  { label: '舰长人数', value: 'guard', defaultUnit: '舰', defaultTitle: '本月舰长目标' },
  { label: '礼物/SC/上舰金额 (元)', value: 'amount', defaultUnit: '元', defaultTitle: '本场营收目标' },
  { label: '指定单品礼物个数', value: 'gift_count', defaultUnit: '个', defaultTitle: '单品礼物收集目标' },
  { label: '粉丝数里程碑', value: 'fans', defaultUnit: '粉', defaultTitle: '粉丝里程碑目标' },
  { label: '本场点赞数', value: 'likes', defaultUnit: '赞', defaultTitle: '本场点赞目标' },
  { label: '仅手动增减', value: 'manual', defaultUnit: '', defaultTitle: '直播自定义目标' },
]

const clockState = computed(() => getCountdownClockState(state.value, nowMs.value))

function handleMetricChange(metric: GoalMetric) {
  const meta = metricOptions.find((m) => m.value === metric)
  updateState({
    metric,
    unit: meta?.defaultUnit ?? state.value.unit,
  })
}

function handleProgressDelta(amount: number) {
  const rawNext = Math.max(0, Number((state.value.current + amount).toFixed(2)))
  const next = state.value.allowOverflow
    ? rawNext
    : Math.min(state.value.target > 0 ? state.value.target : Infinity, rawNext)
  const label = amount > 0 ? `+${amount}${state.value.unit}` : `${amount}${state.value.unit}`
  updateState({
    current: next,
    lastDeltaTick: Date.now(),
    lastDeltaText: label,
  })
  sendAction({ type: 'DELTA_PROGRESS', amount, label })
}

function handleTimeDelta(seconds: number, isCrit = false) {
  const addMs = seconds * 1000
  const now = Date.now()
  const label = formatDeltaSecondsLabel(seconds, isCrit, Math.max(1, Number(state.value.critMultiplier ?? 2)))
  if (state.value.countdownPaused) {
    const rawNext = state.value.pausedRemainingMs + addMs
    const nextMs = state.value.overtimeMode ? rawNext : Math.max(0, rawNext)
    updateState({ pausedRemainingMs: nextMs, lastDeltaTick: now, lastDeltaText: label })
  } else if (state.value.overtimeMode) {
    const baseEnd = state.value.countdownEndAt || now
    updateState({ countdownEndAt: baseEnd + addMs, lastDeltaTick: now, lastDeltaText: label })
  } else {
    const baseEnd = Math.max(now, state.value.countdownEndAt || now)
    updateState({ countdownEndAt: Math.max(now, baseEnd + addMs), lastDeltaTick: now, lastDeltaText: label })
  }
  sendAction({ type: 'DELTA_TIME', seconds, label, isCrit })
}

function toggleCountdown() {
  const now = Date.now()
  if (state.value.countdownPaused) {
    const remaining = state.value.overtimeMode
      ? state.value.pausedRemainingMs
      : Math.max(0, state.value.pausedRemainingMs)
    updateState({
      countdownPaused: false,
      countdownEndAt: now + remaining,
    })
  } else {
    const rawRemaining = state.value.countdownEndAt - now
    const remaining = state.value.overtimeMode ? rawRemaining : Math.max(0, rawRemaining)
    updateState({
      countdownPaused: true,
      pausedRemainingMs: remaining,
    })
  }
}

function resetCountdown(minutes = 60) {
  const ms = minutes * 60 * 1000
  updateState({
    countdownPaused: true,
    pausedRemainingMs: ms,
    countdownEndAt: 0,
  })
}

async function syncRealMetricBaseline() {
  isSyncingExternal.value = true
  try {
    if (state.value.metric === 'guard') {
      const res = await getApiHistoryGuardsStats()
      if (res.code === 200 && res.data) {
        updateState({ current: res.data.totalCount ?? 0 })
        toast.success(`已同步当前总舰长数：${res.data.totalCount ?? 0}`)
      } else {
        toast.warning('未能获取到舰长统计数据')
      }
    } else if (state.value.metric === 'fans') {
      const res = await getApiHistoryFans()
      const list = res.code === 200 && Array.isArray(res.data) ? res.data : []
      const latest = list.length ? list[list.length - 1] : null
      if (latest) {
        updateState({ current: latest.count })
        toast.success(`已同步最新粉丝数：${latest.count}`)
      } else {
        toast.warning('暂无粉丝历史数据')
      }
    } else if (state.value.metric === 'likes') {
      const roomId = account.value.biliRoomId ?? 0
      const uid = account.value.biliId ?? 0
      if (!roomId) {
        toast.warning('请先在账号中绑定 B站直播间')
        return
      }
      const stats = await fetchOfficialLiveStats(roomId, uid)
      if (stats.totalLikes !== null) {
        updateState({ current: stats.totalLikes })
        toast.success(`已同步本场累计点赞：${stats.totalLikes}`)
      } else {
        toast.warning('当前未获取到本场点赞数据')
      }
    }
  } catch (err) {
    toast.error(formatUserError('同步失败', err))
  } finally {
    isSyncingExternal.value = false
  }
}

const canSyncBaseline = computed(
  () => state.value.metric === 'guard' || state.value.metric === 'fans' || state.value.metric === 'likes',
)

// 里程碑编辑
function addMilestone() {
  const list = [...(state.value.milestones ?? [])]
  const nextTarget =
    list.length > 0 ? Math.max(...list.map((m) => m.target)) + 10 : Math.max(10, Math.round(state.value.target / 2))
  list.push({
    id: `ms-${Date.now()}`,
    target: nextTarget,
    label: '解锁新福利',
  })
  updateState({ milestones: list })
}

function updateMilestone(index: number, patch: Partial<GoalMilestone>, debounced = false) {
  const list = [...(state.value.milestones ?? [])]
  if (!list[index]) return
  list[index] = { ...list[index], ...patch }
  if (debounced) {
    updateStateDebounced({ milestones: list })
  } else {
    updateState({ milestones: list })
  }
}

function removeMilestone(index: number) {
  const list = [...(state.value.milestones ?? [])]
  list.splice(index, 1)
  updateState({ milestones: list })
}

// 规则化加减时编辑
function addTimeRule() {
  const list = [...(state.value.timeRules ?? [])]
  list.push({
    id: `rule-${Date.now()}`,
    enabled: true,
    label: '自定义规则',
    trigger: 'gift',
    keyword: '',
    minYuan: 1,
    deltaSeconds: 60,
    multiplyByCount: true,
  })
  updateState({ timeRules: list })
}

function updateTimeRule(index: number, patch: Partial<GoalTimeRule>, debounced = false) {
  const list = [...(state.value.timeRules ?? [])]
  if (!list[index]) return
  list[index] = { ...list[index], ...patch }
  if (debounced) {
    updateStateDebounced({ timeRules: list })
  } else {
    updateState({ timeRules: list })
  }
}

function removeTimeRule(index: number) {
  const list = [...(state.value.timeRules ?? [])]
  list.splice(index, 1)
  updateState({ timeRules: list })
}

function loadSampleRules() {
  updateState({ timeRules: structuredClone(SAMPLE_GOAL_TIME_RULES) })
  toast.success('已载入常用加减时规则模板')
}

function handleIncomingEvent(event: EventModel) {
  if (!autoTrackEvents.value) return
  if (
    event.type !== EventDataTypes.Guard &&
    event.type !== EventDataTypes.Gift &&
    event.type !== EventDataTypes.SC &&
    event.type !== EventDataTypes.Like &&
    event.type !== EventDataTypes.Follow
  ) {
    return
  }
  const key = event.eventId || `${event.type}:${event.uid}:${event.time}:${event.price}`
  if (eventDeduper.hasOrAdd(key)) return

  const res = computeGoalEventDelta(state.value, {
    type: event.type,
    priceYuan: event.price ?? 0,
    guardLevel: event.guard_level,
    num: event.num ?? 1,
    giftName: event.msg,
  })
  if (!res) return
  updateState(res.patch)
  if (res.addedSeconds !== 0) {
    sendAction({ type: 'DELTA_TIME', seconds: res.addedSeconds, label: res.deltaText, isCrit: res.isCrit })
  } else {
    sendAction({ type: 'DELTA_PROGRESS', amount: res.addedProgress, label: res.deltaText })
  }
}

function simulateEvent(kind: 'guard' | 'sc' | 'gift' | 'like' | 'deduct' | 'crit') {
  if (kind === 'deduct') {
    handleTimeDelta(-180, false)
    toast.success('已模拟触发减时：-3m')
    return
  }
  if (kind === 'crit') {
    const mult = Math.max(2, Number(state.value.critMultiplier ?? 2))
    handleTimeDelta(300 * mult, true)
    toast.success(`已模拟触发暴击加时：×${mult}`)
    return
  }

  const payload =
    kind === 'guard'
      ? { type: EventDataTypes.Guard, priceYuan: 198, guardLevel: GuardLevel.Jianzhang, num: 1 }
      : kind === 'sc'
        ? { type: EventDataTypes.SC, priceYuan: 30, num: 1 }
        : kind === 'gift'
          ? { type: EventDataTypes.Gift, priceYuan: 5.2, num: 5, giftName: state.value.targetGiftName || '小花花' }
          : { type: EventDataTypes.Like, priceYuan: 0, num: 10 }

  const res = computeGoalEventDelta(state.value, payload)
  if (!res) {
    toast.info('当前模式与追踪维度下此事件不触发推进')
    return
  }
  updateState(res.patch)
  if (res.addedSeconds !== 0) {
    sendAction({ type: 'DELTA_TIME', seconds: res.addedSeconds, label: res.deltaText, isCrit: res.isCrit })
  } else {
    sendAction({ type: 'DELTA_PROGRESS', amount: res.addedProgress, label: res.deltaText })
  }
  toast.success(`已模拟触发: ${res.deltaText}`)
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
    const payload =
      kind === 'guard'
        ? { type: EventDataTypes.Guard, priceYuan: 198, guardLevel: GuardLevel.Jianzhang, num: 1 }
        : kind === 'sc'
          ? { type: EventDataTypes.SC, priceYuan: 30, num: 1 }
          : kind === 'gift'
            ? { type: EventDataTypes.Gift, priceYuan: 10, num: 1, giftName: state.value.targetGiftName || '小花花' }
            : kind === 'follow'
              ? { type: EventDataTypes.Follow, priceYuan: 0, num: 1 }
              : kind === 'like'
                ? { type: EventDataTypes.Like, priceYuan: 0, num: 10 }
                : null
    if (!payload) return false
    const res = computeGoalEventDelta(state.value, payload)
    if (!res) {
      toast.info('当前模式与追踪维度下此事件不触发推进')
      return false
    }
    updateState(res.patch)
    if (res.addedSeconds !== 0) {
      sendAction({ type: 'DELTA_TIME', seconds: res.addedSeconds, label: res.deltaText, isCrit: res.isCrit })
    } else {
      sendAction({ type: 'DELTA_PROGRESS', amount: res.addedProgress, label: res.deltaText })
    }
  }
}

onUnmounted(() => {
  if (workbench) workbench.simulate = undefined
  if (clockTimer !== undefined) clearInterval(clockTimer)
  danmakuClient.offEvent('all', handleIncomingEvent)
})
</script>

<template>
  <ObsWidgetWorkbench
    component-id="goal"
    title="目标进度与规则化加班机"
    version="v2.0"
    obs-path="/obs-store/goal"
    recommended-size="460 × 170 px"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="180"
    @update:channel-id="channelId = $event"
    @retry="retry"
  >
    <template #controls>
      <ObsLiveStatus />
      <SettingRow
        title="自动追踪直播间事件"
        description="实时响应上舰 / 礼物 / SC / 点赞 / 关注"
        variant="none"
      >
        <Switch
          :model-value="autoTrackEvents"
          @update:model-value="(val: boolean) => (autoTrackEvents = val)"
        />
      </SettingRow>

      <!-- 进度快捷控制 -->
      <div
        v-if="state.mode !== 'subathon'"
        class="space-y-2 rounded-md border border-border bg-background p-3"
      >
        <div class="flex-between text-xs">
          <span class="text-muted-foreground">当前进度</span>
          <span class="font-mono font-semibold tabular-nums">
            {{ state.current }} / {{ state.target }} {{ state.unit }}
          </span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <Button
            variant="brand"
            size="xs"
            class="gap-1"
            @click="handleProgressDelta(1)"
          >
            <Plus class="size-3.5" />
            +1
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="handleProgressDelta(5)"
          >
            +5
          </Button>
          <Button
            size="xs"
            variant="outline"
            :disabled="state.current <= 0"
            class="gap-1"
            @click="handleProgressDelta(-1)"
          >
            <Minus class="size-3.5" />
            -1
          </Button>
          <Popconfirm
            title="确定清零当前进度？"
            ok-text="清零"
            @confirm="updateState({ current: 0 })"
          >
            <Button
              size="xs"
              variant="outline"
              class="gap-1"
            >
              <RotateCcw class="size-3.5" />
              清零
            </Button>
          </Popconfirm>
          <Button
            v-if="canSyncBaseline"
            size="xs"
            variant="secondary"
            :disabled="isSyncingExternal"
            class="gap-1 ml-auto"
            @click="syncRealMetricBaseline"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': isSyncingExternal }"
            />
            同步当前真实值
          </Button>
        </div>
      </div>

      <!-- 耐久倒计时控制 -->
      <div
        v-if="state.mode !== 'goal'"
        class="space-y-2 rounded-md border border-border bg-background p-3"
      >
        <div class="flex-between text-xs">
          <div class="flex items-center gap-1.5">
            <span class="text-muted-foreground">耐久倒计时</span>
            <Badge
              v-if="clockState.isOvertime"
              variant="secondary"
              size="xs"
            >
              已超时正计
            </Badge>
          </div>
          <span class="font-mono font-bold text-sm tabular-nums">{{ clockState.formatted }}</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <Button
            size="xs"
            :variant="state.countdownPaused ? 'brand' : 'secondary'"
            class="gap-1"
            @click="toggleCountdown"
          >
            <Play
              v-if="state.countdownPaused"
              class="size-3.5"
            />
            <Pause
              v-else
              class="size-3.5"
            />
            {{ state.countdownPaused ? '开始' : '暂停' }}
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="handleTimeDelta(300)"
          >
            +5分
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="handleTimeDelta(600)"
          >
            +10分
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="handleTimeDelta(-300)"
          >
            -5分
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="resetCountdown(60)"
          >
            重置1h
          </Button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 pt-1">
        <span class="text-[11px] text-muted-foreground">模拟测试:</span>
        <Button
          size="xs"
          variant="outline"
          @click="simulateEvent('guard')"
        >
          +1 舰长
        </Button>
        <Button
          size="xs"
          variant="outline"
          @click="simulateEvent('sc')"
        >
          ￥30 SC
        </Button>
        <Button
          size="xs"
          variant="outline"
          @click="simulateEvent('gift')"
        >
          单品礼物×5
        </Button>
        <Button
          v-if="state.mode !== 'goal'"
          size="xs"
          variant="outline"
          @click="simulateEvent('deduct')"
        >
          减时 -3m
        </Button>
        <Button
          v-if="state.mode !== 'goal'"
          size="xs"
          variant="outline"
          class="gap-1"
          @click="simulateEvent('crit')"
        >
          <Sparkles class="size-3" />
          暴击加时
        </Button>
      </div>
    </template>

    <template #preview>
      <GoalDisplay
        :channel-id="channelId"
        :user-id="account.id"
        inline-mode
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <FormField
          label="显示模式"
          class="min-w-0"
        >
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-3"
            :model-value="state.mode"
            @update:model-value="(v) => v && updateState({ mode: v as GoalMode })"
          >
            <ToggleGroupItem
              v-for="opt in modeOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          v-if="state.mode !== 'subathon'"
          label="进度追踪维度"
          class="min-w-0"
        >
          <Select
            :model-value="state.metric"
            @update:model-value="(v) => handleMetricChange(v as GoalMetric)"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in metricOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField
          label="视觉主题"
          class="min-w-0"
        >
          <Select
            :model-value="state.theme"
            @update:model-value="(v) => updateState({ theme: v as GoalTheme })"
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
          label="主标题"
          class="min-w-0"
        >
          <Input
            :model-value="state.title"
            @update:model-value="(v) => updateStateDebounced({ title: String(v) })"
          />
        </FormField>

        <FormField
          label="副标题"
          class="min-w-0"
        >
          <Input
            :model-value="state.subtitle"
            @update:model-value="(v) => updateStateDebounced({ subtitle: String(v) })"
          />
        </FormField>

        <FormField
          label="强调色"
          class="min-w-0"
        >
          <ColorPicker
            :model-value="state.accentColor"
            @update:model-value="(v) => updateState({ accentColor: v })"
          />
        </FormField>

        <FormField
          v-if="state.mode !== 'subathon' && state.metric === 'gift_count'"
          label="目标礼物名称关键词"
          description="留空则统计所有礼物个数"
          class="min-w-0"
        >
          <Input
            :model-value="state.targetGiftName"
            placeholder="例如：小花花"
            @update:model-value="(v) => updateStateDebounced({ targetGiftName: String(v) })"
          />
        </FormField>

        <FormField
          v-if="state.mode !== 'subathon'"
          label="目标值"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.target"
            :min="1"
            @update:model-value="(v) => updateState({ target: v ?? 1 })"
          />
        </FormField>

        <FormField
          v-if="state.mode !== 'subathon'"
          label="单位文案 (如 舰 / 元 / 个)"
          class="min-w-0"
        >
          <Input
            :model-value="state.unit"
            @update:model-value="(v) => updateStateDebounced({ unit: String(v) })"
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

        <template v-if="state.mode !== 'goal'">
          <FormField
            label="每 1 元默认加钟 (秒)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.secondsPerYuan"
              :min="0"
              @update:model-value="(v) => updateState({ secondsPerYuan: v ?? 0 })"
            />
          </FormField>

          <FormField
            label="舰长默认加钟 (秒)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.secondsPerJianzhang"
              :min="0"
              @update:model-value="(v) => updateState({ secondsPerJianzhang: v ?? 0 })"
            />
          </FormField>

          <FormField
            label="提督默认加钟 (秒)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.secondsPerTidu"
              :min="0"
              @update:model-value="(v) => updateState({ secondsPerTidu: v ?? 0 })"
            />
          </FormField>

          <FormField
            label="总督默认加钟 (秒)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.secondsPerZongdu"
              :min="0"
              @update:model-value="(v) => updateState({ secondsPerZongdu: v ?? 0 })"
            />
          </FormField>

          <FormField
            label="暴击触发概率 (%)"
            description="0 表示关闭暴击"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.critChance ?? 0"
              :min="0"
              :max="100"
              @update:model-value="(v) => updateState({ critChance: v ?? 0 })"
            />
          </FormField>

          <FormField
            label="暴击倍率 (×)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.critMultiplier ?? 2"
              :min="1.5"
              :max="5"
              :step="0.5"
              @update:model-value="(v) => updateState({ critMultiplier: v ?? 2 })"
            />
          </FormField>

          <FormField
            label="归零提示文案"
            class="min-w-0"
          >
            <Input
              :model-value="state.zeroBannerText ?? ''"
              placeholder="倒计时已结束"
              @update:model-value="(v) => updateStateDebounced({ zeroBannerText: String(v) })"
            />
          </FormField>
        </template>
      </div>

      <!-- 规则化加减时表 -->
      <template v-if="state.mode !== 'goal'">
        <Separator />

        <div class="space-y-3">
          <div class="flex-between flex-wrap gap-2">
            <div>
              <div class="text-xs font-semibold text-foreground">规则化加减时映射表</div>
              <div class="text-[11px] text-muted-foreground">
                命中规则时优先按规则计算（支持填负数实现送特定礼物减时）；未命中则回退上方默认换算
              </div>
            </div>
            <div class="flex items-center gap-1.5">
              <Button
                size="xs"
                variant="secondary"
                @click="loadSampleRules"
              >
                载入示例规则
              </Button>
              <Button
                size="xs"
                variant="outline"
                class="gap-1"
                @click="addTimeRule"
              >
                <Plus class="size-3.5" />
                新增规则
              </Button>
            </div>
          </div>

          <div
            v-if="state.timeRules?.length"
            class="space-y-2"
          >
            <div
              v-for="(rule, idx) in state.timeRules"
              :key="rule.id"
              class="rounded-md border border-border bg-card/60 p-2.5 space-y-2"
            >
              <div class="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                <div class="md:col-span-2 min-w-0">
                  <Select
                    :model-value="rule.trigger"
                    @update:model-value="(v) => updateTimeRule(idx, { trigger: v as GoalTimeRuleTrigger })"
                  >
                    <SelectTrigger class="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gift">礼物</SelectItem>
                      <SelectItem value="sc">SC</SelectItem>
                      <SelectItem value="guard">上舰</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div
                  v-if="rule.trigger === 'gift'"
                  class="md:col-span-3 min-w-0"
                >
                  <Input
                    :model-value="rule.keyword ?? ''"
                    placeholder="礼物名关键词（空=任意）"
                    @update:model-value="(v) => updateTimeRule(idx, { keyword: String(v) }, true)"
                  />
                </div>
                <div
                  v-else-if="rule.trigger === 'guard'"
                  class="md:col-span-3 min-w-0"
                >
                  <Select
                    :model-value="String(rule.guardLevel ?? 0)"
                    @update:model-value="(v) => updateTimeRule(idx, { guardLevel: Number(v) as 0 | 1 | 2 | 3 })"
                  >
                    <SelectTrigger class="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">全部等级</SelectItem>
                      <SelectItem value="3">仅舰长</SelectItem>
                      <SelectItem value="2">仅提督</SelectItem>
                      <SelectItem value="1">仅总督</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div
                  v-else
                  class="md:col-span-3 min-w-0"
                >
                  <Input
                    :model-value="rule.label"
                    placeholder="规则名称"
                    @update:model-value="(v) => updateTimeRule(idx, { label: String(v) }, true)"
                  />
                </div>

                <div class="md:col-span-2 min-w-0">
                  <NumberField
                    :model-value="rule.minYuan ?? 0"
                    :min="0"
                    :step="1"
                    @update:model-value="(v) => updateTimeRule(idx, { minYuan: v ?? 0 })"
                  />
                </div>

                <div class="md:col-span-3 min-w-0">
                  <NumberField
                    :model-value="rule.deltaSeconds"
                    :min="-86400"
                    :max="86400"
                    :step="30"
                    @update:model-value="(v) => updateTimeRule(idx, { deltaSeconds: v ?? 0 })"
                  />
                </div>

                <div class="md:col-span-2 flex items-center justify-end gap-1.5">
                  <Switch
                    :model-value="rule.enabled"
                    @update:model-value="(v: boolean) => updateTimeRule(idx, { enabled: v })"
                  />
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="删除加减时规则"
                    @click="removeTimeRule(idx)"
                  >
                    <Trash2 class="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                  门槛 {{ rule.minYuan ?? 0 }} 元 · 变动
                  <strong :class="rule.deltaSeconds >= 0 ? 'text-emerald-500' : 'text-sky-500'">
                    {{ formatDeltaSecondsLabel(rule.deltaSeconds) }}
                  </strong>
                </span>
                <div class="flex items-center gap-2">
                  <span>按数量翻倍</span>
                  <Switch
                    :model-value="rule.multiplyByCount !== false"
                    @update:model-value="(v: boolean) => updateTimeRule(idx, { multiplyByCount: v })"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <template v-if="state.mode !== 'subathon'">
        <Separator />

        <!-- 阶段里程碑配置 -->
        <div class="space-y-3">
          <div class="flex-between gap-2">
            <div>
              <div class="text-xs font-semibold text-foreground">阶段里程碑节点</div>
              <div class="text-[11px] text-muted-foreground">在进度条上标记阶段福利，自动预告下一个待解锁节点</div>
            </div>
            <div class="flex items-center gap-2">
              <Switch
                :model-value="state.showMilestones"
                @update:model-value="(v: boolean) => updateState({ showMilestones: v })"
              />
              <Button
                size="xs"
                variant="outline"
                class="gap-1"
                @click="addMilestone"
              >
                <Plus class="size-3.5" />
                添加阶段
              </Button>
            </div>
          </div>

          <div
            v-if="state.showMilestones && state.milestones?.length"
            class="space-y-2"
          >
            <div
              v-for="(ms, idx) in state.milestones"
              :key="ms.id"
              class="grid grid-cols-12 gap-2 items-center"
            >
              <div class="col-span-3 min-w-0">
                <NumberField
                  :model-value="ms.target"
                  :min="1"
                  @update:model-value="(v) => updateMilestone(idx, { target: v ?? 1 })"
                />
              </div>
              <div class="col-span-8 min-w-0">
                <Input
                  :model-value="ms.label"
                  placeholder="阶段解锁福利文案"
                  @update:model-value="(v) => updateMilestone(idx, { label: String(v) }, true)"
                />
              </div>
              <div class="col-span-1 flex justify-end">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="删除阶段里程碑"
                  @click="removeMilestone(idx)"
                >
                  <Trash2 class="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <Separator />

      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <SettingRow
          title="浅色直播背景适配"
          description="启用后自动切换高对比度暗色文字与边框"
          variant="card"
        >
          <Switch
            :model-value="Boolean(state.lightBackdrop)"
            @update:model-value="(v: boolean) => updateState({ lightBackdrop: v })"
          />
        </SettingRow>

        <SettingRow
          v-if="state.mode !== 'goal'"
          title="归零后转为超时正计时"
          description="倒计时结束后继续累计 +HH:MM:SS"
          variant="card"
        >
          <Switch
            :model-value="Boolean(state.overtimeMode)"
            @update:model-value="(v: boolean) => updateState({ overtimeMode: v })"
          />
        </SettingRow>

        <SettingRow
          v-if="state.mode !== 'goal'"
          title="归零提示音"
          variant="card"
        >
          <Switch
            :model-value="state.zeroSoundEnabled !== false"
            @update:model-value="(v: boolean) => updateState({ zeroSoundEnabled: v })"
          />
        </SettingRow>

        <SettingRow
          v-if="state.mode !== 'subathon'"
          title="显示完成百分比"
          variant="card"
        >
          <Switch
            :model-value="state.showPercent"
            @update:model-value="(v: boolean) => updateState({ showPercent: v })"
          />
        </SettingRow>

        <SettingRow
          v-if="state.mode !== 'subathon'"
          title="允许超出目标值"
          description="关闭后达到目标值即封顶不再累计"
          variant="card"
        >
          <Switch
            :model-value="state.allowOverflow"
            @update:model-value="(v: boolean) => updateState({ allowOverflow: v })"
          />
        </SettingRow>

        <SettingRow
          title="OBS 端独立接收事件"
          description="关闭控制台后，已登录的 OBS 画面仍可继续计数"
          variant="card"
        >
          <Switch
            :model-value="state.directTrackOnObs"
            @update:model-value="(v: boolean) => updateState({ directTrackOnObs: v })"
          />
        </SettingRow>
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
