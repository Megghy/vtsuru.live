<script setup lang="ts">
import { computed } from 'vue'

import { useObsPreviewBackdrop } from '@/shared/obs/obsPreviewBackdrop'

const { config, activeImageUrl } = useObsPreviewBackdrop()

const imgStyle = computed(() => ({
  opacity: config.opacity / 100,
  objectFit: config.fit,
  transform: `translate(${config.offsetX}px, ${config.offsetY}px) scale(${config.scale / 100})`,
}))
</script>

<template>
  <img
    v-if="activeImageUrl"
    :src="activeImageUrl"
    alt=""
    class="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
    :style="imgStyle"
  >
</template>
