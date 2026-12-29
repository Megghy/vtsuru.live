<script setup lang="ts">
import { BarChart3 } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'
import { fetchPublicLiveStatsOverview, type PublicLiveStatsOverview } from '@/api/publicStats'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Empty } from '@/shared/ui/empty'
import { Skeleton } from '@/shared/ui/skeleton'
import { getUserErrorMessage } from '@/shared/utils/userError'

import BlockCard from '../../BlockCard.vue'

interface BlockConfig {
  title: string
  days: number
  showDailyChart: boolean
  showIncomeCurve: boolean
  framed: boolean
  backgrounded: boolean
}

const props = defineProps<{
  blockProps: unknown
  userInfo?: ResponseUserInfo
}>()

const cfg = computed<BlockConfig>(() => {
  const o =
    props.blockProps && typeof props.blockProps === 'object' && !Array.isArray(props.blockProps)
      ? (props.blockProps as Record<string, unknown>)
      : {}
  const rawDays = Number(o.days)
  return {
    title: typeof o.title === 'string' && o.title.trim() ? o.title.trim() : '直播统计概览',
    days: Number.isFinite(rawDays) ? Math.min(60, Math.max(7, Math.floor(rawDays))) : 30,
    showDailyChart: o.showDailyChart !== false,
    showIncomeCurve: o.showIncomeCurve !== false,
    framed: typeof o.framed === 'boolean' ? o.framed : true,
    backgrounded: typeof o.backgrounded === 'boolean' ? o.backgrounded : true,
  }
})

const loading = ref(false)
const errorText = ref('')
const data = ref<PublicLiveStatsOverview | null>(null)

watch(
  () => [props.userInfo?.id, cfg.value.days] as const,
  async ([uid, days]) => {
    if (!uid || uid <= 0) {
      data.value = null
      return
    }
    loading.value = true
    errorText.value = ''
    try {
      data.value = await fetchPublicLiveStatsOverview(uid, days)
    } catch (err) {
      errorText.value = getUserErrorMessage(err, '加载直播统计失败')
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

const formattedDuration = computed(() => {
  const minutes = data.value?.totalDurationMinutes ?? 0
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest > 0 ? `${hours} 小时 ${rest} 分` : `${hours} 小时`
})

const showIncome = computed(
  () => Boolean(data.value?.enabled && data.value?.incomeEnabled && cfg.value.showIncomeCurve),
)

const recentDaily = computed(() => (data.value?.daily ?? []).slice(-14))
const maxDailyDanmaku = computed(() => Math.max(1, ...recentDaily.value.map((d) => d.danmakuCount || 0)))
const maxDailyIncome = computed(() => Math.max(1, ...recentDaily.value.map((d) => d.income ?? 0)))
</script>

<template>
  <BlockCard
    :framed="cfg.framed"
    :backgrounded="cfg.backgrounded"
  >
    <div class="space-y-3 min-w-0">
      <div class="flex-between gap-2 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <BarChart3 class="size-4 text-primary shrink-0" />
          <h3 class="text-sm font-semibold text-foreground truncate">{{ cfg.title }}</h3>
        </div>
        <span class="text-xs text-muted-foreground shrink-0">近 {{ cfg.days }} 天</span>
      </div>

      <div
        v-if="loading"
        class="grid grid-cols-2 sm:grid-cols-3 gap-2"
      >
        <Skeleton
          v-for="n in 3"
          :key="n"
          class="h-16 w-full rounded-[var(--radius)]"
        />
      </div>

      <Alert
        v-else-if="errorText"
        variant="destructive"
      >
        <AlertDescription>{{ errorText }}</AlertDescription>
      </Alert>

      <Empty
        v-else-if="!data?.enabled"
        size="small"
        description="主播暂未公开直播统计概览"
      />

      <div
        v-else
        class="space-y-3 min-w-0"
      >
        <div
          class="grid gap-2 min-w-0"
          :class="showIncome ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'"
        >
          <div class="rounded-[var(--radius)] border border-border/70 bg-muted/40 p-2.5 min-w-0">
            <div class="text-xs text-muted-foreground">直播场次</div>
            <div class="mt-0.5 text-base font-semibold text-foreground tabular-nums">{{ data.totalSessions }}</div>
          </div>
          <div class="rounded-[var(--radius)] border border-border/70 bg-muted/40 p-2.5 min-w-0">
            <div class="text-xs text-muted-foreground">累计时长</div>
            <div class="mt-0.5 text-base font-semibold text-foreground tabular-nums truncate">
              {{ formattedDuration }}
            </div>
          </div>
          <div class="rounded-[var(--radius)] border border-border/70 bg-muted/40 p-2.5 min-w-0">
            <div class="text-xs text-muted-foreground">弹幕总量</div>
            <div class="mt-0.5 text-base font-semibold text-foreground tabular-nums">{{ data.totalDanmaku }}</div>
          </div>
          <div
            v-if="showIncome"
            class="rounded-[var(--radius)] border border-border/70 bg-muted/40 p-2.5 min-w-0"
          >
            <div class="text-xs text-muted-foreground">统计收益</div>
            <div class="mt-0.5 text-base font-semibold text-foreground tabular-nums">
              {{ (data.totalIncome ?? 0).toFixed(1) }}
            </div>
          </div>
        </div>

        <div
          v-if="cfg.showDailyChart && recentDaily.length > 0"
          class="space-y-1.5 min-w-0"
        >
          <div class="flex-between text-xs text-muted-foreground">
            <span>近期单日趋势（{{ recentDaily.length }} 天）</span>
            <span v-if="showIncome">主柱：弹幕 · 细条：收益</span>
          </div>
          <div class="grid grid-cols-7 sm:grid-cols-14 gap-1 items-end h-20 pt-2">
            <div
              v-for="item in recentDaily"
              :key="item.date"
              class="flex flex-col items-center justify-end gap-1 h-full min-w-0"
            >
              <div class="w-full flex-1 flex items-end justify-center gap-0.5 min-w-0">
                <div
                  class="w-full max-w-[10px] rounded-t bg-primary/80 transition-[height] duration-150"
                  :style="{ height: `${Math.max(8, Math.round((item.danmakuCount / maxDailyDanmaku) * 100))}%` }"
                />
                <div
                  v-if="showIncome"
                  class="w-1 rounded-t bg-primary/40 transition-[height] duration-150"
                  :style="{ height: `${Math.max(6, Math.round(((item.income ?? 0) / maxDailyIncome) * 100))}%` }"
                />
              </div>
              <span class="text-[10px] text-muted-foreground tabular-nums truncate w-full text-center">
                {{ item.date.slice(5) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </BlockCard>
</template>
