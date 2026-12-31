<script setup lang="ts">
import { Ban, Copy, Download, Link2, RefreshCw, Search } from 'lucide-vue-next'
import { useDebounceFn } from '@vueuse/core'
import { computed, ref, watch } from 'vue'

import { GuardLevel } from '@/api/generated/model'
import {
  exportRedeemBatchCodes,
  fetchRedeemBatchCodes,
  fetchRedeemRecords,
  PointRedeemBatchStatus,
  PointRedeemCodeMode,
  PointRedeemCodeStatus,
  type RedeemBatchSummaryModel,
  type RedeemCodeItemModel,
  type RedeemRecordItemModel,
  revokeRedeemCodes,
} from '@/api/point-redeem-codes'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { getUserErrorMessage, toast } from '@/shared/utils'

import {
  buildRedeemDirectUrl,
  downloadCodesCsv,
  downloadCodesTxt,
  formatPointAmount,
  formatRedeemTime,
  getCodeModeLabel,
  getCodeStatusMeta,
  getGuardLevelLabel,
} from './pointRedeemHelpers'

const props = defineProps<{
  open: boolean
  batchId: number | null
  goodsPageUrl: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  changed: []
}>()

type InnerTab = 'codes' | 'records'

const innerTab = ref<InnerTab>('codes')
const batch = ref<RedeemBatchSummaryModel | null>(null)

// 兑换码列表状态
const codes = ref<RedeemCodeItemModel[]>([])
const codesTotal = ref(0)
const codesPage = ref(1)
const codesPageSize = 50
const codeStatusFilter = ref<string>('all')
const codeKeyword = ref('')
const loadingCodes = ref(false)
const selectedCodeIds = ref<Set<number>>(new Set())
const revoking = ref(false)
const exporting = ref(false)

// 领取记录状态
const records = ref<RedeemRecordItemModel[]>([])
const recordsTotal = ref(0)
const recordsPage = ref(1)
const recordsPageSize = 30
const recordKeyword = ref('')
const loadingRecords = ref(false)
let codesReqSeq = 0
let recordsReqSeq = 0

const codesTotalPages = computed(() => Math.max(1, Math.ceil(codesTotal.value / codesPageSize)))
const recordsTotalPages = computed(() => Math.max(1, Math.ceil(recordsTotal.value / recordsPageSize)))

const activeCodesOnPage = computed(() => codes.value.filter((c) => c.status === PointRedeemCodeStatus.Active))
const isAllActiveSelected = computed(
  () =>
    activeCodesOnPage.value.length > 0 &&
    activeCodesOnPage.value.every((c) => selectedCodeIds.value.has(c.id)),
)

async function loadCodes() {
  const targetBatchId = props.batchId
  if (!targetBatchId) return
  const seq = ++codesReqSeq
  loadingCodes.value = true
  try {
    const res = await fetchRedeemBatchCodes(targetBatchId, {
      page: codesPage.value,
      pageSize: codesPageSize,
      status: codeStatusFilter.value === 'all' ? undefined : (Number(codeStatusFilter.value) as PointRedeemCodeStatus),
      keyword: codeKeyword.value.trim() || undefined,
    })
    if (seq !== codesReqSeq || props.batchId !== targetBatchId || !props.open) return
    if (codesPage.value > 1 && res.items.length === 0 && res.total > 0) {
      codesPage.value = Math.max(1, Math.ceil(res.total / codesPageSize))
      return
    }
    batch.value = res.batch
    codes.value = res.items
    codesTotal.value = res.total
    selectedCodeIds.value = new Set()
  } catch (err) {
    if (seq === codesReqSeq && props.batchId === targetBatchId && props.open) {
      toast.error(getUserErrorMessage(err, '加载兑换码明细失败'))
    }
  } finally {
    if (seq === codesReqSeq) {
      loadingCodes.value = false
    }
  }
}

async function loadRecords() {
  const targetBatchId = props.batchId
  if (!targetBatchId) return
  const seq = ++recordsReqSeq
  loadingRecords.value = true
  try {
    const res = await fetchRedeemRecords({
      batchId: targetBatchId,
      page: recordsPage.value,
      pageSize: recordsPageSize,
      keyword: recordKeyword.value.trim() || undefined,
    })
    if (seq !== recordsReqSeq || props.batchId !== targetBatchId || !props.open) return
    if (recordsPage.value > 1 && res.items.length === 0 && res.total > 0) {
      recordsPage.value = Math.max(1, Math.ceil(res.total / recordsPageSize))
      return
    }
    records.value = res.items
    recordsTotal.value = res.total
  } catch (err) {
    if (seq === recordsReqSeq && props.batchId === targetBatchId && props.open) {
      toast.error(getUserErrorMessage(err, '加载领取记录失败'))
    }
  } finally {
    if (seq === recordsReqSeq) {
      loadingRecords.value = false
    }
  }
}

function reloadCodesFromFirstPage() {
  if (codesPage.value !== 1) {
    codesPage.value = 1
    return
  }
  void loadCodes()
}

function reloadRecordsFromFirstPage() {
  if (recordsPage.value !== 1) {
    recordsPage.value = 1
    return
  }
  void loadRecords()
}

const debouncedLoadCodes = useDebounceFn(() => {
  reloadCodesFromFirstPage()
}, 250)

const debouncedLoadRecords = useDebounceFn(() => {
  reloadRecordsFromFirstPage()
}, 250)

watch(
  () => [props.open, props.batchId] as const,
  ([isOpen, id]) => {
    codesReqSeq += 1
    recordsReqSeq += 1
    loadingCodes.value = false
    loadingRecords.value = false
    batch.value = null
    codes.value = []
    codesTotal.value = 0
    records.value = []
    recordsTotal.value = 0
    selectedCodeIds.value = new Set()
    if (isOpen && id) {
      innerTab.value = 'codes'
      codesPage.value = 1
      recordsPage.value = 1
      codeStatusFilter.value = 'all'
      codeKeyword.value = ''
      recordKeyword.value = ''
      void loadCodes()
    }
  },
)

watch(innerTab, (tab) => {
  if (!props.open || !props.batchId) return
  if (tab === 'records') void loadRecords()
  else void loadCodes()
})

watch(codeStatusFilter, () => {
  if (!props.open || !props.batchId) return
  reloadCodesFromFirstPage()
})

watch(codesPage, () => {
  if (props.open && props.batchId && innerTab.value === 'codes') void loadCodes()
})

watch(recordsPage, () => {
  if (props.open && props.batchId && innerTab.value === 'records') void loadRecords()
})

function toggleSelectAllActive(checked: boolean) {
  const next = new Set<number>()
  if (checked) {
    for (const item of activeCodesOnPage.value) next.add(item.id)
  }
  selectedCodeIds.value = next
}

function toggleSelectCode(id: number, checked: boolean) {
  const next = new Set(selectedCodeIds.value)
  if (checked) next.add(id)
  else next.delete(id)
  selectedCodeIds.value = next
}

async function copyText(text: string, successTip: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(successTip)
  } catch {
    toast.error('复制失败')
  }
}

async function handleRevoke(ids: number[]) {
  if (!ids.length || revoking.value) return
  revoking.value = true
  try {
    const res = await revokeRedeemCodes(ids)
    toast.success(`已作废 ${res.revokedCount} 个兑换码`)
    await loadCodes()
    emit('changed')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '作废兑换码失败'))
  } finally {
    revoking.value = false
  }
}

async function handleExport(kind: 'copy-available' | 'txt-available' | 'csv-all') {
  if (!props.batchId || exporting.value) return
  exporting.value = true
  try {
    const onlyAvailable = kind !== 'csv-all'
    const res = await exportRedeemBatchCodes(props.batchId, onlyAvailable)
    if (!res.items.length) {
      toast.warning(onlyAvailable ? '该批次暂无可用兑换码' : '该批次暂无兑换码')
      return
    }
    if (kind === 'copy-available') {
      await copyText(
        res.items.map((i) => i.code).join('\n'),
        `已复制 ${res.items.length} 个可用兑换码`,
      )
    } else if (kind === 'txt-available') {
      downloadCodesTxt(res.batchName, res.items.map((i) => i.code))
      toast.success(`已导出 ${res.items.length} 个可用兑换码`)
    } else {
      downloadCodesCsv(res.batchName, res.points, res.items)
      toast.success(`已导出 ${res.items.length} 条兑换码明细`)
    }
  } catch (err) {
    toast.error(getUserErrorMessage(err, '导出兑换码失败'))
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <Sheet
    :open="open"
    @update:open="emit('update:open', $event)"
  >
    <SheetContent class="sm:max-w-3xl w-full flex flex-col gap-4 overflow-hidden">
      <SheetHeader>
        <SheetTitle class="flex items-center gap-2 flex-wrap text-base font-semibold">
          <span class="truncate">{{ batch?.name ?? '批次明细' }}</span>
          <Badge
            v-if="batch"
            variant="secondary"
            size="xs"
          >
            {{ getCodeModeLabel(batch.mode) }}
          </Badge>
          <Badge
            v-if="batch?.status === PointRedeemBatchStatus.Disabled"
            variant="destructive"
            size="xs"
          >
            已停用
          </Badge>
          <Badge
            v-else-if="batch?.isExpired"
            variant="outline"
            size="xs"
          >
            已过期
          </Badge>
        </SheetTitle>
        <SheetDescription
          v-if="batch"
          class="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums"
        >
          <span>单次 +{{ formatPointAmount(batch.points) }} 积分</span>
          <span>已兑 {{ batch.redeemedCount }} / {{ batch.totalCapacity }}</span>
          <span>可用码 {{ batch.availableCodeCount }} / {{ batch.totalCodes }}</span>
          <span v-if="batch.requiredGuardLevel !== GuardLevel.None">
            门槛: {{ getGuardLevelLabel(batch.requiredGuardLevel) }}
          </span>
          <span v-if="batch.maxUsesPerUser">每人限 {{ batch.maxUsesPerUser }} 次</span>
          <span v-if="batch.expireAt">截止 {{ formatRedeemTime(batch.expireAt) }}</span>
        </SheetDescription>
      </SheetHeader>

      <div class="flex-between flex-wrap gap-2">
        <ToggleGroup
          type="single"
          :model-value="innerTab"
          @update:model-value="(v) => v && (innerTab = v as InnerTab)"
        >
          <ToggleGroupItem value="codes">兑换码明细</ToggleGroupItem>
          <ToggleGroupItem value="records">领取记录</ToggleGroupItem>
        </ToggleGroup>

        <div class="flex items-center gap-1.5 flex-wrap">
          <Button
            variant="outline"
            size="xs"
            class="gap-1"
            :disabled="exporting"
            @click="handleExport('copy-available')"
          >
            <Copy class="size-3.5" />
            复制未用码
          </Button>
          <Button
            variant="outline"
            size="xs"
            class="gap-1"
            :disabled="exporting"
            @click="handleExport('txt-available')"
          >
            <Download class="size-3.5" />
            TXT
          </Button>
          <Button
            variant="outline"
            size="xs"
            class="gap-1"
            :disabled="exporting"
            @click="handleExport('csv-all')"
          >
            <Download class="size-3.5" />
            CSV
          </Button>
        </div>
      </div>

      <!-- 兑换码列表 -->
      <div
        v-if="innerTab === 'codes'"
        class="flex-1 min-h-0 flex flex-col gap-3"
      >
        <div class="flex-between flex-wrap gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <div class="relative w-48">
              <Search class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
              <Input
                v-model="codeKeyword"
                placeholder="搜索兑换码"
                class="pl-8 font-mono"
                @update:model-value="debouncedLoadCodes"
              />
            </div>
            <Select v-model="codeStatusFilter">
              <SelectTrigger class="w-28">
                <SelectValue placeholder="状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem :value="String(PointRedeemCodeStatus.Active)">可用</SelectItem>
                <SelectItem :value="String(PointRedeemCodeStatus.Exhausted)">已兑完</SelectItem>
                <SelectItem :value="String(PointRedeemCodeStatus.Revoked)">已作废</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="flex items-center gap-2">
            <Popconfirm
              v-if="selectedCodeIds.size > 0"
              :title="`确认作废选中的 ${selectedCodeIds.size} 个兑换码？作废后不可恢复。`"
              @confirm="handleRevoke([...selectedCodeIds])"
            >
              <template #trigger>
                <Button
                  variant="destructive"
                  size="xs"
                  class="gap-1"
                  :disabled="revoking"
                >
                  <Ban class="size-3.5" />
                  作废选中 ({{ selectedCodeIds.size }})
                </Button>
              </template>
            </Popconfirm>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="刷新兑换码列表"
              :disabled="loadingCodes"
              @click="loadCodes"
            >
              <RefreshCw
                class="size-3.5"
                :class="{ 'animate-spin': loadingCodes }"
              />
            </Button>
          </div>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto rounded-lg border border-border/80">
          <Empty
            v-if="!loadingCodes && codes.length === 0"
            description="暂无匹配的兑换码"
            class="py-12"
          />
          <Table v-else>
            <TableHeader>
              <TableRow>
                <TableHead class="w-10">
                  <Checkbox
                    :checked="isAllActiveSelected"
                    :disabled="activeCodesOnPage.length === 0"
                    @update:checked="(v) => toggleSelectAllActive(Boolean(v))"
                  />
                </TableHead>
                <TableHead>兑换码</TableHead>
                <TableHead class="w-20">状态</TableHead>
                <TableHead class="w-24">使用进度</TableHead>
                <TableHead>最近领取</TableHead>
                <TableHead class="w-28 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="item in codes"
                :key="item.id"
              >
                <TableCell>
                  <Checkbox
                    :checked="selectedCodeIds.has(item.id)"
                    :disabled="item.status !== PointRedeemCodeStatus.Active"
                    @update:checked="(v) => toggleSelectCode(item.id, Boolean(v))"
                  />
                </TableCell>
                <TableCell class="font-mono text-xs select-all">
                  {{ item.code }}
                </TableCell>
                <TableCell>
                  <Badge
                    :variant="getCodeStatusMeta(item.status).variant"
                    size="xs"
                  >
                    {{ getCodeStatusMeta(item.status).label }}
                  </Badge>
                </TableCell>
                <TableCell class="font-mono text-xs tabular-nums">
                  {{ item.usedCount }} / {{ item.maxUses }}
                </TableCell>
                <TableCell class="text-xs text-muted-foreground">
                  <div
                    v-if="item.lastRedeemerName"
                    class="truncate max-w-44"
                  >
                    <span class="text-foreground">{{ item.lastRedeemerName }}</span>
                    <span class="ml-1.5 text-[11px] tabular-nums">{{ formatRedeemTime(item.lastRedeemedAt) }}</span>
                  </div>
                  <span v-else>--</span>
                </TableCell>
                <TableCell class="text-right">
                  <div class="inline-flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="复制兑换码"
                      @click="copyText(item.code, '已复制兑换码')"
                    >
                      <Copy class="size-3.5" />
                    </Button>
                    <Button
                      v-if="goodsPageUrl && item.status === PointRedeemCodeStatus.Active"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="复制直达链接"
                      @click="copyText(buildRedeemDirectUrl(goodsPageUrl, item.code), '已复制直达兑换链接')"
                    >
                      <Link2 class="size-3.5" />
                    </Button>
                    <Popconfirm
                      v-if="item.status === PointRedeemCodeStatus.Active"
                      title="确认作废此兑换码？作废后无法继续兑换。"
                      @confirm="handleRevoke([item.id])"
                    >
                      <template #trigger>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="作废兑换码"
                          class="text-destructive hover:text-destructive"
                          :disabled="revoking"
                        >
                          <Ban class="size-3.5" />
                        </Button>
                      </template>
                    </Popconfirm>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <div class="flex-between text-xs">
          <span class="text-muted-foreground tabular-nums">
            共 {{ codesTotal }} 个，第 {{ codesPage }} / {{ codesTotalPages }} 页
          </span>
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              :disabled="codesPage <= 1"
              @click="codesPage--"
            >
              上一页
            </Button>
            <Button
              variant="outline"
              size="xs"
              :disabled="codesPage >= codesTotalPages"
              @click="codesPage++"
            >
              下一页
            </Button>
          </div>
        </div>
      </div>

      <!-- 领取记录 -->
      <div
        v-else
        class="flex-1 min-h-0 flex flex-col gap-3"
      >
        <div class="flex-between gap-2">
          <div class="relative w-56">
            <Search class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
            <Input
              v-model="recordKeyword"
              placeholder="搜索观众昵称或兑换码"
              class="pl-8"
              @update:model-value="debouncedLoadRecords"
            />
          </div>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="刷新领取记录"
            :disabled="loadingRecords"
            @click="loadRecords"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': loadingRecords }"
            />
          </Button>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto rounded-lg border border-border/80">
          <Empty
            v-if="!loadingRecords && records.length === 0"
            description="该批次暂无领取记录"
            class="py-12"
          />
          <Table v-else>
            <TableHeader>
              <TableRow>
                <TableHead>领取时间</TableHead>
                <TableHead>观众</TableHead>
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
                <TableCell class="font-mono text-xs">{{ rec.code }}</TableCell>
                <TableCell class="text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +{{ formatPointAmount(rec.points) }}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <div class="flex-between text-xs">
          <span class="text-muted-foreground tabular-nums">
            共 {{ recordsTotal }} 条，第 {{ recordsPage }} / {{ recordsTotalPages }} 页
          </span>
          <div class="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              :disabled="recordsPage <= 1"
              @click="recordsPage--"
            >
              上一页
            </Button>
            <Button
              variant="outline"
              size="xs"
              :disabled="recordsPage >= recordsTotalPages"
              @click="recordsPage++"
            >
              下一页
            </Button>
          </div>
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>
