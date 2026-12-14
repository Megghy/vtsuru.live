<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    show?: boolean
    size?: 'small' | 'medium' | 'large'
    description?: string
  }>(),
  {
    show: true,
    size: 'medium',
  },
)
</script>

<template>
  <div
    v-if="$slots.default"
    class="relative"
  >
    <slot />
    <Transition name="spin-overlay">
      <div
        v-if="show"
        class="absolute inset-0 z-10 flex-col-center bg-background/60 backdrop-blur-[1px]"
      >
        <Loader2
          class="animate-spin text-primary"
          :class="size === 'small' ? 'size-4' : size === 'large' ? 'size-8' : 'size-6'"
        />
        <span
          v-if="description"
          class="mt-2 text-xs text-muted-foreground"
          >{{ description }}</span
        >
      </div>
    </Transition>
  </div>
  <div
    v-else-if="show"
    class="flex-col-center p-4"
  >
    <Loader2
      class="animate-spin text-primary"
      :class="size === 'small' ? 'size-4' : size === 'large' ? 'size-8' : 'size-6'"
    />
    <span
      v-if="description"
      class="mt-2 text-xs text-muted-foreground"
      >{{ description }}</span
    >
  </div>
</template>

<style scoped>
.spin-overlay-enter-active,
.spin-overlay-leave-active {
  transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.spin-overlay-enter-from,
.spin-overlay-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .spin-overlay-enter-active,
  .spin-overlay-leave-active {
    transition: none;
  }
}
</style>
