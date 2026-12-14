<script setup lang="ts">
import {
  ArrowDown,
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Filter,
  FlaskConical,
  GitBranch,
  GitFork,
  List,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-vue-next'
import { computed, defineAsyncComponent, ref } from 'vue'

import { createActionStep, createConditionStep } from '@/apps/client/store/autoAction/migration'
import {
  ACTION_GROUPS,
  getActionMeta,
  getCompatibleActionsForTrigger,
  getTriggerMeta,
  getVariablesForTrigger,
  TRIGGER_GROUPS,
  TRIGGER_REGISTRY,
} from '@/apps/client/store/autoAction/registry'
import type { ActionStep, ActionType, AutoActionRule, RuleExecutionResult } from '@/apps/client/store/autoAction/types'
import { useAutoAction } from '@/apps/client/store/useAutoAction'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import RuleTriggerConfig from './RuleTriggerConfig.vue'
import StepActionConfig from './StepActionConfig.vue'
import StepFlowEditor from './StepFlowEditor.vue'
import { getActionIcon, getTriggerIcon } from './iconMap'

// 节点画布按需懒加载，不影响简洁模式与工作台首屏体积
const RuleFlowCanvas = defineAsyncComponent(() => import('./canvas/RuleFlowCanvas.vue'))

const props = defineProps<{
  rule: AutoActionRule
  hasUnsavedChanges: boolean
  testResult?: RuleExecutionResult | null
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'revert'): void
  (e: 'test', rule: AutoActionRule): void
  (e: 'clear-trace'): void
  (e: 'duplicate', rule: AutoActionRule): void
  (e: 'delete', rule: AutoActionRule): void
}>()

const autoActionStore = useAutoAction()
const triggerConfigRef = ref<InstanceType<typeof RuleTriggerConfig> | null>(null)

const triggerMeta = computed(() => getTriggerMeta(props.rule.triggerType))

const isComplexRule = computed(() => {
  const r = props.rule
  if (r.steps.length > 1) return true
  if (r.steps.length === 1) {
    const first = r.steps[0]
    if (first.kind !== 'action') return true
    if (first.accountId && first.accountId !== 'global') return true
    if ((first.autoRevertSeconds ?? 0) > 0) return true
  }
  if (r.policy.batching?.enabled) return true
  if (r.policy.userFilter?.enabled) return true
  if (r.policy.logicalExpression?.trim()) return true
  if (r.policy.stopPropagation) return true
  if (r.policy.cooldownMode === 'user') return true
  return false
})

const isAdvancedView = computed(() => autoActionStore.uiMode === 'advanced' || isComplexRule.value)
const isCanvasMode = computed(() => isAdvancedView.value && autoActionStore.advancedEditorView === 'canvas')

const primaryActionStep = computed<ActionStep | null>(() => {
  if (props.rule.steps.length === 1 && props.rule.steps[0].kind === 'action') {
    return props.rule.steps[0]
  }
  return null
})

const groupedCompatibleActions = computed(() => {
  const compatible = getCompatibleActionsForTrigger(props.rule.triggerType)
  return ACTION_GROUPS.map((group) => ({
    ...group,
    items: compatible.filter((a) => a.group === group.id),
  })).filter((g) => g.items.length > 0)
})

const groupedTriggers = computed(() =>
  TRIGGER_GROUPS.map((group) => ({
    ...group,
    items: Object.values(TRIGGER_REGISTRY).filter((t) => t.group === group.id),
  })),
)

function handleSimpleActionTypeChange(val: string) {
  const nextType = val as ActionType
  const existing = primaryActionStep.value
  if (existing && existing.actionType === nextType) return
  const nextStep = createActionStep(nextType, props.rule.triggerType)
  if (existing?.template && getActionMeta(nextType).needsTemplate) {
    nextStep.template = existing.template
  }
  props.rule.steps = [nextStep]
}

const hasTopLevelCondition = computed(() => props.rule.steps[0]?.kind === 'condition')

/** 在「当 → 则执行」居中连接线上快速插入条件分流：若现有步骤均为平铺步骤则自动收纳进「如果」分支 */
function handleInsertGateCondition() {
  const defaultField = getVariablesForTrigger(props.rule.triggerType)[0]?.path ?? 'user.guardLevel'
  const condStep = createConditionStep(defaultField)
  const canWrapFlatSteps =
    props.rule.steps.length > 0 &&
    props.rule.steps.every((s) => s.kind !== 'condition' && s.kind !== 'random' && s.kind !== 'repeat')

  if (canWrapFlatSteps) {
    condStep.branches[0].steps = [...props.rule.steps]
    props.rule.steps = [condStep]
  } else {
    props.rule.steps.unshift(condStep)
  }
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <!-- 统一顶部操作条（平齐贴边，不占用画布内部空间） -->
    <div class="shrink-0 flex items-center justify-between gap-x-2 gap-y-1.5 flex-wrap border-b bg-background/95 px-3 py-2">
      <div class="flex items-center gap-2 flex-wrap min-w-0 flex-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          class="gap-1 shrink-0"
          @click="emit('back')"
        >
          <ArrowLeft class="size-3.5" />
          返回
        </Button>

        <div class="w-px h-4 bg-border shrink-0" />

        <Input
          :model-value="rule.name"
          placeholder="规则名称"
          class="w-36 sm:w-44 min-w-[110px] max-w-[220px] font-medium"
          @update:model-value="rule.name = String($event ?? '')"
        />

        <div class="flex items-center gap-1.5 shrink-0">
          <Switch
            :checked="rule.enabled"
            @update:checked="(v) => { rule.enabled = v; autoActionStore.syncScheduledTimers() }"
          />
          <span class="text-xs text-muted-foreground">{{ rule.enabled ? '启用' : '停用' }}</span>
        </div>

        <Select
          v-if="isAdvancedView"
          :model-value="rule.profileId || 'all'"
          @update:model-value="rule.profileId = String($event)"
        >
          <SelectTrigger class="w-28 shrink-0">
            <SelectValue placeholder="场景方案" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部场景</SelectItem>
            <SelectItem
              v-for="p in autoActionStore.profiles"
              :key="p.id"
              :value="p.id"
            >
              {{ p.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Badge
          v-if="autoActionStore.uiMode === 'simple' && isComplexRule"
          variant="outline"
          size="xs"
          class="shrink-0 border-violet-500/40 text-violet-600 dark:text-violet-400 bg-violet-500/10"
        >
          含高级编排
        </Badge>
      </div>

      <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
        <!-- 高级模式视图切换：置于顶栏，减少多余卡片头 -->
        <ToggleGroup
          v-if="isAdvancedView"
          type="single"
          :model-value="autoActionStore.advancedEditorView"
          @update:model-value="(v) => v && (autoActionStore.advancedEditorView = v as 'list' | 'canvas')"
        >
          <ToggleGroupItem
            value="list"
            class="gap-1"
          >
            <List class="size-3.5" />
            列表
          </ToggleGroupItem>
          <ToggleGroupItem
            value="canvas"
            class="gap-1"
          >
            <GitFork class="size-3.5" />
            画布
          </ToggleGroupItem>
        </ToggleGroup>

        <Badge
          variant="outline"
          size="xs"
          class="gap-1 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/5"
        >
          <Check class="size-3" />
          已保存
        </Badge>

        <Button
          v-if="hasUnsavedChanges"
          type="button"
          variant="ghost"
          size="xs"
          class="gap-1"
          @click="emit('revert')"
        >
          <RotateCcw class="size-3.5" />
          还原
        </Button>

        <Button
          v-if="!isCanvasMode"
          type="button"
          variant="outline"
          size="xs"
          class="gap-1"
          @click="emit('test', rule)"
        >
          <FlaskConical class="size-3.5" />
          沙盒测试
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="复制规则"
          @click="emit('duplicate', rule)"
        >
          <Copy class="size-3.5" />
        </Button>

        <Popconfirm
          :title="`确定删除规则「${rule.name || '未命名规则'}」吗？`"
          @confirm="emit('delete', rule)"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            class="text-muted-foreground hover:text-destructive"
            aria-label="删除规则"
          >
            <Trash2 class="size-3.5" />
          </Button>
        </Popconfirm>
      </div>
    </div>

    <!-- 模式 A：高级节点画布（铺满剩余 100% 视口高度，触发器已内置为首个节点） -->
    <RuleFlowCanvas
      v-if="isCanvasMode"
      class="flex-1 min-h-0"
      :rule="rule"
      :test-result="testResult"
      @open-test="emit('test', rule)"
      @clear-trace="emit('clear-trace')"
    />

    <!-- 模式 B：简洁模式 / 高级列表模式（沉底背景 + 阶梯语义卡片 + 因果连接线） -->
    <div
      v-else
      class="flex-1 min-h-0 overflow-y-auto scrollbar-thin bg-muted/20 px-4 py-5"
    >
      <div class="max-w-4xl mx-auto">
        <!-- ① 当（触发条件） -->
        <Card class="overflow-hidden border-l-[3px] border-l-primary shadow-sm">
          <div class="px-4 py-2.5 border-b bg-muted/25 flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-2">
              <Badge
                variant="default"
                size="xs"
                class="font-semibold"
              >
                当
              </Badge>
              <component
                :is="getTriggerIcon(rule.triggerType)"
                class="size-4 text-primary"
              />
              <span class="text-sm font-semibold text-foreground">{{ triggerMeta.label }}</span>
            </div>

            <div class="w-44">
              <Select
                :model-value="rule.triggerType"
                @update:model-value="triggerConfigRef?.handleTriggerTypeSelect(String($event))"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="切换触发器" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup
                    v-for="group in groupedTriggers"
                    :key="group.id"
                  >
                    <SelectLabel>{{ group.label }}</SelectLabel>
                    <SelectItem
                      v-for="item in group.items"
                      :key="item.type"
                      :value="item.type"
                    >
                      {{ item.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <CardContent class="p-4">
            <RuleTriggerConfig
              ref="triggerConfigRef"
              :rule="rule"
              :mode="isAdvancedView ? 'advanced' : 'simple'"
              hide-trigger-selector
            />
          </CardContent>
        </Card>

        <!-- 因果流向连接器（居中主轴：上下严丝合缝连接卡片边框） -->
        <div class="flex flex-col items-center">
          <div class="w-px h-3.5 bg-border" />
          <div class="flex items-center justify-center gap-1.5 flex-wrap">
            <span
              v-if="rule.policy.userFilter?.enabled"
              class="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400"
            >
              <Filter class="size-3" />
              观众门槛
            </span>
            <span
              v-if="rule.policy.logicalExpression?.trim()"
              class="inline-flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-600 dark:text-violet-400"
            >
              <Code2 class="size-3" />
              前置表达式
            </span>
            <button
              v-if="isAdvancedView && !hasTopLevelCondition"
              type="button"
              class="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-background px-2.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 shadow-xs transition-colors hover:bg-amber-500/10 hover:border-amber-500/60"
              @click="handleInsertGateCondition"
            >
              <GitBranch class="size-3" />
              条件分流
            </button>
            <div
              v-else
              class="size-5 rounded-full border bg-background flex items-center justify-center text-muted-foreground select-none"
            >
              <ArrowDown class="size-3" />
            </div>
          </div>
          <div class="w-px h-3.5 bg-border" />
        </div>

        <!-- ② 则执行：简洁模式用单卡，高级列表模式直接以居中流卡片衔接（不再多套一层流水线大框） -->
        <Card
          v-if="!isAdvancedView"
          class="overflow-hidden border-l-[3px] border-l-emerald-500 shadow-sm"
        >
          <div class="px-4 py-2.5 border-b bg-muted/25 flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-2">
              <Badge
                variant="secondary"
                size="xs"
                class="font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              >
                则执行
              </Badge>
              <component
                :is="primaryActionStep ? getActionIcon(primaryActionStep.actionType) : SlidersHorizontal"
                class="size-4 text-emerald-600 dark:text-emerald-400"
              />
              <span class="text-sm font-semibold text-foreground">
                {{ primaryActionStep ? getActionMeta(primaryActionStep.actionType).label : '选择执行动作' }}
              </span>
            </div>

            <div class="w-48">
              <Select
                :model-value="primaryActionStep?.actionType ?? ''"
                @update:model-value="handleSimpleActionTypeChange(String($event))"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="选择要执行的动作..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup
                    v-for="group in groupedCompatibleActions"
                    :key="group.id"
                  >
                    <SelectLabel>{{ group.label }}</SelectLabel>
                    <SelectItem
                      v-for="act in group.items"
                      :key="act.type"
                      :value="act.type"
                    >
                      {{ act.label }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <CardContent class="p-4 space-y-3">
            <StepActionConfig
              v-if="primaryActionStep"
              :step="primaryActionStep"
              :trigger-type="rule.triggerType"
              :current-rule-id="rule.id"
              simple-mode
            />
            <div
              v-else
              class="rounded-md border border-dashed py-6 text-center text-xs text-muted-foreground"
            >
              请在右上角选择一个执行动作（如发送弹幕、播放音效、OBS / VTS 联动等）
            </div>

            <div class="pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap">
              <span class="text-xs text-muted-foreground">
                需要多步串行、等待延时或「如果 / 否则」分支画布？
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                class="gap-1 text-primary"
                @click="autoActionStore.uiMode = 'advanced'"
              >
                <SlidersHorizontal class="size-3.5" />
                切换至高级模式
              </Button>
            </div>
          </CardContent>
        </Card>

        <StepFlowEditor
          v-else
          :steps="rule.steps"
          :trigger-type="rule.triggerType"
          :current-rule-id="rule.id"
        />
      </div>
    </div>
  </div>
</template>
