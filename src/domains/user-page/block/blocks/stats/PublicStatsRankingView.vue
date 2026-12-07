<script setup lang="ts">
import { Trophy } from 'lucide-vue-next'

import type { PublicRankingEntry } from '@/api/publicStats'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Empty } from '@/shared/ui/empty'
import { Skeleton } from '@/shared/ui/skeleton'

import BlockCard from '../../BlockCard.vue'

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    loading: boolean
    errorText: string
    enabled: boolean
    disabledText: string
    emptyText: string
    items: PublicRankingEntry[]
    valueFormatter?: (item: PublicRankingEntry) => string
    framed: boolean
    backgrounded: boolean
  }>(),
  {
    subtitle: '',
    valueFormatter: (item: PublicRankingEntry) => String(item.value),
  },
)
</script>

<template>
  <BlockCard
    :framed="framed"
    :backgrounded="backgrounded"
  >
    <div class="space-y-3 min-w-0">
      <div class="flex-between gap-2 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <Trophy class="size-4 text-primary shrink-0" />
          <h3 class="text-sm font-semibold text-foreground truncate">{{ title }}</h3>
        </div>
        <span
          v-if="subtitle"
          class="text-xs text-muted-foreground shrink-0"
        >
          {{ subtitle }}
        </span>
      </div>

      <div
        v-if="loading"
        class="space-y-2"
      >
        <Skeleton
          v-for="n in 4"
          :key="n"
          class="h-10 w-full rounded-[var(--radius)]"
        />
      </div>

      <Alert
        v-else-if="errorText"
        variant="destructive"
      >
        <AlertDescription>{{ errorText }}</AlertDescription>
      </Alert>

      <Empty
        v-else-if="!enabled"
        size="small"
        :description="disabledText"
      />

      <Empty
        v-else-if="items.length === 0"
        size="small"
        :description="emptyText"
      />

      <ol
        v-else
        class="space-y-1.5 min-w-0"
      >
        <li
          v-for="item in items"
          :key="`${item.rank}-${item.key}`"
          class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--radius)] border border-border/70 bg-muted/40 min-w-0"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="inline-flex items-center justify-center size-5 rounded-full text-xs font-semibold tabular-nums shrink-0"
              :class="item.rank <= 3 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'"
            >
              {{ item.rank }}
            </span>
            <span class="text-sm text-foreground truncate min-w-0">{{ item.name }}</span>
            <Badge
              v-if="item.subLabel"
              variant="secondary"
              size="sm"
              class="shrink-0 max-w-[110px] truncate"
            >
              {{ item.subLabel }}
            </Badge>
          </div>
          <span class="text-xs font-medium text-muted-foreground tabular-nums shrink-0">
            {{ valueFormatter(item) }}
          </span>
        </li>
      </ol>
    </div>
  </BlockCard>
</template>
