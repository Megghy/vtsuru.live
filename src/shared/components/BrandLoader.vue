<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    size?: 'sm' | 'md' | 'lg'
    label?: string
    sublabel?: string
    avatarUrl?: string
    avatarFallback?: string
    showWordmark?: boolean
  }>(),
  {
    size: 'md',
    label: undefined,
    sublabel: undefined,
    avatarUrl: undefined,
    avatarFallback: undefined,
    showWordmark: false,
  },
)

const orbitClass = computed(() => {
  if (props.avatarUrl) return 'size-16'
  if (props.size === 'sm') return 'size-7'
  if (props.size === 'lg') return 'size-12'
  return 'size-10'
})

const innerInsetClass = computed(() => {
  if (props.avatarUrl) return 'inset-1.5'
  if (props.size === 'sm') return 'inset-[5px]'
  if (props.size === 'lg') return 'inset-2'
  return 'inset-[7px]'
})
</script>

<template>
  <div
    class="brand-loader flex-col-center gap-3 select-none"
    role="status"
    aria-live="polite"
  >
    <div
      class="brand-loader__orbit relative flex-center"
      :class="orbitClass"
    >
      <span class="brand-loader__ring" />
      <span
        v-if="!avatarUrl"
        class="brand-loader__ring brand-loader__ring--inner"
        :class="innerInsetClass"
      />
      <Transition
        name="brand-loader-avatar"
        mode="out-in"
      >
        <img
          v-if="avatarUrl"
          :key="avatarUrl"
          :src="avatarUrl"
          :alt="avatarFallback || ''"
          referrerpolicy="no-referrer"
          class="size-12 rounded-full object-cover ring-2 ring-background shadow-xs"
        />
        <span
          v-else
          key="core"
          class="brand-loader__core"
        />
      </Transition>
    </div>

    <div
      v-if="label || sublabel || showWordmark"
      class="flex-col-center gap-1 text-center"
    >
      <Transition
        name="brand-loader-text"
        mode="out-in"
      >
        <div
          v-if="label"
          :key="label"
          class="text-sm font-semibold tracking-tight text-foreground"
        >
          {{ label }}
        </div>
        <span
          v-else-if="showWordmark"
          key="wordmark"
          class="text-[11px] font-bold tracking-[0.24em] text-foreground/55"
        >
          VTSURU
        </span>
      </Transition>
      <span
        v-if="sublabel"
        class="text-xs text-muted-foreground"
      >
        {{ sublabel }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.brand-loader__ring {
  position: absolute;
  inset: 0;
  border-radius: 9999px;
  border: 2px solid color-mix(in srgb, var(--brand, #23ade5) 16%, transparent);
  border-top-color: var(--brand, #23ade5);
  animation: brand-loader-spin 0.9s cubic-bezier(0.5, 0.15, 0.5, 0.85) infinite;
}

.brand-loader__ring--inner {
  border-color: color-mix(in srgb, var(--brand, #23ade5) 12%, transparent);
  border-bottom-color: color-mix(in srgb, var(--brand, #23ade5) 80%, var(--foreground));
  animation-direction: reverse;
  animation-duration: 1.35s;
}

.brand-loader__core {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  background-color: var(--brand, #23ade5);
  animation: brand-loader-pulse 1.6s ease-in-out infinite;
}

.brand-loader-avatar-enter-active,
.brand-loader-avatar-leave-active,
.brand-loader-text-enter-active,
.brand-loader-text-leave-active {
  transition:
    opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.brand-loader-avatar-enter-from,
.brand-loader-avatar-leave-to {
  opacity: 0;
  transform: scale(0.86);
}

.brand-loader-text-enter-from,
.brand-loader-text-leave-to {
  opacity: 0;
  transform: translate3d(0, 4px, 0);
}

@keyframes brand-loader-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes brand-loader-pulse {
  0%,
  100% {
    opacity: 0.55;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1.1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .brand-loader__ring,
  .brand-loader__core {
    animation: none;
  }
  .brand-loader-avatar-enter-active,
  .brand-loader-avatar-leave-active,
  .brand-loader-text-enter-active,
  .brand-loader-text-leave-active {
    transition: none;
  }
}
</style>
