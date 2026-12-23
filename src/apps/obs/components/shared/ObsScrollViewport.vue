<script setup lang="ts">
import { useElementSize } from '@vueuse/core'
import { computed, ref } from 'vue'

import type { ObsScrollMode } from '@/apps/obs/core/obsWidgetConfig'

const props = withDefaults(
  defineProps<{
    itemCount: number
    scrollMode?: ObsScrollMode
    speedMultiplier?: number
  }>(),
  {
    scrollMode: 'ping-pong',
    speedMultiplier: 1,
  },
)

const containerRef = ref<HTMLElement | null>(null)
const innerRef = ref<HTMLElement | null>(null)

const { height: containerHeight } = useElementSize(containerRef)
const { height: innerHeight } = useElementSize(innerRef)

const isOverflowing = computed(
  () =>
    props.scrollMode !== 'none' &&
    props.itemCount > 0 &&
    containerHeight.value > 0 &&
    innerHeight.value > containerHeight.value + 2,
)

const pingPongOffsetCss = computed(() => {
  if (!isOverflowing.value) return '0px'
  return `${Math.round(containerHeight.value - innerHeight.value)}px`
})

const durationCss = computed(() => {
  const speed = Math.max(0.25, props.speedMultiplier || 1)
  const overflowPx = Math.max(0, innerHeight.value - containerHeight.value)
  const baseSec =
    props.scrollMode === 'marquee'
      ? Math.max(6, (innerHeight.value / 28) / speed)
      : Math.max(2.5, (overflowPx / 26 + 2.4) / speed)
  return `${baseSec.toFixed(2)}s`
})
</script>

<template>
  <div
    ref="containerRef"
    class="obs-scroll-viewport relative flex-1 min-h-0 w-full overflow-hidden"
    :class="{ 'obs-scroll-masked': isOverflowing }"
  >
    <div
      v-if="scrollMode === 'marquee' && isOverflowing"
      class="obs-scroll-track obs-scroll-marquee flex flex-col"
    >
      <div
        ref="innerRef"
        class="pb-1.5"
      >
        <slot />
      </div>
      <div
        class="pb-1.5"
        aria-hidden="true"
      >
        <slot />
      </div>
    </div>
    <div
      v-else
      ref="innerRef"
      class="obs-scroll-track"
      :class="{ 'obs-scroll-pingpong': scrollMode === 'ping-pong' && isOverflowing }"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
.obs-scroll-masked {
  mask-image: linear-gradient(to bottom, transparent 0%, black 10px, black calc(100% - 14px), transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 10px, black calc(100% - 14px), transparent 100%);
}

.obs-scroll-pingpong {
  animation: obs-viewport-pingpong v-bind(durationCss) ease-in-out infinite alternate;
}

.obs-scroll-marquee {
  animation: obs-viewport-marquee v-bind(durationCss) linear infinite;
}

.obs-scroll-track:hover {
  animation-play-state: paused;
}

@keyframes obs-viewport-pingpong {
  0%,
  12% {
    transform: translateY(0);
  }
  88%,
  100% {
    transform: translateY(v-bind(pingPongOffsetCss));
  }
}

@keyframes obs-viewport-marquee {
  0% {
    transform: translateY(0);
  }
  100% {
    transform: translateY(-50%);
  }
}
</style>
