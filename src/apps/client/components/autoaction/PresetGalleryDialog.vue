<script setup lang="ts">
import { ArrowRight, Plus, Sparkles } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import type { AutoActionPreset } from '@/apps/client/store/autoAction/presets'
import { AUTO_ACTION_PRESETS, PRESET_CATEGORIES } from '@/apps/client/store/autoAction/presets'
import { getActionMeta, getTriggerMeta } from '@/apps/client/store/autoAction/registry'
import type { AutoActionRule, FlowStep } from '@/apps/client/store/autoAction/types'
import { useAutoAction } from '@/apps/client/store/useAutoAction'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { ScrollArea } from '@/shared/ui/scroll-area'

import { getTriggerIcon } from './iconMap'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'created', rule: AutoActionRule): void
}>()

const autoActionStore = useAutoAction()
const selectedCategory = ref<string>('all')

const enrichedPresets = computed(() =>
  AUTO_ACTION_PRESETS.map((preset) => {
    const sample = preset.build()
    return {
      preset,
      triggerType: sample.triggerType,
      stepChips: summarizeSteps(sample.steps),
    }
  }),
)

const filteredPresets = computed(() => {
  if (selectedCategory.value === 'all') return enrichedPresets.value
  return enrichedPresets.value.filter((item) => item.preset.category === selectedCategory.value)
})

function summarizeSteps(steps: FlowStep[]): string[] {
  return steps.map((step) => {
    if (step.kind === 'action') return getActionMeta(step.actionType).label
    if (step.kind === 'condition') return `如果 (${step.branches.length + (step.elseSteps?.length ? 1 : 0)} 分支)`
    if (step.kind === 'wait') return `等待 ${step.seconds}s`
    if (step.kind === 'random') return `随机 (${step.branches.length} 项)`
    if (step.kind === 'repeat') return `重复 ${step.times} 次`
    if (step.kind === 'set_var') return `变量 ${step.key}`
    return '终止'
  })
}

function handleUsePreset(preset: AutoActionPreset) {
  const created = autoActionStore.addPresetRule(preset.id)
  if (!created) {
    toast.error('创建预设规则失败')
    return
  }
  toast.success(`已从预设创建「${created.name}」`)
  emit('update:open', false)
  emit('created', created)
}
</script>

<template>
  <Dialog
    :open="props.open"
    @update:open="emit('update:open', $event)"
  >
    <DialogContent class="sm:max-w-[780px] p-0 gap-0 overflow-hidden">
      <DialogHeader class="px-5 pt-4 pb-3 border-b">
        <DialogTitle class="flex items-center gap-2 text-base">
          <Sparkles class="size-4 text-primary" />
          从预设模板新建规则
        </DialogTitle>
        <DialogDescription>
          选择常见直播场景模板一键生成规则，随后可在编辑器中按需调整条件、话术或联动设备。
        </DialogDescription>
      </DialogHeader>

      <div class="px-5 py-2.5 border-b bg-muted/20 flex items-center gap-1.5 flex-wrap">
        <Button
          type="button"
          size="xs"
          :variant="selectedCategory === 'all' ? 'default' : 'ghost'"
          @click="selectedCategory = 'all'"
        >
          全部 ({{ AUTO_ACTION_PRESETS.length }})
        </Button>
        <Button
          v-for="cat in PRESET_CATEGORIES"
          :key="cat.id"
          type="button"
          size="xs"
          :variant="selectedCategory === cat.id ? 'default' : 'ghost'"
          @click="selectedCategory = cat.id"
        >
          {{ cat.label }}
        </Button>
      </div>

      <ScrollArea class="max-h-[62vh] [&_[data-reka-scroll-area-viewport]>div]:!block">
        <div class="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="item in filteredPresets"
            :key="item.preset.id"
            class="rounded-lg border bg-card p-3.5 flex flex-col justify-between gap-3 hover:border-primary/50 transition-colors"
          >
            <div class="space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <div class="size-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <component
                      :is="getTriggerIcon(item.triggerType)"
                      class="size-4"
                    />
                  </div>
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-foreground truncate">
                      {{ item.preset.title }}
                    </div>
                    <div class="text-[11px] text-muted-foreground">
                      {{ getTriggerMeta(item.triggerType).label }}
                    </div>
                  </div>
                </div>
              </div>

              <p class="text-xs text-muted-foreground leading-relaxed">
                {{ item.preset.description }}
              </p>

              <!-- 步骤预览链 -->
              <div class="flex items-center gap-1 flex-wrap pt-0.5">
                <template
                  v-for="(chip, idx) in item.stepChips"
                  :key="`${item.preset.id}-${idx}`"
                >
                  <ArrowRight
                    v-if="idx > 0"
                    class="size-3 text-muted-foreground/60 shrink-0"
                  />
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    {{ chip }}
                  </Badge>
                </template>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
              <div class="flex items-center gap-1 flex-wrap">
                <Badge
                  v-for="tag in item.preset.badges.slice(0, 3)"
                  :key="tag"
                  variant="outline"
                  size="xs"
                >
                  {{ tag }}
                </Badge>
              </div>
              <Button
                type="button"
                size="xs"
                class="gap-1 shrink-0"
                @click="handleUsePreset(item.preset)"
              >
                <Plus class="size-3.5" />
                使用
              </Button>
            </div>
          </div>
        </div>
      </ScrollArea>
    </DialogContent>
  </Dialog>
</template>
