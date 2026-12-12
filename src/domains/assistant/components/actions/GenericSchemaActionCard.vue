<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import { Badge } from '@/shared/ui/badge'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Textarea } from '@/shared/ui/textarea'

import type { AssistantPreviewItem, EditableField, ProposalEditItem } from '../../api/assistant'

const COLLAPSE_THRESHOLD = 6

const props = defineProps<{ preview: AssistantPreviewItem[]; editable?: boolean }>()

/** 编辑草稿: 按预览下标承载各字段新值, 双向绑定 */
const draft = defineModel<ProposalEditItem[]>('draft')
const showAll = ref(false)

const OP_META: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  add: { label: '新增', variant: 'default' },
  modify: { label: '修改', variant: 'outline' },
  delete: { label: '删除', variant: 'destructive' },
}

const isTruncated = computed(() => !props.editable && !showAll.value && props.preview.length > COLLAPSE_THRESHOLD)
const visibleItems = computed(() =>
  (isTruncated.value ? props.preview.slice(0, COLLAPSE_THRESHOLD) : props.preview).map((item, idx) => ({
    item,
    index: idx,
  })),
)
const hiddenCount = computed(() => Math.max(0, props.preview.length - COLLAPSE_THRESHOLD))

function hasFieldDiff(item: AssistantPreviewItem) {
  return item.fields?.some((f) => f.before != null) ?? false
}

function fieldChanged(f: EditableField) {
  return f.before != null && f.before !== f.value
}

type FieldDiff = { changed: boolean; before: string; after: string }

function splitFields(text: string) {
  return text
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
}

function diffFields(before: string, after: string): FieldDiff[] {
  const b = splitFields(before)
  const a = splitFields(after)
  const len = Math.max(b.length, a.length)
  const result: FieldDiff[] = []
  for (let i = 0; i < len; i++) {
    result.push({ changed: (b[i] ?? '') !== (a[i] ?? ''), before: b[i] ?? '', after: a[i] ?? '' })
  }
  return result
}

const diffs = computed(() =>
  props.preview.map((item) =>
    !hasFieldDiff(item) && item.before && item.after ? diffFields(item.before, item.after) : null,
  ),
)

function fieldValue(index: number, key: string) {
  return draft.value?.find((d) => d.index === index)?.values[key] ?? ''
}

function setFieldValue(index: number, key: string, value: string | number) {
  const entry = draft.value?.find((d) => d.index === index)
  if (entry) entry.values[key] = String(value)
}

function setSelectValue(index: number, key: string, value: unknown) {
  if (value != null) setFieldValue(index, key, String(value))
}

function displayValue(f: EditableField) {
  const value = f.options?.find((option) => option.value === f.value)?.label ?? f.value
  return value || (f.type === 'tags' ? '无' : '空')
}
</script>

<template>
  <div class="w-full flex flex-col gap-1.5">
    <div
      v-if="preview.length"
      class="flex flex-col gap-1.5"
    >
      <div
        v-for="{ item, index: i } in visibleItems"
        :key="i"
        class="flex flex-col gap-1 p-2.5 rounded-lg bg-muted/35 border border-border/60 text-xs"
      >
        <div class="flex items-center gap-1.5">
          <Badge
            :variant="OP_META[item.op]?.variant ?? 'secondary'"
            size="xs"
          >
            {{ OP_META[item.op]?.label ?? item.op }}
          </Badge>
          <span class="font-medium truncate flex-1 min-w-0 text-foreground">{{ item.title }}</span>
          <span
            v-if="item.time"
            class="text-[11px] text-muted-foreground font-mono tabular-nums"
          >
            {{ item.time }}
          </span>
        </div>

        <!-- 编辑态 -->
        <div
          v-if="editable && item.fields?.length"
          class="flex flex-col gap-2 mt-1 pt-1.5 border-t border-border/50"
        >
          <FormField
            v-for="f in item.fields"
            :key="f.key"
            :label="f.label"
          >
            <Select
              v-if="f.type === 'select'"
              :model-value="fieldValue(i, f.key)"
              @update:model-value="setSelectValue(i, f.key, $event)"
            >
              <SelectTrigger
                size="xs"
                class="w-full"
              >
                <SelectValue :placeholder="f.label" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="opt in f.options"
                  :key="opt.value"
                  :value="String(opt.value)"
                >
                  {{ opt.label }}
                </SelectItem>
              </SelectContent>
            </Select>
            <Textarea
              v-else-if="f.type === 'textarea'"
              :model-value="fieldValue(i, f.key)"
              rows="2"
              class="resize-none"
              :placeholder="f.label"
              @update:model-value="setFieldValue(i, f.key, $event)"
            />
            <Input
              v-else
              size="xs"
              :model-value="fieldValue(i, f.key)"
              :placeholder="f.type === 'tags' ? '逗号分隔' : f.label"
              @update:model-value="setFieldValue(i, f.key, $event)"
            />
          </FormField>
        </div>

        <!-- 只读态: 结构化字段对比 -->
        <div
          v-else-if="hasFieldDiff(item)"
          class="flex flex-col gap-1 mt-0.5 text-xs"
        >
          <div
            v-for="f in item.fields"
            :key="f.key"
            class="flex items-baseline gap-1.5"
          >
            <span class="text-muted-foreground shrink-0 text-[11px] min-w-12">
              {{ f.label }}:
            </span>
            <span
              v-if="fieldChanged(f)"
              class="inline-flex items-center gap-1 flex-wrap px-1.5 py-0.5 rounded bg-emerald-500/10"
            >
              <span class="line-through text-muted-foreground">{{
                f.before || (f.type === 'tags' ? '无' : '空')
              }}</span>
              <span class="text-muted-foreground">→</span>
              <span class="text-emerald-600 dark:text-emerald-400 font-medium">{{
                displayValue(f)
              }}</span>
            </span>
            <span
              v-else
              class="text-muted-foreground"
            >
              {{ displayValue(f) }}
            </span>
          </div>
        </div>

        <!-- 只读态: 整串逐字段 diff -->
        <template v-else>
          <div
            v-if="diffs[i]"
            class="flex items-center gap-2 flex-wrap text-xs"
          >
            <template
              v-for="(f, fi) in diffs[i]!"
              :key="fi"
            >
              <span
                v-if="f.changed"
                class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium"
              >
                <span class="line-through text-muted-foreground font-normal">{{ f.before }}</span>
                <span class="text-muted-foreground font-normal">→</span>
                <span>{{ f.after }}</span>
              </span>
              <span
                v-else
                class="text-muted-foreground"
              >
                {{ f.after }}
              </span>
            </template>
          </div>
          <div
            v-else-if="item.before || item.after"
            class="flex items-center gap-1.5 flex-wrap text-xs"
          >
            <span
              v-if="item.before"
              class="line-through text-muted-foreground"
            >
              {{ item.before }}
            </span>
            <span
              v-if="item.before && item.after"
              class="text-muted-foreground"
            >
              →
            </span>
            <span
              v-if="item.after"
              class="text-emerald-600 dark:text-emerald-400 font-medium"
            >
              {{ item.after }}
            </span>
          </div>
        </template>

        <p
          v-if="item.note"
          class="text-muted-foreground text-[11px] mt-0.5 break-words"
        >
          {{ item.note }}
        </p>
        <a
          v-if="item.url"
          :href="item.url"
          target="_blank"
          rel="noreferrer"
          class="text-primary hover:underline text-xs self-start"
        >
          查看详情
        </a>
      </div>

      <button
        v-if="!editable && preview.length > COLLAPSE_THRESHOLD"
        type="button"
        class="inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-dashed border-border/80 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
        @click="showAll = !showAll"
      >
        <span>{{ showAll ? '收起预览项' : `展开其余 ${hiddenCount} 项（共 ${preview.length} 项）` }}</span>
        <ChevronDown
          class="size-3 transition-transform duration-200"
          :class="{ 'rotate-180': showAll }"
        />
      </button>
    </div>
    <Empty
      v-else
      description="暂无可预览的字段"
      class="py-4 text-xs"
    />
  </div>
</template>
