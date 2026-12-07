<script setup lang="ts">
import { useVModel } from '@vueuse/core'
import type { HTMLAttributes } from 'vue'
import { ref } from 'vue'

import { cn } from '@/shared/utils/cn'

const props = defineProps<{
  class?: HTMLAttributes['class']
  defaultValue?: string | number
  modelValue?: string | number
}>()

const emits = defineEmits<{
  (e: 'update:modelValue', payload: string | number): void
}>()

const modelValue = useVModel(props, 'modelValue', emits, {
  passive: true,
  defaultValue: props.defaultValue,
})
const textarea = ref<HTMLTextAreaElement | null>(null)

function focus() {
  textarea.value?.focus()
}

defineExpose({ focus })
</script>

<template>
  <textarea
    ref="textarea"
    v-model="modelValue"
    data-slot="textarea"
    :class="
      cn(
        'flex min-h-20 w-full rounded-md border border-input bg-control px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 transition-colors',
        props.class,
      )
    "
  />
</template>
