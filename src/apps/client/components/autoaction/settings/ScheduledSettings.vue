<script setup lang="ts">
import { computed } from 'vue'

import type { AutoActionRule } from '@/apps/client/store/autoAction/types'
import { TriggerType } from '@/apps/client/store/autoAction/types'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { SettingRow } from '@/shared/ui/setting-row'

const props = defineProps<{
  rule: AutoActionRule
}>()

if (props.rule.triggerConfig.useGlobalTimer === undefined) {
  props.rule.triggerConfig.useGlobalTimer = false
}
if (props.rule.triggerConfig.intervalSeconds === undefined) {
  props.rule.triggerConfig.intervalSeconds = 300
}

const useGlobalTimer = computed({
  get: () => Boolean(props.rule.triggerConfig.useGlobalTimer),
  set: (value: boolean) => {
    props.rule.triggerConfig.useGlobalTimer = value
  },
})
</script>

<template>
  <div
    v-if="rule.triggerType === TriggerType.SCHEDULED"
    class="scheduled-trigger-settings space-y-3"
  >
    <SettingRow
      v-model="useGlobalTimer"
      type="switch"
      variant="compact"
      title="纳入全局共享定时器"
    />

    <Alert
      v-if="useGlobalTimer"
      size="sm"
      variant="info"
    >
      <AlertDescription class="m-0">
        该规则与其他全局定时规则共享轮询周期，可在左侧「全局设置 → 全局定时」调整间隔与顺序。
      </AlertDescription>
    </Alert>

    <SettingRow
      v-else
      type="number"
      variant="compact"
      title="独立触发间隔 (秒)"
      :min="10"
      :max="86400"
      placeholder="300"
      :model-value="rule.triggerConfig.intervalSeconds"
      @update:model-value="rule.triggerConfig.intervalSeconds = Math.max(10, Number($event) || 300)"
    />
  </div>
</template>
