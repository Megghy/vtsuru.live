<script setup lang="ts">
withDefaults(
  defineProps<{
    ratio?: '8-4' | '7-5'
    stickyAside?: boolean
  }>(),
  {
    ratio: '8-4',
    stickyAside: false,
  },
)
</script>

<template>
  <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
    <div :class="[ratio === '7-5' ? 'xl:col-span-7' : 'xl:col-span-8', 'min-w-0 space-y-3']">
      <slot name="main" />
    </div>
    <div
      :class="[
        ratio === '7-5' ? 'xl:col-span-5' : 'xl:col-span-4',
        stickyAside ? 'xl:sticky xl:top-3' : '',
        'min-w-0 space-y-3',
      ]"
    >
      <slot name="aside" />
    </div>
  </div>
</template>
