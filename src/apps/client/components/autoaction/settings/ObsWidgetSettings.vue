<script setup lang="ts">
import { Play } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import { executeObsWidgetAutoAction } from '@/apps/client/store/autoAction/modules/obsWidget'
import type { ActionStep } from '@/apps/client/store/autoAction/types'
import {
  getObsWidgetActionOption,
  getObsWidgetComponentMeta,
  OBS_WIDGET_ACTION_CATALOG,
  type SupportedObsWidgetComponent,
} from '@/apps/obs-store/actions/obsWidgetActions'
import { ALERT_KIND_LIST, type AlertEventKind } from '@/apps/obs-store/components/alert-box/types'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

const props = defineProps<{ step: ActionStep }>()

const testing = ref(false)

const currentComponentId = computed<SupportedObsWidgetComponent>(() => {
  const fromAction = getObsWidgetActionOption(props.step.config.obsWidgetActionId)?.componentId
  if (fromAction) return fromAction
  const fromField = getObsWidgetComponentMeta(props.step.config.obsWidgetComponent)?.id
  return fromField ?? 'counter'
})

const currentComponentMeta = computed(
  () => getObsWidgetComponentMeta(currentComponentId.value) ?? OBS_WIDGET_ACTION_CATALOG[0],
)

const currentActionMeta = computed(() => {
  const found = getObsWidgetActionOption(props.step.config.obsWidgetActionId)
  if (found && found.componentId === currentComponentId.value) return found
  return currentComponentMeta.value.actions[0]
})

function handleComponentChange(nextComp: string) {
  const meta = getObsWidgetComponentMeta(nextComp)
  if (!meta) return
  props.step.config.obsWidgetComponent = meta.id
  const firstAction = meta.actions[0]
  if (firstAction) {
    props.step.config.obsWidgetActionId = firstAction.id
    if (firstAction.needsAmount) {
      props.step.config.obsWidgetAmount = firstAction.needsAmount.defaultValue
    }
  }
}

function handleActionChange(nextActionId: string) {
  const meta = getObsWidgetActionOption(nextActionId)
  if (!meta) return
  props.step.config.obsWidgetComponent = meta.componentId
  props.step.config.obsWidgetActionId = meta.id
  if (meta.needsAmount && props.step.config.obsWidgetAmount === undefined) {
    props.step.config.obsWidgetAmount = meta.needsAmount.defaultValue
  }
}

async function testRun() {
  if (testing.value) return
  testing.value = true
  try {
    if (!props.step.config.obsWidgetActionId && currentActionMeta.value) {
      props.step.config.obsWidgetActionId = currentActionMeta.value.id
      props.step.config.obsWidgetComponent = currentActionMeta.value.componentId
    }
    const res = await executeObsWidgetAutoAction(props.step.config)
    toast.success(res.summary)
  } catch (err) {
    toast.error(getClientErrorMessage(err, '执行 OBS 组件动作失败'))
  } finally {
    testing.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <FormField
        label="目标组件"
        class="min-w-0"
      >
        <Select
          :model-value="currentComponentId"
          @update:model-value="(v) => handleComponentChange(String(v ?? 'counter'))"
        >
          <SelectTrigger class="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="comp in OBS_WIDGET_ACTION_CATALOG"
              :key="comp.id"
              :value="comp.id"
            >
              {{ comp.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <FormField
        label="执行动作"
        class="min-w-0"
      >
        <Select
          :model-value="currentActionMeta?.id ?? ''"
          @update:model-value="(v) => handleActionChange(String(v ?? ''))"
        >
          <SelectTrigger class="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="act in currentComponentMeta.actions"
              :key="act.id"
              :value="act.id"
            >
              {{ act.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <FormField
        label="组件实例（频道）"
        class="min-w-0"
      >
        <Input
          :model-value="step.config.obsWidgetChannel ?? 'default'"
          placeholder="default"
          @update:model-value="(v) => (step.config.obsWidgetChannel = String(v ?? 'default'))"
        />
      </FormField>
    </div>

    <div
      v-if="currentActionMeta?.needsAmount || currentActionMeta?.needsLabel"
      class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
    >
      <FormField
        v-if="currentActionMeta?.needsAmount"
        :label="currentActionMeta.needsAmount.label"
        class="min-w-0"
      >
        <NumberField
          :model-value="step.config.obsWidgetAmount ?? currentActionMeta.needsAmount.defaultValue"
          :min="currentActionMeta.needsAmount.min"
          :max="currentActionMeta.needsAmount.max"
          @update:model-value="(v) => (step.config.obsWidgetAmount = Number(v))"
        />
      </FormField>

      <FormField
        v-if="currentActionMeta?.needsLabel"
        :label="currentActionMeta.needsLabel.label"
        class="min-w-0"
      >
        <Input
          :model-value="step.config.obsWidgetLabel ?? ''"
          :placeholder="currentActionMeta.needsLabel.placeholder"
          @update:model-value="(v) => (step.config.obsWidgetLabel = String(v ?? ''))"
        />
      </FormField>
    </div>

    <div
      v-if="currentActionMeta?.needsAlertFields"
      class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
    >
      <FormField
        label="播报类型"
        class="min-w-0"
      >
        <Select
          :model-value="step.config.obsWidgetAlertKind ?? 'gift'"
          @update:model-value="(v) => (step.config.obsWidgetAlertKind = String(v ?? 'gift') as AlertEventKind)"
        >
          <SelectTrigger class="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="item in ALERT_KIND_LIST"
              :key="item.kind"
              :value="item.kind"
            >
              {{ item.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </FormField>

      <FormField
        label="触发用户（支持 {{user.name}}）"
        class="min-w-0"
      >
        <Input
          :model-value="step.config.obsWidgetAlertUser ?? '{{user.name}}'"
          placeholder="{{user.name}}"
          @update:model-value="(v) => (step.config.obsWidgetAlertUser = String(v ?? ''))"
        />
      </FormField>

      <FormField
        label="播报内容 / 物品名"
        class="min-w-0"
      >
        <Input
          :model-value="step.config.obsWidgetLabel ?? ''"
          placeholder="如：{{gift.name}} 或 专属互动"
          @update:model-value="(v) => (step.config.obsWidgetLabel = String(v ?? ''))"
        />
      </FormField>

      <FormField
        label="补充说明（可选）"
        class="min-w-0"
      >
        <Input
          :model-value="step.config.obsWidgetAlertExtra ?? ''"
          placeholder="附加文字或留言"
          @update:model-value="(v) => (step.config.obsWidgetAlertExtra = String(v ?? ''))"
        />
      </FormField>
    </div>

    <div class="flex items-center justify-end pt-1 border-t">
      <Button
        size="xs"
        variant="secondary"
        class="gap-1"
        :disabled="testing"
        @click="testRun"
      >
        <Play class="size-3.5" />
        测试执行
      </Button>
    </div>
  </div>
</template>
