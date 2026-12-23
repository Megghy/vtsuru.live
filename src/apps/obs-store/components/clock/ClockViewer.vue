<script setup lang="ts">
import { ExternalLink, Pause, Play, RotateCcw, X } from 'lucide-vue-next'
import { computed } from 'vue'

import { useAccount } from '@/api/account'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import { useObsBridge, useObsChannelParam } from '@/apps/obs-store/sync'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import ClockDisplay from './ClockDisplay.vue'
import {
  computeTimerElapsedMs,
  MILLISECOND_SUPPORTED_THEMES,
  TRANSPARENT_CLOCK_THEMES,
} from './clockPresentation'
import { CLOCK_THEME_PRESETS, DEFAULT_CLOCK_STATE } from './types'
import type { ClockAction, ClockMode, ClockState } from './types'

const props = defineProps<{ channelId?: string }>()
const account = useAccount()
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
} = useObsBridge<ClockState, ClockAction>({
  componentId: 'clock',
  channelId,
  defaultState: DEFAULT_CLOCK_STATE,
  role: 'controller',
})

const supportsMilliseconds = computed(() => MILLISECOND_SUPPORTED_THEMES.has(state.value.theme))
const isTransparentTheme = computed(() => TRANSPARENT_CLOCK_THEMES.has(state.value.theme))

const modeOptions: { label: string; value: ClockMode }[] = [
  { label: '实时时钟', value: 'clock' },
  { label: '开播倒计时', value: 'countdown' },
  { label: '正计时 / 速通', value: 'stopwatch' },
]

function openPopoutWindow() {
  if (typeof window === 'undefined') return
  window.open(
    `/manage/obs-store?component=clock&channel=${encodeURIComponent(channelId.value)}`,
    'VtsuruClockPopout',
    'width=440,height=680,menubar=no,toolbar=no,location=no,status=no',
  )
}

function toggleTimer() {
  const now = Date.now()
  if (state.value.timerRunning) {
    const elapsed = computeTimerElapsedMs(state.value, now)
    updateState({
      timerRunning: false,
      timerStartTime: 0,
      timerElapsed: elapsed,
    })
    sendAction({ type: 'PAUSE_TIMER', elapsed })
  } else {
    updateState({
      timerRunning: true,
      timerStartTime: now,
    })
    sendAction({ type: 'START_TIMER', timestamp: now })
  }
}

function resetTimer() {
  updateState({
    timerRunning: false,
    timerStartTime: 0,
    timerElapsed: 0,
  })
  sendAction({ type: 'RESET_TIMER' })
}

function quickSetMinutes(mins: number) {
  const seconds = mins * 60
  updateState({
    countdownDuration: seconds,
    timerRunning: false,
    timerStartTime: 0,
    timerElapsed: 0,
  })
  sendAction({ type: 'SET_COUNTDOWN', seconds })
}

function handleCountdownDurationChange(nextVal: number | undefined) {
  const nextSeconds = Math.max(5, Math.round(nextVal ?? 300))
  if (state.value.timerRunning) {
    const now = Date.now()
    const elapsed = computeTimerElapsedMs(state.value, now)
    const clampedElapsed = Math.min(elapsed, nextSeconds * 1000)
    updateState({
      countdownDuration: nextSeconds,
      timerStartTime: now,
      timerElapsed: clampedElapsed,
    })
    return
  }
  updateState({
    countdownDuration: nextSeconds,
    timerElapsed: Math.min(state.value.timerElapsed, nextSeconds * 1000),
  })
}

function quickAdjustCountdown(deltaSeconds: number) {
  const now = Date.now()
  const elapsed = computeTimerElapsedMs(state.value, now)
  const remainMs = Math.max(0, state.value.countdownDuration * 1000 - elapsed)
  const nextRemainMs = Math.max(0, remainMs + deltaSeconds * 1000)
  const nextDuration = Math.max(5, Math.round((elapsed + nextRemainMs) / 1000))
  if (state.value.timerRunning) {
    updateState({
      countdownDuration: nextDuration,
      timerStartTime: now,
      timerElapsed: Math.min(elapsed, nextDuration * 1000),
    })
  } else {
    updateState({
      countdownDuration: nextDuration,
      timerElapsed: Math.min(elapsed, nextDuration * 1000),
    })
  }
  sendAction({ type: 'QUICK_ADD_TIME', seconds: deltaSeconds })
}
</script>

<template>
  <ObsWidgetWorkbench
    component-id="clock"
    title="时钟与倒计时"
    obs-path="/obs-store/clock"
    recommended-size="420 × 160 px"
    :channel-id="channelId"
    :is-syncing="isSyncing"
    :last-sync-error="lastSyncError"
    :has-pending-changes="hasPendingChanges"
    :current-hash="currentHash"
    :stage-min-height="200"
    @update:channel-id="channelId = $event"
    @retry="retry"
  >
    <template #controls>
      <FormField label="运行模式">
        <ToggleGroup
          type="single"
          class="w-full grid grid-cols-3"
          :model-value="state.mode"
          @update:model-value="(v) => v && updateState({ mode: v as ClockMode })"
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

      <!-- 计时器控制（仅倒计时 / 正计时模式） -->
      <div
        v-if="state.mode !== 'clock'"
        class="rounded-md border border-border bg-background p-3 space-y-2.5"
      >
        <div class="flex-between text-xs">
          <span class="font-semibold text-foreground">计时器控制</span>
          <span class="text-[11px] text-muted-foreground">{{ state.timerRunning ? '计时进行中' : '已暂停' }}</span>
        </div>

        <div
          v-if="state.mode === 'countdown'"
          class="flex flex-wrap items-center gap-1.5"
        >
          <span class="text-[11px] text-muted-foreground">预设:</span>
          <Button
            v-for="mins in [3, 5, 10, 15, 30]"
            :key="mins"
            variant="outline"
            size="xs"
            @click="quickSetMinutes(mins)"
          >
            {{ mins }}m
          </Button>
        </div>

        <div
          v-if="state.mode === 'countdown'"
          class="flex flex-wrap items-center gap-1.5"
        >
          <span class="text-[11px] text-muted-foreground">微调:</span>
          <Button
            variant="outline"
            size="xs"
            @click="quickAdjustCountdown(60)"
          >
            +1m
          </Button>
          <Button
            variant="outline"
            size="xs"
            @click="quickAdjustCountdown(300)"
          >
            +5m
          </Button>
          <Button
            variant="outline"
            size="xs"
            @click="quickAdjustCountdown(-60)"
          >
            -1m
          </Button>
        </div>

        <div class="grid grid-cols-3 gap-2">
          <Button
            :variant="state.timerRunning ? 'destructive' : 'brand'"
            class="col-span-2 gap-1.5 font-semibold"
            @click="toggleTimer"
          >
            <Pause
              v-if="state.timerRunning"
              class="size-4"
            />
            <Play
              v-else
              class="size-4"
            />
            {{ state.timerRunning ? '暂停计时' : '开始计时' }}
          </Button>

          <Button
            variant="outline"
            class="gap-1.5 font-semibold"
            @click="resetTimer"
          >
            <RotateCcw class="size-4" />
            重置
          </Button>
        </div>

        <FormField
          v-if="state.mode === 'countdown'"
          label="自定义总时长 (秒)"
        >
          <NumberField
            :model-value="state.countdownDuration"
            :min="5"
            :step="30"
            class="w-full"
            @update:model-value="handleCountdownDurationChange"
          />
        </FormField>
      </div>

      <!-- 外观形态选择器 -->
      <div class="space-y-2">
        <div class="text-xs font-semibold text-foreground">
          时钟外观形态 ({{ CLOCK_THEME_PRESETS.length }} 款)
        </div>
        <div class="grid grid-cols-2 gap-1.5 max-h-[280px] overflow-y-auto scrollbar-thin pr-0.5">
          <Button
            v-for="preset in CLOCK_THEME_PRESETS"
            :key="preset.id"
            variant="outline"
            class="h-auto p-2 flex flex-col items-stretch text-left font-normal gap-0.5 transition-colors"
            :class="state.theme === preset.id ? 'border-brand bg-brand-soft/60' : 'bg-background'"
            @click="updateState({ theme: preset.id })"
          >
            <div class="flex items-center justify-between gap-1 min-w-0">
              <span class="text-xs font-semibold text-foreground truncate">{{ preset.name }}</span>
            </div>
            <div class="text-[10px] text-muted-foreground truncate">
              {{ preset.tag }}
            </div>
          </Button>
        </div>
      </div>
    </template>

    <template #stage-actions>
      <SimpleTooltip content="在新窗口打开独立控制台">
        <Button
          variant="outline"
          size="xs"
          class="gap-1"
          @click="openPopoutWindow"
        >
          <ExternalLink class="size-3.5" />
          独立控制台
        </Button>
      </SimpleTooltip>
    </template>

    <template #preview>
      <ClockDisplay
        :channel-id="channelId"
        :user-id="account.id"
        :inline-mode="true"
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <FormField
          label="强调发光色"
          class="min-w-0"
        >
          <ColorPicker
            :model-value="state.accentColor"
            :show-alpha="false"
            @update:model-value="updateState({ accentColor: $event })"
          />
        </FormField>

        <FormField
          label="文字颜色"
          class="min-w-0"
        >
          <div class="flex items-center gap-1.5">
            <ColorPicker
              class="flex-1 min-w-0"
              :model-value="state.textColor || null"
              :show-alpha="false"
              placeholder="遵循主题默认"
              @update:model-value="updateState({ textColor: $event })"
            />
            <SimpleTooltip
              v-if="state.textColor"
              content="恢复主题默认文字色"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="恢复默认文字色"
                @click="updateState({ textColor: '' })"
              >
                <X class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </FormField>

        <FormField
          label="外壳背景底色"
          :description="isTransparentTheme ? '当前纯透明主题不适用背景色' : undefined"
          class="min-w-0"
        >
          <div class="flex items-center gap-1.5">
            <ColorPicker
              class="flex-1 min-w-0"
              :model-value="state.bgColor || null"
              :disabled="isTransparentTheme"
              :show-alpha="false"
              placeholder="遵循主题默认"
              @update:model-value="updateState({ bgColor: $event })"
            />
            <SimpleTooltip
              v-if="state.bgColor && !isTransparentTheme"
              content="恢复主题默认背景色"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="恢复默认背景色"
                @click="updateState({ bgColor: '' })"
              >
                <X class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </FormField>

        <FormField
          label="背景不透明度"
          :extra="`${state.bgOpacity}%`"
          :description="isTransparentTheme ? '当前纯透明主题不适用透明度' : undefined"
          class="min-w-0"
        >
          <Slider
            :model-value="[state.bgOpacity]"
            :min="0"
            :max="100"
            :step="5"
            :disabled="isTransparentTheme"
            @update:model-value="(val) => val?.[0] !== undefined && updateState({ bgOpacity: val[0] })"
          />
        </FormField>

        <FormField
          label="自定义字体"
          description="留空遵循当前时钟风格字体"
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
          label="副标 / 标题文本"
          class="min-w-0"
        >
          <Input
            :model-value="state.title"
            placeholder="例如：LIVE NOW"
            @update:model-value="updateStateDebounced({ title: String($event) })"
          />
        </FormField>

        <FormField
          v-if="state.mode === 'countdown'"
          label="倒计时结束文案"
          class="min-w-0"
        >
          <Input
            :model-value="state.timerEndText"
            placeholder="例如：LIVE STARTED"
            @update:model-value="updateStateDebounced({ timerEndText: String($event) })"
          />
        </FormField>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        <template v-if="state.mode === 'clock'">
          <SettingRow
            title="24小时制"
            variant="compact"
            type="switch"
            :model-value="state.is24Hour"
            @update:model-value="updateState({ is24Hour: Boolean($event) })"
          />
          <SettingRow
            title="显示秒数"
            variant="compact"
            type="switch"
            :model-value="state.showSeconds"
            @update:model-value="updateState({ showSeconds: Boolean($event) })"
          />
          <SettingRow
            title="显示日期"
            variant="compact"
            type="switch"
            :model-value="state.showDate"
            @update:model-value="updateState({ showDate: Boolean($event) })"
          />
          <SettingRow
            title="显示星期"
            variant="compact"
            type="switch"
            :model-value="state.showDayOfWeek"
            @update:model-value="updateState({ showDayOfWeek: Boolean($event) })"
          />
        </template>

        <SettingRow
          v-if="state.mode === 'countdown'"
          title="显示倒计时进度条"
          variant="compact"
          type="switch"
          :model-value="state.showProgress"
          @update:model-value="updateState({ showProgress: Boolean($event) })"
        />

        <SettingRow
          title="显示毫秒"
          :description="supportsMilliseconds ? undefined : '仅复古电子表、赛博战术、纯字极简无框支持'"
          variant="compact"
          type="switch"
          :disabled="!supportsMilliseconds"
          :model-value="state.showMilliseconds"
          @update:model-value="updateState({ showMilliseconds: Boolean($event) })"
        />
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
