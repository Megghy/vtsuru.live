<script setup lang="ts">
import type { AccordionContentProps } from 'reka-ui'
import { AccordionContent } from 'reka-ui'
import { computed, type HTMLAttributes } from 'vue'

import { cn } from '@/shared/utils/cn'

const props = defineProps<AccordionContentProps & { class?: HTMLAttributes['class'] }>()

const delegatedProps = computed(() => {
  const { class: _, ...delegated } = props
  return delegated
})
</script>

<template>
  <AccordionContent
    v-bind="delegatedProps"
    class="-mx-1 px-1 overflow-hidden text-xs data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
  >
    <div :class="cn('pb-3 pt-0', props.class)">
      <slot />
    </div>
  </AccordionContent>
</template>
