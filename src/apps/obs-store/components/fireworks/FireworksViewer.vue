<script setup lang="ts">
import {
  PartyPopper,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  Type,
  Volume2,
} from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import type { EventModel } from '@/api/client-types'
import ObsLiveStatus from '@/apps/obs-store/components/store/ObsLiveStatus.vue'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import {
  createEventDeduper,
  getGuardLevelLabel,
  useObsBridge,
  useObsChannelParam,
} from '@/apps/obs-store/sync'
import { useLiveTracking } from '@/apps/obs-store/sync/useLiveTracking'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Progress } from '@/shared/ui/progress'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { useObsWorkbench } from '../../sync/previewContext'

import FireworksDisplay from './FireworksDisplay.vue'
import {
  DEFAULT_FIREWORKS_STATE,
  FIREWORKS_PALETTE_OPTIONS,
  FIREWORKS_PARTICLE_TEXT_PRESETS,
} from './types'
import type {
  FireworksAction,
  FireworksLaunchPayload,
  FireworksPaletteId,
  FireworksState,
  FireworksTriggerMode,
  FireworksViewerNode,
} from './types'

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
} = useObsBridge<FireworksState, FireworksAction>({
  componentId: 'fireworks',
  channelId,
  defaultState: DEFAULT_FIREWORKS_STATE,
  role: 'controller',
})

const autoListen = useLiveTracking('fireworks', channelId)
const displayRef = ref<InstanceType<typeof FireworksDisplay> | null>(null)
const controlTab = ref<'trigger' | 'countdown'>('trigger')
const eventDeduper = createEventDeduper(400)

const progressPct = computed(() => {
  const total = state.value.sessionTotalYuan ?? 0
  if (state.value.triggerMode === 'cumulative') {
    const target = Math.max(1, state.value.cumulativeTargetYuan || 500)
    return Math.min(100, Math.round((total / target) * 100))
  }
  if (state.value.triggerMode === 'recurring') {
    const step = Math.max(1, state.value.recurringStepYuan || 100)
    return Math.min(100, Math.round(((total % step) / step) * 100))
  }
  return 0
})

function recordNode(node: FireworksViewerNode) {
  const list = state.value.recentNodes ?? []
  const filtered = list.filter((n) => n.user !== node.user)
  void updateState({ recentNodes: [node, ...filtered].slice(0, 12) })
}

function dispatchLaunch(payload: FireworksLaunchPayload) {
  displayRef.value?.launchPayload(payload)
  if (account.value.id) {
    sendAction({ type: 'LAUNCH', payload })
  }
}

function handleSingleTest() {
  dispatchLaunch({
    id: `sim-fw-${Date.now()}`,
    user: '星海领航员',
    badge: '舰长',
    guardLevel: 3,
    itemName: '璀璨烟花',
    count: 1,
    price: Math.max(50, state.value.minSingleYuan || 50),
    message: '愿今晚星光璀璨',
    burstCount: 1,
    timestamp: Date.now(),
  })
}

function handleSalvoTest() {
  displayRef.value?.launchSalvo(6)
  if (account.value.id) {
    sendAction({ type: 'SALVO', count: 6 })
  }
}

function handleCountdownTest() {
  displayRef.value?.startCountdown(10)
  if (account.value.id) {
    sendAction({ type: 'START_COUNTDOWN', seconds: 10 })
  }
  toast.success('已启动 10 秒节点倒计时演示')
}

function handleTextTest() {
  displayRef.value?.spawnParticleText(state.value.particleText)
  if (account.value.id) {
    sendAction({ type: 'SHOW_PARTICLE_TEXT', text: state.value.particleText })
  }
}

function handleClear() {
  displayRef.value?.clearAll()
  if (account.value.id) {
    sendAction({ type: 'CLEAR' })
  }
}

function handleResetTotal() {
  void updateState({ sessionTotalYuan: 0 })
  toast.success('已重置本场累计金额')
}

function processIncomingEvent(
  kind: 'gift' | 'sc' | 'guard',
  event: EventModel,
) {
  if (!autoListen.value) return
  if (kind === 'gift' && !state.value.enableGift) return
  if (kind === 'sc' && !state.value.enableSc) return
  if (kind === 'guard' && !state.value.enableGuard) return

  const price = Number(event.price ?? 0)
  if (kind === 'gift' && state.value.ignoreFreeGift && price <= 0) return

  const key = event.eventId || `fw-${kind}:${event.uid}:${event.time}:${price}`
  if (eventDeduper.hasOrAdd(key)) return

  const user = event.uname || '神秘观众'
  const guardLevel = event.guard_level || 0
  const badge =
    guardLevel > 0
      ? getGuardLevelLabel(guardLevel)
      : event.fans_medal_level
        ? `${event.fans_medal_level}级粉丝`
        : undefined
  const itemName =
    kind === 'guard' ? getGuardLevelLabel(guardLevel || 3) : kind === 'sc' ? '醒目留言 SC' : event.msg || '礼物'

  recordNode({
    id: `node-${event.uid || key}`,
    user,
    avatar: event.uface || undefined,
    badge,
    guardLevel: guardLevel || undefined,
  })

  const prevTotal = state.value.sessionTotalYuan ?? 0
  const nextTotal = prevTotal + Math.max(0, price)
  void updateState({ sessionTotalYuan: nextTotal })

  const mode = state.value.triggerMode
  if (mode === 'single') {
    if (kind !== 'guard' && price < (state.value.minSingleYuan ?? 0)) return
    const burstCount = guardLevel === 1 ? 5 : guardLevel === 2 ? 3 : price >= 520 ? 4 : price >= 100 ? 2 : 1
    dispatchLaunch({
      id: key,
      user,
      avatar: event.uface || undefined,
      badge,
      guardLevel: guardLevel || undefined,
      itemName,
      count: event.num || 1,
      price,
      message: kind === 'sc' ? event.msg || '' : undefined,
      burstCount,
      timestamp: Date.now(),
    })
    return
  }

  if (mode === 'cumulative') {
    const target = Math.max(1, state.value.cumulativeTargetYuan || 500)
    if (prevTotal < target && nextTotal >= target) {
      displayRef.value?.launchSalvo(7)
      displayRef.value?.spawnParticleText(state.value.particleText)
      if (account.value.id) {
        sendAction({ type: 'SALVO', count: 7 })
        sendAction({ type: 'SHOW_PARTICLE_TEXT', text: state.value.particleText })
      }
    }
    return
  }

  if (mode === 'recurring') {
    const step = Math.max(1, state.value.recurringStepYuan || 100)
    const prevBucket = Math.floor(prevTotal / step)
    const nextBucket = Math.floor(nextTotal / step)
    if (nextBucket > prevBucket) {
      dispatchLaunch({
        id: key,
        user,
        avatar: event.uface || undefined,
        badge,
        guardLevel: guardLevel || undefined,
        itemName: `达成每满 ¥${step}`,
        count: nextBucket,
        price,
        burstCount: 3,
        timestamp: Date.now(),
      })
    }
  }
}

const onGift = (e: EventModel) => processIncomingEvent('gift', e)
const onSc = (e: EventModel) => processIncomingEvent('sc', e)
const onGuard = (e: EventModel) => processIncomingEvent('guard', e)

function unbindDanmaku() {
  danmakuClient.offEvent('gift', onGift)
  danmakuClient.offEvent('sc', onSc)
  danmakuClient.offEvent('guard', onGuard)
}

watch(
  autoListen,
  async (enabled) => {
    if (enabled) {
      danmakuClient.onEvent('gift', onGift)
      danmakuClient.onEvent('sc', onSc)
      danmakuClient.onEvent('guard', onGuard)
      try {
        await danmakuClient.ensureOpenlive()
      } catch {
        toast.warning('请先在弹幕机或中控台连接直播间以接收实时事件')
      }
    } else {
      unbindDanmaku()
    }
  },
  { immediate: true },
)

const workbench = useObsWorkbench()
if (workbench) {
  workbench.simulate = (kind) => {
    if (kind === 'gift' || kind === 'sc' || kind === 'guard') {
      dispatchLaunch({
        id: `sim-fw-${Date.now()}`,
        user: '测试观众',
        badge: kind === 'guard' ? '舰长' : undefined,
        guardLevel: kind === 'guard' ? 3 : 0,
        itemName: kind === 'guard' ? '舰长' : kind === 'sc' ? '醒目留言 SC' : '璀璨烟花',
        count: 1,
        price: kind === 'guard' ? 198 : kind === 'sc' ? 30 : 10,
        message: kind === 'sc' ? '祝直播顺利' : '',
        burstCount: kind === 'guard' ? 3 : 1,
        timestamp: Date.now(),
      })
    }
  }
}

onUnmounted(() => {
  if (workbench) workbench.simulate = undefined
  unbindDanmaku()
})
</script>

<template>
  <ObsWidgetWorkbench
    component-id="fireworks"
    title="礼物与节点烟花"
    version="v1.0"
    obs-path="/obs-store/fireworks"
    recommended-size="1920 × 1080 px"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="300"
    @update:channel-id="(val) => (channelId = val)"
    @retry="retry"
  >
    <template #controls>
      <ObsLiveStatus />
      <SettingRow
        v-model="autoListen"
        type="switch"
        variant="card"
        title="自动监听礼物 / SC / 大航海"
        description="全屏透明画布，无烟花时完全隐形不挡画面"
      />

      <div class="space-y-2">
        <div class="flex-between">
          <span class="text-xs font-semibold text-foreground">一键测试</span>
          <Button variant="ghost" size="xs" class="gap-1 text-muted-foreground" @click="handleClear">
            <Trash2 class="size-3.5" />
            清屏
          </Button>
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleSingleTest">
            <Sparkles class="size-3.5 text-amber-500" />
            单发礼花
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleSalvoTest">
            <PartyPopper class="size-3.5 text-rose-500" />
            盛大齐放
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleCountdownTest">
            <Timer class="size-3.5 text-sky-500" />
            10 秒倒计时
          </Button>
          <Button variant="outline" size="xs" class="gap-1 justify-start" @click="handleTextTest">
            <Type class="size-3.5 text-emerald-500" />
            粒子文字直显
          </Button>
        </div>
      </div>

      <Separator />

      <Tabs v-model="controlTab" class="w-full">
        <TabsList size="xs" class="grid w-full grid-cols-2 mb-2.5">
          <TabsTrigger value="trigger">触发模式与门槛</TabsTrigger>
          <TabsTrigger value="countdown">节点倒计时与文字</TabsTrigger>
        </TabsList>

        <TabsContent value="trigger" class="space-y-3">
          <FormField label="触发模式" class="min-w-0">
            <ToggleGroup
              type="single"
              class="w-full grid grid-cols-3"
              :model-value="state.triggerMode"
              @update:model-value="(val) => val && updateState({ triggerMode: val as FireworksTriggerMode })"
            >
              <ToggleGroupItem value="single">单次触发</ToggleGroupItem>
              <ToggleGroupItem value="cumulative">累计齐放</ToggleGroupItem>
              <ToggleGroupItem value="recurring">循环每满</ToggleGroupItem>
            </ToggleGroup>
          </FormField>

          <FormField
            v-if="state.triggerMode === 'single'"
            label="单次最低金额 (¥)"
            class="min-w-0"
          >
            <NumberField
              :model-value="state.minSingleYuan"
              :min="0"
              :max="50000"
              :step="5"
              @update:model-value="(val) => updateState({ minSingleYuan: val ?? 10 })"
            />
          </FormField>

          <div v-else class="space-y-2 rounded-md border border-border bg-card p-2.5">
            <div class="flex-between text-[11px]">
              <span class="text-muted-foreground tabular-nums">
                本场累计 ¥{{ (state.sessionTotalYuan ?? 0).toFixed(0) }}
              </span>
              <Button variant="ghost" size="xs" class="gap-1" @click="handleResetTotal">
                <RotateCcw class="size-3" />
                重置累计
              </Button>
            </div>
            <Progress :model-value="progressPct" />
            <FormField
              :label="state.triggerMode === 'cumulative' ? '累计齐放目标 (¥)' : '每满循环金额 (¥)'"
              class="min-w-0"
            >
              <NumberField
                v-if="state.triggerMode === 'cumulative'"
                :model-value="state.cumulativeTargetYuan"
                :min="10"
                :max="500000"
                :step="50"
                @update:model-value="(val) => updateState({ cumulativeTargetYuan: val ?? 500 })"
              />
              <NumberField
                v-else
                :model-value="state.recurringStepYuan"
                :min="10"
                :max="50000"
                :step="20"
                @update:model-value="(val) => updateState({ recurringStepYuan: val ?? 100 })"
              />
            </FormField>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <SettingRow
              type="switch"
              variant="compact"
              title="礼物"
              :model-value="state.enableGift"
              @change="(val: boolean) => updateState({ enableGift: val })"
            />
            <SettingRow
              type="switch"
              variant="compact"
              title="SC"
              :model-value="state.enableSc"
              @change="(val: boolean) => updateState({ enableSc: val })"
            />
            <SettingRow
              type="switch"
              variant="compact"
              title="大航海"
              :model-value="state.enableGuard"
              @change="(val: boolean) => updateState({ enableGuard: val })"
            />
          </div>
          <SettingRow
            type="switch"
            variant="compact"
            title="忽略免费礼物（0 元）"
            :model-value="state.ignoreFreeGift"
            @change="(val: boolean) => updateState({ ignoreFreeGift: val })"
          />
        </TabsContent>

        <TabsContent value="countdown" class="space-y-3">
          <FormField label="定时节点时间（留空仅手动演示）" class="min-w-0">
            <Input
              :model-value="state.targetTimeIso"
              placeholder="例如 2027-01-01T00:00:00"
              @update:model-value="(val) => updateStateDebounced({ targetTimeIso: String(val) })"
            />
          </FormField>

          <FormField label="倒计时标题" class="min-w-0">
            <Input
              :model-value="state.countdownLabel"
              placeholder="例如 新年倒计时 / 生日快乐"
              @update:model-value="(val) => updateStateDebounced({ countdownLabel: String(val) })"
            />
          </FormField>

          <FormField label="归零金色粒子文字" class="min-w-0">
            <Input
              :model-value="state.particleText"
              placeholder="HAPPY 2027"
              @update:model-value="(val) => updateStateDebounced({ particleText: String(val) })"
            />
          </FormField>

          <div class="flex flex-wrap gap-1.5">
            <Button
              v-for="preset in FIREWORKS_PARTICLE_TEXT_PRESETS"
              :key="preset"
              variant="outline"
              size="xs"
              @click="updateState({ particleText: preset })"
            >
              {{ preset }}
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </template>

    <template #stage-actions>
      <Button variant="outline" size="xs" class="gap-1" @click="displayRef?.playTestSound()">
        <Volume2 class="size-3.5" />
        音效测试
      </Button>
    </template>

    <template #preview>
      <FireworksDisplay
        ref="displayRef"
        :channel-id="channelId"
        :user-id="account.id"
        inline-mode
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <FormField label="烟花主题色盘" class="min-w-0 md:col-span-2">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-5"
            :model-value="state.palette"
            @update:model-value="(val) => val && updateState({ palette: val as FireworksPaletteId })"
          >
            <ToggleGroupItem
              v-for="opt in FIREWORKS_PALETTE_OPTIONS"
              :key="opt.id"
              :value="opt.id"
            >
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField label="铭牌停留时长 (秒)" class="min-w-0">
          <NumberField
            :model-value="state.nameplateDurationSec"
            :min="2"
            :max="15"
            :step="1"
            @update:model-value="(val) => updateState({ nameplateDurationSec: val ?? 5 })"
          />
        </FormField>

        <FormField
          label="粒子规模"
          :extra="`${(state.particleScale ?? 1).toFixed(1)}×`"
          class="min-w-0"
        >
          <Slider
            :model-value="[state.particleScale ?? 1]"
            :min="0.5"
            :max="1.8"
            :step="0.1"
            @update:model-value="(val) => val?.[0] !== undefined && updateState({ particleScale: val[0] })"
          />
        </FormField>

        <FormField
          label="尾迹长度"
          :extra="`${Math.round((state.trailLength ?? 0.72) * 100)}%`"
          class="min-w-0"
        >
          <Slider
            :model-value="[state.trailLength ?? 0.72]"
            :min="0.2"
            :max="0.95"
            :step="0.05"
            @update:model-value="(val) => val?.[0] !== undefined && updateState({ trailLength: val[0] })"
          />
        </FormField>

        <FormField label="烟花音效音量" :extra="`${state.soundVolume}%`" class="min-w-0">
          <Slider
            :model-value="[state.soundVolume]"
            :min="0"
            :max="100"
            :step="5"
            :disabled="!state.playSound"
            @update:model-value="(val) => val?.[0] !== undefined && updateState({ soundVolume: val[0] })"
          />
        </FormField>

        <FormField label="铭牌与粒子文字字体" class="min-w-0">
          <GoogleFontPicker
            :model-value="state.fontFamily || null"
            :extra-options="SYSTEM_CHINESE_FONT_OPTIONS"
            :show-preview="false"
            @update:model-value="(val) => updateState({ fontFamily: val || '' })"
          />
        </FormField>

        <div class="grid grid-cols-2 gap-2 md:col-span-2">
          <SettingRow
            type="switch"
            variant="compact"
            title="显示观众专属铭牌"
            :model-value="state.showNameplate"
            @change="(val: boolean) => updateState({ showNameplate: val })"
          />
          <SettingRow
            type="switch"
            variant="compact"
            title="升空与绽放音效"
            :model-value="state.playSound"
            @change="(val: boolean) => updateState({ playSound: val })"
          />
        </div>
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
