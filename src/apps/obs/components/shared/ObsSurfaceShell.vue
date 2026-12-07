<script setup lang="ts">
import { computed } from 'vue'

import type { ObsWidgetAppearance } from '@/apps/obs/core/obsWidgetConfig'
import { useObsTypography } from '@/apps/obs/core/useObsTypography'

const props = withDefaults(
  defineProps<{
    appearance: ObsWidgetAppearance
    hidden?: boolean
  }>(),
  {
    hidden: false,
  },
)

const { cssVars } = useObsTypography(() => props.appearance)

const isBare = computed(() => props.appearance.surface.mode === 'bare')
const alignClass = computed(() => {
  switch (props.appearance.layout.align) {
    case 'center':
      return 'text-center items-center'
    case 'right':
      return 'text-right items-end'
    default:
      return 'text-left items-start'
  }
})
</script>

<template>
  <div
    class="obs-surface-shell size-full box-border overflow-hidden transition-opacity duration-200 flex flex-col"
    :class="[
      alignClass,
      hidden ? 'opacity-0 pointer-events-none' : 'opacity-100',
      isBare ? 'obs-surface-bare' : 'obs-surface-framed',
    ]"
    :style="cssVars"
    :data-surface-mode="appearance.surface.mode"
    :data-badge-style="appearance.surface.badgeStyle"
    :data-align="appearance.layout.align"
    :data-density="appearance.layout.density"
  >
    <slot />
  </div>
</template>

<style scoped>
.obs-surface-shell {
  font-family: var(--obs-font-family);
  font-size: var(--obs-font-size);
  font-weight: var(--obs-font-weight);
  line-height: var(--obs-line-height);
  color: var(--obs-fg);
  text-shadow: var(--obs-text-shadow);
  background-color: var(--obs-bg);
  backdrop-filter: blur(var(--obs-blur));
  -webkit-backdrop-filter: blur(var(--obs-blur));
  border-width: var(--obs-border-width);
  border-style: solid;
  border-color: var(--obs-border-color);
  border-radius: var(--obs-radius);
  padding: var(--obs-padding);
  box-shadow: var(--obs-shadow);
  font-variant-numeric: tabular-nums;
}
</style>
