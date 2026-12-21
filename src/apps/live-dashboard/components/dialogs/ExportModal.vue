<script setup lang="ts">
import dayjs from 'dayjs'
import { Download, FileJson, FileSpreadsheet, FileText, Trash2, Upload } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { useFilePicker } from '@/shared/composables/useFilePicker'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Separator } from '@/shared/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { useMessage } from '@/shared/utils'

import type { ExportFormat } from '../../core/archive'
import {
  countArchiveInRange,
  countByType,
  exportArchive,
  importArchive,
} from '../../core/archive'
import { useDashboardUi } from '../../store/ui'
import { useLiveDashboard } from '../../store/useLiveDashboard'

type RangePreset = 'session' | '1h' | 'today' | 'all' | 'custom'

const message = useMessage()
const dashboard = useLiveDashboard()
const ui = useDashboardUi()

const range = ref<RangePreset>('session')
const format = ref<ExportFormat>('xlsx')
const customStart = ref(dayjs().startOf('day').format('YYYY-MM-DDTHH:mm'))
const customEnd = ref(dayjs().format('YYYY-MM-DDTHH:mm'))
const nowSnapshot = ref(Date.now())
const previewCount = ref<number | null>(null)
const typeCounts = ref<{ label: string; count: number }[]>([])
const busy = ref(false)

const resolvedRange = computed<[number, number] | undefined>(() => {
  switch (range.value) {
    case 'session':
      return [dashboard.stats.since, nowSnapshot.value + 60_000]
    case '1h':
      return [nowSnapshot.value - 3_600_000, nowSnapshot.value + 60_000]
    case 'today':
      return [dayjs(nowSnapshot.value).startOf('day').valueOf(), nowSnapshot.value + 60_000]
    case 'custom': {
      const start = dayjs(customStart.value).valueOf()
      const end = dayjs(customEnd.value).valueOf()
      return [
        Number.isFinite(start) ? start : 0,
        Number.isFinite(end) ? end : nowSnapshot.value,
      ]
    }
    case 'all':
    default:
      return undefined
  }
})

async function refreshPreview() {
  await dashboard.flushWrites()
  const [count, counts] = await Promise.all([
    countArchiveInRange(dashboard.accountId, resolvedRange.value),
    countByType(dashboard.accountId),
  ])
  previewCount.value = count
  typeCounts.value = counts
}

watch(
  () => ui.exportOpen,
  (open) => {
    if (!open) return
    nowSnapshot.value = Date.now()
    customEnd.value = dayjs(nowSnapshot.value).format('YYYY-MM-DDTHH:mm')
    void refreshPreview()
  },
)

watch([range, customStart, customEnd], () => {
  if (!ui.exportOpen) return
  void refreshPreview()
})

async function handleExport() {
  busy.value = true
  try {
    await dashboard.flushWrites()
    const count = await exportArchive(format.value, dashboard.accountId, resolvedRange.value)
    message.success(`已导出 ${count} 条记录（${format.value.toUpperCase()}）`)
    ui.exportOpen = false
  } catch (error) {
    message.error(error instanceof Error ? error.message : '导出失败')
  } finally {
    busy.value = false
  }
}

const { open: openJsonPicker } = useFilePicker({
  accept: '.json',
  onError: message.error,
})

function handleImport() {
  openJsonPicker({
    onSelect: async ([file]) => {
      busy.value = true
      try {
        const count = await importArchive(file, dashboard.accountId)
        await dashboard.reloadArchive()
        await refreshPreview()
        message.success(`已导入并恢复 ${count} 条历史记录`)
      } catch (error) {
        message.error(error instanceof Error ? error.message : '导入归档失败')
      } finally {
        busy.value = false
      }
    },
  })
}

async function handleClearAll() {
  busy.value = true
  try {
    await dashboard.clearLocalArchive()
    await refreshPreview()
    message.success('本地事件已清空')
  } finally {
    busy.value = false
  }
}

function setRange(val: string | string[] | undefined) {
  const next = Array.isArray(val) ? val[0] : val
  if (next === 'session' || next === '1h' || next === 'today' || next === 'all' || next === 'custom') {
    range.value = next
  }
}

function setFormat(val: string | string[] | undefined) {
  const next = Array.isArray(val) ? val[0] : val
  if (next === 'xlsx' || next === 'csv' || next === 'json') {
    format.value = next
  }
}
</script>

<template>
  <Dialog v-model:open="ui.exportOpen">
    <DialogContent class="sm:max-w-[520px]">
      <DialogHeader>
        <DialogTitle>导出与本地归档</DialogTitle>
        <DialogDescription>
          按时间范围导出中控台本地记录，或导入 JSON 归档文件恢复历史事件。
        </DialogDescription>
      </DialogHeader>

      <div class="space-y-4 text-xs">
        <FormField label="导出时间范围">
          <ToggleGroup
            type="single"
            :model-value="range"
            class="w-full grid grid-cols-5"
            @update:model-value="setRange"
          >
            <ToggleGroupItem value="session">本场开播</ToggleGroupItem>
            <ToggleGroupItem value="1h">近 1 小时</ToggleGroupItem>
            <ToggleGroupItem value="today">今天</ToggleGroupItem>
            <ToggleGroupItem value="all">全部</ToggleGroupItem>
            <ToggleGroupItem value="custom">自定义</ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <div
          v-if="range === 'custom'"
          class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          <FormField
            label="开始时间"
            class="min-w-0"
          >
            <Input
              v-model="customStart"
              type="datetime-local"
            />
          </FormField>
          <FormField
            label="结束时间"
            class="min-w-0"
          >
            <Input
              v-model="customEnd"
              type="datetime-local"
            />
          </FormField>
        </div>

        <FormField label="导出格式">
          <ToggleGroup
            type="single"
            :model-value="format"
            class="w-full grid grid-cols-3"
            @update:model-value="setFormat"
          >
            <ToggleGroupItem
              value="xlsx"
              class="gap-1.5"
            >
              <FileSpreadsheet class="size-3.5" />
              XLSX 分表
            </ToggleGroupItem>
            <ToggleGroupItem
              value="csv"
              class="gap-1.5"
            >
              <FileText class="size-3.5" />
              CSV 表格
            </ToggleGroupItem>
            <ToggleGroupItem
              value="json"
              class="gap-1.5"
            >
              <FileJson class="size-3.5" />
              JSON 归档
            </ToggleGroupItem>
          </ToggleGroup>
        </FormField>

        <div class="rounded-md border border-border bg-muted/35 p-3 space-y-2">
          <div class="flex-between gap-2">
            <span class="font-medium text-foreground">预计导出记录</span>
            <Badge
              variant="secondary"
              size="sm"
              class="tabular-nums"
            >
              {{ previewCount === null ? '统计中…' : `${previewCount.toLocaleString()} 条` }}
            </Badge>
          </div>
          <div
            v-if="typeCounts.length > 0"
            class="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground"
          >
            <span
              v-for="item in typeCounts"
              :key="item.label"
              class="tabular-nums"
            >
              {{ item.label }} {{ item.count }}
            </span>
          </div>
        </div>

        <Separator />

        <div class="flex-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              :disabled="busy"
              @click="handleImport"
            >
              <Upload class="size-3.5" />
              导入 JSON 归档
            </Button>
            <Popconfirm @positive-click="handleClearAll">
              <template #trigger>
                <Button
                  variant="ghost"
                  size="xs"
                  class="text-destructive hover:text-destructive"
                  :disabled="busy"
                >
                  <Trash2 class="size-3.5" />
                  清空本地事件
                </Button>
              </template>
              确定清空全部本地事件？此操作不可撤销。
            </Popconfirm>
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button
          variant="outline"
          @click="ui.exportOpen = false"
        >
          取消
        </Button>
        <Button
          :disabled="busy || previewCount === 0"
          @click="handleExport"
        >
          <Download class="size-3.5" />
          立即导出
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
