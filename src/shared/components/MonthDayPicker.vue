<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed, watch } from 'vue'

import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = withDefaults(
  defineProps<{
    month?: number | null
    day?: number | null
    disabled?: boolean
    clearable?: boolean
    monthPlaceholder?: string
    dayPlaceholder?: string
  }>(),
  {
    month: null,
    day: null,
    disabled: false,
    clearable: true,
    monthPlaceholder: '月份',
    dayPlaceholder: '日期',
  },
)

const emit = defineEmits<{
  'update:month': [value: number | null]
  'update:day': [value: number | null]
  change: [payload: { month: number | null; day: number | null }]
}>()

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

function getDaysInMonth(m: number | null | undefined): number {
  if (!m || m < 1 || m > 12) return 31
  if (m === 2) return 29
  if ([4, 6, 9, 11].includes(m)) return 30
  return 31
}

const maxDays = computed(() => getDaysInMonth(props.month))
const daysList = computed(() => Array.from({ length: maxDays.value }, (_, i) => i + 1))

const monthModel = computed<string>({
  get: () => (props.month && props.month >= 1 && props.month <= 12 ? String(props.month) : 'none'),
  set: (val) => {
    if (val === 'none') {
      emit('update:month', null)
      emit('update:day', null)
      emit('change', { month: null, day: null })
      return
    }
    const nextMonth = Number(val)
    const maxD = getDaysInMonth(nextMonth)
    const nextDay = props.day ? Math.min(props.day, maxD) : 1
    emit('update:month', nextMonth)
    emit('update:day', nextDay)
    emit('change', { month: nextMonth, day: nextDay })
  },
})

const dayModel = computed<string>({
  get: () => (props.day && props.day >= 1 && props.day <= maxDays.value ? String(props.day) : 'none'),
  set: (val) => {
    if (val === 'none') {
      emit('update:month', null)
      emit('update:day', null)
      emit('change', { month: null, day: null })
      return
    }
    const nextDay = Number(val)
    const nextMonth = props.month && props.month >= 1 && props.month <= 12 ? props.month : 1
    emit('update:month', nextMonth)
    emit('update:day', nextDay)
    emit('change', { month: nextMonth, day: nextDay })
  },
})

watch(
  () => props.month,
  (m) => {
    if (m && props.day && props.day > getDaysInMonth(m)) {
      const clamped = getDaysInMonth(m)
      emit('update:day', clamped)
      emit('change', { month: m, day: clamped })
    }
  },
)

function handleClear() {
  emit('update:month', null)
  emit('update:day', null)
  emit('change', { month: null, day: null })
}
</script>

<template>
  <div class="flex items-center gap-2 min-w-0">
    <div class="grid grid-cols-2 gap-2 flex-1 min-w-0">
      <Select
        v-model="monthModel"
        :disabled="disabled"
      >
        <SelectTrigger class="w-full min-w-0">
          <SelectValue :placeholder="monthPlaceholder" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">未填写</SelectItem>
          <SelectItem
            v-for="m in MONTHS"
            :key="m"
            :value="String(m)"
          >
            {{ m }} 月
          </SelectItem>
        </SelectContent>
      </Select>

      <Select
        v-model="dayModel"
        :disabled="disabled || !month"
      >
        <SelectTrigger class="w-full min-w-0">
          <SelectValue :placeholder="dayPlaceholder" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">未填写</SelectItem>
          <SelectItem
            v-for="d in daysList"
            :key="d"
            :value="String(d)"
          >
            {{ d }} 日
          </SelectItem>
        </SelectContent>
      </Select>
    </div>

    <SimpleTooltip
      v-if="clearable && (month || day) && !disabled"
      content="清空生日"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="清空生日"
        class="shrink-0 text-muted-foreground hover:text-foreground"
        @click="handleClear"
      >
        <X class="size-3.5" />
      </Button>
    </SimpleTooltip>
  </div>
</template>
