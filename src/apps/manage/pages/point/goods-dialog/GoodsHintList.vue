<script setup lang="ts">
export interface GoodsHintItem {
  label: string
  description: string
}

defineProps<{
  intro?: string
  items: readonly GoodsHintItem[]
}>()
</script>

<template>
  <div class="space-y-1.5 text-left">
    <p
      v-if="intro"
      class="m-0 text-popover-foreground/90"
    >
      {{ intro }}
    </p>
    <dl class="m-0 space-y-1">
      <div
        v-for="item in items"
        :key="item.label"
        class="leading-relaxed"
      >
        <dt class="inline font-semibold text-popover-foreground">{{ item.label }}：</dt>
        <dd class="inline m-0 text-muted-foreground">{{ item.description }}</dd>
      </div>
    </dl>
  </div>
</template>
