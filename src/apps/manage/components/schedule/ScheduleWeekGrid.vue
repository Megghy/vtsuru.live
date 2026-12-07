<script setup lang="ts">
import { addDays, format } from 'date-fns'
import { ArrowDown, ArrowUp, Copy, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { ref } from 'vue'

import type { ResponseScheduleDayModel, ResponseScheduleModel } from '@/api/generated/model'
import { SCHEDULE_DAYS } from '@/apps/user/pages/scheduleTemplate/scheduleTemplateUtils'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = defineProps<{ schedule: ResponseScheduleModel; start: Date; busy: boolean }>()
const emit = defineEmits<{ save: [days: ResponseScheduleDayModel[][]] }>()
const editor = ref<{ day: number; index: number; item: ResponseScheduleDayModel }>()
const actions = [
  { label: '上移', icon: ArrowUp },
  { label: '下移', icon: ArrowDown },
  { label: '复制到下一天', icon: Copy },
  { label: '编辑', icon: Pencil },
] as const

function edit(day: number, index: number) {
  editor.value = { day, index, item: { ...props.schedule.days[day][index] } }
}

function change(day: number, index: number, action: (typeof actions)[number]['label'] | '删除' | '保存') {
  if (action === '编辑') return edit(day, index)
  const days = props.schedule.days.map((list) => [...list])
  const list = days[day]
  if (action === '保存' && editor.value) list.splice(index, 1, editor.value.item)
  if (action === '删除') list.splice(index, 1)
  if (action === '复制到下一天') days[(day + 1) % 7].push({ ...list[index], id: null })
  if (action === '上移' || action === '下移') {
    const to = index + (action === '上移' ? -1 : 1)
    ;[list[index], list[to]] = [list[to], list[index]]
  }
  emit('save', days)
}
</script>

<template>
  <div class="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-7">
    <Card
      v-for="(day, d) in SCHEDULE_DAYS"
      :key="day.label"
      class="min-w-0 p-3 space-y-3"
    >
      <header class="flex-between flex-wrap gap-1">
        <div>
          <h3 class="text-sm font-semibold">{{ day.label }}</h3>
          <span class="text-xs text-muted-foreground">{{ format(addDays(start, d), 'MM/dd') }}</span>
        </div>
        <SimpleTooltip content="添加行程"
          ><Button
            size="icon-sm"
            variant="ghost"
            :aria-label="day.label + '添加行程'"
            :disabled="busy"
            @click="edit(d, schedule.days[d].length)"
            ><Plus /></Button
        ></SimpleTooltip>
      </header>
      <p
        v-if="!schedule.days[d].length && editor?.day !== d"
        class="text-xs text-muted-foreground"
      >
        休息
      </p>
      <article
        v-for="(item, i) in schedule.days[d]"
        :key="item.id ?? i"
        class="space-y-1 border-t pt-2 break-words"
      >
        <span
          v-if="item.time"
          class="text-xs tabular-nums"
          >{{ item.time }}</span
        >
        <p
          v-if="item.title"
          class="text-sm font-medium"
        >
          {{ item.title }}
        </p>
        <p
          v-if="item.tag"
          class="border-l-2 pl-1 text-xs text-muted-foreground"
          :style="{ borderColor: item.tagColor ?? undefined }"
        >
          {{ item.tag }}
        </p>
        <div class="flex flex-wrap">
          <SimpleTooltip
            v-for="a in actions"
            :key="a.label"
            :content="a.label"
          >
            <Button
              variant="ghost"
              size="icon-xs"
              :aria-label="a.label"
              :disabled="
                busy || (a.label === '上移' && i === 0) || (a.label === '下移' && i === schedule.days[d].length - 1)
              "
              @click="change(d, i, a.label)"
              ><component :is="a.icon"
            /></Button>
          </SimpleTooltip>
          <Popconfirm
            title="删除这项行程？"
            positive-text="删除"
            @positive-click="change(d, i, '删除')"
          >
            <template #trigger
              ><span class="inline-flex"
                ><SimpleTooltip content="删除"
                  ><Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="删除"
                    :disabled="busy"
                    ><Trash2 /></Button></SimpleTooltip></span
            ></template>
          </Popconfirm>
        </div>
      </article>
      <form
        v-if="editor && editor.day === d"
        class="space-y-2 border-t pt-2"
        @submit.prevent="change(d, editor.index, '保存')"
      >
        <FormField label="内容"
          ><Input
            v-model="editor.item.title"
            maxlength="50"
        /></FormField>
        <FormField label="时间"
          ><Input
            v-model="editor.item.time"
            type="time"
        /></FormField>
        <FormField label="标签"
          ><Input
            v-model="editor.item.tag"
            maxlength="10"
        /></FormField>
        <FormField label="颜色"
          ><ColorPicker
            v-model:value="editor.item.tagColor"
            :show-alpha="false"
            :modes="['hex']"
        /></FormField>
        <div class="flex flex-wrap gap-1">
          <Button
            type="submit"
            :disabled="busy || !(editor.item.title?.trim() || editor.item.tag?.trim() || editor.item.time)"
            >保存</Button
          ><Button
            type="button"
            variant="ghost"
            :disabled="busy"
            @click="editor = undefined"
            >取消</Button
          >
        </div>
      </form>
    </Card>
  </div>
</template>
