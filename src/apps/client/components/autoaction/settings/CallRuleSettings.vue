<script setup lang="ts">
import { Workflow } from 'lucide-vue-next'
import { computed } from 'vue'

import { getTriggerMeta } from '@/apps/client/store/autoAction/registry'
import type { ActionStep } from '@/apps/client/store/autoAction/types'
import { useAutoAction } from '@/apps/client/store/useAutoAction'
import { Badge } from '@/shared/ui/badge'
import { FormField } from '@/shared/ui/form-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'

const props = defineProps<{
  step: ActionStep
  currentRuleId?: string
}>()

const autoActionStore = useAutoAction()

const selectableRules = computed(() =>
  autoActionStore.autoActions.filter((r) => !props.currentRuleId || r.id !== props.currentRuleId),
)

const selectedTargetRule = computed(() =>
  selectableRules.value.find((r) => r.id === props.step.config.targetRuleId),
)
</script>

<template>
  <div class="space-y-3">
    <FormField
      label="目标规则（作为子流程执行）"
      hint="复用目标规则的全部步骤，沿用当前触发事件与变量；内置防循环与最多 3 层嵌套保护"
    >
      <Select
        :model-value="step.config.targetRuleId || ''"
        @update:model-value="(v) => (step.config.targetRuleId = String(v ?? ''))"
      >
        <SelectTrigger class="w-full">
          <div class="flex items-center gap-1.5 min-w-0 truncate">
            <Workflow class="size-3.5 text-muted-foreground shrink-0" />
            <SelectValue placeholder="选择要调用的其他规则..." />
          </div>
        </SelectTrigger>
        <SelectContent>
          <SelectItem
            v-for="r in selectableRules"
            :key="r.id"
            :value="r.id"
          >
            <div class="flex items-center gap-2">
              <span class="truncate">{{ r.name || '未命名规则' }}</span>
              <span class="text-[11px] text-muted-foreground shrink-0">
                {{ getTriggerMeta(r.triggerType).label }} · {{ r.steps.length }} 步{{ r.enabled ? '' : ' · 已停用' }}
              </span>
            </div>
          </SelectItem>
        </SelectContent>
      </Select>
    </FormField>

    <div
      v-if="selectableRules.length === 0"
      class="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground"
    >
      当前暂无其他可调用规则，请先新建一条规则作为复用子流程。
    </div>

    <div
      v-else-if="selectedTargetRule && !selectedTargetRule.enabled && step.config.callRuleRespectEnabled !== false"
      class="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300"
    >
      <Badge
        variant="outline"
        size="xs"
        class="border-amber-500/40 text-amber-700 dark:text-amber-300 shrink-0"
      >
        已停用
      </Badge>
      <span>目标规则当前处于停用状态，运行时会被跳过（可关闭下方开关强制执行）</span>
    </div>

    <SettingRow
      type="switch"
      variant="compact"
      title="目标规则停用时跳过调用"
      hint="关闭后，可将“手动/快捷键”类公共子流程设为停用，仅由其他规则按需调用"
      :model-value="step.config.callRuleRespectEnabled !== false"
      @update:model-value="step.config.callRuleRespectEnabled = $event"
    />
  </div>
</template>
