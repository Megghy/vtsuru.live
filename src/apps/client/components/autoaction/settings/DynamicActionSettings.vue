<script setup lang="ts">
import { Clapperboard, Info, Send, Trash2 } from 'lucide-vue-next'

import type { ActionStep, TriggerType } from '@/apps/client/store/autoAction/types'
import { ActionType } from '@/apps/client/store/autoAction/types'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { SettingRow } from '@/shared/ui/setting-row'

import TemplateEditor from '../TemplateEditor.vue'

defineProps<{
  step: ActionStep
  triggerType: TriggerType
}>()
</script>

<template>
  <div class="space-y-3">
    <!-- 发布 B 站动态 -->
    <template v-if="step.actionType === ActionType.PUBLISH_DYNAMIC">
      <div class="space-y-2">
        <div class="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Send class="size-3.5 text-primary" />
          动态正文模板
        </div>
        <TemplateEditor
          :model-value="step.template ?? ''"
          :trigger-type="triggerType"
          placeholder="例如：正在直播《{{live.title}}》，快来直播间找我玩！"
          @update:model-value="step.template = $event"
        />
      </div>

      <SettingRow
        type="switch"
        variant="compact"
        title="发布后自动置顶"
        hint="将新发布的动态设为 B 站个人空间置顶动态"
        v-model="step.config.dynamicPinOnPublish"
      />
      <SettingRow
        type="switch"
        variant="compact"
        title="标记为本场开播动态"
        hint="勾选后可在下播规则中配合「删除开播动态」自动清理"
        v-model="step.config.dynamicRecordAsLivePost"
      />
    </template>

    <!-- 删除本场开播动态 -->
    <template v-else-if="step.actionType === ActionType.DELETE_LIVE_DYNAMIC">
      <Alert
        size="sm"
        variant="info"
      >
        <Info class="size-4" />
        <AlertDescription class="m-0 flex items-center gap-1.5">
          <Trash2 class="size-3.5 shrink-0" />
          自动删除最近一次发布并标记为「开播动态」的 B 站动态（使用主播号凭证执行）。
        </AlertDescription>
      </Alert>
    </template>

    <!-- 保存本地高光切片 -->
    <template v-else-if="step.actionType === ActionType.SAVE_STREAM_CLIP">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField
          label="回溯切片时长（秒）"
          hint="留空则使用切片录制器的默认时长"
        >
          <NumberField
            :model-value="step.config.clipDurationSeconds ?? 30"
            :min="5"
            :max="300"
            :step="5"
            @update:model-value="step.config.clipDurationSeconds = Number($event) || 30"
          />
        </FormField>

        <FormField
          label="切片文件标签"
          hint="用于生成本地切片文件名标识"
        >
          <Input
            v-model="step.config.clipLabel"
            placeholder="例如：高额SC / 精彩瞬间"
          />
        </FormField>
      </div>

      <Alert
        size="sm"
        variant="info"
      >
        <Clapperboard class="size-4" />
        <AlertDescription class="m-0">
          需先在直播工具中开启「本地流切片录制」缓冲。
        </AlertDescription>
      </Alert>
    </template>
  </div>
</template>
