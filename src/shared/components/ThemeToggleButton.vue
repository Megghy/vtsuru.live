<script setup lang="ts">
import { Monitor as DesktopOutline, Moon, Sun as Sunny } from 'lucide-vue-next'
import { computed } from 'vue'

import { ThemeType } from '@/api/client-types'
import { toggleThemeWithTransition } from '@/shared/config/theme/transition'
import { Button } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'
import { cycleThemeType, getThemeTypeLabel, themeType } from '@/shared/utils'

const props = withDefaults(
  defineProps<{
    variant?: 'outline' | 'ghost'
    disabled?: boolean
    forcedMode?: 'auto' | 'light' | 'dark'
  }>(),
  {
    variant: 'outline',
    disabled: false,
    forcedMode: 'auto',
  },
)

const isForced = computed(() => props.forcedMode === 'dark' || props.forcedMode === 'light')

const iconKey = computed(() => {
  if (props.forcedMode === 'dark') return 'forced-dark'
  if (props.forcedMode === 'light') return 'forced-light'
  return `theme-${themeType.value}`
})

const iconComponent = computed(() => {
  if (props.forcedMode === 'dark') return Moon
  if (props.forcedMode === 'light') return Sunny
  switch (themeType.value) {
    case ThemeType.Light:
      return Sunny
    case ThemeType.Dark:
      return Moon
    case ThemeType.Auto:
    default:
      return DesktopOutline
  }
})

const labelText = computed(() => {
  if (props.forcedMode === 'dark') return '当前页面强制深色主题'
  if (props.forcedMode === 'light') return '当前页面强制浅色主题'
  const next = cycleThemeType(themeType.value)
  return `当前：${getThemeTypeLabel(themeType.value)}，点击切换为${getThemeTypeLabel(next)}`
})

function handleToggle(event: MouseEvent) {
  if (props.disabled || isForced.value) return
  toggleThemeWithTransition(event)
}
</script>

<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <Button
        :variant="variant"
        size="icon-xs"
        :disabled="disabled || isForced"
        :aria-label="labelText"
        @click="handleToggle"
      >
        <Transition
          name="theme-icon"
          mode="out-in"
        >
          <component
            :is="iconComponent"
            :key="iconKey"
            class="size-4 block"
          />
        </Transition>
      </Button>
    </TooltipTrigger>
    <TooltipContent>{{ labelText }}</TooltipContent>
  </Tooltip>
</template>

<style scoped>
.theme-icon-enter-active,
.theme-icon-leave-active {
  transition:
    opacity 150ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.theme-icon-enter-from {
  opacity: 0;
  transform: rotate(-40deg) scale(0.7);
}

.theme-icon-leave-to {
  opacity: 0;
  transform: rotate(40deg) scale(0.7);
}

@media (prefers-reduced-motion: reduce) {
  .theme-icon-enter-active,
  .theme-icon-leave-active {
    transition: none;
  }
}
</style>
