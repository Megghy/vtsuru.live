<script lang="ts">
import type { InjectionKey } from 'vue'

import type { FlowStep } from '@/apps/client/store/autoAction/types'

interface StepDragPayload {
  step: FlowStep
  sourceList: FlowStep[]
  sourceIndex: number
  subtreeDepth: number
}

interface StepDragContext {
  active: StepDragPayload | null
}

// 必须声明在模块作用域，确保递归嵌套的 StepFlowEditor 实例共享同一 InjectionKey
const STEP_DRAG_KEY: InjectionKey<StepDragContext> = Symbol('auto-action-step-drag')
</script>

<script setup lang="ts">
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Dice5,
  GitBranch,
  GripVertical,
  Hourglass,
  Plus,
  Repeat,
  SlidersHorizontal,
  StopCircle,
  Trash2,
  Variable,
} from 'lucide-vue-next'
import { computed, inject, provide, reactive, ref, toRaw } from 'vue'

import {
  MAX_FLOW_DEPTH,
  MAX_REPEAT_INTERVAL_SECONDS,
  MAX_REPEAT_TIMES,
  createActionStep,
  createConditionBranch,
  createConditionStep,
  createRandomBranch,
  createRandomStep,
  createRepeatStep,
  createSetVarStep,
  createStopStep,
  createWaitStep,
  makeId,
} from '@/apps/client/store/autoAction/migration'
import { getActionMeta, getVariablesForTrigger } from '@/apps/client/store/autoAction/registry'
import type { ActionType, ConditionOperator, RandomStep, TriggerType } from '@/apps/client/store/autoAction/types'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import ConditionGroupEditor from './ConditionGroupEditor.vue'
import StepActionConfig from './StepActionConfig.vue'
import StepPickerPopover from './StepPickerPopover.vue'
import { ACTION_GROUP_BADGE_CLASS, getActionIcon } from './iconMap'

defineOptions({ name: 'StepFlowEditor' })

const props = withDefaults(
  defineProps<{
    steps: FlowStep[]
    triggerType: TriggerType
    depth?: number
    currentRuleId?: string
  }>(),
  {
    depth: 0,
  },
)

const injectedDrag = inject(STEP_DRAG_KEY, null)
const dragCtx: StepDragContext = injectedDrag ?? reactive<StepDragContext>({ active: null })
if (!injectedDrag) {
  provide(STEP_DRAG_KEY, dragCtx)
}

// 拖拽悬停高亮状态：卡片上/下方插入线与分支末尾落点区
const hoveredCardDrop = ref<{ stepId: string; position: 'before' | 'after' } | null>(null)
const hoveredEndZone = ref(false)

// 记录折叠状态（默认展开）与分支高级条件面板展开状态
const collapsed = reactive<Record<string, boolean>>({})
const expandedBranchEditors = reactive<Record<string, boolean>>({})

const variableLabels = computed(() => {
  const map = new Map<string, string>()
  for (const v of getVariablesForTrigger(props.triggerType)) {
    map.set(v.path, v.label)
  }
  return map
})

function toggleCollapse(id: string) {
  collapsed[id] = !collapsed[id]
}

function toggleBranchEditor(branchId: string) {
  expandedBranchEditors[branchId] = !expandedBranchEditors[branchId]
}

function isForkStep(step: FlowStep): boolean {
  return step.kind === 'condition' || step.kind === 'random' || step.kind === 'repeat'
}

function getSubtreeNestingDepth(step: FlowStep): number {
  if (step.kind === 'condition') {
    const childMax = Math.max(
      0,
      ...step.branches.flatMap((b) => b.steps.map(getSubtreeNestingDepth)),
      ...step.elseSteps.map(getSubtreeNestingDepth),
    )
    return 1 + childMax
  }
  if (step.kind === 'random') {
    const childMax = Math.max(0, ...step.branches.flatMap((b) => b.steps.map(getSubtreeNestingDepth)))
    return 1 + childMax
  }
  if (step.kind === 'repeat') {
    const childMax = Math.max(0, ...step.steps.map(getSubtreeNestingDepth))
    return 1 + childMax
  }
  return 0
}

function isDescendantList(step: FlowStep, candidateList: FlowStep[]): boolean {
  const rawCandidate = toRaw(candidateList)
  if (step.kind === 'condition') {
    for (const br of step.branches) {
      if (toRaw(br.steps) === rawCandidate) return true
      if (br.steps.some((child) => isDescendantList(child, candidateList))) return true
    }
    if (toRaw(step.elseSteps) === rawCandidate) return true
    return step.elseSteps.some((child) => isDescendantList(child, candidateList))
  }
  if (step.kind === 'random') {
    for (const br of step.branches) {
      if (toRaw(br.steps) === rawCandidate) return true
      if (br.steps.some((child) => isDescendantList(child, candidateList))) return true
    }
  }
  if (step.kind === 'repeat') {
    if (toRaw(step.steps) === rawCandidate) return true
    return step.steps.some((child) => isDescendantList(child, candidateList))
  }
  return false
}

const canAcceptDropHere = computed(() => {
  const active = dragCtx.active
  if (!active) return false
  if (props.depth + active.subtreeDepth > MAX_FLOW_DEPTH) return false
  if (isDescendantList(active.step, props.steps)) return false
  return true
})

function handleDragStart(event: DragEvent, step: FlowStep, index: number) {
  const target = event.target as HTMLElement | null
  if (target?.closest('input, textarea, select, button, [role="switch"]')) {
    event.preventDefault()
    return
  }
  dragCtx.active = {
    step,
    sourceList: props.steps,
    sourceIndex: index,
    subtreeDepth: getSubtreeNestingDepth(step),
  }
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', step.id)
  }
}

function handleDragEnd() {
  dragCtx.active = null
  hoveredCardDrop.value = null
  hoveredEndZone.value = false
}

function moveDraggedStepTo(targetIndex: number) {
  const active = dragCtx.active
  if (!active || !canAcceptDropHere.value) return

  const sameList = toRaw(active.sourceList) === toRaw(props.steps)
  if (sameList && (targetIndex === active.sourceIndex || targetIndex === active.sourceIndex + 1)) {
    handleDragEnd()
    return
  }

  const [moved] = active.sourceList.splice(active.sourceIndex, 1)
  if (!moved) {
    handleDragEnd()
    return
  }
  const adjustedIndex = sameList && active.sourceIndex < targetIndex ? targetIndex - 1 : targetIndex
  const safeIndex = Math.max(0, Math.min(adjustedIndex, props.steps.length))
  props.steps.splice(safeIndex, 0, moved)
  handleDragEnd()
}

function handleCardDragOver(event: DragEvent, step: FlowStep) {
  if (!canAcceptDropHere.value || dragCtx.active?.step.id === step.id) return
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  const el = event.currentTarget as HTMLElement | null
  const rect = el?.getBoundingClientRect()
  const pos: 'before' | 'after' = rect && event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
  hoveredCardDrop.value = { stepId: step.id, position: pos }
}

function handleCardDragLeave(stepId: string) {
  if (hoveredCardDrop.value?.stepId === stepId) {
    hoveredCardDrop.value = null
  }
}

function handleCardDrop(event: DragEvent, idx: number, step: FlowStep) {
  if (!canAcceptDropHere.value || dragCtx.active?.step.id === step.id) return
  event.preventDefault()
  event.stopPropagation()
  const pos = hoveredCardDrop.value?.stepId === step.id ? hoveredCardDrop.value.position : 'after'
  moveDraggedStepTo(pos === 'before' ? idx : idx + 1)
}

function handleEndZoneDragOver(event: DragEvent) {
  if (!canAcceptDropHere.value) return
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  hoveredEndZone.value = true
}

function handleEndZoneDragLeave(event: DragEvent) {
  const el = event.currentTarget as HTMLElement | null
  if (el && event.relatedTarget instanceof Node && el.contains(event.relatedTarget)) return
  hoveredEndZone.value = false
}

function handleEndZoneDrop(event: DragEvent) {
  if (!canAcceptDropHere.value) return
  event.preventDefault()
  event.stopPropagation()
  moveDraggedStepTo(props.steps.length)
}

function addActionStep(actionType: ActionType) {
  props.steps.push(createActionStep(actionType, props.triggerType))
}

function addControlStep(kind: 'condition' | 'wait' | 'random' | 'repeat' | 'set_var' | 'stop') {
  const defaultField = getVariablesForTrigger(props.triggerType)[0]?.path ?? 'user.guardLevel'
  switch (kind) {
    case 'condition':
      props.steps.push(createConditionStep(defaultField))
      break
    case 'wait':
      props.steps.push(createWaitStep(3))
      break
    case 'random':
      props.steps.push(createRandomStep())
      break
    case 'repeat':
      props.steps.push(createRepeatStep(3, 0))
      break
    case 'set_var':
      props.steps.push(createSetVarStep())
      break
    case 'stop':
      props.steps.push(createStopStep())
      break
  }
}

function moveStep(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= props.steps.length) return
  const [item] = props.steps.splice(index, 1)
  props.steps.splice(target, 0, item)
}

function rekeyStepRecursive(step: FlowStep): FlowStep {
  step.id = makeId(step.kind)
  if (step.kind === 'condition') {
    step.branches = step.branches.map((br) => ({
      ...br,
      id: makeId('br'),
      condition: {
        ...br.condition,
        rules: br.condition.rules.map((pred) => ({ ...pred, id: makeId('pred') })),
      },
      steps: br.steps.map((child) => rekeyStepRecursive(child)),
    }))
    step.elseSteps = step.elseSteps.map((child) => rekeyStepRecursive(child))
  } else if (step.kind === 'random') {
    step.branches = step.branches.map((br) => ({
      ...br,
      id: makeId('rbr'),
      steps: br.steps.map((child) => rekeyStepRecursive(child)),
    }))
  } else if (step.kind === 'repeat') {
    step.steps = step.steps.map((child) => rekeyStepRecursive(child))
  }
  return step
}

function cloneStep(index: number) {
  const copy = rekeyStepRecursive(JSON.parse(JSON.stringify(props.steps[index])) as FlowStep)
  props.steps.splice(index + 1, 0, copy)
}

function removeStep(index: number) {
  props.steps.splice(index, 1)
}

function stepHasChildren(step: FlowStep): boolean {
  if (step.kind === 'condition') {
    return step.branches.some((b) => b.steps.length > 0) || step.elseSteps.length > 0
  }
  if (step.kind === 'random') {
    return step.branches.some((b) => b.steps.length > 0)
  }
  if (step.kind === 'repeat') {
    return step.steps.length > 0
  }
  return false
}

function totalRandomWeight(step: RandomStep): number {
  return step.branches.reduce((sum, br) => sum + Math.max(0, Number(br.weight) || 0), 0)
}

function branchPercent(step: RandomStep, weight: number): string {
  const total = totalRandomWeight(step)
  if (total <= 0) return '0%'
  return `${Math.round((Math.max(0, Number(weight) || 0) / total) * 100)}%`
}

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

function toClampedRepeatInterval(val: string | number): number {
  const parsed = Number(val)
  if (!Number.isFinite(parsed)) return 0
  return Math.min(MAX_REPEAT_INTERVAL_SECONDS, Math.max(0, Number(parsed.toFixed(1))))
}

function stepSummary(step: FlowStep): string {
  if (step.kind === 'action') {
    const tpl = step.template?.trim()
    if (tpl) return tpl.split('\n')[0].slice(0, 48)
    return getActionMeta(step.actionType).shortLabel
  }
  if (step.kind === 'wait') return `暂停 ${step.seconds} 秒`
  if (step.kind === 'condition') return `${step.branches.length} 个条件分支${step.elseSteps.length > 0 ? ' + 否则' : ''}`
  if (step.kind === 'random') return `${step.branches.length} 个权重分支`
  if (step.kind === 'repeat') {
    return step.intervalSeconds > 0
      ? `重复 ${step.times} 次 · 间隔 ${step.intervalSeconds}s`
      : `重复 ${step.times} 次`
  }
  if (step.kind === 'set_var') {
    const scopeLabel = step.scope === 'persistent' ? '持久' : '临时'
    return `${scopeLabel} ${step.key || '(未命名)'} (${step.operation})`
  }
  return step.stopPropagation ? '停止并阻断后续规则' : '停止当前规则'
}
</script>

<template>
  <div
    class="flex flex-col items-stretch"
    @dragover="steps.length === 0 && handleEndZoneDragOver($event)"
    @dragleave="steps.length === 0 && handleEndZoneDragLeave($event)"
    @drop="steps.length === 0 && handleEndZoneDrop($event)"
  >
    <template
      v-for="(step, idx) in steps"
      :key="step.id"
    >
      <!-- 步骤间居中竖向连接线（严丝合缝贴合上下卡片边框） -->
      <div
        v-if="idx > 0"
        class="flex flex-col items-center select-none pointer-events-none"
      >
        <div class="w-px h-3 bg-border" />
        <div class="size-4 rounded-full border bg-background flex items-center justify-center text-muted-foreground">
          <ArrowDown class="size-2.5" />
        </div>
        <div class="w-px h-3 bg-border" />
      </div>

      <!-- 拖拽卡片上方落点指示线 -->
      <div
        v-if="hoveredCardDrop?.stepId === step.id && hoveredCardDrop.position === 'before'"
        class="h-0.5 rounded-full bg-primary my-1 transition-all"
      />

      <!-- 节点卡片本身（分支/随机/重复仅作为轻巧的头部卡片，不在卡片内部套娃；支持拖拽入/出分支） -->
      <div
        class="rounded-lg border bg-card shadow-xs transition-all"
        :class="[
          !step.enabled ? 'opacity-55' : '',
          dragCtx.active?.step.id === step.id ? 'opacity-40 ring-1 ring-primary/50' : '',
          step.kind === 'condition'
            ? 'border-l-[3px] border-l-amber-500'
            : step.kind === 'random'
              ? 'border-l-[3px] border-l-violet-500'
              : step.kind === 'repeat'
                ? 'border-l-[3px] border-l-teal-500'
                : step.kind === 'wait'
                  ? 'border-l-[3px] border-l-sky-500'
                  : step.kind === 'stop'
                    ? 'border-l-[3px] border-l-destructive'
                    : 'border-l-[3px] border-l-emerald-500',
        ]"
        @dragover="handleCardDragOver($event, step)"
        @dragleave="handleCardDragLeave(step.id)"
        @drop="handleCardDrop($event, idx, step)"
      >
        <!-- 步骤头部（拖拽把手与顶栏可拖动到任意分支或主干） -->
        <div
          draggable="true"
          class="flex items-center justify-between gap-2 px-3 py-2 bg-muted/20 cursor-grab active:cursor-grabbing"
          :class="collapsed[step.id] || isForkStep(step) ? 'rounded-lg' : 'border-b border-border/60 rounded-t-lg'"
          @dragstart="handleDragStart($event, step, idx)"
          @dragend="handleDragEnd"
        >
          <div
            class="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer select-none"
            @click="toggleCollapse(step.id)"
          >
            <GripVertical class="size-3.5 text-muted-foreground/60 hover:text-foreground shrink-0 cursor-grab" />
            <component
              :is="collapsed[step.id] ? ChevronRight : ChevronDown"
              class="size-3.5 text-muted-foreground shrink-0"
            />

            <Badge
              variant="outline"
              size="xs"
              class="font-mono tabular-nums shrink-0"
            >
              {{ idx + 1 }}
            </Badge>

            <!-- 图标 + 名称 -->
            <template v-if="step.kind === 'action'">
              <span
                class="size-5 rounded flex-center border shrink-0"
                :class="ACTION_GROUP_BADGE_CLASS[getActionMeta(step.actionType).group] || 'bg-muted border-border'"
              >
                <component
                  :is="getActionIcon(step.actionType)"
                  class="size-3"
                />
              </span>
              <span class="text-xs font-semibold text-foreground truncate">
                {{ getActionMeta(step.actionType).label }}
              </span>
              <Badge
                v-if="step.autoRevertSeconds && step.autoRevertSeconds > 0"
                variant="secondary"
                size="xs"
                class="shrink-0"
              >
                {{ step.autoRevertSeconds }}s 还原
              </Badge>
            </template>
            <template v-else-if="step.kind === 'condition'">
              <GitBranch class="size-3.5 text-amber-500 shrink-0" />
              <span class="text-xs font-semibold text-foreground shrink-0">
                {{ step.label?.trim() || '条件分流' }}
              </span>
              <Badge
                variant="outline"
                size="xs"
                class="border-amber-500/30 text-amber-600 dark:text-amber-400 shrink-0"
              >
                {{ step.branches.length + 1 }} 路
              </Badge>
            </template>
            <template v-else-if="step.kind === 'wait'">
              <Hourglass class="size-3.5 text-sky-500 shrink-0" />
              <span class="text-xs font-semibold text-foreground shrink-0">等待 {{ step.seconds }} 秒</span>
            </template>
            <template v-else-if="step.kind === 'random'">
              <Dice5 class="size-3.5 text-violet-500 shrink-0" />
              <span class="text-xs font-semibold text-foreground shrink-0">
                {{ step.label?.trim() || '权重随机' }}
              </span>
              <Badge
                variant="outline"
                size="xs"
                class="border-violet-500/30 text-violet-600 dark:text-violet-400 shrink-0"
              >
                {{ step.branches.length }} 路
              </Badge>
            </template>
            <template v-else-if="step.kind === 'repeat'">
              <Repeat class="size-3.5 text-teal-500 shrink-0" />
              <span class="text-xs font-semibold text-foreground shrink-0">
                {{ step.label?.trim() || '有限重复' }}
              </span>
              <Badge
                variant="outline"
                size="xs"
                class="border-teal-500/30 text-teal-600 dark:text-teal-400 shrink-0 tabular-nums"
              >
                {{ step.times }} 次
              </Badge>
            </template>
            <template v-else-if="step.kind === 'set_var'">
              <Variable class="size-3.5 text-primary shrink-0" />
              <span class="text-xs font-semibold text-foreground shrink-0">变量操作</span>
            </template>
            <template v-else-if="step.kind === 'stop'">
              <StopCircle class="size-3.5 text-destructive shrink-0" />
              <span class="text-xs font-semibold text-foreground shrink-0">提前终止</span>
            </template>

            <span
              v-if="collapsed[step.id]"
              class="text-xs text-muted-foreground truncate ml-1"
            >
              {{ stepSummary(step) }}
            </span>
          </div>

          <!-- 步骤操作按钮 -->
          <div class="flex items-center gap-1 shrink-0">
            <Button
              v-if="step.kind === 'condition'"
              type="button"
              variant="ghost"
              size="xs"
              class="gap-1 text-amber-600 dark:text-amber-400"
              @click="
                step.branches.push(
                  createConditionBranch(
                    `分支 ${step.branches.length + 1}`,
                    getVariablesForTrigger(triggerType)[0]?.path ?? 'user.guardLevel',
                  ),
                )
              "
            >
              <Plus class="size-3" />
              分支
            </Button>
            <Button
              v-else-if="step.kind === 'random'"
              type="button"
              variant="ghost"
              size="xs"
              class="gap-1 text-violet-600 dark:text-violet-400"
              @click="step.branches.push(createRandomBranch(`选项 ${step.branches.length + 1}`, 20))"
            >
              <Plus class="size-3" />
              分支
            </Button>

            <Switch
              :checked="step.enabled"
              aria-label="启用或禁用此步骤"
              @update:checked="(v) => (step.enabled = v)"
            />
            <SimpleTooltip content="上移">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                :disabled="idx === 0"
                aria-label="上移步骤"
                @click="moveStep(idx, -1)"
              >
                <ArrowUp class="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="下移">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                :disabled="idx === steps.length - 1"
                aria-label="下移步骤"
                @click="moveStep(idx, 1)"
              >
                <ArrowDown class="size-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="复制步骤">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="复制步骤"
                @click="cloneStep(idx)"
              >
                <Copy class="size-3.5" />
              </Button>
            </SimpleTooltip>
            <Popconfirm
              v-if="stepHasChildren(step)"
              title="该分支节点包含子步骤，确定一并删除吗？"
              @confirm="removeStep(idx)"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-destructive"
                aria-label="删除步骤"
              >
                <Trash2 class="size-3.5" />
              </Button>
            </Popconfirm>
            <SimpleTooltip
              v-else
              content="删除步骤"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                class="text-muted-foreground hover:text-destructive"
                aria-label="删除步骤"
                @click="removeStep(idx)"
              >
                <Trash2 class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        </div>

        <!-- 普通步骤内容体（动作 / 等待 / 变量 / 终止） -->
        <div
          v-if="!collapsed[step.id] && !isForkStep(step)"
          class="p-3 space-y-3"
        >
          <!-- 1. ActionStep -->
          <StepActionConfig
            v-if="step.kind === 'action'"
            :step="step"
            :trigger-type="triggerType"
            :current-rule-id="currentRuleId"
          />

          <!-- 2. WaitStep -->
          <div
            v-else-if="step.kind === 'wait'"
            class="flex items-center justify-between gap-3"
          >
            <span class="text-xs text-muted-foreground">暂停指定秒数后再继续执行后续步骤</span>
            <div class="flex items-center gap-1.5">
              <NumberField
                :model-value="step.seconds"
                :min="0"
                :max="3600"
                :step="1"
                class="w-28"
                @update:model-value="step.seconds = Math.max(0, Number($event ?? 0))"
              />
              <span class="text-xs text-muted-foreground">秒</span>
            </div>
          </div>

          <!-- 3. SetVarStep -->
          <div
            v-else-if="step.kind === 'set_var'"
            class="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
          >
            <Select
              :model-value="step.scope"
              @update:model-value="(v) => (step.scope = v as 'runtime' | 'persistent')"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="runtime">本场临时 (vars.*)</SelectItem>
                <SelectItem value="persistent">持久化 (storage.*)</SelectItem>
              </SelectContent>
            </Select>

            <Input
              v-model="step.key"
              placeholder="变量名，如 gift_count"
              class="font-mono"
            />

            <Select
              :model-value="step.operation"
              @update:model-value="(v) => (step.operation = v as 'set' | 'increment' | 'delete')"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="set">设为 (=)</SelectItem>
                <SelectItem value="increment">递增 (+N)</SelectItem>
                <SelectItem value="delete">删除</SelectItem>
              </SelectContent>
            </Select>

            <Input
              v-if="step.operation !== 'delete'"
              :model-value="step.value === undefined ? '' : String(step.value)"
              :placeholder="step.operation === 'increment' ? '递增步长，默认 1' : '值（支持 {{变量}}）'"
              @update:model-value="
                (v) => {
                  step.value = String(v ?? '')
                  step.valueType = step.operation === 'increment' ? 'number' : String(v ?? '').includes('{{') ? 'template' : 'string'
                }
              "
            />
          </div>

          <!-- 4. StopStep -->
          <SettingRow
            v-else-if="step.kind === 'stop'"
            type="switch"
            variant="compact"
            title="同时阻断同事件的低优先级规则"
            hint="开启后除结束当前规则外，不再继续匹配后续规则"
            :model-value="Boolean(step.stopPropagation)"
            @update:model-value="step.stopPropagation = $event"
          />
        </div>
      </div>

      <!-- 拖拽卡片下方落点指示线 -->
      <div
        v-if="hoveredCardDrop?.stepId === step.id && hoveredCardDrop.position === 'after'"
        class="h-0.5 rounded-full bg-primary my-1 transition-all"
      />

      <!-- 卡片外部的左右连线分叉区：ConditionStep（独立于卡片外，不套娃） -->
      <div
        v-if="!collapsed[step.id] && step.kind === 'condition'"
        class="flex flex-col items-stretch"
        :class="!step.enabled ? 'opacity-55' : ''"
      >
        <div class="w-px h-3.5 bg-amber-500/50 mx-auto" />
        <div
          v-if="depth === 0 && step.branches.length === 1"
          class="hidden md:block w-[calc(50%+9px)] mx-auto h-px bg-amber-500/50"
        />

        <div
          class="grid gap-4"
          :class="depth === 0 && step.branches.length === 1 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'"
        >
          <!-- 左路 / 条件分支列 -->
          <div
            v-for="(branch, bIdx) in step.branches"
            :key="branch.id"
            class="flex flex-col items-stretch min-w-0"
          >
            <div class="w-px h-3.5 bg-amber-500/50 mx-auto" />

            <!-- 直接画在连线上的条件胶囊 -->
            <div class="flex items-center justify-center gap-1 flex-wrap">
              <div class="inline-flex items-center gap-1.5 flex-wrap justify-center rounded-full border border-amber-500/45 bg-card px-2.5 py-1 text-xs shadow-xs">
                <span class="font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                  {{ bIdx === 0 ? '如果' : '否则如果' }}
                </span>

                <template v-if="branch.condition.rules.length === 1 && !expandedBranchEditors[branch.id]">
                  <span class="text-muted-foreground">
                    {{ variableLabels.get(branch.condition.rules[0].field) || branch.condition.rules[0].field }}
                  </span>
                  <span class="font-mono font-semibold text-foreground">
                    {{ formatOp(branch.condition.rules[0].operator) }}
                  </span>
                  <Input
                    v-if="!isUnaryOp(branch.condition.rules[0].operator)"
                    size="xs"
                    :model-value="String(branch.condition.rules[0].value ?? '')"
                    class="w-16 px-1.5 text-center font-mono bg-background"
                    @update:model-value="branch.condition.rules[0].value = String($event ?? '')"
                  />
                </template>
                <span
                  v-else
                  class="text-muted-foreground"
                >
                  {{ branch.label || `${branch.condition.rules.length} 项组合条件` }}
                </span>

                <Button
                  type="button"
                  size="icon-xs"
                  :variant="expandedBranchEditors[branch.id] ? 'secondary' : 'ghost'"
                  class="text-muted-foreground"
                  aria-label="编辑分支条件"
                  @click="toggleBranchEditor(branch.id)"
                >
                  <SlidersHorizontal class="size-3" />
                </Button>

                <Popconfirm
                  v-if="branch.steps.length > 0 && step.branches.length > 1"
                  :title="`分支「${branch.label || '条件分支'}」包含 ${branch.steps.length} 个子步骤，确定删除吗？`"
                  @confirm="step.branches.splice(bIdx, 1)"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground hover:text-destructive"
                    aria-label="删除条件分支"
                  >
                    <Trash2 class="size-3" />
                  </Button>
                </Popconfirm>
                <Button
                  v-else-if="step.branches.length > 1"
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  class="text-muted-foreground hover:text-destructive"
                  aria-label="删除条件分支"
                  @click="step.branches.splice(bIdx, 1)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </div>
            </div>

            <!-- 按需展开的条件规则编辑器 -->
            <div
              v-if="expandedBranchEditors[branch.id]"
              class="mt-2 rounded-lg border border-amber-500/35 bg-card p-2.5 space-y-2 shadow-xs"
            >
              <Input
                v-model="branch.label"
                size="xs"
                placeholder="分支名称（可选，如：高价值礼物）"
                class="max-w-xs"
              />
              <ConditionGroupEditor
                :model-value="branch.condition"
                :trigger-type="triggerType"
              />
            </div>

            <!-- 向下连线直达该分支的新卡片（无外框嵌套，无断隙） -->
            <div class="flex flex-col items-center select-none pointer-events-none">
              <div class="w-px h-3 bg-amber-500/50" />
              <div class="w-0 h-0 border-x-[4px] border-x-transparent border-t-[5px] border-t-amber-500/70" />
            </div>

            <StepFlowEditor
              :steps="branch.steps"
              :trigger-type="triggerType"
              :depth="depth + 1"
              :current-rule-id="currentRuleId"
            />
          </div>

          <!-- 右路 / 否则 (Else) 分支列 -->
          <div class="flex flex-col items-stretch min-w-0">
            <div class="w-px h-3.5 bg-amber-500/50 mx-auto" />

            <div class="flex justify-center">
              <div class="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground shadow-xs">
                <span class="font-medium text-foreground">否则 (Else)</span>
              </div>
            </div>

            <div class="flex flex-col items-center select-none pointer-events-none">
              <div class="w-px h-3 bg-border" />
              <div class="w-0 h-0 border-x-[4px] border-x-transparent border-t-[5px] border-t-muted-foreground/60" />
            </div>

            <StepFlowEditor
              :steps="step.elseSteps"
              :trigger-type="triggerType"
              :depth="depth + 1"
              :current-rule-id="currentRuleId"
            />
          </div>
        </div>

        <div
          v-if="depth === 0 && step.branches.length === 1 && idx < steps.length - 1"
          class="hidden md:block w-[calc(50%+9px)] mx-auto mt-2 h-px bg-border"
        />
      </div>

      <!-- 卡片外部的左右连线分叉区：RandomStep -->
      <div
        v-else-if="!collapsed[step.id] && step.kind === 'random'"
        class="flex flex-col items-stretch"
        :class="!step.enabled ? 'opacity-55' : ''"
      >
        <div class="w-px h-3.5 bg-violet-500/50 mx-auto" />
        <div
          v-if="depth === 0 && step.branches.length === 2"
          class="hidden md:block w-[calc(50%+9px)] mx-auto h-px bg-violet-500/50"
        />

        <div
          class="grid gap-4"
          :class="depth === 0 && step.branches.length === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'"
        >
          <div
            v-for="(branch, rIdx) in step.branches"
            :key="branch.id"
            class="flex flex-col items-stretch min-w-0"
          >
            <div class="w-px h-3.5 bg-violet-500/50 mx-auto" />

            <div class="flex justify-center">
              <div class="inline-flex items-center gap-1.5 flex-wrap justify-center rounded-full border border-violet-500/45 bg-card px-2.5 py-1 text-xs shadow-xs">
                <span class="font-semibold text-violet-600 dark:text-violet-400 tabular-nums shrink-0">
                  {{ branchPercent(step, branch.weight) }}
                </span>
                <Input
                  v-model="branch.label"
                  size="xs"
                  placeholder="分支名"
                  class="w-24 bg-background"
                />
                <span class="text-[11px] text-muted-foreground shrink-0">权重</span>
                <Input
                  type="number"
                  size="xs"
                  :model-value="branch.weight"
                  class="w-14 px-1 text-center tabular-nums bg-background"
                  @update:model-value="branch.weight = toClampedWeight($event)"
                />

                <Popconfirm
                  v-if="branch.steps.length > 0 && step.branches.length > 2"
                  :title="`随机分支「${branch.label || '选项'}」包含 ${branch.steps.length} 个子步骤，确定删除吗？`"
                  @confirm="step.branches.splice(rIdx, 1)"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground hover:text-destructive shrink-0"
                    aria-label="删除随机分支"
                  >
                    <Trash2 class="size-3" />
                  </Button>
                </Popconfirm>
                <Button
                  v-else-if="step.branches.length > 2"
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  class="text-muted-foreground hover:text-destructive shrink-0"
                  aria-label="删除随机分支"
                  @click="step.branches.splice(rIdx, 1)"
                >
                  <Trash2 class="size-3" />
                </Button>
              </div>
            </div>

            <div class="flex flex-col items-center select-none pointer-events-none">
              <div class="w-px h-3 bg-violet-500/50" />
              <div class="w-0 h-0 border-x-[4px] border-x-transparent border-t-[5px] border-t-violet-500/70" />
            </div>

            <StepFlowEditor
              :steps="branch.steps"
              :trigger-type="triggerType"
              :depth="depth + 1"
              :current-rule-id="currentRuleId"
            />
          </div>
        </div>

        <div
          v-if="depth === 0 && step.branches.length === 2 && idx < steps.length - 1"
          class="hidden md:block w-[calc(50%+9px)] mx-auto mt-2 h-px bg-border"
        />
      </div>

      <!-- 卡片外部的居中循环连线区：RepeatStep -->
      <div
        v-else-if="!collapsed[step.id] && step.kind === 'repeat'"
        class="flex flex-col items-stretch"
        :class="!step.enabled ? 'opacity-55' : ''"
      >
        <div class="w-px h-3.5 bg-teal-500/50 mx-auto" />

        <div class="flex justify-center">
          <div class="inline-flex items-center gap-1.5 flex-wrap justify-center rounded-full border border-teal-500/45 bg-card px-3 py-1 text-xs shadow-xs">
            <Repeat class="size-3 text-teal-600 dark:text-teal-400 shrink-0" />
            <span class="font-semibold text-teal-600 dark:text-teal-400">重复</span>
            <Input
              type="number"
              size="xs"
              :model-value="step.times"
              class="w-12 px-1 text-center font-mono tabular-nums bg-background"
              @update:model-value="step.times = toClampedRepeatTimes($event)"
            />
            <span class="text-muted-foreground">次 · 间隔</span>
            <Input
              type="number"
              size="xs"
              :model-value="step.intervalSeconds"
              class="w-14 px-1 text-center font-mono tabular-nums bg-background"
              @update:model-value="step.intervalSeconds = toClampedRepeatInterval($event)"
            />
            <span class="text-muted-foreground">秒</span>
            <code
              class="text-[11px] font-mono text-teal-600/90 dark:text-teal-400/90 ml-1"
              v-text="'{{vars.loopIndex}}'"
            />
          </div>
        </div>

        <div class="flex flex-col items-center select-none pointer-events-none">
          <div class="w-px h-3 bg-teal-500/50" />
          <div class="w-0 h-0 border-x-[4px] border-x-transparent border-t-[5px] border-t-teal-500/70" />
        </div>

        <StepFlowEditor
          :steps="step.steps"
          :trigger-type="triggerType"
          :depth="depth + 1"
          :current-rule-id="currentRuleId"
        />
      </div>
    </template>

    <!-- 底部居中添加步骤 + 零位移常驻拖放落点区（拖入分支/拖回主干均无布局跳动） -->
    <div
      class="flex flex-col items-center"
      @dragover="handleEndZoneDragOver"
      @dragleave="handleEndZoneDragLeave"
      @drop="handleEndZoneDrop"
    >
      <div
        v-if="steps.length > 0"
        class="w-px h-3.5 bg-border"
      />
      <div
        class="w-full min-h-[36px] flex items-center justify-center rounded-lg border transition-colors px-2 py-1"
        :class="
          canAcceptDropHere
            ? hoveredEndZone
              ? 'border-dashed border-primary bg-primary/15 text-primary'
              : 'border-dashed border-primary/50 bg-primary/5'
            : 'border-transparent'
        "
      >
        <span
          v-if="canAcceptDropHere"
          class="text-xs font-medium select-none pointer-events-none"
          :class="hoveredEndZone ? 'text-primary' : 'text-primary/85'"
        >
          {{ depth > 0 ? '松开即可移入此分支' : '松开即可移至主干末尾' }}
        </span>
        <StepPickerPopover
          v-else
          :trigger-type="triggerType"
          :depth="depth"
          :label="depth === 0 ? '添加执行步骤' : steps.length === 0 ? '添加分支卡片' : '追加步骤'"
          :variant="steps.length === 0 ? 'outline' : 'ghost'"
          @add-action="addActionStep"
          @add-control="addControlStep"
        />
      </div>
    </div>
  </div>
</template>
