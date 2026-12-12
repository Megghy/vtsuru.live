<script setup lang="ts">
import { ChevronDown, CircleAlert, CircleCheck, Loader2 } from 'lucide-vue-next'
import { computed, reactive, ref } from 'vue'

import type { AssistantToolEvent } from '../api/assistant'

const props = defineProps<{ tools: AssistantToolEvent[] }>()
const expandedTools = reactive<Record<string, boolean>>({})
const groupExpandedOverride = ref<boolean | null>(null)

const visibleTools = computed(() => props.tools.filter((t) => t.title || t.name))

const hasRunning = computed(() => visibleTools.value.some((t) => t.status === 'running'))
const hasFailed = computed(() => visibleTools.value.some((t) => t.status === 'failed'))
const canCollapseGroup = computed(() => visibleTools.value.length >= 2 && !hasRunning.value && !hasFailed.value)

/** 全部完成且无失败且 >= 2 项时默认折叠成一行汇总，减少多步查询占屏 */
const isGroupExpanded = computed(() => {
  if (!canCollapseGroup.value) return true
  return groupExpandedOverride.value ?? false
})

const totalDurationMs = computed(() => visibleTools.value.reduce((acc, t) => acc + (t.durationMs ?? 0), 0))

const STATUS_META = {
  running: { label: '执行中', icon: Loader2 },
  completed: { label: '完成', icon: CircleCheck },
  failed: { label: '失败', icon: CircleAlert },
} as const

function isOpen(tool: AssistantToolEvent): boolean {
  return expandedTools[tool.id] ?? tool.status === 'failed'
}

function toggle(tool: AssistantToolEvent) {
  expandedTools[tool.id] = !isOpen(tool)
}

function toggleGroup() {
  groupExpandedOverride.value = !isGroupExpanded.value
}

function formatDuration(ms?: number): string {
  if (!ms) return ''
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`
}
</script>

<template>
  <div
    v-if="visibleTools.length"
    class="flex flex-col gap-1"
  >
    <button
      v-if="canCollapseGroup"
      type="button"
      class="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg bg-muted/55 hover:bg-muted/80 border border-border/70 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
      :aria-expanded="isGroupExpanded"
      @click="toggleGroup"
    >
      <CircleCheck class="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
      <span>已执行 {{ visibleTools.length }} 项查询</span>
      <span
        v-if="formatDuration(totalDurationMs)"
        class="text-[11px] tabular-nums opacity-80"
      >
        {{ formatDuration(totalDurationMs) }}
      </span>
      <ChevronDown
        class="size-3 transition-transform duration-200"
        :class="{ 'rotate-180': isGroupExpanded }"
      />
    </button>

    <div
      v-if="isGroupExpanded"
      class="grid gap-1"
    >
      <div
        v-for="tool in visibleTools"
        :key="tool.id"
        class="min-w-0 rounded-lg bg-muted/40 border border-border/70"
      >
        <button
          type="button"
          class="w-full min-h-[30px] grid grid-cols-[16px_minmax(0,1fr)_auto_14px] items-center gap-2 py-1 px-2.5 rounded-lg text-left hover:bg-muted/60 transition-colors cursor-pointer"
          :aria-expanded="isOpen(tool)"
          @click="toggle(tool)"
        >
          <span
            class="size-4 inline-flex-center"
            :class="{
              'text-brand': tool.status === 'running',
              'text-emerald-600 dark:text-emerald-400': tool.status === 'completed',
              'text-destructive': tool.status === 'failed',
            }"
          >
            <component
              :is="STATUS_META[tool.status].icon"
              class="size-3.5"
              :class="{ 'animate-spin': tool.status === 'running' }"
            />
          </span>
          <span class="min-w-0 truncate text-xs font-medium text-foreground/90">
            {{ tool.title || tool.name }}
          </span>
          <span class="text-muted-foreground text-[11px] whitespace-nowrap tabular-nums">
            {{ STATUS_META[tool.status].label }}
            <template v-if="formatDuration(tool.durationMs)"> · {{ formatDuration(tool.durationMs) }}</template>
          </span>
          <ChevronDown
            class="size-3 text-muted-foreground transition-transform duration-200"
            :class="{ 'rotate-180': isOpen(tool) }"
          />
        </button>

        <div
          v-if="isOpen(tool)"
          class="pt-0 pr-2.5 pb-2 pl-8"
        >
          <p
            v-if="tool.error"
            class="m-0 leading-relaxed break-words text-destructive text-xs"
          >
            {{ tool.error }}
          </p>
          <p
            v-else-if="tool.summary"
            class="m-0 leading-relaxed break-words text-muted-foreground text-xs"
          >
            {{ tool.summary }}
          </p>
          <p
            v-else
            class="m-0 leading-relaxed break-words text-muted-foreground/70 text-[11px] font-mono"
          >
            {{ tool.name }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
