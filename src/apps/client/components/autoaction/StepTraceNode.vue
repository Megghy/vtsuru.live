<script setup lang="ts">
import { CheckCircle2, CircleSlash, Clock, Eye, GitBranch, OctagonX, XCircle } from 'lucide-vue-next'

import type { StepTrace } from '@/apps/client/store/autoAction/types'
import { Badge } from '@/shared/ui/badge'

defineOptions({ name: 'StepTraceNode' })

defineProps<{
  trace: StepTrace
  depth?: number
}>()

const statusConfig: Record<
  StepTrace['status'],
  { label: string; badgeClass: string; icon: unknown }
> = {
  executed: {
    label: '已执行',
    badgeClass: 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
    icon: CheckCircle2,
  },
  preview: {
    label: '干跑预览',
    badgeClass: 'border-sky-500/40 text-sky-600 dark:text-sky-400 bg-sky-500/10',
    icon: Eye,
  },
  branch_matched: {
    label: '命中分支',
    badgeClass: 'border-violet-500/40 text-violet-600 dark:text-violet-400 bg-violet-500/10',
    icon: GitBranch,
  },
  skipped: {
    label: '跳过',
    badgeClass: 'border-border text-muted-foreground bg-muted/40',
    icon: CircleSlash,
  },
  stopped: {
    label: '终止',
    badgeClass: 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10',
    icon: OctagonX,
  },
  failed: {
    label: '失败',
    badgeClass: 'border-destructive/40 text-destructive bg-destructive/10',
    icon: XCircle,
  },
}
</script>

<template>
  <div class="space-y-1.5">
    <div class="rounded-md border bg-card px-2.5 py-2 space-y-1">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 min-w-0">
          <component
            :is="statusConfig[trace.status].icon"
            class="size-3.5 shrink-0"
            :class="
              trace.status === 'failed'
                ? 'text-destructive'
                : trace.status === 'executed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : trace.status === 'branch_matched'
                    ? 'text-violet-600 dark:text-violet-400'
                    : trace.status === 'preview'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-muted-foreground'
            "
          />
          <span class="text-xs font-medium text-foreground truncate">{{ trace.label }}</span>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <span
            v-if="trace.durationMs !== undefined && trace.durationMs > 0"
            class="text-[11px] text-muted-foreground tabular-nums flex items-center gap-0.5"
          >
            <Clock class="size-3" />
            {{ trace.durationMs }}ms
          </span>
          <Badge
            variant="outline"
            size="xs"
            :class="statusConfig[trace.status].badgeClass"
          >
            {{ statusConfig[trace.status].label }}
          </Badge>
        </div>
      </div>

      <p
        v-if="trace.detail"
        class="text-xs font-mono text-muted-foreground whitespace-pre-wrap break-all bg-muted/30 rounded px-2 py-1"
      >
        {{ trace.detail }}
      </p>

      <p
        v-if="trace.error"
        class="text-xs text-destructive whitespace-pre-wrap break-all"
      >
        {{ trace.error }}
      </p>
    </div>

    <div
      v-if="trace.children && trace.children.length > 0"
      class="pl-3.5 ml-2 border-l-2 border-violet-500/30 space-y-1.5"
    >
      <StepTraceNode
        v-for="(child, idx) in trace.children"
        :key="`${child.stepId}-${idx}`"
        :trace="child"
        :depth="(depth ?? 0) + 1"
      />
    </div>
  </div>
</template>
