<script setup lang="ts">
import { Sparkles } from 'lucide-vue-next'
import { useRoute } from 'vue-router'

import { Button } from '@/shared/ui/button'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import { type AssistantDisplayMode, useAssistantStore } from '../store/useAssistantStore'

const props = withDefaults(
  defineProps<{
    label?: string
    tooltip?: string
    prompt?: string
    autoSend?: boolean
    newChat?: boolean
    displayMode?: AssistantDisplayMode
    entityType?: string
    entityId?: string
    entityLabel?: string
    extra?: Record<string, string>
    titleOverride?: string
    variant?: 'outline' | 'ghost' | 'secondary' | 'brand'
    size?: 'xs' | 'sm'
  }>(),
  {
    label: 'AI 助手',
    variant: 'outline',
    size: 'sm',
    autoSend: false,
    newChat: false,
  },
)

const emit = defineEmits<{
  (e: 'before-open'): void
}>()

const route = useRoute()
const assistant = useAssistantStore()

function onClick() {
  emit('before-open')
  assistant.open(
    {
      routeName: route.name?.toString() ?? '',
      title: props.titleOverride ?? (route.meta?.title as string) ?? route.name?.toString() ?? '管理后台',
      path: route.path,
      entityType: props.entityType,
      entityId: props.entityId,
      entityLabel: props.entityLabel,
      extra: props.extra,
    },
    {
      prompt: props.prompt,
      autoSend: props.autoSend,
      newChat: props.newChat,
      displayMode: props.displayMode,
    },
  )
}
</script>

<template>
  <SimpleTooltip :content="tooltip || ''">
    <Button
      :variant="variant"
      :size="size"
      class="gap-1.5"
      @click="onClick"
    >
      <Sparkles class="size-3.5 text-brand" />
      <span>{{ label }}</span>
    </Button>
  </SimpleTooltip>
</template>
