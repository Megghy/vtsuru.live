<script setup lang="ts">
import { Dice5, GitBranch, Hourglass, Plus, Repeat, Search, StopCircle, Variable } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import { MAX_FLOW_DEPTH } from '@/apps/client/store/autoAction/migration'
import { ACTION_GROUPS, getCompatibleActionsForTrigger } from '@/apps/client/store/autoAction/registry'
import type { ActionType, TriggerType } from '@/apps/client/store/autoAction/types'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { ScrollArea } from '@/shared/ui/scroll-area'

import { ACTION_GROUP_BADGE_CLASS, getActionIcon } from './iconMap'

const props = withDefaults(
  defineProps<{
    triggerType: TriggerType
    depth?: number
    label?: string
    variant?: 'default' | 'outline' | 'secondary' | 'ghost'
    size?: 'xs' | 'sm'
  }>(),
  {
    depth: 0,
    label: '添加步骤',
    variant: 'outline',
    size: 'xs',
  },
)

const emit = defineEmits<{
  (e: 'addAction', actionType: ActionType): void
  (e: 'addControl', kind: 'condition' | 'wait' | 'random' | 'repeat' | 'set_var' | 'stop'): void
}>()

const open = ref(false)
const search = ref('')

const canAddNestedContainer = computed(() => props.depth < MAX_FLOW_DEPTH)

const controlFlowItems = computed(() => {
  const q = search.value.trim().toLowerCase()
  const all = [
    ...(canAddNestedContainer.value
      ? [
          {
            kind: 'condition' as const,
            label: '如果 / 否则 (if-else)',
            desc: '按条件分流执行不同步骤',
            icon: GitBranch,
          },
          {
            kind: 'random' as const,
            label: '权重随机分支',
            desc: '按概率权重随机抽选其一执行',
            icon: Dice5,
          },
          {
            kind: 'repeat' as const,
            label: '有限重复 (1~10次)',
            desc: '固定次数循环子步骤，可用 {{vars.loopIndex}}',
            icon: Repeat,
          },
        ]
      : []),
    { kind: 'wait' as const, label: '等待 N 秒', desc: '暂停后再继续后续步骤', icon: Hourglass },
    { kind: 'set_var' as const, label: '读写变量', desc: '赋值、累加计数或删除变量', icon: Variable },
    { kind: 'stop' as const, label: '提前终止', desc: '结束当前规则或阻断后续规则', icon: StopCircle },
  ]
  if (!q) return all
  return all.filter((i) => i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))
})

const groupedActions = computed(() => {
  const q = search.value.trim().toLowerCase()
  const compatible = getCompatibleActionsForTrigger(props.triggerType)
  const filtered = q
    ? compatible.filter(
        (a) =>
          a.label.toLowerCase().includes(q) ||
          a.shortLabel.toLowerCase().includes(q) ||
          a.type.toLowerCase().includes(q),
      )
    : compatible

  return ACTION_GROUPS.map((group) => ({
    ...group,
    items: filtered.filter((a) => a.group === group.id),
  })).filter((g) => g.items.length > 0)
})

function selectAction(type: ActionType) {
  emit('addAction', type)
  open.value = false
  search.value = ''
}

function selectControl(kind: 'condition' | 'wait' | 'random' | 'repeat' | 'set_var' | 'stop') {
  emit('addControl', kind)
  open.value = false
  search.value = ''
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        type="button"
        :variant="variant"
        :size="size"
        class="gap-1"
      >
        <Plus class="size-3.5" />
        {{ label }}
      </Button>
    </PopoverTrigger>
    <PopoverContent
      align="start"
      class="w-80 p-2"
    >
      <div class="relative mb-2">
        <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
        <Input
          v-model="search"
          placeholder="搜索动作或控制流..."
          class="pl-8"
        />
      </div>

      <ScrollArea class="h-80 [&_[data-reka-scroll-area-viewport]>div]:!block">
        <div class="space-y-3 pr-2">
          <!-- 控制流分组 -->
          <div v-if="controlFlowItems.length > 0">
            <div class="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
              流程控制
            </div>
            <div class="space-y-0.5">
              <button
                v-for="item in controlFlowItems"
                :key="item.kind"
                type="button"
                class="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-muted transition-colors"
                @click="selectControl(item.kind)"
              >
                <span class="size-6 rounded flex-center bg-primary/10 text-primary shrink-0">
                  <component
                    :is="item.icon"
                    class="size-3.5"
                  />
                </span>
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-medium text-foreground truncate">{{ item.label }}</div>
                  <div class="text-[11px] text-muted-foreground truncate">{{ item.desc }}</div>
                </div>
              </button>
            </div>
          </div>

          <!-- 动作分组 -->
          <div
            v-for="group in groupedActions"
            :key="group.id"
          >
            <div class="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
              {{ group.label }}
            </div>
            <div class="space-y-0.5">
              <button
                v-for="act in group.items"
                :key="act.type"
                type="button"
                class="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-muted transition-colors"
                @click="selectAction(act.type)"
              >
                <span
                  class="size-6 rounded flex-center border shrink-0"
                  :class="ACTION_GROUP_BADGE_CLASS[act.group] || 'bg-muted text-foreground border-border'"
                >
                  <component
                    :is="getActionIcon(act.type)"
                    class="size-3.5"
                  />
                </span>
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-medium text-foreground truncate">{{ act.label }}</div>
                  <div class="text-[11px] text-muted-foreground truncate">{{ act.shortLabel }}</div>
                </div>
              </button>
            </div>
          </div>

          <div
            v-if="controlFlowItems.length === 0 && groupedActions.length === 0"
            class="py-6 text-center text-xs text-muted-foreground"
          >
            未找到匹配的步骤
          </div>
        </div>
      </ScrollArea>
    </PopoverContent>
  </Popover>
</template>
