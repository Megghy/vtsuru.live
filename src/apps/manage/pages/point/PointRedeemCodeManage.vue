<script setup lang="ts">
import {
  Copy,
  Crown,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-vue-next'
import { useDebounceFn } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'

import { GuardLevel } from '@/api/generated/model'
import {
  deleteRedeemBatch,
  exportRedeemBatchCodes,
  fetchRedeemBatches,
  fetchRedeemRecords,
  PointRedeemBatchStatus,
  PointRedeemCodeMode,
  type RedeemBatchListResponse,
  type RedeemBatchSummaryModel,
  type RedeemRecordItemModel,
  toggleRedeemBatchStatus,
} from '@/api/point-redeem-codes'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Switch } from '@/shared/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { getUserErrorMessage, toast } from '@/shared/utils'

import PointRedeemBatchDetailSheet from './PointRedeemBatchDetailSheet.vue'
import PointRedeemCodeCreateDialog from './PointRedeemCodeCreateDialog.vue'
import {
  downloadCodesTxt,
  formatPointAmount,
  formatRedeemTime,
  getCodeModeLabel,
  getGuardLevelLabel,
} from './pointRedeemHelpers'

const props = defineProps<{
  goodsPageUrl: string
  refreshTick?: number
}>()

const emit = defineEmits<{
  statsChange: [stats: { activeBatches: number }]
}>()

type ViewTab = 'batches' | 'records'

const viewTab = ref<ViewTab>('batches')
const showCreateDialog = ref(false)
const detailBatchId = ref<number | null>(null)
const showDetailSheet = ref(false)

// 批次列表
const batchData = ref<RedeemBatchListResponse>({
  items: [],
  total: 0,
  activeBatchCount: 0,
  totalCodesCount: 0,
  totalRedeemedCount: 0,
  totalPointsIssued: 0,
})
const loadingBatches = ref(false)
const hasLoadedBatches = ref(false)
const batchPage = ref(1)
const batchPageSize = 20
const modeFilter = ref<string>('all')
const statusFilter = ref<string>('all')
const batchKeyword = ref('')
const busyBatchIds = ref<Set<number>>(new Set())
let batchReqSeq = 0
let recordReqSeq = 0

function isBatchBusy(id: number): boolean {
  return busyBatchIds.value.has(id)
}

function setBatchBusy(id: number, busy: boolean) {
  const next = new Set(busyBatchIds.value)
  if (busy) next.add(id)
  else next.delete(id)
  busyBatchIds.value = next
}

// 全部领取记录
const records = ref<RedeemRecordItemModel[]>([])
const recordsTotal = ref(0)
const loadingRecords = ref(false)
const hasLoadedRecords = ref(false)
const recordPage = ref(1)
const recordPageSize = 30
const recordKeyword = ref('')

const batchTotalPages = computed(() => Math.max(1, Math.ceil(batchData.value.total / batchPageSize)))
const recordTotalPages = computed(() => Math.max(1, Math.ceil(recordsTotal.value / recordPageSize)))

const batchesSwapKey = computed(() => {
  if (loadingBatches.value && !hasLoadedBatches.value) return 'loading'
  if (batchData.value.items.length === 0) return 'empty'
  return 'list'
})

const recordsSwapKey = computed(() => {
  if (loadingRecords.value && !hasLoadedRecords.value) return 'loading'
  if (records.value.length === 0) return 'empty'
  return 'list'
})

async function loadBatches() {
  const seq = ++batchReqSeq
  loadingBatches.value = true
  try {
    const res = await fetchRedeemBatches({
      page: batchPage.value,
      pageSize: batchPageSize,
      mode: modeFilter.value === 'all' ? undefined : (Number(modeFilter.value) as PointRedeemCodeMode),
      status: statusFilter.value === 'all' ? undefined : (Number(statusFilter.value) as PointRedeemBatchStatus),
      keyword: batchKeyword.value.trim() || undefined,
    })
    if (seq !== batchReqSeq) return
    if (batchPage.value > 1 && res.items.length === 0 && res.total > 0) {
      batchPage.value = Math.max(1, Math.ceil(res.total / batchPageSize))
      return
    }
    batchData.value = res
    hasLoadedBatches.value = true
    emit('statsChange', { activeBatches: res.activeBatchCount })
  } catch (err) {
    if (seq === batchReqSeq) {
      toast.error(getUserErrorMessage(err, '加载兑换码批次失败'))
    }
  } finally {
    if (seq === batchReqSeq) {
      loadingBatches.value = false
    }
  }
}

async function loadAllRecords() {
  const seq = ++recordReqSeq
  loadingRecords.value = true
  try {
    const res = await fetchRedeemRecords({
      page: recordPage.value,
      pageSize: recordPageSize,
      keyword: recordKeyword.value.trim() || undefined,
    })
    if (seq !== recordReqSeq) return
    if (recordPage.value > 1 && res.items.length === 0 && res.total > 0) {
      recordPage.value = Math.max(1, Math.ceil(res.total / recordPageSize))
      return
    }
    records.value = res.items
    recordsTotal.value = res.total
    hasLoadedRecords.value = true
  } catch (err) {
    if (seq === recordReqSeq) {
      toast.error(getUserErrorMessage(err, '加载领取记录失败'))
    }
  } finally {
    if (seq === recordReqSeq) {
      loadingRecords.value = false
    }
  }
}

function reloadBatchesFromFirstPage() {
  if (batchPage.value !== 1) {
    batchPage.value = 1
    return
  }
  void loadBatches()
}

function reloadRecordsFromFirstPage() {
  if (recordPage.value !== 1) {
    recordPage.value = 1
    return
  }
  void loadAllRecords()
}

const debouncedLoadBatches = useDebounceFn(() => {
  reloadBatchesFromFirstPage()
}, 250)

const debouncedLoadRecords = useDebounceFn(() => {
  reloadRecordsFromFirstPage()
}, 250)

watch([modeFilter, statusFilter], () => {
  reloadBatchesFromFirstPage()
})

watch(batchPage, () => {
  void loadBatches()
})

watch(recordPage, () => {
  if (viewTab.value === 'records') void loadAllRecords()
})

watch(viewTab, (tab) => {
  if (tab === 'records' && !hasLoadedRecords.value) {
    void loadAllRecords()
  }
})

watch(
  () => props.refreshTick,
  () => {
    void loadBatches()
    if (viewTab.value === 'records') void loadAllRecords()
  },
)

onMounted(() => {
  void loadBatches()
})

function openBatchDetail(batch: RedeemBatchSummaryModel) {
  detailBatchId.value = batch.id
  showDetailSheet.value = true
}

async function handleToggleBatch(batch: RedeemBatchSummaryModel, enabled: boolean) {
  if (isBatchBusy(batch.id)) return
  setBatchBusy(batch.id, true)
  const nextStatus = enabled ? PointRedeemBatchStatus.Active : PointRedeemBatchStatus.Disabled
  try {
    const updated = await toggleRedeemBatchStatus(batch.id, nextStatus)
    batchData.value = {
      ...batchData.value,
      items: batchData.value.items.map((item) => (item.id === updated.id ? updated : item)),
    }
    toast.success(enabled ? `已启用「${batch.name}」` : `已停用「${batch.name}」`)
    void loadBatches()
  } catch (err) {
    toast.error(getUserErrorMessage(err, '更新批次状态失败'))
  } finally {
    setBatchBusy(batch.id, false)
  }
}

async function handleDeleteBatch(batch: RedeemBatchSummaryModel) {
  if (isBatchBusy(batch.id)) return
  setBatchBusy(batch.id, true)
  try {
    await deleteRedeemBatch(batch.id)
    toast.success(`已删除批次「${batch.name}」`)
    await loadBatches()
  } catch (err) {
    toast.error(getUserErrorMessage(err, '删除批次失败'))
  } finally {
    setBatchBusy(batch.id, false)
  }
}

async function handleQuickExportTxt(batch: RedeemBatchSummaryModel) {
  if (isBatchBusy(batch.id)) return
  setBatchBusy(batch.id, true)
  try {
    const res = await exportRedeemBatchCodes(batch.id, true)
    if (!res.items.length) {
      toast.warning('该批次暂无可用兑换码')
      return
    }
    downloadCodesTxt(res.batchName, res.items.map((i) => i.code))
    toast.success(`已导出 ${res.items.length} 个可用兑换码`)
  } catch (err) {
    toast.error(getUserErrorMessage(err, '导出兑换码失败'))
  } finally {
    setBatchBusy(batch.id, false)
  }
}

async function copySharedCode(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    toast.success(`已复制口令 ${code}`)
  } catch {
    toast.error('复制失败')
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- 汇总统计 -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">进行中批次</span>
          <span class="text-lg font-bold font-mono tabular-nums text-primary">
            {{ batchData.activeBatchCount }}
          </span>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">累计生成码数</span>
          <span class="text-lg font-bold font-mono tabular-nums text-foreground">
            {{ batchData.totalCodesCount }}
          </span>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">累计兑换人次</span>
          <span class="text-lg font-bold font-mono tabular-nums text-foreground">
            {{ batchData.totalRedeemedCount }}
          </span>
        </CardContent>
      </Card>
      <Card>
        <CardContent class="p-3 flex-col-center text-center space-y-0.5">
          <span class="text-[11px] text-muted-foreground">累计发放积分</span>
          <span class="text-lg font-bold font-mono tabular-nums text-emerald-500">
            +{{ formatPointAmount(batchData.totalPointsIssued) }}
          </span>
        </CardContent>
      </Card>
    </div>

    <!-- 工具栏 -->
    <div class="flex-between flex-wrap gap-2.5">
      <div class="flex items-center gap-2 flex-wrap">
        <ToggleGroup
          type="single"
          :model-value="viewTab"
          @update:model-value="(v) => v && (viewTab = v as ViewTab)"
        >
          <ToggleGroupItem value="batches">批次管理</ToggleGroupItem>
          <ToggleGroupItem value="records">领取记录</ToggleGroupItem>
        </ToggleGroup>

        <template v-if="viewTab === 'batches'">
          <div class="relative w-48 max-w-full">
            <Search class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
            <Input
              v-model="batchKeyword"
              placeholder="搜索批次名称或备注"
              class="pl-8"
              @update:model-value="debouncedLoadBatches"
            />
          </div>
          <Select v-model="modeFilter">
            <SelectTrigger class="w-32">
              <SelectValue placeholder="形态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部形态</SelectItem>
              <SelectItem :value="String(PointRedeemCodeMode.SingleUse)">一次性码</SelectItem>
              <SelectItem :value="String(PointRedeemCodeMode.Shared)">通用口令码</SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="statusFilter">
            <SelectTrigger class="w-28">
              <SelectValue placeholder="状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem :value="String(PointRedeemBatchStatus.Active)">启用中</SelectItem>
              <SelectItem :value="String(PointRedeemBatchStatus.Disabled)">已停用</SelectItem>
            </SelectContent>
          </Select>
        </template>

        <template v-else>
          <div class="relative w-56 max-w-full">
            <Search class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
            <Input
              v-model="recordKeyword"
              placeholder="搜索观众、批次或兑换码"
              class="pl-8"
              @update:model-value="debouncedLoadRecords"
            />
          </div>
        </template>
      </div>

      <div class="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="刷新"
          :disabled="viewTab === 'batches' ? loadingBatches : loadingRecords"
          @click="viewTab === 'batches' ? loadBatches() : loadAllRecords()"
        >
          <RefreshCw
            class="size-3.5"
            :class="{ 'animate-spin': viewTab === 'batches' ? loadingBatches : loadingRecords }"
          />
        </Button>
        <Button
          class="gap-1.5"
          @click="showCreateDialog = true"
        >
          <Plus class="size-3.5" />
          创建兑换码
        </Button>
      </div>
    </div>

    <!-- 批次管理表 -->
    <Card v-if="viewTab === 'batches'">
      <CardContent class="p-0">
        <MotionContentSwap
          :swap-key="batchesSwapKey"
          variant="fade"
          :duration="0.2"
        >
          <PageSkeleton
            v-if="loadingBatches && !hasLoadedBatches"
            variant="table"
            :count="5"
            class="p-4"
          />
          <Empty
            v-else-if="batchData.items.length === 0"
            description="还没有创建兑换码批次"
            class="py-12"
          >
            <Button
              class="mt-3 gap-1.5"
              @click="showCreateDialog = true"
            >
              <Plus class="size-3.5" />
              创建第一批兑换码
            </Button>
          </Empty>
          <div v-else>
            <div class="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>批次名称</TableHead>
                    <TableHead class="w-36">形态 / 口令</TableHead>
                    <TableHead class="w-24 text-right">单次积分</TableHead>
                    <TableHead class="w-32">兑换进度</TableHead>
                    <TableHead class="w-44">领取限制与有效期</TableHead>
                    <TableHead class="w-20">启用</TableHead>
                    <TableHead class="w-32 text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow
                    v-for="item in batchData.items"
                    :key="item.id"
                  >
                    <TableCell class="max-w-56">
                      <div class="font-medium text-foreground truncate">{{ item.name }}</div>
                      <div
                        v-if="item.remark"
                        class="text-[11px] text-muted-foreground truncate mt-0.5"
                      >
                        {{ item.remark }}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div class="flex flex-col gap-1 items-start">
                        <Badge
                          :variant="item.mode === PointRedeemCodeMode.Shared ? 'default' : 'secondary'"
                          size="xs"
                        >
                          {{ getCodeModeLabel(item.mode) }}
                        </Badge>
                        <button
                          v-if="item.mode === PointRedeemCodeMode.Shared && item.sharedCode"
                          type="button"
                          class="inline-flex items-center gap-1 font-mono text-[11px] text-primary hover:underline"
                          @click="copySharedCode(item.sharedCode)"
                        >
                          <span>{{ item.sharedCode }}</span>
                          <Copy class="size-3" />
                        </button>
                      </div>
                    </TableCell>

                    <TableCell class="text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{{ formatPointAmount(item.points) }}
                    </TableCell>

                    <TableCell class="text-xs">
                      <div class="font-mono tabular-nums text-foreground">
                        {{ item.redeemedCount }} / {{ item.totalCapacity }}
                      </div>
                      <div class="text-[11px] text-muted-foreground tabular-nums">
                        可用码 {{ item.availableCodeCount }} / {{ item.totalCodes }}
                      </div>
                    </TableCell>

                    <TableCell class="text-xs space-y-1">
                      <div class="flex items-center gap-1 flex-wrap">
                        <Badge
                          v-if="item.requiredGuardLevel !== GuardLevel.None"
                          variant="outline"
                          size="xs"
                          class="gap-0.5 text-amber-600 dark:text-amber-400 border-amber-500/30"
                        >
                          <Crown class="size-2.5" />
                          {{ getGuardLevelLabel(item.requiredGuardLevel) }}
                        </Badge>
                        <Badge
                          v-if="item.maxUsesPerUser"
                          variant="outline"
                          size="xs"
                        >
                          每人限 {{ item.maxUsesPerUser }} 次
                        </Badge>
                        <span
                          v-if="item.requiredGuardLevel === GuardLevel.None && !item.maxUsesPerUser"
                          class="text-muted-foreground"
                        >
                          无门槛
                        </span>
                      </div>
                      <div
                        class="text-[11px] tabular-nums"
                        :class="item.isExpired ? 'text-destructive' : 'text-muted-foreground'"
                      >
                        {{ item.expireAt ? `${item.isExpired ? '已过期 · ' : '截止 '}${formatRedeemTime(item.expireAt)}` : '长期有效' }}
                      </div>
                    </TableCell>

                    <TableCell>
                      <Switch
                        :checked="item.status === PointRedeemBatchStatus.Active"
                        :disabled="isBatchBusy(item.id)"
                        @update:checked="(v) => handleToggleBatch(item, Boolean(v))"
                      />
                    </TableCell>

                    <TableCell class="text-right">
                      <div class="inline-flex items-center gap-1">
                        <SimpleTooltip content="查看码列表与领取记录">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="查看批次明细"
                            @click="openBatchDetail(item)"
                          >
                            <Eye class="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="导出未用码 TXT">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="导出未用兑换码"
                            :disabled="isBatchBusy(item.id) || item.availableCodeCount === 0"
                            @click="handleQuickExportTxt(item)"
                          >
                            <Download class="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <Popconfirm
                          title="删除后未使用的兑换码将立即失效，已入账积分和流水不受影响，确认删除？"
                          @confirm="handleDeleteBatch(item)"
                        >
                          <template #trigger>
                            <span class="inline-flex">
                              <SimpleTooltip content="删除批次">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="删除批次"
                                  class="text-destructive hover:text-destructive"
                                  :disabled="isBatchBusy(item.id)"
                                >
                                  <Trash2 class="size-3.5" />
                                </Button>
                              </SimpleTooltip>
                            </span>
                          </template>
                        </Popconfirm>
                      </div>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <div class="flex-between px-4 py-3 border-t text-xs">
              <span class="text-muted-foreground tabular-nums">
                共 {{ batchData.total }} 个批次，第 {{ batchPage }} / {{ batchTotalPages }} 页
              </span>
              <div class="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="batchPage <= 1"
                  @click="batchPage--"
                >
                  上一页
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="batchPage >= batchTotalPages"
                  @click="batchPage++"
                >
                  下一页
                </Button>
              </div>
            </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <!-- 全部领取记录表 -->
    <Card v-else>
      <CardContent class="p-0">
        <MotionContentSwap
          :swap-key="recordsSwapKey"
          variant="fade"
          :duration="0.2"
        >
          <PageSkeleton
            v-if="loadingRecords && !hasLoadedRecords"
            variant="table"
            :count="5"
            class="p-4"
          />
          <Empty
            v-else-if="records.length === 0"
            description="暂无兑换码领取记录"
            class="py-12"
          />
          <div v-else>
            <div class="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>领取时间</TableHead>
                    <TableHead>观众</TableHead>
                    <TableHead>所属批次</TableHead>
                    <TableHead>兑换码</TableHead>
                    <TableHead class="text-right">获得积分</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow
                    v-for="rec in records"
                    :key="rec.id"
                  >
                    <TableCell class="text-xs text-muted-foreground tabular-nums">
                      {{ formatRedeemTime(rec.redeemedAt) }}
                    </TableCell>
                    <TableCell class="text-xs">
                      <div class="font-medium text-foreground">{{ rec.viewerName || '未知观众' }}</div>
                      <div
                        v-if="rec.biliUid"
                        class="text-[11px] text-muted-foreground font-mono tabular-nums"
                      >
                        UID {{ rec.biliUid }}
                      </div>
                    </TableCell>
                    <TableCell class="text-xs text-foreground">
                      {{ rec.batchName }}
                    </TableCell>
                    <TableCell class="font-mono text-xs">{{ rec.code }}</TableCell>
                    <TableCell class="text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{{ formatPointAmount(rec.points) }}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            <div class="flex-between px-4 py-3 border-t text-xs">
              <span class="text-muted-foreground tabular-nums">
                共 {{ recordsTotal }} 条，第 {{ recordPage }} / {{ recordTotalPages }} 页
              </span>
              <div class="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="recordPage <= 1"
                  @click="recordPage--"
                >
                  上一页
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  :disabled="recordPage >= recordTotalPages"
                  @click="recordPage++"
                >
                  下一页
                </Button>
              </div>
            </div>
          </div>
        </MotionContentSwap>
      </CardContent>
    </Card>

    <PointRedeemCodeCreateDialog
      v-model:open="showCreateDialog"
      :goods-page-url="goodsPageUrl"
      @created="loadBatches"
    />

    <PointRedeemBatchDetailSheet
      v-model:open="showDetailSheet"
      :batch-id="detailBatchId"
      :goods-page-url="goodsPageUrl"
      @changed="loadBatches"
    />
  </div>
</template>
