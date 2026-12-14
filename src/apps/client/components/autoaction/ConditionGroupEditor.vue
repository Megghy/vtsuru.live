<script setup lang="ts">
import { Code2, Plus, SlidersHorizontal, Trash2 } from 'lucide-vue-next'
import { computed } from 'vue'

import { CONDITION_OPERATOR_OPTIONS } from '@/apps/client/store/autoAction/conditionEvaluator'
import { createDefaultConditionPredicate } from '@/apps/client/store/autoAction/migration'
import { getVariablesForTrigger } from '@/apps/client/store/autoAction/registry'
import type { ConditionGroup, ConditionOperator, TriggerType } from '@/apps/client/store/autoAction/types'
import { validateLogicalExpression } from '@/apps/client/store/autoAction/utils'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const props = defineProps<{
  modelValue: ConditionGroup
  triggerType: TriggerType
}>()

const variableOptions = computed(() => {
  const vars = getVariablesForTrigger(props.triggerType)
  return [
    ...vars.map((v) => ({ value: v.path, label: `${v.label} (${v.path})` })),
    { value: 'vars.counter', label: '临时变量 (vars.xxx)' },
    { value: 'storage.counter', label: '持久变量 (storage.xxx)' },
  ]
})

const expressionError = computed(() => {
  if (props.modelValue.mode !== 'expression') return null
  return validateLogicalExpression(props.modelValue.expression ?? '')
})

function operatorNeedsValue(op: ConditionOperator): boolean {
  return CONDITION_OPERATOR_OPTIONS.find((item) => item.value === op)?.needsValue !== false
}

function addPredicate() {
  const defaultField = variableOptions.value[0]?.value ?? 'user.guardLevel'
  props.modelValue.rules.push(createDefaultConditionPredicate(defaultField))
}

function removePredicate(index: number) {
  if (props.modelValue.rules.length <= 1) return
  props.modelValue.rules.splice(index, 1)
}
</script>

<template>
  <div class="@container space-y-2">
    <div class="flex items-center justify-between gap-2 flex-wrap">
      <div
        v-if="modelValue.mode === 'visual'"
        class="flex items-center gap-1.5"
      >
        <span class="text-xs text-muted-foreground">满足</span>
        <ToggleGroup
          type="single"
          :model-value="modelValue.combinator"
          @update:model-value="(v) => v && (modelValue.combinator = v as 'and' | 'or')"
        >
          <ToggleGroupItem value="and">全部 (AND)</ToggleGroupItem>
          <ToggleGroupItem value="or">任一 (OR)</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div
        v-else
        class="text-xs text-muted-foreground"
      >
        JS 布尔表达式（支持 <code class="font-mono">user / gift / sc / live / getData()</code>）
      </div>

      <Button
        type="button"
        variant="ghost"
        size="xs"
        class="gap-1 text-muted-foreground"
        @click="modelValue.mode = modelValue.mode === 'visual' ? 'expression' : 'visual'"
      >
        <component
          :is="modelValue.mode === 'visual' ? Code2 : SlidersHorizontal"
          class="size-3.5"
        />
        {{ modelValue.mode === 'visual' ? '切至表达式' : '切至可视化' }}
      </Button>
    </div>

    <!-- 可视化条件行 -->
    <template v-if="modelValue.mode === 'visual'">
      <div class="space-y-1.5">
        <div
          v-for="(pred, idx) in modelValue.rules"
          :key="pred.id"
          class="flex flex-col gap-1.5 @[480px]:flex-row @[480px]:items-center rounded-md @[480px]:rounded-none border @[480px]:border-0 bg-muted/20 @[480px]:bg-transparent p-2 @[480px]:p-0"
        >
          <!-- 变量字段 + 自定义切换 + 删除（窄容器首行，宽容器顺排） -->
          <div class="flex items-center gap-1.5 min-w-0 @[480px]:flex-1">
            <div class="flex-1 min-w-0">
              <Select
                v-if="variableOptions.some((o) => o.value === pred.field)"
                :model-value="pred.field"
                @update:model-value="(v) => (pred.field = String(v ?? ''))"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="选择变量" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="opt in variableOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <Input
                v-else
                v-model="pred.field"
                placeholder="变量路径，如 vars.count"
                class="font-mono"
              />
            </div>

            <Button
              v-if="variableOptions.some((o) => o.value === pred.field)"
              type="button"
              variant="ghost"
              size="xs"
              class="shrink-0 text-muted-foreground @[480px]:hidden"
              @click="pred.field = 'vars.myVar'"
            >
              自定义
            </Button>
            <Button
              v-else
              type="button"
              variant="ghost"
              size="xs"
              class="shrink-0 text-muted-foreground @[480px]:hidden"
              @click="pred.field = variableOptions[0]?.value ?? 'user.guardLevel'"
            >
              预设
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              class="shrink-0 text-muted-foreground hover:text-destructive @[480px]:hidden"
              :disabled="modelValue.rules.length <= 1"
              aria-label="删除条件"
              @click="removePredicate(idx)"
            >
              <Trash2 class="size-3.5" />
            </Button>
          </div>

          <!-- 运算符 + 比较值 -->
          <div class="flex items-center gap-1.5 min-w-0 @[480px]:flex-1">
            <div class="w-28 shrink-0">
              <Select
                :model-value="pred.operator"
                @update:model-value="(v) => (pred.operator = v as ConditionOperator)"
              >
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="op in CONDITION_OPERATOR_OPTIONS"
                    :key="op.value"
                    :value="op.value"
                  >
                    {{ op.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div
              v-if="operatorNeedsValue(pred.operator)"
              class="flex-1 min-w-0"
            >
              <Input
                :model-value="pred.value === undefined ? '' : String(pred.value)"
                placeholder="目标值"
                @update:model-value="(v) => (pred.value = String(v ?? ''))"
              />
            </div>
          </div>

          <!-- 宽容器末尾的自定义切换与删除 -->
          <div class="hidden @[480px]:flex items-center gap-1 shrink-0">
            <Button
              v-if="variableOptions.some((o) => o.value === pred.field)"
              type="button"
              variant="ghost"
              size="xs"
              class="text-muted-foreground"
              @click="pred.field = 'vars.myVar'"
            >
              自定义
            </Button>
            <Button
              v-else
              type="button"
              variant="ghost"
              size="xs"
              class="text-muted-foreground"
              @click="pred.field = variableOptions[0]?.value ?? 'user.guardLevel'"
            >
              预设
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              class="text-muted-foreground hover:text-destructive"
              :disabled="modelValue.rules.length <= 1"
              aria-label="删除条件"
              @click="removePredicate(idx)"
            >
              <Trash2 class="size-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="xs"
        class="gap-1 text-primary"
        @click="addPredicate"
      >
        <Plus class="size-3.5" />
        添加条件
      </Button>
    </template>

    <!-- JS 表达式模式 -->
    <template v-else>
      <Textarea
        :model-value="modelValue.expression ?? ''"
        :rows="2"
        placeholder="例如：gift.totalPrice >= 50 || user.guardLevel > 0"
        class="font-mono text-xs"
        @update:model-value="modelValue.expression = String($event ?? '')"
      />
      <p
        v-if="expressionError"
        class="text-xs text-destructive"
      >
        语法错误：{{ expressionError }}
      </p>
    </template>
  </div>
</template>
