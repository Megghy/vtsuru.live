<script setup lang="ts">
import { RotateCcw, UserCheck } from 'lucide-vue-next'
import { computed } from 'vue'

import { getActionMeta } from '@/apps/client/store/autoAction/registry'
import type { ActionStep, TriggerType } from '@/apps/client/store/autoAction/types'
import { ActionType, OBS_ACTION_TYPES, VTS_ACTION_TYPES } from '@/apps/client/store/autoAction/types'
import { useBiliAccountManager } from '@/apps/client/store/useBiliAccountManager'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import TemplateEditor from './TemplateEditor.vue'
import AudioSettings from './settings/AudioSettings.vue'
import BanUserSettings from './settings/BanUserSettings.vue'
import CallRuleSettings from './settings/CallRuleSettings.vue'
import DynamicActionSettings from './settings/DynamicActionSettings.vue'
import NotificationActionSettings from './settings/NotificationActionSettings.vue'
import ObsSettings from './settings/ObsSettings.vue'
import ObsWidgetSettings from './settings/ObsWidgetSettings.vue'
import PngtuberSettings from './settings/PngtuberSettings.vue'
import VtsSettings from './settings/VtsSettings.vue'

const props = defineProps<{
  step: ActionStep
  triggerType: TriggerType
  simpleMode?: boolean
  currentRuleId?: string
}>()

const accountManager = useBiliAccountManager()
const meta = computed(() => getActionMeta(props.step.actionType))

const isBiliMessageAction = computed(
  () => props.step.actionType === ActionType.SEND_DANMAKU || props.step.actionType === ActionType.SEND_PRIVATE_MSG,
)

const isNotificationAction = computed(
  () =>
    props.step.actionType === ActionType.SEND_NOTIFICATION ||
    props.step.actionType === ActionType.OBS_NOTIFY ||
    props.step.actionType === ActionType.SPEAK_TTS ||
    props.step.actionType === ActionType.SEND_WEBHOOK,
)

const isDynamicOrClipAction = computed(
  () =>
    props.step.actionType === ActionType.PUBLISH_DYNAMIC ||
    props.step.actionType === ActionType.DELETE_LIVE_DYNAMIC ||
    props.step.actionType === ActionType.SAVE_STREAM_CLIP,
)

const isVtsAction = computed(() => VTS_ACTION_TYPES.has(props.step.actionType))
const isObsAction = computed(() => OBS_ACTION_TYPES.has(props.step.actionType))

const accountOptions = computed(() => {
  const opts = [
    { label: '跟随全局路由（默认）', value: 'global' },
    { label: '强制主播主号', value: 'main' },
  ]
  for (const acc of accountManager.accounts) {
    if (acc.id === accountManager.mainAccount?.id) continue
    const label = acc.alias ? `${acc.name} (${acc.alias})` : acc.name || acc.id
    opts.push({ label: `小号：${label}`, value: acc.id })
  }
  return opts
})
</script>

<template>
  <div class="space-y-3">
    <!-- 弹幕 / 私信 -->
    <template v-if="isBiliMessageAction">
      <FormField :label="step.actionType === ActionType.SEND_DANMAKU ? '弹幕话术（每行一条）' : '私信正文（每行一条）'">
        <TemplateEditor
          :model-value="step.template ?? ''"
          :trigger-type="triggerType"
          :placeholder="
            step.actionType === ActionType.SEND_DANMAKU
              ? '输入回复内容，支持多行随机/顺序发送与 {{变量}}'
              : '输入私信内容，支持 {{user.name}} / {{guard.giftCode}} 等变量'
          "
          @update:model-value="step.template = $event"
        />
      </FormField>

      <div
        class="grid grid-cols-1 gap-2.5 pt-1"
        :class="simpleMode ? '' : 'sm:grid-cols-2'"
      >
        <FormField label="多行话术发送方式">
          <ToggleGroup
            type="single"
            class="w-full grid grid-cols-2"
            :model-value="step.config.templateMode ?? 'random'"
            @update:model-value="(v) => v && (step.config.templateMode = v as 'random' | 'sequential')"
          >
            <ToggleGroupItem value="random">随机抽取</ToggleGroupItem>
            <ToggleGroupItem value="sequential">按行轮询</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <FormField
          v-if="!simpleMode"
          label="发送账号"
        >
          <Select
            :model-value="step.accountId || 'global'"
            @update:model-value="(v) => (step.accountId = String(v ?? 'global'))"
          >
            <SelectTrigger class="w-full">
              <div class="flex items-center gap-1.5 truncate">
                <UserCheck class="size-3.5 text-muted-foreground shrink-0" />
                <SelectValue />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in accountOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>
    </template>

    <!-- 通知 / OBS 浮窗 / TTS / Webhook -->
    <NotificationActionSettings
      v-else-if="isNotificationAction"
      :step="step"
      :trigger-type="triggerType"
    />

    <!-- 独立音效 -->
    <AudioSettings
      v-else-if="step.actionType === ActionType.PLAY_AUDIO"
      :step="step"
    />

    <!-- PNGtuber -->
    <PngtuberSettings
      v-else-if="step.actionType === ActionType.PNGTUBER_EXPRESSION"
      :step="step"
    />

    <!-- OBS 商店组件联动 -->
    <ObsWidgetSettings
      v-else-if="step.actionType === ActionType.OBS_WIDGET_ACTION"
      :step="step"
    />

    <!-- VTS -->
    <VtsSettings
      v-else-if="isVtsAction"
      :step="step"
    />

    <!-- OBS -->
    <ObsSettings
      v-else-if="isObsAction"
      :step="step"
      :trigger-type="triggerType"
    />

    <!-- 场控禁言 -->
    <BanUserSettings
      v-else-if="step.actionType === ActionType.BAN_USER"
      :step="step"
    />

    <!-- 动态 / 切片 -->
    <DynamicActionSettings
      v-else-if="isDynamicOrClipAction"
      :step="step"
      :trigger-type="triggerType"
    />

    <!-- 调用其他规则 -->
    <CallRuleSettings
      v-else-if="step.actionType === ActionType.CALL_RULE"
      :step="step"
      :current-rule-id="currentRuleId"
    />

    <!-- 自动还原倒计时（仅高级模式且支持还原的 VTS / OBS 动作显示） -->
    <div
      v-if="!simpleMode && meta.supportsAutoRevert"
      class="flex items-center justify-between gap-3 pt-2.5 border-t border-border/60"
    >
      <div class="flex items-center gap-1.5 text-xs text-muted-foreground">
        <RotateCcw class="size-3.5 text-primary" />
        <span>自动还原（秒，0 表示不还原）</span>
      </div>
      <NumberField
        :model-value="step.autoRevertSeconds ?? 0"
        :min="0"
        :max="600"
        :step="1"
        class="w-28"
        @update:model-value="step.autoRevertSeconds = Math.max(0, Number($event ?? 0))"
      />
    </div>
  </div>
</template>
