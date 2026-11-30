<script setup lang="ts">
import Play20Filled from '@vicons/fluent/es/Play20Filled'
import { computed, ref } from 'vue'

import { Button } from '@/shared/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select'
import { useSpeechService } from '@/store/useSpeechService'

interface NormalizedItem {
  kind: 'item'
  label: string
  value: string
  disabled?: boolean
}

interface NormalizedGroup {
  kind: 'group'
  key: string
  label: string
  children: NormalizedItem[]
}

type NormalizedEntry = NormalizedItem | NormalizedGroup

const props = defineProps<{
  modelValue: string
  options: any[]
  loading?: boolean
  placeholder?: string
  filterable?: boolean
  previewText?: string
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'focus'): void
}>()

const previewing = ref(false)
const { previewVoice } = useSpeechService()

function normalizeItem(opt: any): NormalizedItem | null {
  if (typeof opt === 'string') return { kind: 'item', label: opt, value: opt }
  if (!opt || opt.value === undefined || opt.value === null) return null
  const value = String(opt.value)
  return {
    kind: 'item',
    label: opt.label || value,
    value,
    disabled: Boolean(opt.disabled),
  }
}

const normalizedOptions = computed<NormalizedEntry[]>(() => {
  const entries: NormalizedEntry[] = []
  for (const opt of props.options || []) {
    if (opt && typeof opt === 'object' && opt.type === 'group' && Array.isArray(opt.children)) {
      const children = opt.children.map(normalizeItem).filter((item): item is NormalizedItem => item !== null)
      if (children.length > 0) {
        entries.push({
          kind: 'group',
          key: String(opt.key ?? opt.label ?? entries.length),
          label: String(opt.label ?? ''),
          children,
        })
      }
      continue
    }
    const item = normalizeItem(opt)
    if (item) entries.push(item)
  }
  return entries
})

async function onPreview() {
  previewing.value = true
  try {
    await previewVoice(props.previewText || '你好呀, 这是一段试听')
  } finally {
    previewing.value = false
  }
}
</script>

<template>
  <div class="flex gap-1.5 items-stretch">
    <div class="flex-1 min-w-0">
      <Select
        :model-value="modelValue"
        @update:model-value="$emit('update:modelValue', String($event ?? ''))"
        @update:open="
          (open) => {
            if (open) emit('focus')
          }
        "
      >
        <SelectTrigger size="default">
          <SelectValue :placeholder="placeholder ?? '选择音色'" />
        </SelectTrigger>
        <SelectContent class="max-h-60">
          <template
            v-for="entry in normalizedOptions"
            :key="entry.kind === 'group' ? `group:${entry.key}` : entry.value"
          >
            <SelectGroup
              v-if="entry.kind === 'group'"
              class="p-0"
            >
              <SelectLabel class="py-1 pl-2 pr-2 text-[11px] font-medium text-muted-foreground">
                {{ entry.label }}
              </SelectLabel>
              <SelectItem
                v-for="opt in entry.children"
                :key="opt.value"
                :value="opt.value"
                :disabled="opt.disabled"
              >
                {{ opt.label }}
              </SelectItem>
            </SelectGroup>
            <SelectItem
              v-else
              :value="entry.value"
              :disabled="entry.disabled"
            >
              {{ entry.label }}
            </SelectItem>
          </template>
        </SelectContent>
      </Select>
    </div>
    <Button
      variant="outline"
      size="default"
      :loading="previewing"
      class="gap-1 shrink-0"
      @click="onPreview"
    >
      <Play20Filled class="size-3.5" />
      试听
    </Button>
  </div>
</template>
