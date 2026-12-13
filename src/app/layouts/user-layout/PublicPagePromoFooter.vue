<script setup lang="ts">
import { ArrowUpRight } from 'lucide-vue-next'
import { useRoute } from 'vue-router'

import logoUrl from '@/assets/svgs/ic_vtuber.svg?url'
import { trackGrowthEvent } from '@/shared/services/analytics'

const props = defineProps<{
  streamerId?: number
  isOwner: boolean
  isLoggedIn: boolean
}>()

const route = useRoute()

function trackPromoClick(target: 'home' | 'obs-store' | 'create-page') {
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
    class="public-page-promo-footer mt-auto shrink-0 w-full min-w-0 box-border px-4 py-3.5 text-xs text-muted-foreground"
    aria-label="站点信息"
  >
    <div class="mx-auto flex w-full max-w-[var(--vtsuru-page-max-width,1140px)] min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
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
        <span class="truncate">由 VTsuru 驱动</span>
      </RouterLink>

      <div
        v-if="!isOwner"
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
          :to="
            isLoggedIn
              ? { name: 'manage-userPageBuilder' }
              : { name: 'index', query: { utm_source: 'public_page', utm_medium: 'footer', utm_campaign: 'create_page' } }
          "
          class="inline-flex items-center gap-1 font-medium text-primary no-underline transition-opacity hover:opacity-80"
          @click="trackPromoClick('create-page')"
        >
          <span>{{ isLoggedIn ? '管理我的主页' : '免费创建同款主播主页' }}</span>
          <ArrowUpRight class="size-3.5 shrink-0" />
        </RouterLink>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.public-page-promo-footer {
  position: relative;
  z-index: 1;
  border-top: var(--ui-border-width, 1px) var(--ui-border-style, solid) color-mix(in srgb, var(--border) 70%, transparent);
  background-color: color-mix(in srgb, var(--card) 55%, transparent);
}
</style>
