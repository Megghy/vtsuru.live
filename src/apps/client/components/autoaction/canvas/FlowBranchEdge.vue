<script setup lang="ts">
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Position } from '@xyflow/vue'
import { Dice5, GitBranch, Repeat } from 'lucide-vue-next'
import type { CSSProperties } from 'vue'
import { computed } from 'vue'

import { MAX_REPEAT_TIMES } from '@/apps/client/store/autoAction/migration'
import { getVariablesForTrigger } from '@/apps/client/store/autoAction/registry'
import type { ConditionOperator } from '@/apps/client/store/autoAction/types'
import { Input } from '@/shared/ui/input'

import type { BranchEdgeData } from './flowGraphBuilder'

const props = defineProps<{
  id: string
  sourceX: number
  sourceY: number
  targetX: number
  targetY: number
  sourcePosition: Position
  targetPosition: Position
  style?: CSSProperties
  markerEnd?: string
  data?: BranchEdgeData
}>()

const emit = defineEmits<{
  (e: 'inspect', nodeId: string): void
}>()

const pathResult = computed(() =>
  getSmoothStepPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
    borderRadius: 10,
  }),
)

const edgePath = computed(() => pathResult.value[0])
const labelX = computed(() => {
  if (props.sourcePosition === Position.Bottom && props.targetPosition === Position.Top) {
    return props.targetX
  }
  if (
    props.sourcePosition === Position.Right &&
    props.targetPosition === Position.Left &&
    props.targetX > props.sourceX
  ) {
    return Math.round(props.sourceX + (props.targetX - props.sourceX) * 0.6)
  }
  return pathResult.value[1]
})
const labelY = computed(() => {
  if (
    props.sourcePosition === Position.Bottom &&
    props.targetPosition === Position.Top &&
    props.targetY > props.sourceY
  ) {
    return Math.round(props.sourceY + (props.targetY - props.sourceY) * 0.68)
  }
  if (props.sourcePosition === Position.Right && props.targetPosition === Position.Left) {
    return props.targetY
  }
  return pathResult.value[2]
})

const variableLabels = computed(() => {
  if (props.data?.kind !== 'condition_branch') return new Map<string, string>()
  const map = new Map<string, string>()
  for (const v of getVariablesForTrigger(props.data.triggerType)) {
    map.set(v.path, v.label)
  }
  return map
})

const firstRule = computed(() => {
  if (props.data?.kind !== 'condition_branch') return null
  return props.data.branch.condition.rules.length === 1 ? props.data.branch.condition.rules[0] : null
})

const randomPercent = computed(() => {
  if (props.data?.kind !== 'random_branch') return 0
  const total = props.data.parentStep.branches.reduce((sum, b) => sum + Math.max(0, Number(b.weight) || 0), 0)
  if (total <= 0) return 0
  return Math.round((Math.max(0, Number(props.data.branch.weight) || 0) / total) * 100)
})

function formatOp(op: ConditionOperator): string {
  switch (op) {
    case 'eq':
      return '='
    case 'neq':
      return '≠'
    case 'gt':
      return '>'
    case 'gte':
      return '≥'
    case 'lt':
      return '<'
    case 'lte':
      return '≤'
    case 'contains':
      return '含'
    case 'not_contains':
      return '不含'
    case 'starts_with':
      return '前缀'
    case 'regex':
      return '正则'
    case 'is_true':
      return '为真'
    case 'is_false':
      return '为假'
    default:
      return op
  }
}

function isUnaryOp(op: ConditionOperator): boolean {
  return op === 'is_true' || op === 'is_false'
}

function toClampedWeight(val: string | number): number {
  const parsed = Number(val)
  if (!Number.isFinite(parsed)) return 1
  return Math.min(1000, Math.max(1, Math.round(parsed)))
}

function toClampedRepeatTimes(val: string | number): number {
  const parsed = Number(val)
  if (!Number.isFinite(parsed)) return 1
  return Math.min(MAX_REPEAT_TIMES, Math.max(1, Math.round(parsed)))
}
</script>

<template>
  <BaseEdge
    :id="id"
    :path="edgePath"
    :style="style"
    :marker-end="markerEnd"
  />

  <EdgeLabelRenderer v-if="data">
    <div
      :style="{
        position: 'absolute',
        transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
        pointerEvents: 'all',
      }"
      class="nodrag nopan nowheel z-10"
      @click.stop="emit('inspect', data.parentStepId)"
      @pointerdown.stop
    >
      <!-- 1. 条件分支连线胶囊（直接在连线上显示并编辑条件阈值） -->
      <div
        v-if="data.kind === 'condition_branch'"
        class="inline-flex max-w-[200px] items-center gap-1 rounded-full border bg-card/95 backdrop-blur px-2 py-0.5 shadow-sm text-[11px] cursor-pointer transition-all hover:border-amber-500/70"
        :class="
          data.traceMatched
            ? 'border-violet-500 ring-2 ring-violet-500/35 text-foreground'
            : 'border-amber-500/45 text-foreground'
        "
      >
        <GitBranch class="size-3 text-amber-500 shrink-0" />
        <span class="font-semibold text-amber-600 dark:text-amber-400 shrink-0">
          {{ data.branchIndex === 0 ? '如果' : '否则如果' }}
        </span>

        <template v-if="firstRule">
          <span class="text-muted-foreground truncate max-w-[68px]">
            {{ variableLabels.get(firstRule.field) || firstRule.field }}
          </span>
          <span class="font-mono font-semibold text-foreground shrink-0">
            {{ formatOp(firstRule.operator) }}
          </span>
          <Input
            v-if="!isUnaryOp(firstRule.operator)"
            size="xs"
            :model-value="String(firstRule.value ?? '')"
            class="w-12 px-1 text-center font-mono shrink-0"
            @click.stop
            @update:model-value="firstRule.value = String($event ?? '')"
          />
        </template>
        <span
          v-else
          class="text-muted-foreground truncate max-w-[140px]"
        >
          {{ data.branch.label || `${data.branch.condition.rules.length} 项条件` }}
        </span>
      </div>

      <!-- 2. 否则 (Else) 连线胶囊 -->
      <div
        v-else-if="data.kind === 'condition_else'"
        class="inline-flex items-center gap-1 rounded-full border bg-card/95 backdrop-blur px-2.5 py-1 shadow-sm text-[11px] cursor-pointer transition-all hover:border-primary/50"
        :class="
          data.traceMatched
            ? 'border-sky-500 ring-2 ring-sky-500/35 text-foreground font-medium'
            : 'border-border text-muted-foreground'
        "
      >
        <span>否则 (Else)</span>
      </div>

      <!-- 3. 权重随机连线胶囊（直接在连线上改分支名与权重） -->
      <div
        v-else-if="data.kind === 'random_branch'"
        class="inline-flex max-w-[200px] items-center gap-1 rounded-full border bg-card/95 backdrop-blur px-2 py-0.5 shadow-sm text-[11px] cursor-pointer transition-all hover:border-violet-500/70"
        :class="
          data.traceMatched
            ? 'border-violet-500 ring-2 ring-violet-500/35 text-foreground'
            : 'border-violet-500/45 text-foreground'
        "
      >
        <Dice5 class="size-3 text-violet-500 shrink-0" />
        <span class="font-semibold text-violet-600 dark:text-violet-400 tabular-nums shrink-0">
          {{ randomPercent }}%
        </span>
        <span class="truncate max-w-[80px] text-foreground">
          {{ data.branch.label || `分支 ${data.branchIndex + 1}` }}
        </span>
        <Input
          type="number"
          size="xs"
          :model-value="data.branch.weight"
          class="w-12 px-1 text-center tabular-nums"
          @click.stop
          @update:model-value="data.branch.weight = toClampedWeight($event)"
        />
      </div>

      <!-- 4. 有限重复连线胶囊（直接在连线上改重复次数） -->
      <div
        v-else-if="data.kind === 'repeat_body'"
        class="inline-flex max-w-[200px] items-center gap-1 rounded-full border bg-card/95 backdrop-blur px-2.5 py-0.5 shadow-sm text-[11px] cursor-pointer transition-all hover:border-teal-500/70"
        :class="
          data.traceMatched
            ? 'border-teal-500 ring-2 ring-teal-500/35 text-foreground'
            : 'border-teal-500/45 text-foreground'
        "
      >
        <Repeat class="size-3 text-teal-500 shrink-0" />
        <span class="font-semibold text-teal-600 dark:text-teal-400 shrink-0">重复</span>
        <Input
          type="number"
          size="xs"
          :model-value="data.step.times"
          class="w-11 px-1 text-center font-mono tabular-nums"
          @click.stop
          @update:model-value="data.step.times = toClampedRepeatTimes($event)"
        />
        <span class="text-muted-foreground shrink-0">次</span>
      </div>
    </div>
  </EdgeLabelRenderer>
</template>
