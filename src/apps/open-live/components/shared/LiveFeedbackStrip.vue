<script setup lang="ts">
import { format } from 'date-fns'
import { AlertCircle, ChevronDown, ChevronUp, X } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import {
  useOBSNotification,
  type ObsNotificationRecord,
  type ObsNotificationSource,
} from '@/domains/danmaku/useOBSNotification'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = withDefaults(
  defineProps<{
    source: ObsNotificationSource
    onlyFailed?: boolean
  }>(),
  {
    onlyFailed: true,
  },
)

const obsNotification = useOBSNotification()
const isExpanded = ref(false)

const records = computed<ObsNotificationRecord[]>(() => {
  const list = obsNotification.getRecent(props.source)
  return props.onlyFailed ? list.filter((item) => item.type === 'failed') : list
})

const latest = computed(() => records.value[0] ?? null)

function formatTime(ts: number) {
  return format(ts, 'HH:mm:ss')
}

function handleClear() {
  isExpanded.value = false
  obsNotification.clearHistory(props.source)
}
</script>

<template>
  <div
    v-if="latest"
    class="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] text-xs overflow-hidden"
  >
    <div class="flex items-center gap-2 px-3 py-2 min-w-0">
      <AlertCircle class="size-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
      <span class="font-mono tabular-nums text-[11px] text-muted-foreground shrink-0">
        {{ formatTime(latest.timestamp) }}
      </span>
      <div class="flex items-center gap-1.5 min-w-0 flex-1">
        <span
          v-if="latest.userName"
          class="font-medium text-foreground truncate max-w-32 shrink-0"
        >
          {{ latest.userName }}
        </span>
        <span class="text-muted-foreground truncate">
          {{ latest.publicText || latest.message }}
        </span>
        <Badge
          v-if="latest.publicSilent"
          variant="secondary"
          size="xs"
          class="shrink-0"
        >
          仅后台
        </Badge>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <slot
          name="item-action"
          :item="latest"
        />
        <Button
          v-if="records.length > 1"
          size="xs"
          variant="ghost"
          class="gap-1 text-muted-foreground"
          @click="isExpanded = !isExpanded"
        >
          <span class="tabular-nums">近 {{ records.length }} 条</span>
          <ChevronUp
            v-if="isExpanded"
            class="size-3"
          />
          <ChevronDown
            v-else
            class="size-3"
          />
        </Button>
        <SimpleTooltip content="清空拦截记录">
          <Button
            size="icon-xs"
            variant="ghost"
            class="text-muted-foreground hover:text-foreground"
            aria-label="清空拦截记录"
            @click="handleClear"
          >
            <X class="size-3.5" />
          </Button>
        </SimpleTooltip>
      </div>
    </div>

    <div
      v-if="isExpanded && records.length > 1"
      class="border-t border-amber-500/20 bg-card/70 max-h-48 overflow-y-auto divide-y divide-border/60"
    >
      <div
        v-for="item in records.slice(1, 20)"
        :key="item.id"
        class="flex items-center gap-2 px-3 py-1.5 min-w-0"
      >
        <span class="font-mono tabular-nums text-[11px] text-muted-foreground shrink-0">
          {{ formatTime(item.timestamp) }}
        </span>
        <div class="flex items-center gap-1.5 min-w-0 flex-1">
          <span
            v-if="item.userName"
            class="font-medium text-foreground truncate max-w-32 shrink-0"
          >
            {{ item.userName }}
          </span>
          <span class="text-muted-foreground truncate">
            {{ item.publicText || item.message }}
          </span>
          <Badge
            v-if="item.publicSilent"
            variant="secondary"
            size="xs"
            class="shrink-0"
          >
            仅后台
          </Badge>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <slot
            name="item-action"
            :item="item"
          />
        </div>
      </div>
    </div>
  </div>
</template>
