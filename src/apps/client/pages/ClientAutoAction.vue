<script setup lang="ts">
import {
  ArrowRight,
  Bot,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  Copy,
  FlaskConical,
  History,
  LayoutGrid,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import AutoActionSettingsPanel from '@/apps/client/components/autoaction/AutoActionSettingsPanel.vue'
import ActionHistoryViewer from '@/apps/client/components/autoaction/ActionHistoryViewer.vue'
import PresetGalleryDialog from '@/apps/client/components/autoaction/PresetGalleryDialog.vue'
import RuleEditorView from '@/apps/client/components/autoaction/RuleEditorView.vue'
import RuleTestDialog from '@/apps/client/components/autoaction/RuleTestDialog.vue'
import TimerCountdown from '@/apps/client/components/autoaction/TimerCountdown.vue'
import { ACTION_GROUP_BADGE_CLASS, getTriggerIcon } from '@/apps/client/components/autoaction/iconMap'
import CheckInSettings from '@/apps/client/components/autoaction/settings/CheckInSettings.vue'
import ClientPageHeader from '@/apps/client/components/ClientPageHeader.vue'
import type { ActionGroupId } from '@/apps/client/store/autoAction/registry'
import {
  ACTION_GROUPS,
  getActionMeta,
  getTriggerMeta,
  TRIGGER_GROUPS,
  TRIGGER_REGISTRY,
} from '@/apps/client/store/autoAction/registry'
import type { AutoActionRule, FlowStep, RuleExecutionResult } from '@/apps/client/store/autoAction/types'
import { TriggerType, useAutoAction } from '@/apps/client/store/useAutoAction'
import { useBiliAccountManager } from '@/apps/client/store/useBiliAccountManager'
import { useBiliCookie } from '@/apps/client/store/useBiliCookie'
import { useBiliFunction } from '@/apps/client/store/useBiliFunction'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import { MotionContentSwap } from '@/shared/motion'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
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
import { SimpleTooltip } from '@/shared/ui/tooltip'

const autoActionStore = useAutoAction()
const biliCookieStore = useBiliCookie()
const accountManager = useBiliAccountManager()
const biliFunc = useBiliFunction()
const route = useRoute()
const router = useRouter()

// 导航视图键：'all' | TriggerType | 'action-history' | 'check-in-settings' | 'global-settings'
const ALL_RULES_KEY = 'all'
const SPECIAL_VIEWS = new Set([ALL_RULES_KEY, 'action-history', 'check-in-settings', 'global-settings'])

function isValidTabKey(key: string): boolean {
  return SPECIAL_VIEWS.has(key) || Object.values(TriggerType).includes(key as TriggerType)
}

function normalizeLegacyTab(raw: string | undefined): string {
  if (!raw) return ALL_RULES_KEY
  if (raw === 'account-settings' || raw === 'queue-settings' || raw === 'data-manager') {
    return 'global-settings'
  }
  return isValidTabKey(raw) ? raw : ALL_RULES_KEY
}

const settingsDefaultTab = ref<'account' | 'queue' | 'scheduled' | 'profiles' | 'data'>('account')
const currentMenuKey = ref<string>(
  normalizeLegacyTab(typeof route.query.tab === 'string' ? route.query.tab : undefined),
)
const editingRuleId = ref<string | null>(typeof route.query.edit === 'string' ? route.query.edit : null)

// 左侧分组折叠状态（简洁模式下默认仅展开高频互动分组，减少左侧长度）
const collapsedGroups = ref<Record<string, boolean>>({
  interaction: false,
  interactive_tools: autoActionStore.uiMode === 'simple',
  schedule_lifecycle: autoActionStore.uiMode === 'simple',
  manual: autoActionStore.uiMode === 'simple',
})

watch(
  () => autoActionStore.uiMode,
  (mode) => {
    if (mode === 'advanced') {
      collapsedGroups.value.interactive_tools = false
      collapsedGroups.value.schedule_lifecycle = false
      collapsedGroups.value.manual = false
    } else {
      collapsedGroups.value.interactive_tools = true
      collapsedGroups.value.schedule_lifecycle = true
      collapsedGroups.value.manual = true
      actionGroupFilter.value = 'all'
    }
  },
)

watch(
  () => [route.query.tab, route.query.edit],
  ([tab, edit]) => {
    if (route.name !== 'client-auto-action-manage') return
    if (typeof tab === 'string') {
      const normalized = normalizeLegacyTab(tab)
      if (currentMenuKey.value !== normalized) currentMenuKey.value = normalized
    }
    const nextEdit = typeof edit === 'string' ? edit : null
    if (editingRuleId.value !== nextEdit) editingRuleId.value = nextEdit
  },
)

watch(
  [currentMenuKey, editingRuleId],
  ([tab, edit]) => {
    if (route.name !== 'client-auto-action-manage') return
    const nextQuery: Record<string, string> = { tab }
    if (edit) nextQuery.edit = edit
    if (route.query.tab !== nextQuery.tab || (route.query.edit ?? undefined) !== nextQuery.edit) {
      void router.replace({ query: nextQuery })
    }
  },
  { flush: 'post' },
)

const isTriggerView = computed(() => Object.values(TriggerType).includes(currentMenuKey.value as TriggerType))
const activeTriggerType = computed<TriggerType | null>(() =>
  isTriggerView.value ? (currentMenuKey.value as TriggerType) : null,
)

// 编辑态与快照还原
const editingSnapshot = ref<string | null>(null)
const lastRuleTestResult = ref<RuleExecutionResult | null>(null)
const currentEditingRule = computed(() => {
  if (!editingRuleId.value) return null
  return autoActionStore.autoActions.find((r) => r.id === editingRuleId.value) ?? null
})

watch(
  editingRuleId,
  (id) => {
    lastRuleTestResult.value = null
    if (!id) {
      editingSnapshot.value = null
      return
    }
    const target = autoActionStore.autoActions.find((r) => r.id === id)
    editingSnapshot.value = target ? JSON.stringify(target) : null
  },
  { immediate: true },
)

const hasUnsavedChanges = computed(() => {
  if (!currentEditingRule.value || !editingSnapshot.value) return false
  return JSON.stringify(currentEditingRule.value) !== editingSnapshot.value
})

function revertEditingChanges() {
  if (!currentEditingRule.value || !editingSnapshot.value) return
  const idx = autoActionStore.autoActions.findIndex((r) => r.id === currentEditingRule.value?.id)
  if (idx === -1) return
  const restored = JSON.parse(editingSnapshot.value) as AutoActionRule
  autoActionStore.autoActions.splice(idx, 1, restored)
  autoActionStore.syncScheduledTimers()
  toast.success('已还原本次编辑的所有修改')
}

// 规则筛选状态
const searchQuery = ref('')
const statusFilter = ref<'all' | 'enabled' | 'disabled'>('all')
const actionGroupFilter = ref<'all' | ActionGroupId>('all')

const groupedTriggers = computed(() =>
  TRIGGER_GROUPS.map((group) => ({
    ...group,
    items: Object.values(TRIGGER_REGISTRY).filter((t) => t.group === group.id),
  })),
)

function getTriggerStats(type: TriggerType) {
  const isEnabled = autoActionStore.enabledTriggerTypes?.[type] ?? true
  const enabledCount = autoActionStore.autoActions.filter((r) => r.triggerType === type && r.enabled).length
  const totalCount = autoActionStore.autoActions.filter((r) => r.triggerType === type).length
  return { isEnabled, enabledCount, totalCount }
}

const effectiveActiveRulesCount = computed(() => {
  if (autoActionStore.globalPaused) return 0
  const profileId = autoActionStore.activeProfileId || 'all'
  return autoActionStore.autoActions.filter((r) => {
    if (!r.enabled) return false
    if (autoActionStore.enabledTriggerTypes?.[r.triggerType] === false) return false
    if (profileId !== 'all' && r.profileId && r.profileId !== 'all' && r.profileId !== profileId) return false
    return true
  }).length
})

function ruleHasActionGroup(steps: FlowStep[], groupId: ActionGroupId): boolean {
  for (const step of steps) {
    if (step.kind === 'action') {
      if (getActionMeta(step.actionType).group === groupId) return true
    } else if (step.kind === 'condition') {
      if (step.branches.some((b) => ruleHasActionGroup(b.steps, groupId))) return true
      if (step.elseSteps && ruleHasActionGroup(step.elseSteps, groupId)) return true
    } else if (step.kind === 'random') {
      if (step.branches.some((b) => ruleHasActionGroup(b.steps, groupId))) return true
    } else if (step.kind === 'repeat') {
      if (ruleHasActionGroup(step.steps, groupId)) return true
    }
  }
  return false
}

const filteredRules = computed(() => {
  const activeProfile = autoActionStore.activeProfileId || 'all'
  const q = searchQuery.value.trim().toLowerCase()

  return autoActionStore.autoActions.filter((rule) => {
    if (activeTriggerType.value && rule.triggerType !== activeTriggerType.value) return false
    if (activeProfile !== 'all' && rule.profileId && rule.profileId !== 'all' && rule.profileId !== activeProfile) {
      return false
    }
    if (statusFilter.value === 'enabled' && !rule.enabled) return false
    if (statusFilter.value === 'disabled' && rule.enabled) return false
    if (actionGroupFilter.value !== 'all' && !ruleHasActionGroup(rule.steps, actionGroupFilter.value)) {
      return false
    }
    if (q) {
      const triggerLabel = getTriggerMeta(rule.triggerType).label.toLowerCase()
      const keywordsText = (rule.triggerConfig.keywords ?? []).join(' ').toLowerCase()
      const hitName = (rule.name || '').toLowerCase().includes(q)
      const hitTrigger = triggerLabel.includes(q)
      const hitKw = keywordsText.includes(q)
      if (!hitName && !hitTrigger && !hitKw) return false
    }
    return true
  })
})

// 规则条件摘要
function getRuleConditionSummary(rule: AutoActionRule): string {
  const cfg = rule.triggerConfig
  switch (rule.triggerType) {
    case TriggerType.DANMAKU: {
      const kws = cfg.keywords ?? []
      if (kws.length === 0) return '未设置关键词'
      const preview = kws.slice(0, 3).join(' / ')
      return kws.length > 3 ? `关键词：${preview} 等 ${kws.length} 个` : `关键词：${preview}`
    }
    case TriggerType.GIFT:
      if (cfg.filterMode === 'free') return '仅付费礼物'
      if (cfg.filterMode === 'value') {
        return cfg.maxValue ? `${cfg.minValue ?? 0}~${cfg.maxValue} 元` : `≥ ${cfg.minValue ?? 0} 元`
      }
      if (cfg.filterMode === 'whitelist') return `仅指定 ${(cfg.filterGiftNames ?? []).length} 种礼物`
      if (cfg.filterMode === 'blacklist') return `排除 ${(cfg.filterGiftNames ?? []).length} 种礼物`
      return '全部礼物'
    case TriggerType.GUARD: {
      const levels = cfg.guardLevels ?? []
      if (levels.length === 0) return '全部大航海等级'
      const names = levels.map((l) => (l === 1 ? '总督' : l === 2 ? '提督' : '舰长'))
      return names.join(' / ')
    }
    case TriggerType.SUPER_CHAT:
      if (cfg.scFilterMode === 'price') {
        return cfg.scMaxPrice ? `${cfg.scMinPrice ?? 0}~${cfg.scMaxPrice} 元 SC` : `≥ ${cfg.scMinPrice ?? 0} 元 SC`
      }
      return '全部 SC'
    case TriggerType.SCHEDULED:
      return cfg.useGlobalTimer ? `全局定时 (${autoActionStore.globalIntervalSeconds}s)` : `每 ${cfg.intervalSeconds ?? 300}s`
    case TriggerType.MANUAL_SHORTCUT:
      return cfg.rpcEventKey ? `RPC: ${cfg.rpcEventKey}` : '快捷键 / 命令面板手动触发'
    default:
      return getTriggerMeta(rule.triggerType).description
  }
}

interface FlowChainChip {
  label: string
  badgeClass: string
}

function getFlowChainChips(steps: FlowStep[]): FlowChainChip[] {
  const chips: FlowChainChip[] = []
  for (const step of steps) {
    if (!step.enabled) continue
    if (step.kind === 'action') {
      const meta = getActionMeta(step.actionType)
      chips.push({
        label: meta.label,
        badgeClass: ACTION_GROUP_BADGE_CLASS[meta.group] ?? '',
      })
    } else if (step.kind === 'condition') {
      const total = step.branches.length + (step.elseSteps?.length ? 1 : 0)
      chips.push({
        label: `如果 (${total}分支)`,
        badgeClass: 'border-violet-500/40 text-violet-600 dark:text-violet-400 bg-violet-500/10',
      })
    } else if (step.kind === 'wait') {
      chips.push({
        label: `等待 ${step.seconds}s`,
        badgeClass: 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10',
      })
    } else if (step.kind === 'random') {
      chips.push({
        label: `随机 (${step.branches.length})`,
        badgeClass: 'border-pink-500/40 text-pink-600 dark:text-pink-400 bg-pink-500/10',
      })
    } else if (step.kind === 'repeat') {
      chips.push({
        label: `重复 ${step.times} 次`,
        badgeClass: 'border-teal-500/40 text-teal-600 dark:text-teal-400 bg-teal-500/10',
      })
    } else if (step.kind === 'set_var') {
      chips.push({
        label: `变量 ${step.key || '...'}`,
        badgeClass: 'border-teal-500/40 text-teal-600 dark:text-teal-400 bg-teal-500/10',
      })
    } else {
      chips.push({
        label: '终止',
        badgeClass: 'border-destructive/40 text-destructive bg-destructive/10',
      })
    }
    if (chips.length >= 4) break
  }
  return chips
}

function getProfileName(profileId?: string): string | null {
  if (!profileId || profileId === 'all') return null
  return autoActionStore.profiles.find((p) => p.id === profileId)?.name ?? null
}

// 弹窗状态
const showAddModal = ref(false)
const newRuleTriggerType = ref<TriggerType>(TriggerType.GIFT)
const showPresetDialog = ref(false)
const showRuleTestDialog = ref(false)
const ruleTestTarget = ref<AutoActionRule | null>(null)

function handleMenuSelect(key: string) {
  currentMenuKey.value = key
  editingRuleId.value = null
}

function openSettingsTab(tab: 'account' | 'queue' | 'scheduled' | 'profiles' | 'data') {
  settingsDefaultTab.value = tab
  currentMenuKey.value = 'global-settings'
  editingRuleId.value = null
}

function openAddDialog() {
  if (activeTriggerType.value) {
    newRuleTriggerType.value = activeTriggerType.value
  }
  showAddModal.value = true
}

function confirmCreateRule() {
  const created = autoActionStore.addAutoAction(newRuleTriggerType.value)
  if (autoActionStore.activeProfileId && autoActionStore.activeProfileId !== 'all') {
    created.profileId = autoActionStore.activeProfileId
  }
  showAddModal.value = false
  editingRuleId.value = created.id
  toast.success(`已创建规则「${created.name}」`)
}

function handlePresetCreated(rule: AutoActionRule) {
  editingRuleId.value = rule.id
}

function openRuleTest(rule: AutoActionRule) {
  ruleTestTarget.value = rule
  showRuleTestDialog.value = true
}

function handleDuplicateRule(rule: AutoActionRule, openAfter = false) {
  const cloned = autoActionStore.duplicateAutoAction(rule.id)
  if (!cloned) return
  if (openAfter) {
    editingRuleId.value = cloned.id
  }
  toast.success(`已复制规则「${cloned.name}」`)
}

function handleDeleteRule(rule: AutoActionRule) {
  const name = rule.name || '未命名规则'
  autoActionStore.removeAutoAction(rule.id)
  if (editingRuleId.value === rule.id) {
    editingRuleId.value = null
  }
  toast.success(`已删除规则「${name}」`)
}

function handleEditFromHistory(ruleId: string) {
  currentMenuKey.value = ALL_RULES_KEY
  editingRuleId.value = ruleId
}

function handleJumpToCheckInRules(trigger: TriggerType) {
  currentMenuKey.value = trigger
  editingRuleId.value = null
}
</script>

<template>
  <div class="auto-action-page flex flex-col h-full gap-3">
    <ClientPageHeader title="自动操作">
      <template #actions>
        <div class="flex items-center gap-2 flex-wrap">
          <!-- 全局总闸 -->
          <div
            class="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs"
            :class="
              autoActionStore.globalPaused
                ? 'border-destructive/50 bg-destructive/10 text-destructive'
                : 'border-border bg-card text-foreground'
            "
          >
            <component
              :is="autoActionStore.globalPaused ? PauseCircle : PlayCircle"
              class="size-3.5"
            />
            <span class="font-medium">{{ autoActionStore.globalPaused ? '已暂停' : '运行中' }}</span>
            <Switch
              :checked="!autoActionStore.globalPaused"
              aria-label="全局自动操作总开关"
              @update:checked="(active) => (autoActionStore.globalPaused = !active)"
            />
          </div>

          <!-- 简洁 / 高级模式切换 -->
          <ToggleGroup
            type="single"
            :model-value="autoActionStore.uiMode"
            @update:model-value="(v) => v && (autoActionStore.uiMode = v as 'simple' | 'advanced')"
          >
            <ToggleGroupItem value="simple">简洁</ToggleGroupItem>
            <ToggleGroupItem value="advanced">高级</ToggleGroupItem>
          </ToggleGroup>

          <!-- 场景方案切换（仅高级模式显示） -->
          <Select
            v-if="autoActionStore.uiMode === 'advanced'"
            :model-value="autoActionStore.activeProfileId || 'all'"
            @update:model-value="autoActionStore.activeProfileId = String($event)"
          >
            <SelectTrigger class="w-28">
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

          <template v-if="!currentEditingRule">
            <AssistantTriggerButton
              label="AI 生成"
              tooltip="用自然语言描述触发条件、分支逻辑和执行动作，生成 V2 自动操作规则"
              prompt="请帮我生成一条客户端自动操作规则（支持条件分支、等待与多步动作），我想实现的效果是："
              entity-type="auto_action"
              :entity-id="currentMenuKey"
              entity-label="自动操作规则"
            />

            <Button
              type="button"
              variant="outline"
              class="gap-1.5"
              @click="showPresetDialog = true"
            >
              <Sparkles class="size-3.5" />
              预设库
            </Button>

            <Button
              type="button"
              class="gap-1.5"
              @click="openAddDialog"
            >
              <Plus class="size-3.5" />
              新建规则
            </Button>
          </template>
        </div>
      </template>
    </ClientPageHeader>

    <!-- 全局暂停告警条 -->
    <Alert
      v-if="autoActionStore.globalPaused"
      size="sm"
      variant="destructive"
      class="shrink-0"
    >
      <div class="flex items-center justify-between w-full gap-3">
        <div>
          <AlertTitle>所有自动操作已全局暂停</AlertTitle>
          <AlertDescription class="mt-0.5">
            当前所有实时事件触发、定时发送与快捷键规则均不会自动执行（沙盒测试不受影响）。
          </AlertDescription>
        </div>
        <Button
          type="button"
          size="xs"
          variant="outline"
          class="shrink-0"
          @click="autoActionStore.globalPaused = false"
        >
          恢复运行
        </Button>
      </div>
    </Alert>

    <!-- B站凭据未就绪提示 -->
    <Alert
      v-if="!biliCookieStore.isCookieValid"
      size="sm"
      variant="warning"
      class="shrink-0"
    >
      <div class="flex items-center justify-between w-full gap-3">
        <div>
          <AlertTitle>B站账号凭据未就绪</AlertTitle>
          <AlertDescription class="mt-0.5">
            发弹幕、私信与禁言动作暂无法执行；本地音效、PNGtuber、OBS 与 VTS 联动规则不受影响。
          </AlertDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          class="shrink-0"
          @click="router.push({ name: 'client-account-manage' })"
        >
          前往账号池
        </Button>
      </div>
    </Alert>

    <!-- 双栏全高工作台（编辑规则时自动收起左侧栏，释放 100% 编排宽度） -->
    <Card class="flex-1 min-h-0 overflow-hidden flex flex-col">
      <div class="flex flex-1 min-h-0">
        <!-- 左侧收敛导航栏 -->
        <aside
          v-if="!currentEditingRule"
          class="w-48 border-r bg-muted/10 flex flex-col shrink-0 overflow-hidden"
        >
          <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-2 space-y-3">
          <!-- 总览与快捷功能 -->
          <div class="space-y-0.5">
            <Button
              type="button"
              :variant="currentMenuKey === ALL_RULES_KEY && !editingRuleId ? 'default' : 'ghost'"
              class="w-full justify-between px-2.5"
              @click="handleMenuSelect(ALL_RULES_KEY)"
            >
              <span class="flex items-center gap-2 truncate">
                <LayoutGrid class="size-4 shrink-0" />
                <span>全部规则</span>
              </span>
              <span
                class="text-[10px] px-1.5 rounded font-semibold tabular-nums"
                :class="
                  currentMenuKey === ALL_RULES_KEY && !editingRuleId
                    ? 'bg-primary-foreground text-primary'
                    : 'bg-muted text-muted-foreground'
                "
              >
                {{ autoActionStore.autoActions.length }}
              </span>
            </Button>

            <Button
              type="button"
              :variant="currentMenuKey === 'action-history' ? 'default' : 'ghost'"
              class="w-full justify-start gap-2 px-2.5"
              @click="handleMenuSelect('action-history')"
            >
              <History class="size-4 shrink-0" />
              <span>执行日志</span>
            </Button>

            <Button
              type="button"
              :variant="currentMenuKey === 'check-in-settings' ? 'default' : 'ghost'"
              class="w-full justify-start gap-2 px-2.5"
              @click="handleMenuSelect('check-in-settings')"
            >
              <CalendarCheck class="size-4 shrink-0" />
              <span>签到积分与排行</span>
            </Button>

            <Button
              type="button"
              :variant="currentMenuKey === 'global-settings' ? 'default' : 'ghost'"
              class="w-full justify-start gap-2 px-2.5"
              @click="handleMenuSelect('global-settings')"
            >
              <Settings class="size-4 shrink-0" />
              <span>全局设置</span>
            </Button>
          </div>

          <div class="border-t pt-2.5 space-y-2.5">
            <div
              v-for="group in groupedTriggers"
              :key="group.id"
              class="space-y-0.5"
            >
              <button
                type="button"
                class="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                @click="collapsedGroups[group.id] = !collapsedGroups[group.id]"
              >
                <span>{{ group.label }}</span>
                <component
                  :is="collapsedGroups[group.id] ? ChevronRight : ChevronDown"
                  class="size-3.5"
                />
              </button>

              <div
                v-if="!collapsedGroups[group.id]"
                class="space-y-0.5"
              >
                <Button
                  v-for="item in group.items"
                  :key="item.type"
                  type="button"
                  :variant="currentMenuKey === item.type ? 'default' : 'ghost'"
                  class="w-full justify-between px-2.5"
                  @click="handleMenuSelect(item.type)"
                >
                  <span class="flex items-center gap-2 truncate">
                    <component
                      :is="getTriggerIcon(item.type)"
                      class="size-3.5 shrink-0"
                    />
                    <span class="truncate">{{ item.label }}</span>
                  </span>

                  <span class="flex items-center gap-1.5 shrink-0 pl-1">
                    <span
                      v-if="getTriggerStats(item.type).totalCount > 0"
                      class="text-[10px] px-1 rounded font-semibold tabular-nums"
                      :class="[
                        currentMenuKey === item.type
                          ? 'bg-primary-foreground text-primary'
                          : 'bg-muted text-muted-foreground',
                        !getTriggerStats(item.type).isEnabled ? 'opacity-50 line-through' : '',
                      ]"
                    >
                      {{ getTriggerStats(item.type).enabledCount }}/{{ getTriggerStats(item.type).totalCount }}
                    </span>
                    <span
                      class="size-1.5 rounded-full"
                      :class="
                        getTriggerStats(item.type).isEnabled
                          ? 'bg-emerald-500'
                          : 'bg-muted-foreground/40'
                      "
                    />
                  </span>
                </Button>
              </div>
            </div>
          </div>
          </div>

          <!-- 侧栏底部运行状态与默认账号入口 -->
          <div class="shrink-0 border-t bg-muted/20 p-2 space-y-1.5">
            <div class="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
              <span>当前生效规则</span>
              <span
                class="font-semibold tabular-nums"
                :class="effectiveActiveRulesCount > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''"
              >
                {{ effectiveActiveRulesCount }} 条
              </span>
            </div>
            <SimpleTooltip content="点击配置发弹幕与私信的默认 B 站账号">
              <button
                type="button"
                class="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-md border text-xs transition-colors hover:bg-muted/60"
                :class="
                  biliFunc.activeDanmakuAccountType === 'bot'
                    ? 'border-sky-500/40 text-sky-600 dark:text-sky-400 bg-sky-500/5'
                    : 'border-border bg-card text-foreground'
                "
                @click="openSettingsTab('account')"
              >
                <component
                  :is="biliFunc.activeDanmakuAccountType === 'bot' ? Bot : UserPlus"
                  class="size-3.5 shrink-0"
                />
                <span class="truncate flex-1 text-left">
                  {{ accountManager.danmakuAccount?.name || '未设弹幕账号' }}
                </span>
              </button>
            </SimpleTooltip>
          </div>
        </aside>

        <!-- 右侧主内容区 -->
        <main
          class="flex-1 min-w-0 min-h-0"
          :class="currentEditingRule ? 'flex flex-col overflow-hidden' : 'overflow-y-auto scrollbar-thin p-4'"
        >
          <!-- 编辑单条规则 -->
          <RuleEditorView
            v-if="currentEditingRule"
            :rule="currentEditingRule"
            :has-unsaved-changes="hasUnsavedChanges"
            :test-result="lastRuleTestResult"
            @back="editingRuleId = null"
            @revert="revertEditingChanges"
            @test="openRuleTest"
            @clear-trace="lastRuleTestResult = null"
            @duplicate="handleDuplicateRule($event, true)"
            @delete="handleDeleteRule"
          />

          <!-- 执行日志 -->
          <ActionHistoryViewer
            v-else-if="currentMenuKey === 'action-history'"
            @edit-rule="handleEditFromHistory"
          />

          <!-- 签到积分与排行 -->
          <CheckInSettings
            v-else-if="currentMenuKey === 'check-in-settings'"
            @manage-checkin-rules="handleJumpToCheckInRules"
          />

          <!-- 全局设置 -->
          <AutoActionSettingsPanel
            v-else-if="currentMenuKey === 'global-settings'"
            v-model:active-tab="settingsDefaultTab"
          />

          <!-- 规则列表视图（全部规则 或 按触发器筛选） -->
          <div
            v-else
            class="space-y-3"
          >
            <!-- 特定触发器分类总开关横条 -->
            <div
              v-if="activeTriggerType"
              v-reveal="'fade'"
              class="flex items-center justify-between gap-3 flex-wrap rounded-lg border bg-muted/20 px-3.5 py-2.5"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="size-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <component
                    :is="getTriggerIcon(activeTriggerType)"
                    class="size-4"
                  />
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-semibold text-foreground">
                      {{ getTriggerMeta(activeTriggerType).label }}
                    </span>
                    <Badge
                      v-if="activeTriggerType === TriggerType.SCHEDULED"
                      variant="secondary"
                      size="xs"
                      class="tabular-nums"
                    >
                      全局间隔 {{ autoActionStore.globalIntervalSeconds }}s
                    </Badge>
                  </div>
                  <p class="text-xs text-muted-foreground truncate">
                    {{ getTriggerMeta(activeTriggerType).description }}
                  </p>
                </div>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <span class="text-xs text-muted-foreground">
                  {{ autoActionStore.enabledTriggerTypes?.[activeTriggerType] ? '分类总开关已开启' : '分类总开关已关闭' }}
                </span>
                <Switch
                  :checked="Boolean(autoActionStore.enabledTriggerTypes?.[activeTriggerType])"
                  @update:checked="(v) => autoActionStore.setTriggerTypeEnabled(activeTriggerType!, v)"
                />
              </div>
            </div>

            <!-- 搜索与筛选工具栏 -->
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2 flex-wrap flex-1 min-w-[260px]">
                <div class="relative w-56">
                  <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <Input
                    v-model="searchQuery"
                    placeholder="搜索规则名、关键词..."
                    class="pl-8 pr-2"
                  />
                </div>

                <Select
                  v-if="autoActionStore.uiMode === 'advanced'"
                  v-model="actionGroupFilter"
                >
                  <SelectTrigger class="w-36">
                    <SelectValue placeholder="动作类别" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部动作类别</SelectItem>
                    <SelectItem
                      v-for="group in ACTION_GROUPS"
                      :key="group.id"
                      :value="group.id"
                    >
                      {{ group.label }}
                    </SelectItem>
                  </SelectContent>
                </Select>

                <Select v-model="statusFilter">
                  <SelectTrigger class="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部状态</SelectItem>
                    <SelectItem value="enabled">仅启用</SelectItem>
                    <SelectItem value="disabled">仅停用</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <span class="text-xs text-muted-foreground tabular-nums">
                显示 {{ filteredRules.length }} 条规则
              </span>
            </div>

            <!-- 规则列表与空态切换 -->
            <MotionContentSwap
              :swap-key="filteredRules.length > 0 ? `list-${currentMenuKey}` : `empty-${currentMenuKey}`"
              variant="fade"
              :duration="0.16"
            >
              <!-- 规则列表 -->
              <div
                v-if="filteredRules.length > 0"
                class="space-y-2"
              >
                <div
                  v-for="rule in filteredRules"
                  :key="rule.id"
                  v-reveal="'row'"
                  class="group rounded-lg border bg-card px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-primary/40 transition-colors"
                :class="{
                  'opacity-60':
                    !rule.enabled || autoActionStore.enabledTriggerTypes?.[rule.triggerType] === false,
                }"
              >
                <!-- 左侧：行内开关 + 触发/条件/步骤链路 -->
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <div class="pt-0.5 shrink-0">
                    <Switch
                      :checked="rule.enabled"
                      :aria-label="`切换规则 ${rule.name || '未命名'} 启用状态`"
                      @update:checked="(v) => { rule.enabled = v; autoActionStore.syncScheduledTimers() }"
                    />
                  </div>

                  <div
                    class="min-w-0 flex-1 space-y-1.5 cursor-pointer"
                    @click="editingRuleId = rule.id"
                  >
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate max-w-[260px]">
                        {{ rule.name || '未命名规则' }}
                      </span>

                      <Badge
                        v-if="!activeTriggerType"
                        variant="outline"
                        size="xs"
                        class="gap-1 shrink-0"
                      >
                        <component
                          :is="getTriggerIcon(rule.triggerType)"
                          class="size-3"
                        />
                        {{ getTriggerMeta(rule.triggerType).label }}
                      </Badge>

                      <Badge
                        v-if="getProfileName(rule.profileId)"
                        variant="secondary"
                        size="xs"
                      >
                        {{ getProfileName(rule.profileId) }}
                      </Badge>

                      <Badge
                        v-if="autoActionStore.enabledTriggerTypes?.[rule.triggerType] === false"
                        variant="outline"
                        size="xs"
                        class="border-amber-500/40 text-amber-600 dark:text-amber-400"
                      >
                        分类已关闭
                      </Badge>

                      <span class="text-xs text-muted-foreground truncate">
                        {{ getRuleConditionSummary(rule) }}
                      </span>
                    </div>

                    <!-- 视觉步骤链路 -->
                    <div class="flex items-center gap-1 flex-wrap">
                      <template
                        v-for="(chip, idx) in getFlowChainChips(rule.steps)"
                        :key="`${rule.id}-chip-${idx}`"
                      >
                        <ArrowRight
                          v-if="idx > 0"
                          class="size-3 text-muted-foreground/60 shrink-0"
                        />
                        <Badge
                          variant="outline"
                          size="xs"
                          :class="chip.badgeClass"
                        >
                          {{ chip.label }}
                        </Badge>
                      </template>
                      <span
                        v-if="rule.steps.length === 0"
                        class="text-xs italic text-amber-600 dark:text-amber-400"
                      >
                        尚未配置执行步骤
                      </span>
                      <span
                        v-else-if="rule.steps.length > 4"
                        class="text-[11px] text-muted-foreground pl-1"
                      >
                        等 {{ rule.steps.length }} 步
                      </span>
                    </div>
                  </div>
                </div>

                <!-- 右侧：倒计时 / 命中次数 / 快捷操作 -->
                <div class="flex items-center gap-1.5 shrink-0">
                  <TimerCountdown
                    v-if="rule.triggerType === TriggerType.SCHEDULED && rule.enabled"
                    :action-id="rule.id"
                  />

                  <Badge
                    v-if="(autoActionStore.runtimeState.sessionHitCounts[rule.id] ?? 0) > 0"
                    variant="secondary"
                    size="xs"
                    class="tabular-nums"
                  >
                    本场 {{ autoActionStore.runtimeState.sessionHitCounts[rule.id] }} 次
                  </Badge>

                  <SimpleTooltip content="沙盒测试">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="沙盒测试"
                      @click="openRuleTest(rule)"
                    >
                      <FlaskConical class="size-3.5" />
                    </Button>
                  </SimpleTooltip>

                  <SimpleTooltip content="编辑规则">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="编辑规则"
                      @click="editingRuleId = rule.id"
                    >
                      <Pencil class="size-3.5" />
                    </Button>
                  </SimpleTooltip>

                  <SimpleTooltip content="复制规则">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="复制规则"
                      @click="handleDuplicateRule(rule, false)"
                    >
                      <Copy class="size-3.5" />
                    </Button>
                  </SimpleTooltip>

                  <Popconfirm
                    :title="`确定删除规则「${rule.name || '未命名规则'}」吗？`"
                    @confirm="handleDeleteRule(rule)"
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
            </div>

            <!-- 空态 -->
            <div
              v-else
              class="rounded-lg border border-dashed py-12 text-center space-y-3"
            >
              <Empty description="当前条件下暂无自动操作规则" />
              <div class="flex items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  class="gap-1.5"
                  @click="showPresetDialog = true"
                >
                  <Sparkles class="size-3.5" />
                  浏览预设模板
                </Button>
                <Button
                  type="button"
                  class="gap-1.5"
                  @click="openAddDialog"
                >
                  <Plus class="size-3.5" />
                  新建空白规则
                </Button>
              </div>
              </div>
            </MotionContentSwap>
          </div>
        </main>
      </div>
    </Card>

    <!-- 新建规则弹窗 -->
    <Dialog v-model:open="showAddModal">
      <DialogContent class="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle class="text-sm">新建空白自动操作规则</DialogTitle>
        </DialogHeader>
        <FormField
          label="选择触发时机"
          class="pt-2"
        >
          <Select v-model="newRuleTriggerType">
            <SelectTrigger class="w-full">
              <SelectValue />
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
        <DialogFooter class="pt-3">
          <Button
            type="button"
            variant="secondary"
            @click="showAddModal = false"
          >
            取消
          </Button>
          <Button
            type="button"
            @click="confirmCreateRule"
          >
            创建并编辑
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 预设模板库 -->
    <PresetGalleryDialog
      v-model:open="showPresetDialog"
      @created="handlePresetCreated"
    />

    <!-- 步骤轨迹沙盒测试弹窗 -->
    <RuleTestDialog
      v-model:open="showRuleTestDialog"
      :rule="ruleTestTarget"
      @tested="(res) => { if (currentEditingRule?.id === res.ruleId) lastRuleTestResult = res }"
    />
  </div>
</template>
