<script setup lang="ts">
import { CheckCircle2, Copy, ExternalLink, Eye, History, RotateCw, Search, Trash2, XCircle } from 'lucide-vue-next'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { getActionMeta, getTriggerMeta } from '@/apps/client/store/autoAction/registry'
import type { HistoryItem } from '@/apps/client/store/autoAction/utils/historyLogger'
import { clearAllHistory, getAllHistory, HistoryType } from '@/apps/client/store/autoAction/utils/historyLogger'
import { useAutoAction } from '@/apps/client/store/useAutoAction'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Pagination } from '@/shared/ui/pagination'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

const emit = defineEmits<{
  (e: 'edit-rule', ruleId: string): void
}>()

const autoActionStore = useAutoAction()

const loading = ref(true)
const allItems = ref<Array<HistoryItem & { historyType: HistoryType }>>([])
const categoryFilter = ref<'all' | HistoryType>('all')
const statusFilter = ref<'all' | 'success' | 'failed'>('all')
const searchText = ref('')
const page = ref(1)
const pageSize = ref(15)

const detailItem = ref<HistoryItem | null>(null)
const showDetailDialog = ref(false)

watch([categoryFilter, statusFilter, searchText], () => {
  page.value = 1
})

const failedCount = computed(() => allItems.value.filter((item) => !item.success).length)

const filteredList = computed(() => {
  let list = allItems.value
  if (categoryFilter.value !== 'all') {
    list = list.filter((item) => item.historyType === categoryFilter.value)
  }
  if (statusFilter.value === 'success') {
    list = list.filter((item) => item.success)
  } else if (statusFilter.value === 'failed') {
    list = list.filter((item) => !item.success)
  }

  const q = searchText.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (item) =>
        (item.actionName || '').toLowerCase().includes(q) ||
        (item.content || '').toLowerCase().includes(q) ||
        (item.error || '').toLowerCase().includes(q) ||
        (item.target || '').toLowerCase().includes(q),
    )
  }
  return list
})

const paginatedList = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredList.value.slice(start, start + pageSize.value)
})

function hasExistingRule(actionId?: string): boolean {
  if (!actionId) return false
  return autoActionStore.autoActions.some((r) => r.id === actionId)
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return ''
  }
}

function copyText(text: string) {
  navigator.clipboard
    .writeText(text)
    .then(() => toast.success('已复制'))
    .catch(() => toast.error('复制失败'))
}

function openDetail(item: HistoryItem) {
  detailItem.value = item
  showDetailDialog.value = true
}

async function loadHistory() {
  loading.value = true
  try {
    allItems.value = await getAllHistory()
  } catch (err) {
    console.error('[ActionHistoryViewer] load failed:', err)
    toast.error('加载执行日志失败')
  } finally {
    loading.value = false
  }
}

async function handleClearAll() {
  await clearAllHistory()
  allItems.value = []
  toast.success('已清空全部执行日志')
}

let refreshTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  void loadHistory()
  refreshTimer = setInterval(() => {
    void loadHistory()
  }, 10000)
})

onUnmounted(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
})
</script>

<template>
  <Card>
    <CardHeader class="p-3 border-b flex flex-row items-center justify-between gap-2 flex-wrap space-y-0">
      <div class="flex items-center gap-2">
        <History class="size-4 text-primary" />
        <CardTitle class="text-xs font-semibold">执行日志</CardTitle>
        <Badge
          variant="secondary"
          size="xs"
          class="tabular-nums"
        >
          共 {{ allItems.length }} 条
        </Badge>
        <Badge
          v-if="failedCount > 0"
          variant="destructive"
          size="xs"
          class="tabular-nums"
        >
          失败 {{ failedCount }}
        </Badge>
      </div>

      <div class="flex items-center gap-1.5">
        <Button
          type="button"
          variant="secondary"
          size="xs"
          class="gap-1"
          :disabled="loading"
          @click="loadHistory"
        >
          <RotateCw
            class="size-3.5"
            :class="{ 'animate-spin': loading }"
          />
          刷新
        </Button>

        <Popconfirm
          title="确定清空全部执行日志吗？"
          @confirm="handleClearAll"
        >
          <Button
            type="button"
            variant="outline"
            size="xs"
            class="gap-1 text-destructive border-destructive/40 hover:bg-destructive/10"
            :disabled="allItems.length === 0"
          >
            <Trash2 class="size-3.5" />
            清空
          </Button>
        </Popconfirm>
      </div>
    </CardHeader>

    <CardContent class="p-3 space-y-3">
      <!-- 筛选栏 -->
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <ToggleGroup
          type="single"
          :model-value="categoryFilter"
          @update:model-value="(v) => v && (categoryFilter = v as 'all' | HistoryType)"
        >
          <ToggleGroupItem value="all">全部</ToggleGroupItem>
          <ToggleGroupItem :value="HistoryType.DANMAKU">弹幕</ToggleGroupItem>
          <ToggleGroupItem :value="HistoryType.PRIVATE_MSG">私信</ToggleGroupItem>
          <ToggleGroupItem :value="HistoryType.COMMAND">联动与动作</ToggleGroupItem>
        </ToggleGroup>

        <div class="flex items-center gap-2 flex-wrap">
          <Select v-model="statusFilter">
            <SelectTrigger class="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="success">仅成功</SelectItem>
              <SelectItem value="failed">仅失败</SelectItem>
            </SelectContent>
          </Select>

          <div class="relative w-52">
            <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              v-model="searchText"
              placeholder="搜索规则、内容或错误..."
              class="pl-8 pr-2"
            />
          </div>
        </div>
      </div>

      <!-- 表格 -->
      <div class="border rounded-md overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead class="w-36">时间</TableHead>
              <TableHead class="w-44">规则与来源</TableHead>
              <TableHead class="w-28">动作</TableHead>
              <TableHead>输出内容 / 错误原因</TableHead>
              <TableHead class="w-16 text-center">状态</TableHead>
              <TableHead class="w-16 text-right">详情</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <template v-if="paginatedList.length > 0">
              <TableRow
                v-for="item in paginatedList"
                :key="item.id"
              >
                <TableCell class="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                  {{ formatTime(item.timestamp) }}
                </TableCell>

                <TableCell>
                  <div class="space-y-0.5 min-w-0">
                    <button
                      v-if="hasExistingRule(item.actionId)"
                      type="button"
                      class="text-xs font-medium text-primary hover:underline flex items-center gap-1 text-left truncate max-w-[168px]"
                      @click="emit('edit-rule', item.actionId)"
                    >
                      <span class="truncate">{{ item.actionName || '未命名规则' }}</span>
                      <ExternalLink class="size-3 shrink-0 opacity-70" />
                    </button>
                    <span
                      v-else
                      class="text-xs font-medium text-foreground block truncate max-w-[168px]"
                    >
                      {{ item.actionName || '未命名规则' }}
                    </span>
                    <Badge
                      v-if="item.triggerType"
                      variant="outline"
                      size="xs"
                    >
                      {{ getTriggerMeta(item.triggerType).label }}
                    </Badge>
                  </div>
                </TableCell>

                <TableCell>
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    {{ getActionMeta(item.actionType).label }}
                  </Badge>
                </TableCell>

                <TableCell class="max-w-md">
                  <div class="space-y-0.5">
                    <div
                      v-if="item.target"
                      class="text-[11px] text-muted-foreground truncate"
                    >
                      目标：{{ item.target }}
                    </div>
                    <div
                      v-if="item.content"
                      class="text-xs text-foreground truncate"
                    >
                      {{ item.content }}
                    </div>
                    <div
                      v-if="item.error"
                      class="text-xs text-destructive truncate"
                    >
                      {{ item.error }}
                    </div>
                  </div>
                </TableCell>

                <TableCell class="text-center">
                  <CheckCircle2
                    v-if="item.success"
                    class="size-4 text-emerald-500 inline-block"
                  />
                  <XCircle
                    v-else
                    class="size-4 text-destructive inline-block"
                  />
                </TableCell>

                <TableCell class="text-right">
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label="查看详情"
                    @click="openDetail(item)"
                  >
                    <Eye class="size-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            </template>
            <template v-else>
              <TableRow>
                <TableCell
                  colspan="6"
                  class="text-center py-8"
                >
                  <Empty description="暂无匹配的执行记录" />
                </TableCell>
              </TableRow>
            </template>
          </TableBody>
        </Table>
      </div>

      <div
        v-if="filteredList.length > pageSize"
        class="flex justify-end pt-1"
      >
        <Pagination
          v-model:page="page"
          v-model:page-size="pageSize"
          :total="filteredList.length"
        />
      </div>
    </CardContent>
  </Card>

  <Dialog v-model:open="showDetailDialog">
    <DialogContent
      v-if="detailItem"
      class="sm:max-w-[520px]"
    >
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-sm">
          <span>{{ detailItem.actionName || '执行记录详情' }}</span>
          <Badge
            :variant="detailItem.success ? 'success' : 'destructive'"
            size="xs"
          >
            {{ detailItem.success ? '成功' : '失败' }}
          </Badge>
        </DialogTitle>
      </DialogHeader>

      <div class="space-y-3 text-xs">
        <div class="grid grid-cols-2 gap-2 p-2.5 rounded-md bg-muted/30 border">
          <div>
            <span class="text-muted-foreground">时间：</span>
            <span class="tabular-nums">{{ formatTime(detailItem.timestamp) }}</span>
          </div>
          <div>
            <span class="text-muted-foreground">动作：</span>
            <span>{{ getActionMeta(detailItem.actionType).label }}</span>
          </div>
          <div v-if="detailItem.triggerType">
            <span class="text-muted-foreground">触发器：</span>
            <span>{{ getTriggerMeta(detailItem.triggerType).label }}</span>
          </div>
          <div v-if="detailItem.target">
            <span class="text-muted-foreground">目标：</span>
            <span>{{ detailItem.target }}</span>
          </div>
        </div>

        <div
          v-if="detailItem.content"
          class="space-y-1"
        >
          <div class="flex items-center justify-between">
            <span class="font-medium text-foreground">内容</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              class="gap-1"
              @click="copyText(detailItem.content)"
            >
              <Copy class="size-3" />
              复制
            </Button>
          </div>
          <pre class="p-2.5 rounded-md border bg-muted/20 font-mono whitespace-pre-wrap break-all">{{ detailItem.content }}</pre>
        </div>

        <div
          v-if="detailItem.error"
          class="space-y-1"
        >
          <span class="font-medium text-destructive">错误信息</span>
          <pre class="p-2.5 rounded-md border border-destructive/30 bg-destructive/5 text-destructive font-mono whitespace-pre-wrap break-all">{{ detailItem.error }}</pre>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
