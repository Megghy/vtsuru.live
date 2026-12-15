<script setup lang="ts">
import { computed, type HTMLAttributes } from 'vue'

import { Skeleton } from '@/shared/ui/skeleton'
import { cn } from '@/shared/utils/cn'

export type PageSkeletonVariant =
  | 'goods'
  | 'cards'
  | 'song-list'
  | 'table'
  | 'rows'
  | 'schedule'
  | 'stats'
  | 'detail'
  | 'forum'

const props = withDefaults(
  defineProps<{
    variant?: PageSkeletonVariant
    count?: number
    columns?: 1 | 2 | 3 | 4
    class?: HTMLAttributes['class']
  }>(),
  {
    variant: 'cards',
    columns: 3,
  },
)

const resolvedCount = computed(() => {
  if (props.count !== undefined) return props.count
  switch (props.variant) {
    case 'goods':
    case 'cards':
      return 6
    case 'song-list':
      return 8
    case 'table':
      return 7
    case 'rows':
    case 'forum':
      return 5
    case 'schedule':
      return 7
    case 'stats':
      return 4
    case 'detail':
      return 3
    default:
      return 6
  }
})

const gridClass = computed(() => {
  switch (props.columns) {
    case 1:
      return 'grid-cols-1'
    case 2:
      return 'grid-cols-1 sm:grid-cols-2'
    case 4:
      return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
    case 3:
    default:
      return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
  }
})
</script>

<template>
  <div
    :class="cn('w-full min-w-0', props.class)"
    aria-busy="true"
    aria-label="正在加载内容"
  >
    <!-- 商品/礼物卡片网格骨架 -->
    <div
      v-if="variant === 'goods'"
      :class="cn('grid gap-4', gridClass)"
    >
      <div
        v-for="n in resolvedCount"
        :key="n"
        class="rounded-xl border border-border/70 bg-card/80 overflow-hidden"
      >
        <Skeleton class="aspect-[4/3] w-full rounded-none" />
        <div class="p-3.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <Skeleton class="h-4 w-3/5" />
            <Skeleton class="h-5 w-14 rounded-full" />
          </div>
          <Skeleton class="h-3.5 w-4/5" />
          <div class="flex items-center justify-between pt-2 border-t border-border/50">
            <Skeleton class="h-5 w-20" />
            <Skeleton class="h-8 w-20 rounded-md" />
          </div>
        </div>
      </div>
    </div>

    <!-- 通用信息卡片网格骨架 -->
    <div
      v-else-if="variant === 'cards'"
      :class="cn('grid gap-4', gridClass)"
    >
      <div
        v-for="n in resolvedCount"
        :key="n"
        class="rounded-xl border border-border/70 bg-card/80 p-4 space-y-3"
      >
        <div class="flex items-center gap-3">
          <Skeleton class="size-10 rounded-lg shrink-0" />
          <div class="flex-1 min-w-0 space-y-1.5">
            <Skeleton class="h-4 w-2/3" />
            <Skeleton class="h-3 w-2/5" />
          </div>
        </div>
        <Skeleton class="h-3.5 w-full" />
        <Skeleton class="h-3.5 w-4/5" />
      </div>
    </div>

    <!-- 歌单页骨架 -->
    <div
      v-else-if="variant === 'song-list'"
      class="space-y-4"
    >
      <div class="rounded-xl border border-border/70 bg-card/80 p-4 flex flex-wrap items-center gap-3">
        <Skeleton class="h-9 flex-1 min-w-[180px] rounded-md" />
        <Skeleton class="h-9 w-24 rounded-md" />
        <Skeleton class="h-9 w-24 rounded-md" />
        <Skeleton class="h-9 w-20 rounded-md" />
      </div>
      <div class="rounded-xl border border-border/70 bg-card/80 divide-y divide-border/50 overflow-hidden">
        <div
          v-for="n in resolvedCount"
          :key="n"
          class="flex items-center gap-3 px-4 py-3"
        >
          <Skeleton class="size-10 rounded-md shrink-0" />
          <div class="flex-1 min-w-0 space-y-1.5">
            <Skeleton class="h-4 w-2/5 max-w-[220px]" />
            <Skeleton class="h-3 w-1/4 max-w-[140px]" />
          </div>
          <div class="hidden sm:flex items-center gap-1.5">
            <Skeleton class="h-5 w-12 rounded-full" />
            <Skeleton class="h-5 w-14 rounded-full" />
          </div>
          <Skeleton class="h-8 w-16 rounded-md shrink-0" />
        </div>
      </div>
    </div>

    <!-- 表格骨架 -->
    <div
      v-else-if="variant === 'table'"
      class="rounded-xl border border-border/70 bg-card/80 divide-y divide-border/50 overflow-hidden"
    >
      <div class="flex items-center gap-4 px-4 py-3 bg-muted/35">
        <Skeleton class="h-3.5 w-12" />
        <Skeleton class="h-3.5 w-32" />
        <Skeleton class="h-3.5 flex-1 max-w-[180px]" />
        <Skeleton class="h-3.5 w-20 ml-auto" />
      </div>
      <div
        v-for="n in resolvedCount"
        :key="n"
        class="flex items-center gap-4 px-4 py-3"
      >
        <Skeleton class="size-8 rounded-full shrink-0" />
        <Skeleton class="h-4 w-28" />
        <Skeleton class="h-3.5 flex-1 max-w-[220px]" />
        <Skeleton class="h-4 w-16 ml-auto" />
      </div>
    </div>

    <!-- 行列表 / 讨论区话题骨架 -->
    <div
      v-else-if="variant === 'rows' || variant === 'forum'"
      class="space-y-3"
    >
      <div
        v-for="n in resolvedCount"
        :key="n"
        class="rounded-xl border border-border/70 bg-card/80 p-4 flex items-start gap-3"
      >
        <Skeleton class="size-9 rounded-full shrink-0" />
        <div class="flex-1 min-w-0 space-y-2">
          <Skeleton class="h-4 w-3/5" />
          <Skeleton class="h-3.5 w-11/12" />
          <div class="flex items-center gap-3 pt-1">
            <Skeleton class="h-3 w-16" />
            <Skeleton class="h-3 w-12" />
          </div>
        </div>
      </div>
    </div>

    <!-- 日程网格骨架 -->
    <div
      v-else-if="variant === 'schedule'"
      class="space-y-4"
    >
      <div class="flex items-center justify-between gap-3">
        <Skeleton class="h-6 w-40" />
        <Skeleton class="h-8 w-28 rounded-md" />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <div
          v-for="n in resolvedCount"
          :key="n"
          class="rounded-xl border border-border/70 bg-card/80 p-3.5 space-y-2.5 min-h-[128px]"
        >
          <div class="flex items-center justify-between">
            <Skeleton class="h-4 w-12" />
            <Skeleton class="h-3.5 w-10" />
          </div>
          <Skeleton class="h-4 w-4/5" />
          <Skeleton class="h-3 w-3/5" />
        </div>
      </div>
    </div>

    <!-- 指标概览骨架 -->
    <div
      v-else-if="variant === 'stats'"
      class="space-y-4"
    >
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          v-for="n in resolvedCount"
          :key="n"
          class="rounded-xl border border-border/70 bg-card/80 p-4 space-y-2"
        >
          <Skeleton class="h-3.5 w-20" />
          <Skeleton class="h-7 w-24" />
          <Skeleton class="h-3 w-16" />
        </div>
      </div>
      <div class="rounded-xl border border-border/70 bg-card/80 p-4 space-y-3">
        <Skeleton class="h-5 w-36" />
        <Skeleton class="h-40 w-full rounded-lg" />
      </div>
    </div>

    <!-- 详情页骨架 -->
    <div
      v-else
      class="space-y-4"
    >
      <div class="rounded-xl border border-border/70 bg-card/80 p-5 space-y-3">
        <Skeleton class="h-6 w-2/3" />
        <div class="flex items-center gap-2.5">
          <Skeleton class="size-7 rounded-full" />
          <Skeleton class="h-3.5 w-24" />
          <Skeleton class="h-3.5 w-20" />
        </div>
        <div class="space-y-2 pt-2">
          <Skeleton class="h-3.5 w-full" />
          <Skeleton class="h-3.5 w-11/12" />
          <Skeleton class="h-3.5 w-4/5" />
        </div>
      </div>
      <div
        v-for="n in resolvedCount"
        :key="n"
        class="rounded-xl border border-border/70 bg-card/80 p-4 flex items-start gap-3"
      >
        <Skeleton class="size-8 rounded-full shrink-0" />
        <div class="flex-1 min-w-0 space-y-2">
          <Skeleton class="h-3.5 w-28" />
          <Skeleton class="h-3.5 w-5/6" />
        </div>
      </div>
    </div>
  </div>
</template>
