<script setup lang="ts">
import { Crown } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'
import { fetchPublicGuardList, type PublicGuardListResult } from '@/api/publicStats'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Empty } from '@/shared/ui/empty'
import { Skeleton } from '@/shared/ui/skeleton'
import { getUserErrorMessage } from '@/shared/utils/userError'

import BlockCard from '../../BlockCard.vue'

const props = defineProps<{
  blockProps: unknown
  userInfo?: ResponseUserInfo
}>()

const cfg = computed(() => {
  const o =
    props.blockProps && typeof props.blockProps === 'object' && !Array.isArray(props.blockProps)
      ? (props.blockProps as Record<string, unknown>)
      : {}
  const rawLimit = Number(o.limit)
  return {
    title: typeof o.title === 'string' && o.title.trim() ? o.title.trim() : '在舰名单',
    limit: Number.isFinite(rawLimit) ? Math.min(200, Math.max(10, Math.floor(rawLimit))) : 50,
    showLevelSummary: o.showLevelSummary !== false,
    framed: typeof o.framed === 'boolean' ? o.framed : true,
    backgrounded: typeof o.backgrounded === 'boolean' ? o.backgrounded : true,
  }
})

const loading = ref(false)
const errorText = ref('')
const result = ref<PublicGuardListResult | null>(null)

watch(
  () => [props.userInfo?.id, cfg.value.limit] as const,
  async ([uid, limit]) => {
    if (!uid || uid <= 0) {
      result.value = null
      return
    }
    loading.value = true
    errorText.value = ''
    try {
      result.value = await fetchPublicGuardList(uid, limit)
    } catch (err) {
      errorText.value = getUserErrorMessage(err, '加载在舰名单失败')
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

function guardLabel(level: number) {
  if (level === 1) return '总督'
  if (level === 2) return '提督'
  return '舰长'
}
</script>

<template>
  <BlockCard
    :framed="cfg.framed"
    :backgrounded="cfg.backgrounded"
  >
    <div class="space-y-3 min-w-0">
      <div class="flex-between gap-2 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <Crown class="size-4 text-primary shrink-0" />
          <h3 class="text-sm font-semibold text-foreground truncate">{{ cfg.title }}</h3>
        </div>
        <span
          v-if="result?.enabled"
          class="text-xs text-muted-foreground tabular-nums shrink-0"
        >
          共 {{ result.totalCount }} 位
        </span>
      </div>

      <div
        v-if="loading"
        class="grid grid-cols-1 sm:grid-cols-2 gap-2"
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
        v-else-if="!result?.enabled"
        size="small"
        description="主播暂未公开在舰名单"
      />

      <Empty
        v-else-if="result.items.length === 0"
        size="small"
        description="暂无在舰记录"
      />

      <div
        v-else
        class="space-y-2.5 min-w-0"
      >
        <div
          v-if="cfg.showLevelSummary"
          class="flex flex-wrap gap-1.5"
        >
          <Badge
            v-if="result.zongduCount > 0"
            variant="secondary"
            size="sm"
          >
            总督 {{ result.zongduCount }}
          </Badge>
          <Badge
            v-if="result.tiduCount > 0"
            variant="secondary"
            size="sm"
          >
            提督 {{ result.tiduCount }}
          </Badge>
          <Badge
            variant="secondary"
            size="sm"
          >
            舰长 {{ result.jianzhangCount }}
          </Badge>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 min-w-0">
          <div
            v-for="item in result.items"
            :key="item.uId"
            class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--radius)] border border-border/70 bg-muted/40 min-w-0"
          >
            <div class="flex items-center gap-2 min-w-0">
              <Badge
                :variant="item.guardLevel <= 2 ? 'default' : 'outline'"
                size="sm"
                class="shrink-0"
              >
                {{ guardLabel(item.guardLevel) }}
              </Badge>
              <span class="text-sm text-foreground truncate min-w-0">{{ item.name }}</span>
            </div>
            <span
              v-if="item.accompanyDays > 0"
              class="text-xs text-muted-foreground tabular-nums shrink-0"
            >
              {{ item.accompanyDays }} 天
            </span>
          </div>
        </div>
      </div>
    </div>
  </BlockCard>
</template>
