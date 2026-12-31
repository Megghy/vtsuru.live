<script setup lang="ts">
import { ArrowUpRight, Crown, Flame, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { computed, onUnmounted, ref, watch } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'
import {
  buildSparklinePath,
  buildVStockStockUrl,
  fetchVStockWidget,
  formatVStockChangePct,
  formatVStockPrice,
  pickVStockSparklineSeries,
  resolveVStockTrend,
  type VStockWidgetData,
} from '@/shared/api/vstock'
import { Empty } from '@/shared/ui/empty'
import { Skeleton } from '@/shared/ui/skeleton'

import BlockCard from '../../BlockCard.vue'

interface BlockConfig {
  title: string
  roomId: number | null
  layout: 'card' | 'compact'
  colorScheme: 'cn' | 'intl'
  showSparkline: boolean
  showClub: boolean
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
  const rawRoomId = Number(o.roomId)
  return {
    title: typeof o.title === 'string' && o.title.trim() ? o.title.trim() : 'VStock 实时行情',
    roomId: Number.isSafeInteger(rawRoomId) && rawRoomId > 0 ? rawRoomId : null,
    layout: o.layout === 'compact' ? 'compact' : 'card',
    colorScheme: o.colorScheme === 'intl' ? 'intl' : 'cn',
    showSparkline: o.showSparkline !== false,
    showClub: o.showClub !== false,
    framed: typeof o.framed === 'boolean' ? o.framed : true,
    backgrounded: typeof o.backgrounded === 'boolean' ? o.backgrounded : true,
  }
})

const effectiveRoomId = computed<number | null>(() => {
  if (cfg.value.roomId) return cfg.value.roomId
  const bound = props.userInfo?.biliRoomId
  return typeof bound === 'number' && Number.isSafeInteger(bound) && bound > 0 ? bound : null
})

const loading = ref(false)
const status = ref<'idle' | 'ok' | 'not_found' | 'error'>('idle')
const data = ref<VStockWidgetData | null>(null)
let refreshTimer: ReturnType<typeof setTimeout> | undefined
let pollSeq = 0

function clearRefresh() {
  pollSeq++
  if (refreshTimer) clearTimeout(refreshTimer)
  refreshTimer = undefined
}

watch(
  effectiveRoomId,
  (roomId, _, onCleanup) => {
    clearRefresh()
    if (!roomId) {
      data.value = null
      status.value = 'idle'
      loading.value = false
      return
    }
    const controller = new AbortController()
    const seq = pollSeq
    onCleanup(() => {
      controller.abort()
      clearRefresh()
    })

    const load = async (initial: boolean) => {
      if (initial) loading.value = true
      const res = await fetchVStockWidget(roomId, { signal: controller.signal, force: !initial })
      if (seq !== pollSeq || controller.signal.aborted) return
      if (initial) loading.value = false
      if (res.status === 'ok') {
        data.value = res.data
        status.value = 'ok'
      } else {
        if (initial || res.status === 'not_found') data.value = null
        status.value = res.status
      }
      refreshTimer = setTimeout(() => {
        if (seq === pollSeq && !controller.signal.aborted) void load(false)
      }, 30_000)
    }

    void load(true)
  },
  { immediate: true },
)

onUnmounted(() => {
  clearRefresh()
})

const trend = computed(() => resolveVStockTrend(data.value?.changePct ?? 0, cfg.value.colorScheme))

const sparklineGeom = computed(() =>
  buildSparklinePath(
    pickVStockSparklineSeries(data.value),
    cfg.value.layout === 'compact' ? 84 : 140,
    cfg.value.layout === 'compact' ? 24 : 44,
    3,
  ),
)

const targetUrl = computed(() =>
  effectiveRoomId.value ? buildVStockStockUrl(effectiveRoomId.value, 'user_page') : null,
)
</script>

<template>
  <BlockCard
    :framed="cfg.framed"
    :backgrounded="cfg.backgrounded"
  >
    <div class="space-y-3 min-w-0">
      <div class="flex-between gap-2 min-w-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <TrendingUp class="size-4 text-primary shrink-0" />
          <h3 class="text-sm font-semibold text-foreground truncate">{{ cfg.title }}</h3>
        </div>
        <a
          v-if="targetUrl && data"
          :href="targetUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
        >
          <span>去盘面看看</span>
          <ArrowUpRight class="size-3.5" />
        </a>
      </div>

      <div
        v-if="loading"
        class="space-y-2"
      >
        <Skeleton class="h-10 w-2/3 rounded-[var(--radius)]" />
        <Skeleton class="h-8 w-full rounded-[var(--radius)]" />
      </div>

      <Empty
        v-else-if="!effectiveRoomId"
        size="small"
        description="暂未关联 B 站直播间房间号"
      />

      <Empty
        v-else-if="status === 'not_found'"
        size="small"
        description="该直播间暂未收录于 VStock"
      />

      <Empty
        v-else-if="status === 'error' || !data"
        size="small"
        description="VStock 行情暂不可用"
      />

      <!-- 紧凑模式 -->
      <a
        v-else-if="cfg.layout === 'compact'"
        :href="targetUrl ?? data.stockUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-border/70 bg-muted/40 px-3 py-2.5 transition-colors hover:border-primary/50 min-w-0"
      >
        <div class="flex items-baseline gap-2 min-w-0 font-mono">
          <span class="text-lg font-bold text-foreground tabular-nums">
            {{ formatVStockPrice(data.currentPrice) }}
          </span>
          <span class="text-xs text-muted-foreground">V币</span>
          <span
            class="inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums"
            :class="trend.textClass"
          >
            <component
              :is="trend.isDown ? TrendingDown : TrendingUp"
              class="size-3"
            />
            {{ formatVStockChangePct(data.changePct) }}
          </span>
        </div>

        <div class="flex items-center gap-2.5 text-xs text-muted-foreground min-w-0">
          <svg
            v-if="cfg.showSparkline && sparklineGeom"
            viewBox="0 0 84 24"
            class="w-[76px] h-[22px] shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <path
              :d="sparklineGeom.linePath"
              fill="none"
              :stroke="trend.colorHex"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span
            v-if="cfg.showClub && data.club.chiefName"
            class="inline-flex items-center gap-1 min-w-0 max-w-[140px]"
          >
            <Crown class="size-3.5 text-amber-500 shrink-0" />
            <span class="truncate">{{ data.club.chiefName }}</span>
          </span>
          <span class="font-mono shrink-0">vstock.icu</span>
        </div>
      </a>

      <!-- 标准卡片模式 -->
      <div
        v-else
        class="space-y-3 min-w-0"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div class="min-w-0">
            <div class="flex items-baseline gap-2 flex-wrap font-mono">
              <span class="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {{ formatVStockPrice(data.currentPrice) }}
              </span>
              <span class="text-xs text-muted-foreground">V币</span>
              <span
                class="inline-flex items-center gap-0.5 rounded-full bg-muted/70 px-2 py-0.5 text-xs font-semibold tabular-nums"
                :class="trend.textClass"
              >
                <component
                  :is="trend.isDown ? TrendingDown : TrendingUp"
                  class="size-3"
                />
                {{ formatVStockChangePct(data.changePct) }}
              </span>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground font-mono">
              <span>底价 {{ formatVStockPrice(data.nav) }}</span>
              <span>PB {{ data.pbRatio.toFixed(2) }}</span>
              <span v-if="cfg.showClub && data.club.level > 0">股东会 Lv.{{ data.club.level }}</span>
            </div>
          </div>

          <svg
            v-if="cfg.showSparkline && sparklineGeom"
            viewBox="0 0 140 44"
            class="w-[128px] h-[44px] shrink-0 overflow-visible text-muted-foreground"
            aria-hidden="true"
          >
            <path
              :d="sparklineGeom.areaPath"
              :fill="trend.colorHex"
              fill-opacity="0.14"
            />
            <path
              :d="sparklineGeom.linePath"
              fill="none"
              :stroke="trend.colorHex"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle
              :cx="sparklineGeom.lastX"
              :cy="sparklineGeom.lastY"
              r="2.5"
              :fill="trend.colorHex"
            />
          </svg>
        </div>

        <div
          v-if="cfg.showClub"
          class="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground min-w-0"
        >
          <div class="flex items-center gap-2 min-w-0">
            <Crown class="size-3.5 text-amber-500 shrink-0" />
            <span
              v-if="data.club.chiefName"
              class="truncate text-foreground font-medium"
            >
              当值首席：{{ data.club.chiefName }}
            </span>
            <span
              v-else
              class="truncate"
            >
              皮套人股东会 {{ data.club.memberCount }} 名成员
            </span>
          </div>
          <span
            v-if="data.club.liveSupportCount > 0"
            class="inline-flex items-center gap-1 font-mono shrink-0"
          >
            <Flame class="size-3.5 text-amber-500" />
            开播应援 {{ data.club.liveSupportCount }}
          </span>
        </div>
      </div>
    </div>
  </BlockCard>
</template>
