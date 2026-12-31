<script setup lang="ts">
import { ArrowUpRight, Minus, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import logoUrl from '@/assets/svgs/ic_vtuber.svg?url'
import {
  buildVStockHomeUrl,
  buildVStockStockUrl,
  fetchVStockQuotes,
  formatVStockChangePct,
  formatVStockPrice,
  resolveVStockTrend,
  type VStockPublicQuote,
} from '@/shared/api/vstock'
import { trackGrowthEvent } from '@/shared/services/analytics'

const props = defineProps<{
  streamerId?: number
  biliRoomId?: number | null
  isOwner: boolean
  isLoggedIn: boolean
}>()

const route = useRoute()
const vstockQuote = ref<VStockPublicQuote | null>(null)

watch(
  () => props.biliRoomId,
  async (roomId, _, onCleanup) => {
    vstockQuote.value = null
    if (!roomId || !Number.isSafeInteger(roomId) || roomId <= 0) {
      return
    }
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    const quotes = await fetchVStockQuotes([roomId], controller.signal)
    if (!controller.signal.aborted) {
      vstockQuote.value = quotes[roomId] ?? null
    }
  },
  { immediate: true },
)

const vstockUrl = computed(() =>
  vstockQuote.value
    ? buildVStockStockUrl(vstockQuote.value.roomId, 'public_page_footer')
    : buildVStockHomeUrl('public_page_footer'),
)

const trend = computed(() => resolveVStockTrend(vstockQuote.value?.changePct ?? 0, 'cn'))

const trendIcon = computed(() => {
  if (!vstockQuote.value) return TrendingUp
  if (trend.value.isDown) return TrendingDown
  if (trend.value.isUp) return TrendingUp
  return Minus
})

function trackPromoClick(target: 'home' | 'obs-store' | 'create-page' | 'vstock') {
  trackGrowthEvent('public_page_promo_click', {
    target,
    streamer_id: props.streamerId,
    page_route: route.name?.toString() || route.path,
    is_logged_in: props.isLoggedIn,
  })
}
</script>

<template>
  <footer
    class="public-page-promo-footer shrink-0 w-full min-w-0 box-border px-4 py-2.5 md:py-2 text-xs text-muted-foreground"
    aria-label="站点信息"
  >
    <div class="mx-auto flex w-full max-w-[var(--vtsuru-page-max-width,1140px)] min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        <RouterLink
          :to="{ name: 'index', query: { utm_source: 'public_page', utm_medium: 'footer', utm_campaign: 'brand' } }"
          class="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground no-underline transition-colors hover:text-foreground"
          @click="trackPromoClick('home')"
        >
          <img
            :src="logoUrl"
            alt="VTsuru"
            class="size-4 shrink-0"
            decoding="async"
          />
          <span class="truncate">由 VTsuru 提供支持</span>
        </RouterLink>

        <span
          aria-hidden="true"
          class="opacity-35"
        >
          ·
        </span>

        <a
          :href="vstockUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="vstock-footer-chip inline-flex min-w-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-muted-foreground no-underline transition-colors hover:text-foreground"
          @click="trackPromoClick('vstock')"
        >
          <component
            :is="trendIcon"
            class="size-3.5 shrink-0"
            :class="vstockQuote ? trend.textClass : 'text-primary'"
          />
          <template v-if="vstockQuote">
            <span class="font-medium text-foreground">VStock</span>
            <span class="font-mono font-semibold text-foreground tabular-nums">
              {{ formatVStockPrice(vstockQuote.currentPrice) }} V
            </span>
            <span
              class="font-mono font-semibold tabular-nums"
              :class="trend.textClass"
            >
              {{ formatVStockChangePct(vstockQuote.changePct) }}
            </span>
          </template>
          <template v-else>
            <span class="truncate">VStock · 虚拟主播模拟股市</span>
          </template>
          <ArrowUpRight class="size-3 shrink-0 opacity-65" />
        </a>
      </div>

      <div
        v-if="!isOwner && !isLoggedIn"
        class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"
      >
        <RouterLink
          :to="{ name: 'obs-store-index', query: { utm_source: 'public_page', utm_medium: 'footer', utm_campaign: 'obs_store' } }"
          class="inline-flex items-center gap-1 text-muted-foreground no-underline transition-colors hover:text-foreground"
          @click="trackPromoClick('obs-store')"
        >
          <span>免费 OBS 组件</span>
          <ArrowUpRight class="size-3.5 shrink-0" />
        </RouterLink>
        <span
          aria-hidden="true"
          class="opacity-40"
        >
          ·
        </span>
        <RouterLink
          :to="{ name: 'index', query: { utm_source: 'public_page', utm_medium: 'footer', utm_campaign: 'create_page' } }"
          class="inline-flex items-center gap-1 font-medium text-primary no-underline transition-opacity hover:opacity-80"
          @click="trackPromoClick('create-page')"
        >
          <span>创建我的主播主页</span>
          <ArrowUpRight class="size-3.5 shrink-0" />
        </RouterLink>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.public-page-promo-footer {
  position: relative;
  z-index: 20;
  border-top: var(--ui-border-width, 1px) var(--ui-border-style, solid) color-mix(in srgb, var(--border) 80%, transparent);
  background-color: color-mix(in srgb, var(--popover, var(--background)) 92%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.vstock-footer-chip {
  border: var(--ui-border-width, 1px) var(--ui-border-style, solid) color-mix(in srgb, var(--border) 75%, transparent);
  background-color: color-mix(in srgb, var(--muted) 45%, transparent);
}

.vstock-footer-chip:hover {
  border-color: color-mix(in srgb, var(--primary) 50%, var(--border));
  background-color: color-mix(in srgb, var(--muted) 75%, transparent);
}
</style>
