<script setup lang="ts">
import { AnimatePresence, Motion } from 'motion-v'
import { computed, type HTMLAttributes } from 'vue'

import { MOTION_EASE_OUT } from './presets'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(
  defineProps<{
    swapKey: string | number
    variant?: 'fade' | 'slide'
    initial?: boolean
    duration?: number
    class?: HTMLAttributes['class']
  }>(),
  {
    variant: 'fade',
    initial: false,
    duration: 0.2,
  },
)

const initialState = computed(() =>
  props.variant === 'slide' ? { opacity: 0, y: 8 } : { opacity: 0 },
)

const animateState = computed(() =>
  props.variant === 'slide' ? { opacity: 1, y: 0 } : { opacity: 1 },
)

const exitState = computed(() =>
  props.variant === 'slide' ? { opacity: 0, y: -5 } : { opacity: 0 },
)

const transitionConfig = computed(() => ({
  duration: props.duration,
  ease: MOTION_EASE_OUT,
}))
</script>

<template>
  <AnimatePresence
    mode="wait"
    :initial="props.initial"
  >
    <Motion
      :key="props.swapKey"
      as="div"
      :initial="initialState"
      :animate="animateState"
      :exit="exitState"
      :transition="transitionConfig"
      :class="props.class"
      v-bind="$attrs"
    >
      <slot />
    </Motion>
  </AnimatePresence>
</template>
