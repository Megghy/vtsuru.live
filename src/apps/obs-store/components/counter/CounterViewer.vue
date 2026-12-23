<script setup lang="ts">
import { ExternalLink, Minus, Plus, RotateCcw } from 'lucide-vue-next'
import { onActivated, onDeactivated, onUnmounted } from 'vue'

import { useAccount } from '@/api/account'
import { OBS_WIDGET_THEME_OPTIONS } from '@/apps/obs-store/components/shared/theme'
import ObsWidgetWorkbench from '@/apps/obs-store/components/store/ObsWidgetWorkbench.vue'
import { useObsBridge, useObsChannelParam } from '@/apps/obs-store/sync'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { SYSTEM_CHINESE_FONT_OPTIONS } from '@/shared/questionDisplayPresets'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import CounterDisplay from './CounterDisplay.vue'
import { DEFAULT_COUNTER_STATE } from './types'
import type { CounterAction, CounterState, CounterTheme } from './types'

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
} = useObsBridge<CounterState, CounterAction>({
  componentId: 'counter',
  channelId,
  defaultState: DEFAULT_COUNTER_STATE,
  role: 'controller',
})

function handleIncrement(amount = 1) {
  const newCount = state.value.count + amount
  updateState({ count: newCount })
  sendAction({ type: 'INCREMENT', amount })
}

function handleDecrement(amount = 1) {
  const newCount = Math.max(0, state.value.count - amount)
  updateState({ count: newCount })
  sendAction({ type: 'DECREMENT', amount })
}

function handleReset() {
  updateState({ count: 0 })
  sendAction({ type: 'RESET' })
}

function openPopoutWindow() {
  if (typeof window === 'undefined') return
  const url = `/obs-store/counter-manage?channel=${encodeURIComponent(channelId.value)}`
  window.open(url, 'VtsuruCounterPopout', 'width=420,height=600,menubar=no,toolbar=no,location=no,status=no')
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const target = e.target as HTMLElement | null
  if (target) {
    const tag = target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'SELECT') return
    if (target.isContentEditable || target.closest('[contenteditable="true"]')) return
  }

  if (e.key === '+' || e.key === '=' || e.key === ' ') {
    e.preventDefault()
    handleIncrement(1)
  } else if (e.key === '-' || e.key === '_') {
    e.preventDefault()
    handleDecrement(1)
  }
}

function activateKeyboard() {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeyDown)
  }
}

function deactivateKeyboard() {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeyDown)
  }
}

onActivated(activateKeyboard)
onDeactivated(deactivateKeyboard)
onUnmounted(deactivateKeyboard)
activateKeyboard()
</script>

<template>
  <ObsWidgetWorkbench
    component-id="counter"
    title="挑战与直播计数器"
    obs-path="/obs-store/counter"
    recommended-size="360 × 140 px"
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
      <div class="flex-between text-[11px] text-muted-foreground">
        <span>实时操作盘</span>
        <span>快捷键：Space / + 加一，- 减一</span>
      </div>

      <div class="rounded-lg border border-border bg-background px-4 py-3 flex items-center justify-between gap-3">
        <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground truncate">
          {{ state.prefix || 'DEATHS' }}
        </span>
        <div class="flex items-baseline gap-1.5 shrink-0 tabular-nums">
          <span class="text-4xl font-black font-mono text-brand leading-none">{{ state.count }}</span>
          <span
            v-if="state.target > 0"
            class="text-lg font-semibold text-muted-foreground"
          >
            / {{ state.target }}
          </span>
          <span
            v-if="state.suffix"
            class="text-sm font-semibold text-muted-foreground"
          >
            {{ state.suffix }}
          </span>
        </div>
      </div>

      <div class="grid grid-cols-5 gap-2">
        <Button
          variant="brand"
          class="col-span-2 h-10 font-semibold gap-1.5"
          @click="handleIncrement(1)"
        >
          <Plus class="size-4" />
          +1
        </Button>

        <Button
          variant="outline"
          class="h-10 font-semibold"
          @click="handleIncrement(5)"
        >
          +5
        </Button>

        <Button
          variant="outline"
          class="h-10 font-semibold gap-1"
          :disabled="state.count <= 0"
          @click="handleDecrement(1)"
        >
          <Minus class="size-4" />
          -1
        </Button>

        <Popconfirm
          title="确定将计数器归零？"
          ok-text="归零"
          @confirm="handleReset"
        >
          <Button
            variant="outline"
            class="h-10 font-semibold gap-1"
            :disabled="state.count === 0"
            aria-label="归零"
          >
            <RotateCcw class="size-4" />
          </Button>
        </Popconfirm>
      </div>

      <FormField
        label="直接设定数值"
        class="min-w-0"
      >
        <NumberField
          :model-value="state.count"
          :min="0"
          class="w-full"
          @update:model-value="updateState({ count: $event ?? 0 })"
        />
      </FormField>
    </template>

    <template #stage-actions>
      <SimpleTooltip content="在新窗口打开独立控制台">
        <Button
          variant="outline"
          class="gap-1"
          @click="openPopoutWindow"
        >
          <ExternalLink class="size-3.5" />
          独立控制台
        </Button>
      </SimpleTooltip>
    </template>

    <template #preview>
      <CounterDisplay
        :channel-id="channelId"
        :user-id="account.id"
        :inline-mode="true"
      />
    </template>

    <template #settings>
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        <FormField
          label="标题文本"
          class="min-w-0"
        >
          <Input
            :model-value="state.title"
            placeholder="例如：艾尔登法环 死亡挑战"
            @update:model-value="updateStateDebounced({ title: String($event) })"
          />
        </FormField>

        <FormField
          label="前缀小标"
          class="min-w-0"
        >
          <Input
            :model-value="state.prefix"
            placeholder="例如：DEATHS / WINS"
            @update:model-value="updateStateDebounced({ prefix: String($event) })"
          />
        </FormField>

        <FormField
          label="后缀单位"
          class="min-w-0"
        >
          <Input
            :model-value="state.suffix"
            placeholder="例如：次 / 胜"
            @update:model-value="updateStateDebounced({ suffix: String($event) })"
          />
        </FormField>

        <FormField
          label="目标数值 (0 为不设限)"
          class="min-w-0"
        >
          <NumberField
            :model-value="state.target"
            :min="0"
            class="w-full"
            @update:model-value="updateState({ target: $event ?? 0 })"
          />
        </FormField>

        <FormField
          label="视觉主题"
          class="min-w-0"
        >
          <Select
            :model-value="state.theme"
            @update:model-value="updateState({ theme: $event as CounterTheme })"
          >
            <SelectTrigger class="w-full">
              <SelectValue placeholder="选择风格" />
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
          label="强调高亮色"
          class="min-w-0"
        >
          <ColorPicker
            :model-value="state.accentColor"
            @update:model-value="updateState({ accentColor: $event })"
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

        <SettingRow
          type="switch"
          variant="compact"
          title="显示目标进度条"
          :model-value="state.showProgress"
          class="self-end"
          @update:model-value="updateState({ showProgress: Boolean($event) })"
        />
      </div>
    </template>
  </ObsWidgetWorkbench>
</template>
