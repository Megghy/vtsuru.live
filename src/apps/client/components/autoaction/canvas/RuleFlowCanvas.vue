<script setup lang="ts">
import '@xyflow/vue/style.css'

import { Background, Controls, MiniMap, VueFlow, setupVueFlow } from '@xyflow/vue'
import {
  ArrowDown,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowUp,
  Copy,
  Dice5,
  Eraser,
  FlaskConical,
  GitBranch,
  Hourglass,
  LayoutGrid,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Power,
  Repeat,
  SlidersHorizontal,
  Trash2,
  Variable,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import {
  MAX_REPEAT_INTERVAL_SECONDS,
  MAX_REPEAT_TIMES,
  createActionStep,
  createConditionBranch,
  createConditionStep,
  createRandomBranch,
  createRandomStep,
  createRepeatStep,
  createSetVarStep,
  createWaitStep,
  makeId,
} from '@/apps/client/store/autoAction/migration'
import { getActionMeta, getTriggerMeta, getVariablesForTrigger } from '@/apps/client/store/autoAction/registry'
import type { AutoActionRule, FlowStep, RuleExecutionResult } from '@/apps/client/store/autoAction/types'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'

import ConditionGroupEditor from '../ConditionGroupEditor.vue'
import RuleTriggerConfig from '../RuleTriggerConfig.vue'
import StepActionConfig from '../StepActionConfig.vue'
import FlowAddNode from './FlowAddNode.vue'
import FlowBranchEdge from './FlowBranchEdge.vue'
import FlowStepNode from './FlowStepNode.vue'
import type { FlowCanvasNode, FlowLayoutDirection } from './flowGraphBuilder'
import { buildRuleFlowGraph, findStepLocationById, TRIGGER_NODE_ID } from './flowGraphBuilder'

const props = defineProps<{
  rule: AutoActionRule
  testResult?: RuleExecutionResult | null
}>()

const emit = defineEmits<{
  (e: 'open-test'): void
  (e: 'clear-trace'): void
}>()

const direction = ref<FlowLayoutDirection>('TB')
const selectedNodeId = ref<string | null>(null)
const inspectorOpen = ref(false)
const manualPositions = ref<Record<string, { x: number; y: number }>>({})
const canvasWrapRef = ref<HTMLElement | null>(null)

type CanvasContextMenuState =
  | { kind: 'pane'; x: number; y: number }
  | { kind: 'trigger'; x: number; y: number }
  | { kind: 'step'; nodeId: string; x: number; y: number; confirmDelete?: boolean }

const contextMenu = ref<CanvasContextMenuState | null>(null)

const contextMenuStepLoc = computed(() => {
  if (contextMenu.value?.kind !== 'step') return null
  return findStepLocationById(props.rule.steps, contextMenu.value.nodeId)
})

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

function closeContextMenu() {
  contextMenu.value = null
}

function computeMenuCoords(event: MouseEvent): { x: number; y: number } {
  const rect = canvasWrapRef.value?.getBoundingClientRect()
  if (!rect) return { x: 16, y: 16 }
  const menuW = 204
  const menuH = 276
  const rawX = event.clientX - rect.left
  const rawY = event.clientY - rect.top
  return {
    x: Math.max(8, Math.min(rawX, rect.width - menuW - 8)),
    y: Math.max(8, Math.min(rawY, rect.height - menuH - 8)),
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
}

function handleCanvasNativeContextMenu(event: MouseEvent) {
  if (isEditableTarget(event.target)) return
  event.preventDefault()
}

function handlePaneContextMenu(event: MouseEvent) {
  if (isEditableTarget(event.target)) return
  event.preventDefault()
  const { x, y } = computeMenuCoords(event)
  contextMenu.value = { kind: 'pane', x, y }
}

function handleNodeContextMenu({ event, node }: { event: MouseEvent | TouchEvent; node: { id: string; type?: string } }) {
  if (!(event instanceof MouseEvent) || isEditableTarget(event.target)) return
  event.preventDefault()
  const { x, y } = computeMenuCoords(event)
  if (node.type === 'add') {
    contextMenu.value = { kind: 'pane', x, y }
    return
  }
  if (node.id === TRIGGER_NODE_ID) {
    selectedNodeId.value = TRIGGER_NODE_ID
    contextMenu.value = { kind: 'trigger', x, y }
    return
  }
  selectedNodeId.value = node.id
  contextMenu.value = { kind: 'step', nodeId: node.id, x, y }
}

function handleEdgeContextMenu({
  event,
  edge,
}: {
  event: MouseEvent | TouchEvent
  edge: { data?: { parentStepId?: string } }
}) {
  if (!(event instanceof MouseEvent)) return
  event.preventDefault()
  const { x, y } = computeMenuCoords(event)
  const parentId = edge.data?.parentStepId
  if (parentId) {
    selectedNodeId.value = parentId
    contextMenu.value = { kind: 'step', nodeId: parentId, x, y }
  } else {
    contextMenu.value = { kind: 'pane', x, y }
  }
}

function quickAddRootStep(kind: 'action' | 'condition' | 'wait' | 'random' | 'repeat' | 'set_var') {
  const meta = getTriggerMeta(props.rule.triggerType)
  const defaultField = getVariablesForTrigger(props.rule.triggerType)[0]?.path ?? 'user.guardLevel'
  const created =
    kind === 'action'
      ? createActionStep(meta.defaultActionType, props.rule.triggerType)
      : kind === 'condition'
        ? createConditionStep(defaultField)
        : kind === 'wait'
          ? createWaitStep(3)
          : kind === 'random'
            ? createRandomStep()
            : kind === 'repeat'
              ? createRepeatStep(3, 0)
              : createSetVarStep()
  props.rule.steps.push(created)
  closeContextMenu()
  openInspectorFor(created.id)
}

function handleContextMoveStep(delta: -1 | 1) {
  const loc = contextMenuStepLoc.value
  if (!loc) return
  const nextIndex = loc.index + delta
  if (nextIndex < 0 || nextIndex >= loc.parentList.length) return
  const [item] = loc.parentList.splice(loc.index, 1)
  loc.parentList.splice(nextIndex, 0, item)
  closeContextMenu()
}

function handleContextCloneStep() {
  const loc = contextMenuStepLoc.value
  if (!loc) return
  const copy = rekeyStepRecursive(JSON.parse(JSON.stringify(loc.step)) as FlowStep)
  loc.parentList.splice(loc.index + 1, 0, copy)
  selectedNodeId.value = copy.id
  closeContextMenu()
}

function handleContextDeleteStep() {
  const menu = contextMenu.value
  const loc = contextMenuStepLoc.value
  if (!menu || menu.kind !== 'step' || !loc) return
  if (stepHasChildren(loc.step) && !menu.confirmDelete) {
    contextMenu.value = { ...menu, confirmDelete: true }
    return
  }
  handleQuickDeleteStep(loc.step.id)
  closeContextMenu()
}

function handleWindowKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && contextMenu.value) {
    closeContextMenu()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleWindowKeydown)
  window.addEventListener('pointerdown', closeContextMenu)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleWindowKeydown)
  window.removeEventListener('pointerdown', closeContextMenu)
})

const flowId = computed(() => `autoaction-canvas-${props.rule.id}`)
const { fitView } = setupVueFlow()

const graph = computed(() =>
  buildRuleFlowGraph({
    rule: props.rule,
    selectedNodeId: selectedNodeId.value,
    direction: direction.value,
    testResult: props.testResult,
    manualPositions: manualPositions.value,
  }),
)

const canvasNodes = ref<FlowCanvasNode[]>([])

watch(
  graph,
  (next) => {
    canvasNodes.value = next.nodes
  },
  { immediate: true },
)

const hasManualPositions = computed(() => Object.keys(manualPositions.value).length > 0)

function handleNodeDragStop({ node }: { node: { id: string; position: { x: number; y: number } } }) {
  manualPositions.value = {
    ...manualPositions.value,
    [node.id]: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
  }
}

function resetAutoLayout() {
  manualPositions.value = {}
  void nextTick(() => {
    void fitView({ ...FIT_VIEW_OPTIONS, duration: 220 })
  })
}

const selectedStepLoc = computed(() => {
  if (!selectedNodeId.value || selectedNodeId.value === TRIGGER_NODE_ID) return null
  return findStepLocationById(props.rule.steps, selectedNodeId.value)
})

const selectedStep = computed(() => selectedStepLoc.value?.step ?? null)
const isTriggerSelected = computed(() => selectedNodeId.value === TRIGGER_NODE_ID)

const selectedStepHasChildren = computed(() => {
  const s = selectedStep.value
  return s ? stepHasChildren(s) : false
})

const FIT_VIEW_OPTIONS = { padding: 0.16, maxZoom: 0.95 }

watch(
  [() => props.rule.id, () => direction.value, () => graph.value.nodes.length],
  () => {
    void nextTick(() => {
      void fitView({ ...FIT_VIEW_OPTIONS, duration: 220 })
    })
  },
)

watch(
  () => props.rule.id,
  () => {
    selectedNodeId.value = null
    inspectorOpen.value = false
    manualPositions.value = {}
  },
)

watch(direction, () => {
  manualPositions.value = {}
})

function openInspectorFor(nodeId: string) {
  selectedNodeId.value = nodeId
  inspectorOpen.value = true
}

function closeInspector() {
  inspectorOpen.value = false
}

function toggleInspector() {
  if (inspectorOpen.value) {
    inspectorOpen.value = false
  } else {
    const hasValidSelection =
      selectedNodeId.value === TRIGGER_NODE_ID ||
      (selectedNodeId.value !== null && findStepLocationById(props.rule.steps, selectedNodeId.value) !== null)
    if (!hasValidSelection) {
      selectedNodeId.value = props.rule.steps[0]?.id ?? TRIGGER_NODE_ID
    }
    inspectorOpen.value = true
  }
}

function handleNodeClick({ node }: { node: { id: string; type?: string } }) {
  closeContextMenu()
  if (node.type === 'add') return
  openInspectorFor(node.id)
}

function handlePaneClick() {
  closeContextMenu()
  selectedNodeId.value = null
  inspectorOpen.value = false
}

function handleStepAdded(stepId: string) {
  openInspectorFor(stepId)
}

function handleQuickDeleteStep(stepId: string) {
  const loc = findStepLocationById(props.rule.steps, stepId)
  if (!loc) return
  loc.parentList.splice(loc.index, 1)
  if (
    selectedNodeId.value &&
    selectedNodeId.value !== TRIGGER_NODE_ID &&
    !findStepLocationById(props.rule.steps, selectedNodeId.value)
  ) {
    selectedNodeId.value = null
    inspectorOpen.value = false
  }
}

function moveSelectedStep(delta: -1 | 1) {
  const loc = selectedStepLoc.value
  if (!loc) return
  const nextIndex = loc.index + delta
  if (nextIndex < 0 || nextIndex >= loc.parentList.length) return
  const [item] = loc.parentList.splice(loc.index, 1)
  loc.parentList.splice(nextIndex, 0, item)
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

function cloneSelectedStep() {
  const loc = selectedStepLoc.value
  if (!loc) return
  const copy = rekeyStepRecursive(JSON.parse(JSON.stringify(loc.step)) as FlowStep)
  loc.parentList.splice(loc.index + 1, 0, copy)
  selectedNodeId.value = copy.id
}

function deleteSelectedStep() {
  const loc = selectedStepLoc.value
  if (!loc) return
  loc.parentList.splice(loc.index, 1)
  selectedNodeId.value = null
  inspectorOpen.value = false
}

function getInspectorTitle(step: FlowStep): string {
  if (step.kind === 'action') return getActionMeta(step.actionType).label
  if (step.kind === 'condition') return '条件分支 (If / Else)'
  if (step.kind === 'random') return '权重随机分支'
  if (step.kind === 'repeat') return '有限重复 (1~10次)'
  if (step.kind === 'wait') return '等待延迟'
  if (step.kind === 'set_var') return '读写变量'
  return '提前终止'
}

function addConditionBranchToSelected() {
  const step = selectedStep.value
  if (!step || step.kind !== 'condition') return
  const defaultField = getVariablesForTrigger(props.rule.triggerType)[0]?.path ?? 'user.guardLevel'
  step.branches.push(createConditionBranch(`分支 ${step.branches.length + 1}`, defaultField))
}

function addRandomBranchToSelected() {
  const step = selectedStep.value
  if (!step || step.kind !== 'random') return
  step.branches.push(createRandomBranch(`选项 ${step.branches.length + 1}`, 50))
}

function updateSelectedSetVarOperation(op: 'set' | 'increment' | 'delete') {
  const step = selectedStep.value
  if (!step || step.kind !== 'set_var') return
  step.operation = op
  const str = String(step.value ?? '')
  step.valueType = op === 'increment' ? 'number' : str.includes('{{') ? 'template' : 'string'
}

function updateSelectedSetVarValue(val: string | number | undefined) {
  const step = selectedStep.value
  if (!step || step.kind !== 'set_var') return
  const str = String(val ?? '')
  step.value = str
  step.valueType = step.operation === 'increment' ? 'number' : str.includes('{{') ? 'template' : 'string'
}
</script>

<template>
  <div class="relative flex flex-1 min-h-0 overflow-hidden bg-muted/10">
    <!-- 主画布区：独立工具条 + 全高画布，零遮挡零双滚动条 -->
    <div class="relative flex-1 min-w-0 h-full flex flex-col">
      <!-- 独立顶部工具栏（不遮挡触发器节点） -->
      <div class="px-3 py-1.5 border-b bg-background/80 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <template v-if="testResult">
            <Badge
              :variant="testResult.matched ? (testResult.error ? 'destructive' : 'success') : 'warning'"
              size="xs"
            >
              {{ testResult.matched ? '路径已高亮' : '未命中规则' }}
            </Badge>
            <span
              v-if="testResult.renderedText"
              class="text-xs text-muted-foreground max-w-[360px] truncate"
            >
              {{ testResult.renderedText }}
            </span>
          </template>
          <span
            v-else
            class="text-xs text-muted-foreground"
          >
            卡片内可直接修改常用参数，点击节点展开完整属性
          </span>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            class="gap-1"
            @click="direction = direction === 'TB' ? 'LR' : 'TB'"
          >
            <component
              :is="direction === 'TB' ? ArrowLeftRight : ArrowDownUp"
              class="size-3.5"
            />
            {{ direction === 'TB' ? '横向' : '纵向' }}
          </Button>

          <Button
            v-if="hasManualPositions"
            type="button"
            variant="ghost"
            size="xs"
            class="gap-1 text-primary"
            @click="resetAutoLayout"
          >
            <LayoutGrid class="size-3.5" />
            自动整理
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="xs"
            class="gap-1"
            @click="fitView({ ...FIT_VIEW_OPTIONS, duration: 220 })"
          >
            <Maximize2 class="size-3.5" />
            适配
          </Button>

          <Button
            type="button"
            variant="outline"
            size="xs"
            class="gap-1"
            @click="emit('open-test')"
          >
            <FlaskConical class="size-3.5" />
            沙盒跑图
          </Button>

          <Button
            v-if="testResult"
            type="button"
            variant="ghost"
            size="xs"
            class="gap-1 text-muted-foreground"
            @click="emit('clear-trace')"
          >
            <Eraser class="size-3.5" />
            清高亮
          </Button>

          <div class="w-px h-4 bg-border mx-0.5" />

          <Button
            type="button"
            :variant="inspectorOpen ? 'secondary' : 'ghost'"
            size="xs"
            class="gap-1"
            @click="toggleInspector"
          >
            <component
              :is="inspectorOpen ? PanelRightClose : PanelRightOpen"
              class="size-3.5"
            />
            属性
          </Button>
        </div>
      </div>

      <div
        ref="canvasWrapRef"
        class="relative flex-1 min-h-0"
        @contextmenu="handleCanvasNativeContextMenu"
      >
        <VueFlow
          :id="flowId"
          v-model:nodes="canvasNodes"
          :edges="graph.edges"
          :nodes-draggable="true"
          :nodes-connectable="false"
          :elements-selectable="true"
          :min-zoom="0.2"
          :max-zoom="1.4"
          fit-view
          :fit-view-options="FIT_VIEW_OPTIONS"
          @node-click="handleNodeClick"
          @node-drag-stop="handleNodeDragStop"
          @pane-click="handlePaneClick"
          @pane-context-menu="handlePaneContextMenu"
          @node-context-menu="handleNodeContextMenu"
          @edge-context-menu="handleEdgeContextMenu"
          @viewport-change-start="closeContextMenu"
        >
          <Background
            variant="dots"
            :gap="18"
            :size="1.1"
          />
          <Controls :show-interactive="false" />
          <MiniMap
            pannable
            zoomable
            class="!w-[144px] !h-[92px] !bg-card/90 !border !border-border !rounded-md"
          />

          <template #node-step="nodeProps">
            <FlowStepNode
              :data="(nodeProps.data as any)"
              :source-position="nodeProps.sourcePosition"
              :target-position="nodeProps.targetPosition"
              @inspect="openInspectorFor"
              @delete="handleQuickDeleteStep"
            />
          </template>

          <template #node-add="nodeProps">
            <FlowAddNode
              :data="(nodeProps.data as any)"
              :source-position="nodeProps.sourcePosition"
              :target-position="nodeProps.targetPosition"
              @added="handleStepAdded"
            />
          </template>

          <template #edge-branch="edgeProps">
            <FlowBranchEdge
              :id="edgeProps.id"
              :source-x="edgeProps.sourceX"
              :source-y="edgeProps.sourceY"
              :target-x="edgeProps.targetX"
              :target-y="edgeProps.targetY"
              :source-position="edgeProps.sourcePosition"
              :target-position="edgeProps.targetPosition"
              :style="edgeProps.style"
              :marker-end="edgeProps.markerEnd"
              :data="(edgeProps.data as any)"
              @inspect="openInspectorFor"
            />
          </template>
        </VueFlow>

        <!-- 自定义画布右键菜单 -->
        <div
          v-if="contextMenu"
          class="absolute z-30 w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg text-xs select-none"
          :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }"
          @click.stop
          @pointerdown.stop
          @contextmenu.prevent
        >
          <!-- 1. 空白画布右键菜单 -->
          <template v-if="contextMenu.kind === 'pane'">
            <div class="px-2 py-1 text-[11px] font-medium text-muted-foreground">
              追加顶层步骤
            </div>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="quickAddRootStep('action')"
            >
              <Plus class="size-3.5 text-emerald-500" />
              <span>新增执行动作</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="quickAddRootStep('condition')"
            >
              <GitBranch class="size-3.5 text-amber-500" />
              <span>新增条件分流</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="quickAddRootStep('wait')"
            >
              <Hourglass class="size-3.5 text-sky-500" />
              <span>新增等待延迟</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="quickAddRootStep('random')"
            >
              <Dice5 class="size-3.5 text-violet-500" />
              <span>新增权重随机</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="quickAddRootStep('repeat')"
            >
              <Repeat class="size-3.5 text-teal-500" />
              <span>新增有限重复</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="quickAddRootStep('set_var')"
            >
              <Variable class="size-3.5 text-primary" />
              <span>新增读写变量</span>
            </button>

            <div class="my-1 h-px bg-border" />

            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="direction = direction === 'TB' ? 'LR' : 'TB'; closeContextMenu()"
            >
              <component
                :is="direction === 'TB' ? ArrowLeftRight : ArrowDownUp"
                class="size-3.5 text-muted-foreground"
              />
              <span>切换为{{ direction === 'TB' ? '横向' : '纵向' }}布局</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="resetAutoLayout(); closeContextMenu()"
            >
              <LayoutGrid class="size-3.5 text-muted-foreground" />
              <span>自动整理布局</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="fitView({ ...FIT_VIEW_OPTIONS, duration: 220 }); closeContextMenu()"
            >
              <Maximize2 class="size-3.5 text-muted-foreground" />
              <span>适配画布视图</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="emit('open-test'); closeContextMenu()"
            >
              <FlaskConical class="size-3.5 text-muted-foreground" />
              <span>运行沙盒跑图</span>
            </button>
            <button
              v-if="testResult"
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors text-muted-foreground"
              @click="emit('clear-trace'); closeContextMenu()"
            >
              <Eraser class="size-3.5" />
              <span>清除路径高亮</span>
            </button>
          </template>

          <!-- 2. 触发器节点右键菜单 -->
          <template v-else-if="contextMenu.kind === 'trigger'">
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="openInspectorFor(TRIGGER_NODE_ID); closeContextMenu()"
            >
              <SlidersHorizontal class="size-3.5 text-primary" />
              <span>编辑触发条件与策略</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="emit('open-test'); closeContextMenu()"
            >
              <FlaskConical class="size-3.5 text-muted-foreground" />
              <span>运行沙盒跑图</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="resetAutoLayout(); closeContextMenu()"
            >
              <LayoutGrid class="size-3.5 text-muted-foreground" />
              <span>自动整理布局</span>
            </button>
          </template>

          <!-- 3. 步骤节点右键菜单 -->
          <template v-else-if="contextMenu.kind === 'step' && contextMenuStepLoc">
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="openInspectorFor(contextMenu.nodeId); closeContextMenu()"
            >
              <SlidersHorizontal class="size-3.5 text-primary" />
              <span>编辑详细属性</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="contextMenuStepLoc.step.enabled = !contextMenuStepLoc.step.enabled; closeContextMenu()"
            >
              <Power class="size-3.5 text-muted-foreground" />
              <span>{{ contextMenuStepLoc.step.enabled ? '禁用此节点' : '启用此节点' }}</span>
            </button>
            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors"
              @click="handleContextCloneStep"
            >
              <Copy class="size-3.5 text-muted-foreground" />
              <span>复制节点</span>
            </button>
            <button
              type="button"
              :disabled="contextMenuStepLoc.index === 0"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors disabled:opacity-40 disabled:pointer-events-none"
              @click="handleContextMoveStep(-1)"
            >
              <ArrowUp class="size-3.5 text-muted-foreground" />
              <span>上移一步</span>
            </button>
            <button
              type="button"
              :disabled="contextMenuStepLoc.index >= contextMenuStepLoc.parentList.length - 1"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent hover:text-accent-foreground transition-colors disabled:opacity-40 disabled:pointer-events-none"
              @click="handleContextMoveStep(1)"
            >
              <ArrowDown class="size-3.5 text-muted-foreground" />
              <span>下移一步</span>
            </button>

            <div class="my-1 h-px bg-border" />

            <button
              type="button"
              class="w-full flex items-center gap-2 px-2 py-1.5 rounded transition-colors text-destructive hover:bg-destructive/10"
              @click="handleContextDeleteStep"
            >
              <Trash2 class="size-3.5" />
              <span>{{ contextMenu.confirmDelete ? '再次点击确认删除子树' : '删除节点' }}</span>
            </button>
          </template>
        </div>
      </div>
    </div>

    <!-- 右侧按需展开的详细属性抽屉（宽屏并排停靠，窄屏右侧滑出） -->
    <aside
      v-if="inspectorOpen"
      class="w-[360px] max-w-[90vw] border-l bg-card flex flex-col shrink-0 overflow-hidden absolute right-0 inset-y-0 z-20 shadow-xl lg:static lg:shadow-none"
    >
      <div class="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 bg-muted/20 shrink-0">
        <div class="min-w-0">
          <div class="text-xs font-semibold text-foreground truncate">
            {{
              selectedStep
                ? getInspectorTitle(selectedStep)
                : isTriggerSelected
                  ? `触发器：${getTriggerMeta(rule.triggerType).label}`
                  : '详细属性'
            }}
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="收起属性面板"
          @click="closeInspector"
        >
          <X class="size-3.5" />
        </Button>
      </div>

      <ScrollArea class="flex-1 min-h-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
        <div class="p-3.5 space-y-3.5">
          <!-- 1. 触发节点：完整触发条件与策略面板 -->
          <RuleTriggerConfig
            v-if="isTriggerSelected"
            :rule="rule"
            mode="advanced"
            compact
          />

          <!-- 2. 步骤节点 -->
          <template v-else-if="selectedStep && selectedStepLoc">
            <!-- 节点通用控制条 -->
            <div class="flex items-center justify-between gap-2 pb-2.5 border-b">
              <div class="flex items-center gap-2">
                <Switch v-model:checked="selectedStep.enabled" />
                <span class="text-xs text-muted-foreground">
                  {{ selectedStep.enabled ? '已启用' : '已禁用' }}
                </span>
              </div>

              <div class="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  :disabled="selectedStepLoc.index === 0"
                  aria-label="上移节点"
                  @click="moveSelectedStep(-1)"
                >
                  <ArrowUp class="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  :disabled="selectedStepLoc.index >= selectedStepLoc.parentList.length - 1"
                  aria-label="下移节点"
                  @click="moveSelectedStep(1)"
                >
                  <ArrowDown class="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="复制节点"
                  @click="cloneSelectedStep"
                >
                  <Copy class="size-3.5" />
                </Button>
                <Popconfirm
                  v-if="selectedStepHasChildren"
                  title="该分支节点包含子步骤，确定一并删除吗？"
                  @confirm="deleteSelectedStep"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground hover:text-destructive"
                    aria-label="删除节点"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </Popconfirm>
                <Button
                  v-else
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  class="text-muted-foreground hover:text-destructive"
                  aria-label="删除节点"
                  @click="deleteSelectedStep"
                >
                  <Trash2 class="size-3.5" />
                </Button>
              </div>
            </div>

            <!-- 动作节点 -->
            <StepActionConfig
              v-if="selectedStep.kind === 'action'"
              :step="selectedStep"
              :trigger-type="rule.triggerType"
              :current-rule-id="rule.id"
            />

            <!-- 等待节点 -->
            <FormField
              v-else-if="selectedStep.kind === 'wait'"
              label="等待时长 (秒)"
            >
              <NumberField
                :model-value="selectedStep.seconds"
                :min="0"
                :max="3600"
                :step="1"
                @update:model-value="selectedStep.seconds = Math.max(0, Number($event ?? 0))"
              />
            </FormField>

            <!-- 读写变量节点 -->
            <div
              v-else-if="selectedStep.kind === 'set_var'"
              class="space-y-3"
            >
              <FormField label="变量作用域">
                <Select v-model="selectedStep.scope">
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="runtime">临时变量 (vars.xxx)</SelectItem>
                    <SelectItem value="persistent">持久变量 (storage.xxx)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="变量名">
                <Input
                  v-model="selectedStep.key"
                  placeholder="例如：giftCount"
                  class="font-mono"
                />
              </FormField>
              <FormField label="操作方式">
                <Select
                  :model-value="selectedStep.operation"
                  @update:model-value="(v) => updateSelectedSetVarOperation(v as 'set' | 'increment' | 'delete')"
                >
                  <SelectTrigger class="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="set">赋值 (Set)</SelectItem>
                    <SelectItem value="increment">数值递增 (+N)</SelectItem>
                    <SelectItem value="delete">删除 (Delete)</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField
                v-if="selectedStep.operation !== 'delete'"
                :label="selectedStep.operation === 'increment' ? '递增步长' : '变量值（支持模板插值）'"
              >
                <Input
                  :model-value="String(selectedStep.value ?? '')"
                  placeholder="例如：1 或 {{user.name}}"
                  @update:model-value="updateSelectedSetVarValue"
                />
              </FormField>
            </div>

            <!-- 终止节点 -->
            <SettingRow
              v-else-if="selectedStep.kind === 'stop'"
              variant="compact"
              title="同时阻断更低优先级的同类规则"
            >
              <Switch v-model:checked="selectedStep.stopPropagation" />
            </SettingRow>

            <!-- 条件分支节点 -->
            <div
              v-else-if="selectedStep.kind === 'condition'"
              class="space-y-3"
            >
              <FormField label="节点名称（可选）">
                <Input
                  :model-value="selectedStep.label ?? ''"
                  placeholder="例如：按礼物价值分流"
                  @update:model-value="selectedStep.label = String($event ?? '')"
                />
              </FormField>

              <div
                v-for="(br, bIdx) in selectedStep.branches"
                :key="br.id"
                class="rounded-md border p-2.5 space-y-2 bg-muted/15"
              >
                <div class="flex items-center justify-between gap-2">
                  <Input
                    v-model="br.label"
                    placeholder="分支名称"
                    class="flex-1"
                  />
                  <Popconfirm
                    v-if="br.steps.length > 0 && selectedStep.branches.length > 1"
                    :title="`分支「${br.label || '条件分支'}」包含 ${br.steps.length} 个子步骤，确定删除吗？`"
                    @confirm="selectedStep.branches.splice(bIdx, 1)"
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      class="text-muted-foreground hover:text-destructive shrink-0"
                      aria-label="删除分支"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </Popconfirm>
                  <Button
                    v-else
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground hover:text-destructive shrink-0"
                    :disabled="selectedStep.branches.length <= 1"
                    aria-label="删除分支"
                    @click="selectedStep.branches.splice(bIdx, 1)"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </div>

                <ConditionGroupEditor
                  :model-value="br.condition"
                  :trigger-type="rule.triggerType"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="xs"
                class="gap-1 w-full"
                @click="addConditionBranchToSelected"
              >
                <Plus class="size-3.5" />
                新增「否则如果」分支
              </Button>
            </div>

            <!-- 权重随机节点 -->
            <div
              v-else-if="selectedStep.kind === 'random'"
              class="space-y-2.5"
            >
              <div
                v-for="(br, bIdx) in selectedStep.branches"
                :key="br.id"
                class="flex items-center gap-2 rounded-md border p-2 bg-muted/15"
              >
                <Input
                  v-model="br.label"
                  placeholder="选项名"
                  class="flex-1"
                />
                <NumberField
                  :model-value="br.weight"
                  :min="1"
                  :max="1000"
                  class="w-20 shrink-0"
                  @update:model-value="br.weight = Math.max(1, Number($event ?? 1))"
                />
                <Popconfirm
                  v-if="br.steps.length > 0 && selectedStep.branches.length > 2"
                  :title="`随机分支「${br.label || '选项'}」包含 ${br.steps.length} 个子步骤，确定删除吗？`"
                  @confirm="selectedStep.branches.splice(bIdx, 1)"
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    class="text-muted-foreground hover:text-destructive shrink-0"
                    aria-label="删除随机分支"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </Popconfirm>
                <Button
                  v-else
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  class="text-muted-foreground hover:text-destructive shrink-0"
                  :disabled="selectedStep.branches.length <= 2"
                  aria-label="删除随机分支"
                  @click="selectedStep.branches.splice(bIdx, 1)"
                >
                  <Trash2 class="size-3.5" />
                </Button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="xs"
                class="gap-1 w-full"
                @click="addRandomBranchToSelected"
              >
                <Plus class="size-3.5" />
                新增随机选项
              </Button>
            </div>

            <!-- 有限重复节点 -->
            <div
              v-else-if="selectedStep.kind === 'repeat'"
              class="space-y-3"
            >
              <FormField label="节点名称（可选）">
                <Input
                  :model-value="selectedStep.label ?? ''"
                  placeholder="例如：连闪表情 3 次"
                  @update:model-value="selectedStep.label = String($event ?? '')"
                />
              </FormField>
              <FormField
                label="重复次数（1 ~ 10 次）"
                hint="循环体内可通过 {{vars.loopIndex}} / {{vars.loopCount}} 读取当前轮次"
              >
                <NumberField
                  :model-value="selectedStep.times"
                  :min="1"
                  :max="MAX_REPEAT_TIMES"
                  :step="1"
                  @update:model-value="selectedStep.times = Math.min(MAX_REPEAT_TIMES, Math.max(1, Math.round(Number($event ?? 1))))"
                />
              </FormField>
              <FormField label="每次重复间隔（秒，0 ~ 60）">
                <NumberField
                  :model-value="selectedStep.intervalSeconds"
                  :min="0"
                  :max="MAX_REPEAT_INTERVAL_SECONDS"
                  :step="0.5"
                  @update:model-value="selectedStep.intervalSeconds = Math.min(MAX_REPEAT_INTERVAL_SECONDS, Math.max(0, Number($event ?? 0)))"
                />
              </FormField>
            </div>
          </template>

          <!-- 未选中 -->
          <div
            v-else
            class="py-8 text-center text-xs text-muted-foreground"
          >
            点击画布中的触发器或步骤节点可在此编辑完整参数。
          </div>
        </div>
      </ScrollArea>
    </aside>
  </div>
</template>
