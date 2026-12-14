<script setup lang="ts">
import type { AutoActionRule } from '@/apps/client/store/autoAction/types'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'

const props = defineProps<{
  rule: AutoActionRule
}>()

if (!props.rule.triggerConfig.scFilterMode) {
  props.rule.triggerConfig.scFilterMode = 'none'
}

const scFilterModeOptions = [
  { label: '不过滤（全部 SC）', value: 'none' },
  { label: '按价格区间过滤', value: 'price' },
]
</script>

<template>
  <div
    v-if="rule.triggerType === TriggerType.SUPER_CHAT"
    class="sc-trigger-settings space-y-3"
  >
    <FormField
      v-model="rule.triggerConfig.scFilterMode"
      type="select"
      label="SC 过滤模式"
      :options="scFilterModeOptions"
    />

    <FormField
      v-if="rule.triggerConfig.scFilterMode === 'price'"
      label="SC 金额区间 (元)"
    >
      <div class="flex items-center gap-2">
        <NumberField
          :model-value="rule.triggerConfig.scMinPrice"
          :min="0"
          placeholder="最低 (如 30)"
          class="flex-1"
          @update:model-value="rule.triggerConfig.scMinPrice = $event"
        />
        <span class="text-xs text-muted-foreground">至</span>
        <NumberField
          :model-value="rule.triggerConfig.scMaxPrice"
          :min="0"
          placeholder="不限上限"
          class="flex-1"
          @update:model-value="rule.triggerConfig.scMaxPrice = $event"
        />
      </div>
    </FormField>
  </div>
</template>
