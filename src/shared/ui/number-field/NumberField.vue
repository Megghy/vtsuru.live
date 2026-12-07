<script setup lang="ts">
import { reactiveOmit } from '@vueuse/core'
import { Minus, Plus } from 'lucide-vue-next'
import type { NumberFieldRootEmits, NumberFieldRootProps } from 'reka-ui'
import {
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldRoot,
  useForwardPropsEmits,
} from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'

import { cn } from '@/shared/utils/cn'

defineOptions({ name: 'NumberField' })

export type NumberFieldProps = Omit<NumberFieldRootProps, 'min' | 'max' | 'step' | 'modelValue' | 'defaultValue'> & {
  class?: HTMLAttributes['class']
  size?: 'default' | 'sm' | 'xs' | 'lg'
  placeholder?: string
  showButtons?: boolean
  min?: number | string
  max?: number | string
  step?: number | string
  modelValue?: number | string | null
  defaultValue?: number | string
}

const props = withDefaults(defineProps<NumberFieldProps>(), {
  size: 'sm',
  showButtons: true,
  step: 1,
})

const emits = defineEmits<NumberFieldRootEmits>()
const delegatedProps = reactiveOmit(
  props,
  'class',
  'size',
  'placeholder',
  'showButtons',
  'min',
  'max',
  'step',
  'modelValue',
  'defaultValue',
)

const normalizedProps = computed(() => ({
  ...delegatedProps,
  min: props.min !== undefined && props.min !== '' ? Number(props.min) : undefined,
  max: props.max !== undefined && props.max !== '' ? Number(props.max) : undefined,
  step: props.step !== undefined && props.step !== '' ? Number(props.step) : 1,
  modelValue:
    props.modelValue !== undefined && props.modelValue !== null && props.modelValue !== ''
      ? Number(props.modelValue)
      : (props.modelValue as any),
  defaultValue: props.defaultValue !== undefined && props.defaultValue !== '' ? Number(props.defaultValue) : undefined,
}))

const forwarded = useForwardPropsEmits(normalizedProps, emits)

const sizeClasses: Record<string, string> = {
  default: 'h-control-default text-sm',
  sm: 'h-control-sm text-xs',
  xs: 'h-control-xs text-xs',
  lg: 'h-control-lg text-base',
}

const btnWidth: Record<string, string> = {
  default: 'w-7',
  sm: 'w-6',
  xs: 'w-5.5',
  lg: 'w-8',
}

const iconSize: Record<string, string> = {
  default: 'size-3.5',
  sm: 'size-3',
  xs: 'size-3',
  lg: 'size-4',
}
</script>

<template>
  <NumberFieldRoot
    v-bind="forwarded"
    :class="
      cn(
        'relative inline-flex items-center w-full overflow-hidden rounded-md border border-input bg-control transition-colors after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:transition-shadow focus-within:outline-none focus-within:border-ring focus-within:after:ring-1 focus-within:after:ring-inset focus-within:after:ring-ring data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
        sizeClasses[props.size] || sizeClasses.sm,
        props.class,
      )
    "
  >
    <NumberFieldDecrement
      v-if="showButtons"
      :class="
        cn(
          'inline-flex-center h-full shrink-0 border-r border-input/70 bg-muted/25 text-muted-foreground hover:text-foreground hover:bg-muted/70 active:bg-muted transition-colors cursor-pointer select-none disabled:pointer-events-none disabled:opacity-30',
          btnWidth[props.size] || btnWidth.sm,
        )
      "
    >
      <Minus :class="iconSize[props.size]" />
    </NumberFieldDecrement>
    <slot name="prefix" />
    <NumberFieldInput
      :placeholder="placeholder"
      :class="
        cn(
          'w-full min-w-0 flex-1 bg-transparent text-center tabular-nums outline-none placeholder:text-muted-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
          showButtons ? 'px-1' : 'px-2.5',
        )
      "
    />
    <slot name="suffix" />
    <NumberFieldIncrement
      v-if="showButtons"
      :class="
        cn(
          'inline-flex-center h-full shrink-0 border-l border-input/70 bg-muted/25 text-muted-foreground hover:text-foreground hover:bg-muted/70 active:bg-muted transition-colors cursor-pointer select-none disabled:pointer-events-none disabled:opacity-30',
          btnWidth[props.size] || btnWidth.sm,
        )
      "
    >
      <Plus :class="iconSize[props.size]" />
    </NumberFieldIncrement>
  </NumberFieldRoot>
</template>
