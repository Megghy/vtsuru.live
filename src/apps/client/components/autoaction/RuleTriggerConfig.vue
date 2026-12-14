<script setup lang="ts">
import { Code2, Filter, Layers, ShieldAlert } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import {
  getTriggerMeta,
  isActionCompatibleWithTrigger,
  TRIGGER_GROUPS,
  TRIGGER_REGISTRY,
} from '@/apps/client/store/autoAction/registry'
import type { AutoActionRule, FlowStep } from '@/apps/client/store/autoAction/types'
import { Priority, TriggerType } from '@/apps/client/store/autoAction/types'
import { validateLogicalExpression } from '@/apps/client/store/autoAction/utils'
import { useAutoAction } from '@/apps/client/store/useAutoAction'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { Textarea } from '@/shared/ui/textarea'

import DanmakuSettings from './settings/DanmakuSettings.vue'
import EnterSettings from './settings/EnterSettings.vue'
import GiftSettings from './settings/GiftSettings.vue'
import GuardSettings from './settings/GuardSettings.vue'
import ManualShortcutSettings from './settings/ManualShortcutSettings.vue'
import PointRedeemSettings from './settings/PointRedeemSettings.vue'
import ScheduledSettings from './settings/ScheduledSettings.vue'
import SuperChatSettings from './settings/SuperChatSettings.vue'

const props = withDefaults(
  defineProps<{
    rule: AutoActionRule
    mode: 'simple' | 'advanced'
    compact?: boolean
    hideTriggerSelector?: boolean
  }>(),
  {
    compact: false,
    hideTriggerSelector: false,
  },
)

const autoActionStore = useAutoAction()
const triggerMeta = computed(() => getTriggerMeta(props.rule.triggerType))

const groupedTriggers = computed(() =>
  TRIGGER_GROUPS.map((group) => ({
    ...group,
    items: Object.values(TRIGGER_REGISTRY).filter((t) => t.group === group.id),
  })),
)

// 单层策略抽屉：同时至多展开一个子面板，避免双层手风琴
type PolicyDrawer = 'none' | 'batching' | 'userFilter' | 'expression'
const openDrawer = ref<PolicyDrawer>('none')

function toggleDrawer(target: Exclude<PolicyDrawer, 'none'>) {
  openDrawer.value = openDrawer.value === target ? 'none' : target
}

const expressionError = computed(() => {
  const expr = props.rule.policy.logicalExpression?.trim()
  if (!expr) return undefined
  return validateLogicalExpression(expr) ?? undefined
})

const hasBatchingEnabled = computed(() => Boolean(props.rule.policy.batching?.enabled))
const hasUserFilterEnabled = computed(() => Boolean(props.rule.policy.userFilter?.enabled))
const hasExpressionSet = computed(() => Boolean(props.rule.policy.logicalExpression?.trim()))

function ensureBatching() {
  props.rule.policy.batching ??= {
    enabled: false,
    windowMs: 3000,
    maxUsers: 5,
    maxItems: 5,
  }
  return props.rule.policy.batching
}

function ensureUserFilter() {
  props.rule.policy.userFilter ??= {
    enabled: false,
    requireMedal: false,
    minMedalLevel: 0,
    requireGuard: false,
  }
  return props.rule.policy.userFilter
}

// 切换触发器类型前检查步骤兼容性
const pendingTriggerType = ref<TriggerType | null>(null)
const incompatibleStepCount = ref(0)

function countIncompatibleSteps(steps: FlowStep[], nextTrigger: TriggerType): number {
  let count = 0
  for (const step of steps) {
    if (step.kind === 'action' && !isActionCompatibleWithTrigger(nextTrigger, step.actionType)) {
      count++
    } else if (step.kind === 'condition') {
      for (const b of step.branches) count += countIncompatibleSteps(b.steps, nextTrigger)
      if (step.elseSteps) count += countIncompatibleSteps(step.elseSteps, nextTrigger)
    } else if (step.kind === 'random') {
      for (const b of step.branches) count += countIncompatibleSteps(b.steps, nextTrigger)
    } else if (step.kind === 'repeat') {
      count += countIncompatibleSteps(step.steps, nextTrigger)
    }
  }
  return count
}

function pruneIncompatibleSteps(steps: FlowStep[], nextTrigger: TriggerType): FlowStep[] {
  const result: FlowStep[] = []
  for (const step of steps) {
    if (step.kind === 'action') {
      if (isActionCompatibleWithTrigger(nextTrigger, step.actionType)) {
        result.push(step)
      }
    } else if (step.kind === 'condition') {
      step.branches.forEach((b) => {
        b.steps = pruneIncompatibleSteps(b.steps, nextTrigger)
      })
      if (step.elseSteps) {
        step.elseSteps = pruneIncompatibleSteps(step.elseSteps, nextTrigger)
      }
      result.push(step)
    } else if (step.kind === 'random') {
      step.branches.forEach((b) => {
        b.steps = pruneIncompatibleSteps(b.steps, nextTrigger)
      })
      result.push(step)
    } else if (step.kind === 'repeat') {
      step.steps = pruneIncompatibleSteps(step.steps, nextTrigger)
      result.push(step)
    } else {
      result.push(step)
    }
  }
  return result
}

function handleTriggerTypeSelect(val: string) {
  const nextType = val as TriggerType
  if (nextType === props.rule.triggerType) return

  const badCount = countIncompatibleSteps(props.rule.steps, nextType)
  if (badCount > 0) {
    pendingTriggerType.value = nextType
    incompatibleStepCount.value = badCount
    return
  }

  applyTriggerTypeChange(nextType, false)
}

function applyTriggerTypeChange(nextType: TriggerType, prune: boolean) {
  props.rule.triggerType = nextType
  const nextMeta = getTriggerMeta(nextType)
  if (!nextMeta.supportsBatching && props.rule.policy.batching) {
    props.rule.policy.batching.enabled = false
  }
  if (!nextMeta.hasUser && props.rule.policy.userFilter) {
    props.rule.policy.userFilter.enabled = false
  }
  if (prune) {
    props.rule.steps = pruneIncompatibleSteps(props.rule.steps, nextType)
  }
  pendingTriggerType.value = null
  incompatibleStepCount.value = 0
  autoActionStore.syncScheduledTimers()
  toast.success(`已切换触发器为「${nextMeta.label}」`)
}

const triggerComponent = computed(() => {
  switch (props.rule.triggerType) {
    case TriggerType.DANMAKU:
      return DanmakuSettings
    case TriggerType.GIFT:
      return GiftSettings
    case TriggerType.ENTER:
      return EnterSettings
    case TriggerType.GUARD:
      return GuardSettings
    case TriggerType.SCHEDULED:
      return ScheduledSettings
    case TriggerType.SUPER_CHAT:
      return SuperChatSettings
    case TriggerType.POINT_REDEEM:
      return PointRedeemSettings
    case TriggerType.MANUAL_SHORTCUT:
      return ManualShortcutSettings
    default:
      return null
  }
})

const simpleCooldownSeconds = computed({
  get: () => (props.rule.policy.cooldownMode === 'none' ? 0 : props.rule.policy.cooldownSeconds || 0),
  set: (val: number) => {
    const sec = Math.max(0, Number(val) || 0)
    if (sec === 0) {
      props.rule.policy.cooldownMode = 'none'
      props.rule.policy.cooldownSeconds = 0
    } else {
      props.rule.policy.cooldownMode = 'rule'
      props.rule.policy.cooldownSeconds = sec
    }
  },
})

const simplePolicyToggles = computed(() => [
  {
    key: 'onlyDuringLive',
    label: '仅开播生效',
    active: props.rule.policy.onlyDuringLive,
    toggle: () => {
      props.rule.policy.onlyDuringLive = !props.rule.policy.onlyDuringLive
    },
  },
  {
    key: 'pauseInTianXuan',
    label: '天选期间暂停',
    active: props.rule.policy.pauseInTianXuan,
    toggle: () => {
      props.rule.policy.pauseInTianXuan = !props.rule.policy.pauseInTianXuan
    },
  },
  ...(triggerMeta.value.hasUser
    ? [
        {
          key: 'preventRepeat',
          label: '本场每人限一次',
          active: props.rule.policy.preventRepeat,
          toggle: () => {
            props.rule.policy.preventRepeat = !props.rule.policy.preventRepeat
          },
        },
      ]
    : []),
])

const priorityOptions = [
  { label: '最高', value: String(Priority.HIGHEST) },
  { label: '高', value: String(Priority.HIGH) },
  { label: '普通', value: String(Priority.NORMAL) },
  { label: '低', value: String(Priority.LOW) },
]

const cooldownModeOptions = [
  { label: '不冷却', value: 'none' },
  { label: '按规则冷却', value: 'rule' },
  { label: '按用户冷却', value: 'user' },
]

const policyToggles = computed(() => [
  {
    key: 'onlyDuringLive',
    label: '仅开播生效',
    active: props.rule.policy.onlyDuringLive,
    toggle: () => {
      props.rule.policy.onlyDuringLive = !props.rule.policy.onlyDuringLive
    },
  },
  {
    key: 'pauseInTianXuan',
    label: '天选期间暂停',
    active: props.rule.policy.pauseInTianXuan,
    toggle: () => {
      props.rule.policy.pauseInTianXuan = !props.rule.policy.pauseInTianXuan
    },
  },
  {
    key: 'stopPropagation',
    label: '阻断低优规则',
    active: props.rule.policy.stopPropagation,
    toggle: () => {
      props.rule.policy.stopPropagation = !props.rule.policy.stopPropagation
    },
  },
  ...(triggerMeta.value.hasUser
    ? [
        {
          key: 'preventRepeat',
          label: '每人限一次',
          active: props.rule.policy.preventRepeat,
          toggle: () => {
            props.rule.policy.preventRepeat = !props.rule.policy.preventRepeat
          },
        },
      ]
    : []),
])

defineExpose({
  handleTriggerTypeSelect,
})
</script>

<template>
  <div :class="compact ? 'space-y-3' : 'space-y-4'">
    <FormField
      v-if="!hideTriggerSelector"
      label="触发事件"
    >
      <Select
        :model-value="rule.triggerType"
        @update:model-value="handleTriggerTypeSelect(String($event))"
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
    </FormField>

    <!-- 触发器专属配置 -->
    <component
      :is="triggerComponent"
      v-if="triggerComponent"
      :rule="rule"
    />
    <p
      v-else
      class="text-xs text-muted-foreground"
    >
      {{ triggerMeta.description }}
    </p>

    <!-- 简洁模式：轻量策略条 -->
    <div
      v-if="mode === 'simple'"
      class="pt-3 border-t flex items-center gap-3 flex-wrap"
    >
      <div class="flex items-center gap-1.5 flex-wrap">
        <Button
          v-for="item in simplePolicyToggles"
          :key="item.key"
          type="button"
          size="xs"
          :variant="item.active ? 'secondary' : 'outline'"
          :class="item.active ? 'border-primary/40 text-primary bg-primary/10' : 'text-muted-foreground'"
          @click="item.toggle()"
        >
          {{ item.label }}
        </Button>
      </div>

      <div class="flex items-center gap-1.5">
        <span class="text-xs text-muted-foreground shrink-0">冷却</span>
        <NumberField
          :model-value="simpleCooldownSeconds"
          :min="0"
          :max="86400"
          class="w-24"
          @update:model-value="simpleCooldownSeconds = Math.max(0, Number($event ?? 0))"
        />
        <span class="text-xs text-muted-foreground">秒（0 为不限）</span>
      </div>
    </div>

    <!-- 高级模式：完整单层紧凑策略条 -->
    <div
      v-else
      class="pt-3 border-t space-y-2.5"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <div class="flex items-center gap-1.5">
          <span class="text-xs text-muted-foreground shrink-0">冷却</span>
          <Select
            :model-value="rule.policy.cooldownMode"
            @update:model-value="rule.policy.cooldownMode = $event as AutoActionRule['policy']['cooldownMode']"
          >
            <SelectTrigger class="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in cooldownModeOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
          <NumberField
            v-if="rule.policy.cooldownMode !== 'none'"
            :model-value="rule.policy.cooldownSeconds"
            :min="1"
            :max="86400"
            class="w-20"
            @update:model-value="rule.policy.cooldownSeconds = Math.max(1, Number($event ?? 1))"
          />
          <span
            v-if="rule.policy.cooldownMode !== 'none'"
            class="text-xs text-muted-foreground"
          >
            秒
          </span>
        </div>

        <div class="flex items-center gap-1.5">
          <span class="text-xs text-muted-foreground shrink-0">优先级</span>
          <Select
            :model-value="String(rule.policy.priority ?? Priority.NORMAL)"
            @update:model-value="rule.policy.priority = Number($event) as Priority"
          >
            <SelectTrigger class="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="opt in priorityOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="flex items-center gap-1.5 flex-wrap">
          <Button
            v-for="item in policyToggles"
            :key="item.key"
            type="button"
            size="xs"
            :variant="item.active ? 'secondary' : 'outline'"
            :class="item.active ? 'border-primary/40 text-primary bg-primary/10' : 'text-muted-foreground'"
            @click="item.toggle()"
          >
            {{ item.label }}
          </Button>
        </div>
      </div>

      <!-- 可选高级策略展开按钮 -->
      <div class="flex items-center gap-1.5 flex-wrap">
        <Button
          v-if="triggerMeta.supportsBatching"
          type="button"
          size="xs"
          :variant="openDrawer === 'batching' || hasBatchingEnabled ? 'secondary' : 'ghost'"
          class="gap-1"
          @click="toggleDrawer('batching')"
        >
          <Layers class="size-3.5" />
          连击合并
          <Badge
            v-if="hasBatchingEnabled"
            variant="default"
            size="xs"
          >
            开
          </Badge>
        </Button>

        <Button
          v-if="triggerMeta.hasUser"
          type="button"
          size="xs"
          :variant="openDrawer === 'userFilter' || hasUserFilterEnabled ? 'secondary' : 'ghost'"
          class="gap-1"
          @click="toggleDrawer('userFilter')"
        >
          <Filter class="size-3.5" />
          观众门槛
          <Badge
            v-if="hasUserFilterEnabled"
            variant="default"
            size="xs"
          >
            开
          </Badge>
        </Button>

        <Button
          type="button"
          size="xs"
          :variant="openDrawer === 'expression' || hasExpressionSet ? 'secondary' : 'ghost'"
          class="gap-1"
          @click="toggleDrawer('expression')"
        >
          <Code2 class="size-3.5" />
          前置表达式
          <Badge
            v-if="hasExpressionSet"
            variant="default"
            size="xs"
          >
            已设
          </Badge>
        </Button>
      </div>

      <!-- 单层展开区：连击合并 -->
      <div
        v-if="openDrawer === 'batching' && triggerMeta.supportsBatching"
        class="rounded-md border bg-muted/20 p-3 space-y-2.5"
      >
        <SettingRow
          variant="compact"
          title="启用短时连击合并"
          description="窗口期内的连续事件将合并为一次执行，可通过 {{batch.userNames}} / {{gift.summary}} 引用汇总"
        >
          <Switch
            :checked="ensureBatching().enabled"
            @update:checked="ensureBatching().enabled = $event"
          />
        </SettingRow>
        <div
          v-if="ensureBatching().enabled"
          class="grid gap-2.5 pt-1"
          :class="compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'"
        >
          <FormField label="聚合窗口 (ms)">
            <NumberField
              :model-value="ensureBatching().windowMs"
              :min="500"
              :max="15000"
              :step="500"
              @update:model-value="ensureBatching().windowMs = Math.max(500, Number($event ?? 3000))"
            />
          </FormField>
          <FormField label="最多展示人数">
            <NumberField
              :model-value="ensureBatching().maxUsers"
              :min="1"
              :max="20"
              @update:model-value="ensureBatching().maxUsers = Math.max(1, Number($event ?? 5))"
            />
          </FormField>
          <FormField label="最多展示条目">
            <NumberField
              :model-value="ensureBatching().maxItems"
              :min="1"
              :max="20"
              @update:model-value="ensureBatching().maxItems = Math.max(1, Number($event ?? 5))"
            />
          </FormField>
        </div>
      </div>

      <!-- 单层展开区：观众门槛 -->
      <div
        v-else-if="openDrawer === 'userFilter' && triggerMeta.hasUser"
        class="rounded-md border bg-muted/20 p-3 space-y-2.5"
      >
        <SettingRow
          variant="compact"
          title="启用观众身份过滤"
        >
          <Switch
            :checked="ensureUserFilter().enabled"
            @update:checked="ensureUserFilter().enabled = $event"
          />
        </SettingRow>
        <div
          v-if="ensureUserFilter().enabled"
          class="grid gap-2.5 pt-1"
          :class="compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'"
        >
          <SettingRow
            variant="compact"
            title="要求佩戴粉丝牌"
          >
            <Switch
              :checked="Boolean(ensureUserFilter().requireMedal)"
              @update:checked="ensureUserFilter().requireMedal = $event"
            />
          </SettingRow>
          <FormField label="最低牌子等级">
            <NumberField
              :model-value="ensureUserFilter().minMedalLevel ?? 0"
              :min="0"
              :max="40"
              :disabled="!ensureUserFilter().requireMedal"
              @update:model-value="ensureUserFilter().minMedalLevel = Math.max(0, Number($event ?? 0))"
            />
          </FormField>
          <SettingRow
            variant="compact"
            title="仅限大航海"
          >
            <Switch
              :checked="Boolean(ensureUserFilter().requireGuard)"
              @update:checked="ensureUserFilter().requireGuard = $event"
            />
          </SettingRow>
        </div>
      </div>

      <!-- 单层展开区：前置 JS 表达式 -->
      <div
        v-else-if="openDrawer === 'expression'"
        class="rounded-md border bg-muted/20 p-3 space-y-2"
      >
        <FormField
          label="规则前置布尔表达式（留空不限制）"
          :error="expressionError"
        >
          <Textarea
            :model-value="rule.policy.logicalExpression ?? ''"
            :rows="2"
            placeholder="例如：user.guardLevel > 0 && live.elapsedMinutes <= 30"
            class="font-mono text-xs"
            @update:model-value="rule.policy.logicalExpression = String($event ?? '')"
          />
        </FormField>
      </div>
    </div>

    <!-- 切换触发器不兼容步骤确认弹窗 -->
    <Dialog
      :open="pendingTriggerType !== null"
      @update:open="(v) => { if (!v) pendingTriggerType = null }"
    >
      <DialogContent class="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-2 text-sm">
            <ShieldAlert class="size-4 text-amber-500" />
            切换触发器将移除不兼容步骤
          </DialogTitle>
          <DialogDescription>
            目标触发器不提供观众上下文，当前流程中有 {{ incompatibleStepCount }} 个依赖用户的步骤（如发送私信或禁言）无法执行。确认后将自动移除这些不兼容步骤。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter class="pt-2">
          <Button
            type="button"
            variant="secondary"
            @click="pendingTriggerType = null"
          >
            取消
          </Button>
          <Button
            type="button"
            variant="destructive"
            @click="pendingTriggerType && applyTriggerTypeChange(pendingTriggerType, true)"
          >
            确认切换并清理
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
