<script setup lang="ts">
import { Handle, Position } from '@xyflow/vue'
import {
  CheckCircle2,
  CircleSlash,
  Dice5,
  Eye,
  GitBranch,
  Hourglass,
  OctagonX,
  Plus,
  Repeat,
  SlidersHorizontal,
  StopCircle,
  Trash2,
  Variable,
  Workflow,
  XCircle,
} from 'lucide-vue-next'
import { computed } from 'vue'

import { MAX_REPEAT_INTERVAL_SECONDS, createConditionBranch, createRandomBranch } from '@/apps/client/store/autoAction/migration'
import { getActionMeta, getVariablesForTrigger } from '@/apps/client/store/autoAction/registry'
import type { FlowStep } from '@/apps/client/store/autoAction/types'
import { ActionType } from '@/apps/client/store/autoAction/types'
import { useAutoAction } from '@/apps/client/store/useAutoAction'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Switch } from '@/shared/ui/switch'
import { Textarea } from '@/shared/ui/textarea'

import { ACTION_GROUP_BADGE_CLASS, getActionIcon, getTriggerIcon } from '../iconMap'
import type { StepNodeData, TriggerNodeData } from './flowGraphBuilder'
import { TRIGGER_NODE_ID } from './flowGraphBuilder'

const props = defineProps<{
  data: TriggerNodeData | StepNodeData
  sourcePosition?: Position
  targetPosition?: Position
}>()

const emit = defineEmits<{
  (e: 'inspect', nodeId: string): void
  (e: 'delete', stepId: string): void
}>()

const autoActionStore = useAutoAction()
const isTrigger = computed(() => props.data.kind === 'trigger')
const step = computed<FlowStep | null>(() => (props.data.kind === 'step' ? props.data.step : null))
const actionMeta = computed(() =>
  step.value?.kind === 'action' ? getActionMeta(step.value.actionType) : null,
)
const calledTargetRuleName = computed(() => {
  const s = step.value
  if (!s || s.kind !== 'action' || s.actionType !== ActionType.CALL_RULE) return null
  const targetId = s.config.targetRuleId?.trim()
  if (!targetId) return null
  return autoActionStore.autoActions.find((r) => r.id === targetId)?.name || '未找到目标规则'
})

const hasNestedChildren = computed(() => {
  const s = step.value
  if (!s) return false
  if (s.kind === 'condition') {
    return s.branches.some((b) => b.steps.length > 0) || s.elseSteps.length > 0
  }
  if (s.kind === 'random') {
    return s.branches.some((b) => b.steps.length > 0)
  }
  if (s.kind === 'repeat') {
    return s.steps.length > 0
  }
  return false
})

const accentClass = computed(() => {
  if (props.data.kind === 'trigger') return 'border-l-primary'
  const s = props.data.step
  if (s.kind === 'condition') return 'border-l-amber-500'
  if (s.kind === 'random') return 'border-l-violet-500'
  if (s.kind === 'repeat') return 'border-l-teal-500'
  if (s.kind === 'wait') return 'border-l-sky-500'
  if (s.kind === 'stop') return 'border-l-destructive'
  return 'border-l-emerald-500'
})

const traceStatus = computed(() => (props.data.kind === 'step' ? props.data.trace?.status : undefined))

const traceRingClass = computed(() => {
  if (props.data.kind === 'trigger') {
    if (props.data.matched === true) return 'ring-2 ring-emerald-500/60 border-emerald-500/50'
    if (props.data.matched === false) return 'ring-2 ring-amber-500/60 border-amber-500/50'
    return ''
  }
  switch (traceStatus.value) {
    case 'executed':
      return 'ring-2 ring-emerald-500/60 border-emerald-500/50'
    case 'preview':
      return 'ring-2 ring-sky-500/60 border-sky-500/50'
    case 'branch_matched':
      return 'ring-2 ring-violet-500/60 border-violet-500/50'
    case 'failed':
      return 'ring-2 ring-destructive/70 border-destructive/60'
    case 'stopped':
      return 'ring-2 ring-amber-500/60 border-amber-500/50'
    default:
      return ''
  }
})

const traceBadgeInfo = computed(() => {
  switch (traceStatus.value) {
    case 'executed':
      return { label: '已执行', icon: CheckCircle2, cls: 'text-emerald-600 dark:text-emerald-400' }
    case 'preview':
      return { label: '预览', icon: Eye, cls: 'text-sky-600 dark:text-sky-400' }
    case 'branch_matched':
      return { label: '命中', icon: GitBranch, cls: 'text-violet-600 dark:text-violet-400' }
    case 'failed':
      return { label: '失败', icon: XCircle, cls: 'text-destructive' }
    case 'stopped':
      return { label: '终止', icon: OctagonX, cls: 'text-amber-600 dark:text-amber-400' }
    case 'skipped':
      return { label: '跳过', icon: CircleSlash, cls: 'text-muted-foreground' }
    default:
      return null
  }
})

const isDisabled = computed(() => props.data.kind === 'step' && !props.data.step.enabled)

const stepIcon = computed(() => {
  if (props.data.kind === 'trigger') return getTriggerIcon(props.data.triggerType)
  const s = props.data.step
  if (s.kind === 'action') return getActionIcon(s.actionType)
  if (s.kind === 'condition') return GitBranch
  if (s.kind === 'random') return Dice5
  if (s.kind === 'repeat') return Repeat
  if (s.kind === 'wait') return Hourglass
  if (s.kind === 'set_var') return Variable
  return StopCircle
})

const iconBoxClass = computed(() => {
  if (props.data.kind === 'trigger') return 'bg-primary/15 text-primary border-primary/30'
  const s = props.data.step
  if (s.kind === 'action') {
    const group = getActionMeta(s.actionType).group
    return ACTION_GROUP_BADGE_CLASS[group] || 'bg-muted text-foreground border-border'
  }
  if (s.kind === 'condition') return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
  if (s.kind === 'random') return 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30'
  if (s.kind === 'repeat') return 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30'
  if (s.kind === 'wait') return 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30'
  if (s.kind === 'stop') return 'bg-destructive/15 text-destructive border-destructive/30'
  return 'bg-primary/10 text-primary border-primary/20'
})

// 触发器冷却快捷读写
const triggerCooldownSec = computed({
  get: () => {
    if (props.data.kind !== 'trigger') return 0
    const p = props.data.rule.policy
    return p.cooldownMode === 'none' ? 0 : p.cooldownSeconds || 0
  },
  set: (v: string | number) => {
    if (props.data.kind !== 'trigger') return
    const sec = Math.min(86400, Math.max(0, Math.round(Number(v) || 0)))
    if (sec === 0) {
      props.data.rule.policy.cooldownMode = 'none'
      props.data.rule.policy.cooldownSeconds = 0
    } else {
      if (props.data.rule.policy.cooldownMode === 'none') {
        props.data.rule.policy.cooldownMode = 'rule'
      }
      props.data.rule.policy.cooldownSeconds = sec
    }
  },
})

const audioVolumePercent = computed({
  get: () => {
    if (step.value?.kind !== 'action') return 80
    return Math.round((step.value.config.audioVolume ?? 0.8) * 100)
  },
  set: (v: string | number) => {
    if (step.value?.kind !== 'action') return
    const clamped = Math.min(100, Math.max(0, Math.round(Number(v) || 0)))
    step.value.config.audioVolume = Number((clamped / 100).toFixed(2))
  },
})

function addBranchQuick() {
  const s = step.value
  if (!s) return
  if (s.kind === 'condition') {
    const defaultField = getVariablesForTrigger(props.data.triggerType)[0]?.path ?? 'user.guardLevel'
    s.branches.push(createConditionBranch(`分支 ${s.branches.length + 1}`, defaultField))
  } else if (s.kind === 'random') {
    s.branches.push(createRandomBranch(`选项 ${s.branches.length + 1}`, 50))
  }
}

function updateSetVarValue(val: string | number | undefined) {
  const s = step.value
  if (!s || s.kind !== 'set_var') return
  const str = String(val ?? '')
  s.value = str
  s.valueType = s.operation === 'increment' ? 'number' : str.includes('{{') ? 'template' : 'string'
}

function toFiniteNumber(val: string | number, fallback = 0): number {
  const parsed = Number(val)
  return Number.isFinite(parsed) ? parsed : fallback
}
</script>

<template>
  <div
    class="group w-[272px] rounded-lg border border-l-[3px] bg-card px-2.5 py-2 shadow-sm transition-all select-none cursor-grab active:cursor-grabbing"
    :class="[
      accentClass,
      data.selected ? 'border-primary ring-2 ring-primary/30 shadow-md' : 'border-border hover:border-primary/40',
      traceRingClass,
      isDisabled ? 'opacity-55' : '',
    ]"
  >
    <Handle
      v-if="!isTrigger"
      type="target"
      :position="targetPosition ?? Position.Top"
      class="!size-2 !bg-muted-foreground/60 !border-card"
    />

    <!-- 卡片顶栏：图标 + 标题 + 快捷开关/操作 -->
    <div class="flex items-center gap-1.5">
      <div
        class="size-6 rounded-md border flex items-center justify-center shrink-0"
        :class="iconBoxClass"
      >
        <component
          :is="stepIcon"
          class="size-3.5"
        />
      </div>

      <span class="text-xs font-semibold text-foreground truncate flex-1 min-w-0">
        {{ data.title }}
      </span>

      <div
        class="nodrag nopan nowheel flex items-center gap-0.5 shrink-0"
        @click.stop
        @pointerdown.stop
      >
        <span
          v-if="traceBadgeInfo"
          class="inline-flex items-center gap-0.5 text-[11px] font-medium mr-0.5"
          :class="traceBadgeInfo.cls"
        >
          <component
            :is="traceBadgeInfo.icon"
            class="size-3"
          />
          {{ traceBadgeInfo.label }}
        </span>

        <Badge
          v-else-if="data.kind === 'trigger'"
          variant="default"
          size="xs"
        >
          触发
        </Badge>

        <Badge
          v-else-if="data.kind === 'step' && data.badge"
          variant="secondary"
          size="xs"
        >
          {{ data.badge }}
        </Badge>

        <Switch
          v-if="step"
          :checked="step.enabled"
          class="scale-75 origin-right"
          aria-label="启用或禁用此节点"
          @update:checked="step.enabled = $event"
        />

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          class="size-5 opacity-60 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
          aria-label="展开详细配置"
          @click="emit('inspect', isTrigger ? TRIGGER_NODE_ID : step!.id)"
        >
          <SlidersHorizontal class="size-3" />
        </Button>

        <Popconfirm
          v-if="step && hasNestedChildren"
          title="该分支节点包含子步骤，确定一并删除吗？"
          @confirm="emit('delete', step.id)"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            class="size-5 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
            aria-label="删除节点"
          >
            <Trash2 class="size-3" />
          </Button>
        </Popconfirm>
        <Button
          v-else-if="step"
          type="button"
          variant="ghost"
          size="icon-xs"
          class="size-5 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
          aria-label="删除节点"
          @click="emit('delete', step.id)"
        >
          <Trash2 class="size-3" />
        </Button>
      </div>
    </div>

    <!-- 内联编辑主区域（隔离画布拖拽与滚轮缩放） -->
    <div
      class="nodrag nopan nowheel mt-2 space-y-1.5"
      @click.stop
      @pointerdown.stop
    >
      <!-- 1. 触发器节点内联快捷编辑 -->
      <template v-if="data.kind === 'trigger'">
        <p class="text-[11px] text-muted-foreground truncate">
          {{ data.subtitle }}
        </p>

        <div class="flex items-center justify-between gap-1.5 pt-0.5">
          <div class="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              class="px-1.5 py-0.5 rounded border text-[11px] transition-colors"
              :class="
                data.rule.policy.onlyDuringLive
                  ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                  : 'border-border bg-muted/30 text-muted-foreground hover:text-foreground'
              "
              @click="data.rule.policy.onlyDuringLive = !data.rule.policy.onlyDuringLive"
            >
              仅开播
            </button>

            <Badge
              v-for="tag in data.badges.slice(0, 2)"
              :key="tag"
              variant="outline"
              size="xs"
            >
              {{ tag }}
            </Badge>
          </div>

          <div class="inline-flex items-center gap-1 text-[11px] text-muted-foreground shrink-0">
            <span>冷却</span>
            <Input
              type="number"
              size="xs"
              :model-value="triggerCooldownSec"
              class="w-14 px-1.5 text-center tabular-nums"
              @update:model-value="triggerCooldownSec = $event"
            />
            <span>s</span>
          </div>
        </div>
      </template>

      <!-- 2. 动作节点内联快捷编辑 -->
      <template v-else-if="step?.kind === 'action'">
        <!-- 模板类动作：直接编辑话术 / 播报 / 通知正文 -->
        <Textarea
          v-if="actionMeta?.needsTemplate"
          :model-value="step.template ?? ''"
          rows="2"
          placeholder="输入内容，支持 {{变量}} 与多行随机"
          class="min-h-[54px] resize-none px-2 py-1.5 text-xs leading-relaxed"
          @update:model-value="step.template = String($event ?? '')"
        />

        <!-- 禁言动作：直接调整时长 -->
        <div
          v-else-if="step.actionType === ActionType.BAN_USER"
          class="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1 text-[11px]"
        >
          <span class="text-muted-foreground">时长(时，0本场/-1永久)</span>
          <Input
            type="number"
            size="xs"
            :model-value="step.config.banHours ?? 1"
            class="w-16 px-1.5 text-center tabular-nums"
            @update:model-value="step.config.banHours = Math.max(-1, Math.min(720, Math.round(toFiniteNumber($event, 1))))"
          />
        </div>

        <!-- 播放音效：展示音源 + 直接调音量 -->
        <div
          v-else-if="step.actionType === ActionType.PLAY_AUDIO"
          class="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1 text-[11px]"
        >
          <span class="text-muted-foreground truncate flex-1">
            {{ step.config.audioSource ? step.config.audioSource.split(/[/\\]/).pop() : '未选择音效' }}
          </span>
          <div class="inline-flex items-center gap-1 text-muted-foreground shrink-0">
            <span>音量</span>
            <Input
              type="number"
              size="xs"
              :model-value="audioVolumePercent"
              class="w-14 px-1 text-center tabular-nums"
              @update:model-value="audioVolumePercent = $event"
            />
            <span>%</span>
          </div>
        </div>

        <!-- OBS 切场景：直接填场景名 -->
        <div
          v-else-if="step.actionType === ActionType.OBS_SWITCH_SCENE"
          class="flex items-center gap-1.5 text-[11px]"
        >
          <span class="text-muted-foreground shrink-0">场景</span>
          <Input
            size="xs"
            :model-value="step.config.obsSceneName ?? ''"
            placeholder="输入 OBS 场景名称"
            class="flex-1 min-w-0"
            @update:model-value="step.config.obsSceneName = String($event ?? '')"
          />
        </div>

        <!-- 调用其他规则：展示目标规则名，点开抽屉切换 -->
        <button
          v-else-if="step.actionType === ActionType.CALL_RULE"
          type="button"
          class="w-full flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1.5 text-[11px] text-left hover:border-primary/50 transition-colors"
          @click="emit('inspect', step.id)"
        >
          <span class="inline-flex items-center gap-1.5 min-w-0 truncate">
            <Workflow class="size-3 text-primary shrink-0" />
            <span class="truncate text-foreground font-medium">
              {{ calledTargetRuleName || '未选择目标规则' }}
            </span>
          </span>
          <span class="text-muted-foreground shrink-0">切换</span>
        </button>

        <!-- 其他动作：紧凑摘要 -->
        <p
          v-else
          class="text-[11px] text-muted-foreground truncate"
        >
          {{ data.subtitle }}
        </p>
      </template>

      <!-- 3. 等待节点：直接调秒数 -->
      <div
        v-else-if="step?.kind === 'wait'"
        class="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1 text-xs"
      >
        <span class="text-muted-foreground">延迟时长</span>
        <div class="inline-flex items-center gap-1.5">
          <Input
            type="number"
            size="xs"
            :model-value="step.seconds"
            class="w-16 px-1.5 text-center tabular-nums"
            @update:model-value="step.seconds = Math.min(3600, Math.max(0, toFiniteNumber($event, 0)))"
          />
          <span class="text-muted-foreground">秒</span>
        </div>
      </div>

      <!-- 4. 条件分支 / 权重随机节点：条件与权重已放在分支连线上，节点本身轻巧聚焦 -->
      <div
        v-else-if="step?.kind === 'condition' || step?.kind === 'random'"
        class="flex items-center gap-1.5"
      >
        <Input
          size="xs"
          :model-value="step.label ?? ''"
          :placeholder="step.kind === 'condition' ? '分流名称（条件在下方连线）' : '随机组名称（权重在下方连线）'"
          class="flex-1 min-w-0"
          @update:model-value="step.label = String($event ?? '')"
        />
        <Button
          type="button"
          variant="outline"
          size="xs"
          class="gap-0.5 shrink-0 px-2"
          @click="addBranchQuick"
        >
          <Plus class="size-3" />
          分支
        </Button>
      </div>

      <!-- 5. 有限重复节点：次数已挂在下方连线，卡片内快捷改迭代间隔 -->
      <div
        v-else-if="step?.kind === 'repeat'"
        class="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1 text-[11px]"
      >
        <span class="text-muted-foreground">迭代间隔</span>
        <div class="inline-flex items-center gap-1">
          <Input
            type="number"
            size="xs"
            :model-value="step.intervalSeconds"
            class="w-14 px-1 text-center tabular-nums"
            @update:model-value="step.intervalSeconds = Math.min(MAX_REPEAT_INTERVAL_SECONDS, Math.max(0, toFiniteNumber($event, 0)))"
          />
          <span class="text-muted-foreground">秒</span>
        </div>
      </div>

      <!-- 6. 读写变量节点：内联编辑变量名与值 -->
      <div
        v-else-if="step?.kind === 'set_var'"
        class="space-y-1.5"
      >
        <div class="flex items-center gap-1.5 text-[11px]">
          <Badge
            variant="outline"
            size="xs"
            class="shrink-0"
          >
            {{ step.scope === 'persistent' ? 'storage' : 'vars' }}
          </Badge>
          <Input
            size="xs"
            :model-value="step.key"
            placeholder="变量名"
            class="flex-1 min-w-0 font-mono"
            @update:model-value="step.key = String($event ?? '')"
          />
        </div>
        <div
          v-if="step.operation !== 'delete'"
          class="flex items-center gap-1.5 text-[11px]"
        >
          <span class="text-muted-foreground font-mono shrink-0">
            {{ step.operation === 'increment' ? '+=' : '=' }}
          </span>
          <Input
            size="xs"
            :model-value="String(step.value ?? '')"
            placeholder="变量值"
            class="flex-1 min-w-0"
            @update:model-value="updateSetVarValue"
          />
        </div>
      </div>

      <!-- 7. 终止节点：内联阻断开关 -->
      <div
        v-else-if="step?.kind === 'stop'"
        class="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-2 py-1 text-[11px]"
      >
        <span class="text-muted-foreground">阻断更低优先级规则</span>
        <Switch
          :checked="Boolean(step.stopPropagation)"
          class="scale-75 origin-right"
          @update:checked="step.stopPropagation = $event"
        />
      </div>

      <!-- 沙盒运行轨迹输出条 -->
      <div
        v-if="data.kind === 'step' && data.trace?.detail"
        class="rounded px-2 py-1 text-[11px] truncate border"
        :class="
          traceStatus === 'failed'
            ? 'bg-destructive/10 border-destructive/30 text-destructive'
            : traceStatus === 'branch_matched'
              ? 'bg-violet-500/10 border-violet-500/30 text-violet-600 dark:text-violet-400'
              : 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300'
        "
      >
        {{ data.trace.detail }}
      </div>
    </div>

    <Handle
      v-if="!(data.kind === 'step' && data.step.kind === 'stop' && data.step.enabled)"
      type="source"
      :position="sourcePosition ?? Position.Bottom"
      class="!size-2 !bg-primary/70 !border-card"
    />
  </div>
</template>
