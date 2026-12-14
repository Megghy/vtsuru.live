<script setup lang="ts">
import { Info } from 'lucide-vue-next'

import { SimpleTooltip } from '@/shared/ui/tooltip'

withDefaults(
  defineProps<{
    content: string
    label: string
    contentClass?: string
  }>(),
  {
    contentClass: 'max-w-[300px] leading-relaxed',
  },
)
</script>

<template>
  <SimpleTooltip
    :content="content"
    :content-class="contentClass"
  >
    <button
      type="button"
      class="inline-flex-center text-muted-foreground hover:text-foreground cursor-help p-0 bg-transparent border-0 shrink-0"
      :aria-label="label"
    >
      <Info class="size-3.5" />
    </button>
  </SimpleTooltip>
</template>
