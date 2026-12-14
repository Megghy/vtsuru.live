<script setup lang="ts">
import { computed } from 'vue'

import { loadingBarState } from '@/shared/utils'

const scaleX = computed(() => Math.min(1, Math.max(0, loadingBarState.progress / 100)))
const isError = computed(() => loadingBarState.status === 'error')
</script>

<template>
  <div
    v-if="loadingBarState.visible"
    class="global-loading-bar pointer-events-none fixed inset-x-0 top-0 z-[9999] h-[2.5px] overflow-hidden bg-transparent"
    :class="{ 'global-loading-bar--finishing': loadingBarState.finishing }"
    role="progressbar"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="Math.round(loadingBarState.progress)"
  >
    <div
      class="global-loading-bar__fill h-full w-full origin-left"
      :class="isError ? 'global-loading-bar__fill--error' : 'global-loading-bar__fill--brand'"
      :style="{ transform: `scaleX(${scaleX})` }"
    />
  </div>
</template>

<style scoped>
.global-loading-bar {
  opacity: 1;
  transition: opacity 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.global-loading-bar--finishing {
  opacity: 0;
}

.global-loading-bar__fill {
  position: relative;
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.global-loading-bar__fill--brand {
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--brand, #23ade5) 75%, transparent) 0%,
    var(--brand, #23ade5) 65%,
    #7dd3fc 100%
  );
  box-shadow: 0 0 10px color-mix(in srgb, var(--brand, #23ade5) 55%, transparent);
}

.global-loading-bar__fill--error {
  background: var(--destructive);
  box-shadow: 0 0 10px color-mix(in srgb, var(--destructive) 55%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .global-loading-bar,
  .global-loading-bar__fill {
    transition: none;
  }
}
</style>
