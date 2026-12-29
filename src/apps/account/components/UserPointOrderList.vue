<script setup lang="ts">
import {
  Ban as Prohibited24Regular,
  CheckCircle2,
  CircleCheck as CheckmarkCircle24Regular,
  CircleX as DismissCircle24Regular,
  Copy,
  Download as ArrowDownload24Regular,
  ExternalLink as Open24Regular,
  KeyRound,
  MapPin,
  Package,
  RefreshCw as ArrowSync24Regular,
  Sparkles,
  Store,
  Timer as Timer24Regular,
  Truck as VehicleTruck24Regular,
  Wrench,
} from 'lucide-vue-next'
import type { Component } from 'vue'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import type { ResponsePointOrder2UserModel, ShippingAddressInfo } from '@/api/generated/model'
import { GoodsTypes, PointOrderStatus } from '@/api/generated/model'
import {
  getApiPointUserOrderAttachment,
  postApiPointUserOrderCancel,
  postApiPointUserOrderConfirmReceipt,
  postApiPointUserOrderUpdateAddress,
} from '@/api/generated/point/point'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import AddressDisplay from '@/domains/points/AddressDisplay.vue'
import PointGoodsItem from '@/domains/points/PointGoodsItem.vue'
import { extractOrderVirtualKeys, resolveSafeCollectUrl } from '@/domains/points/pointOrderHelpers'
import ServiceOrderPanel from '@/domains/points/ServiceOrderPanel.vue'
import ShippingAddressPicker from '@/domains/points/ShippingAddressPicker.vue'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Pagination } from '@/shared/ui/pagination'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Separator } from '@/shared/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Tag } from '@/shared/ui/tag'
import { Textarea } from '@/shared/ui/textarea'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { copyToClipboard, getUserErrorMessage, toast } from '@/shared/utils'

const props = defineProps<{
  orders: ResponsePointOrder2UserModel[]
}>()

const emit = defineEmits<{
  updated: [order: ResponsePointOrder2UserModel]
}>()

const auth = useBiliAuth()
const detail = ref<ResponsePointOrder2UserModel>()
const showDetail = ref(false)
const serviceDetail = ref<ResponsePointOrder2UserModel>()
const showServiceDetail = ref(false)
const page = ref(1)
const pageSize = ref(10)

// 买家自助操作状态
const actionLoading = ref(false)
const showCancelDialog = ref(false)
const cancelReason = ref('')
const showAddressDialog = ref(false)
const editingAddress = ref<ShippingAddressInfo>()

const statusMeta: Record<
  PointOrderStatus,
  { label: string; type: 'default' | 'warning' | 'info' | 'success' | 'error'; icon: Component }
> = {
  [PointOrderStatus.Pending]: { label: '待处理', type: 'warning', icon: Timer24Regular },
  [PointOrderStatus.Shipped]: { label: '已发货', type: 'info', icon: VehicleTruck24Regular },
  [PointOrderStatus.Completed]: { label: '已完成', type: 'success', icon: CheckmarkCircle24Regular },
  [PointOrderStatus.InProgress]: { label: '进行中', type: 'info', icon: ArrowSync24Regular },
  [PointOrderStatus.Rejected]: { label: '已拒绝', type: 'error', icon: Prohibited24Regular },
  [PointOrderStatus.Cancelled]: { label: '已取消', type: 'default', icon: DismissCircle24Regular },
}

function goodsTypeMeta(type: GoodsTypes) {
  if (type === GoodsTypes.Physical) return { label: '实物', icon: Package }
  if (type === GoodsTypes.Service) return { label: '服务', icon: Wrench }
  return { label: '虚拟', icon: Sparkles }
}

const pagedOrders = computed(() => props.orders.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

watch(
  () => props.orders,
  () => (page.value = 1),
)

function openDetail(order: ResponsePointOrder2UserModel) {
  if (order.type === GoodsTypes.Service) {
    serviceDetail.value = order
    showServiceDetail.value = true
    return
  }
  detail.value = order
  showDetail.value = true
}

function openOrder(order: ResponsePointOrder2UserModel) {
  openDetail(order)
}

defineExpose({ openOrder })

function statusLabel(order: ResponsePointOrder2UserModel) {
  return order.type === GoodsTypes.Service && order.status === PointOrderStatus.Pending
    ? '待接单'
    : statusMeta[order.status].label
}

function formatRelativeTime(ts: number) {
  const diff = Date.now() - ts
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`
  return `${Math.floor(diff / 86400000)} 天前`
}

function formatDateTime(ts: number) {
  return new Date(ts).toLocaleString('zh-CN', { hour12: false })
}

const downloadingAttachmentId = ref<number | null>(null)
async function downloadPrivateAttachment(orderId: number, fileId: number) {
  downloadingAttachmentId.value = fileId
  try {
    const res = await getApiPointUserOrderAttachment(
      { orderId, fileId },
      { headers: Object.fromEntries(await auth.getBiliAuthHeaders()) },
    )
    if (res.code === 200 && res.data) {
      window.open(res.data, '_blank', 'noopener,noreferrer')
    } else {
      toast.error(getUserErrorMessage(res.message, '获取下载链接失败'))
    }
  } catch {
    toast.error('获取下载链接失败')
  } finally {
    downloadingAttachmentId.value = null
  }
}

function formatAttachmentSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const safeCollectUrl = computed(() => resolveSafeCollectUrl(detail.value?.goods?.collectUrl))
const detailVirtualKeys = computed(() => extractOrderVirtualKeys(detail.value))

const canBuyerCancel = computed(
  () => Boolean(detail.value && detail.value.type !== GoodsTypes.Service && detail.value.status === PointOrderStatus.Pending),
)
const canBuyerChangeAddress = computed(
  () =>
    Boolean(
      detail.value &&
        detail.value.type === GoodsTypes.Physical &&
        detail.value.status === PointOrderStatus.Pending &&
        !safeCollectUrl.value,
    ),
)
const canBuyerConfirmReceipt = computed(
  () => Boolean(detail.value && detail.value.type !== GoodsTypes.Service && detail.value.status === PointOrderStatus.Shipped),
)

function openCancelDialog() {
  cancelReason.value = ''
  showCancelDialog.value = true
}

async function submitCancelOrder() {
  if (!detail.value || actionLoading.value) return
  actionLoading.value = true
  try {
    const res = await postApiPointUserOrderCancel(
      { orderId: detail.value.id, reason: cancelReason.value.trim() || undefined },
      { headers: Object.fromEntries(await auth.getBiliAuthHeaders()) },
    )
    if (res.code !== 200 || !res.data) {
      toast.error(getUserErrorMessage(res.message, '取消订单失败'))
      return
    }
    detail.value = res.data
    emit('updated', res.data)
    showCancelDialog.value = false
    toast.success('订单已取消，积分已退回')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '取消订单失败'))
  } finally {
    actionLoading.value = false
  }
}

function openAddressDialog() {
  editingAddress.value = detail.value?.address ?? undefined
  showAddressDialog.value = true
}

async function submitUpdateAddress() {
  if (!detail.value || !editingAddress.value?.id || actionLoading.value) return
  actionLoading.value = true
  try {
    const res = await postApiPointUserOrderUpdateAddress(
      { orderId: detail.value.id, addressId: editingAddress.value.id },
      { headers: Object.fromEntries(await auth.getBiliAuthHeaders()) },
    )
    if (res.code !== 200 || !res.data) {
      toast.error(getUserErrorMessage(res.message, '修改地址失败'))
      return
    }
    detail.value = res.data
    emit('updated', res.data)
    showAddressDialog.value = false
    toast.success('收货地址已更新')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '修改地址失败'))
  } finally {
    actionLoading.value = false
  }
}

async function submitConfirmReceipt(target?: ResponsePointOrder2UserModel) {
  const order = target ?? detail.value
  if (!order || actionLoading.value) return
  actionLoading.value = true
  try {
    const res = await postApiPointUserOrderConfirmReceipt(
      { orderId: order.id },
      { headers: Object.fromEntries(await auth.getBiliAuthHeaders()) },
    )
    if (res.code !== 200 || !res.data) {
      toast.error(getUserErrorMessage(res.message, '确认收货失败'))
      return
    }
    if (detail.value?.id === res.data.id) {
      detail.value = res.data
    }
    emit('updated', res.data)
    toast.success('已确认收货')
  } catch (err) {
    toast.error(getUserErrorMessage(err, '确认收货失败'))
  } finally {
    actionLoading.value = false
  }
}

function getInlineVirtualCopyText(order: ResponsePointOrder2UserModel): string {
  const keys = extractOrderVirtualKeys(order)
  if (keys.length > 0) return keys.join('\n')
  return order.goods?.content?.trim() || ''
}
</script>

<template>
  <div
    v-if="orders.length === 0"
    class="py-12 px-4 border border-dashed border-border rounded-[var(--radius)] bg-card"
  >
    <Empty
      description="暂无符合条件的订单记录"
      size="medium"
    >
      <template #extra>
        <span class="text-muted-foreground text-xs">在主播频道使用积分兑换礼物或互动服务后，相关进度将在此展示。</span>
      </template>
    </Empty>
  </div>

  <template v-else>
    <div class="max-md:hidden overflow-x-auto rounded-md border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead class="w-[78px]">订单号</TableHead>
            <TableHead class="w-[120px]">主播</TableHead>
            <TableHead class="min-w-[230px]">礼物与交付信息</TableHead>
            <TableHead class="w-[110px]">时间</TableHead>
            <TableHead class="w-[84px]">积分</TableHead>
            <TableHead class="w-[116px]">状态</TableHead>
            <TableHead class="w-[140px] text-right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            v-for="row in pagedOrders"
            :key="row.id"
          >
            <TableCell class="font-mono text-muted-foreground">#{{ row.id }}</TableCell>
            <TableCell>
              <RouterLink
                v-if="row.streamerName"
                :to="{ name: 'user-goods', params: { id: row.streamerName } }"
                class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline max-w-[110px]"
              >
                <Store class="size-3 shrink-0" />
                <span class="truncate">{{ row.streamerName }}</span>
              </RouterLink>
              <span
                v-else
                class="text-xs text-muted-foreground"
              >
                -
              </span>
            </TableCell>
            <TableCell>
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-1.5 min-w-0">
                  <Badge
                    variant="outline"
                    size="xs"
                    class="gap-0.5 shrink-0"
                  >
                    <component
                      :is="goodsTypeMeta(row.type).icon"
                      class="size-2.5"
                    />
                    {{ goodsTypeMeta(row.type).label }}
                  </Badge>
                  <strong class="text-xs truncate">{{ row.goods.name }}</strong>
                </div>
                <span
                  v-if="row.selectedSubItems?.length"
                  class="text-[11px] text-muted-foreground truncate"
                >
                  {{ row.selectedSubItems.map((item) => `${item.nameSnapshot} x ${item.quantity}`).join(' / ') }}
                </span>
                <!-- 行内露出快递单号或卡密快捷复制 -->
                <div
                  v-if="row.trackingNumber"
                  class="flex items-center gap-1.5 text-[11px] text-muted-foreground"
                >
                  <span class="font-mono text-foreground/90">
                    {{ row.expressCompany ? `${row.expressCompany} ` : '' }}{{ row.trackingNumber }}
                  </span>
                  <button
                    type="button"
                    class="inline-flex items-center gap-0.5 text-primary hover:underline cursor-pointer"
                    @click.stop="copyToClipboard(row.trackingNumber!, '已复制物流单号')"
                  >
                    <Copy class="size-3" />
                    复制
                  </button>
                </div>
                <div
                  v-else-if="row.type === GoodsTypes.Virtual && getInlineVirtualCopyText(row)"
                  class="flex items-center gap-1.5 text-[11px]"
                >
                  <span
                    v-if="extractOrderVirtualKeys(row).length > 0"
                    class="font-mono text-emerald-600 dark:text-emerald-400 truncate max-w-[180px]"
                  >
                    {{ extractOrderVirtualKeys(row)[0] }}{{ extractOrderVirtualKeys(row).length > 1 ? ` 等${extractOrderVirtualKeys(row).length}条` : '' }}
                  </span>
                  <button
                    type="button"
                    class="inline-flex items-center gap-0.5 text-primary hover:underline cursor-pointer shrink-0"
                    @click.stop="copyToClipboard(getInlineVirtualCopyText(row), extractOrderVirtualKeys(row).length ? '已复制兑换码' : '已复制虚拟内容')"
                  >
                    <Copy class="size-3" />
                    {{ extractOrderVirtualKeys(row).length ? '复制兑换码' : '复制内容' }}
                  </button>
                </div>
              </div>
            </TableCell>
            <TableCell class="text-muted-foreground">
              <SimpleTooltip :content="formatDateTime(row.createAt)">
                <span class="cursor-help">{{ formatRelativeTime(row.createAt) }}</span>
              </SimpleTooltip>
            </TableCell>
            <TableCell class="font-medium font-mono">
              {{ Number(row.point.toFixed(1)) }}
            </TableCell>
            <TableCell>
              <Tag
                :type="statusMeta[row.status].type"
                size="small"
                :bordered="false"
                class="inline-flex items-center gap-1"
              >
                <component
                  :is="statusMeta[row.status].icon"
                  class="size-3.5"
                />
                {{ statusLabel(row) }}
              </Tag>
            </TableCell>
            <TableCell class="text-right">
              <div class="flex items-center justify-end gap-1.5">
                <Popconfirm
                  v-if="row.type !== GoodsTypes.Service && row.status === PointOrderStatus.Shipped"
                  title="确认收货"
                  positive-text="确认已收到"
                  negative-text="取消"
                  @positive-click="submitConfirmReceipt(row)"
                >
                  <template #trigger>
                    <Button
                      size="xs"
                      variant="default"
                    >
                      确认收货
                    </Button>
                  </template>
                  确认已收到「{{ row.goods.name }}」吗？
                </Popconfirm>
                <Button
                  size="xs"
                  variant="outline"
                  @click="openDetail(row)"
                >
                  详情
                </Button>
              </div>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <div
        v-if="orders.length > pageSize"
        class="p-2 border-t border-border flex justify-end"
      >
        <Pagination
          v-model:page="page"
          v-model:page-size="pageSize"
          :total="orders.length"
          :item-count="orders.length"
          :page-sizes="[10, 25, 50]"
          show-size-picker
        />
      </div>
    </div>

    <div class="hidden max-md:flex flex-col gap-2.5">
      <div
        v-for="order in pagedOrders"
        :key="order.id"
        class="mobile-order-card flex flex-col items-stretch text-left p-3 rounded-lg border border-border bg-card space-y-1.5 cursor-pointer"
        @click="openDetail(order)"
      >
        <div class="flex-between text-xs gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-mono text-muted-foreground">#{{ order.id }}</span>
            <RouterLink
              v-if="order.streamerName"
              :to="{ name: 'user-goods', params: { id: order.streamerName } }"
              class="text-primary hover:underline truncate"
              @click.stop
            >
              {{ order.streamerName }}
            </RouterLink>
          </div>
          <Tag
            :type="statusMeta[order.status].type"
            size="small"
            :bordered="false"
            class="inline-flex items-center gap-1 shrink-0"
          >
            <component
              :is="statusMeta[order.status].icon"
              class="size-3"
            />
            {{ statusLabel(order) }}
          </Tag>
        </div>
        <div class="flex items-center gap-1.5">
          <Badge
            variant="outline"
            size="xs"
            class="shrink-0"
          >
            {{ goodsTypeMeta(order.type).label }}
          </Badge>
          <strong class="text-sm truncate">{{ order.goods.name }}</strong>
        </div>
        <span
          v-if="order.selectedSubItems?.length"
          class="text-xs text-muted-foreground block truncate"
        >
          {{ order.selectedSubItems.map((item) => `${item.nameSnapshot} x ${item.quantity}`).join(' / ') }}
        </span>
        <div
          v-if="order.trackingNumber"
          class="flex items-center justify-between gap-2 text-[11px] bg-muted/40 rounded px-2 py-1"
          @click.stop
        >
          <span class="font-mono truncate">{{ order.expressCompany }} {{ order.trackingNumber }}</span>
          <Button
            size="xs"
            variant="ghost"
            class="gap-1 shrink-0"
            @click="copyToClipboard(order.trackingNumber!, '已复制物流单号')"
          >
            <Copy class="size-3" />
            复制
          </Button>
        </div>
        <div class="flex-between pt-1.5 border-t border-border/50 text-xs text-muted-foreground">
          <span>{{ formatDateTime(order.createAt) }}</span>
          <b class="text-foreground font-semibold font-mono">{{ Number(order.point.toFixed(1)) }} 积分</b>
        </div>
      </div>

      <Pagination
        v-if="orders.length > pageSize"
        v-model:page="page"
        v-model:page-size="pageSize"
        :total="orders.length"
        :item-count="orders.length"
      />
    </div>
  </template>

  <Dialog
    v-if="detail"
    v-model:open="showDetail"
  >
    <DialogContent class="max-w-2xl max-h-[85vh] flex flex-col p-6">
      <DialogHeader>
        <div class="flex items-center justify-between gap-2 pr-6">
          <DialogTitle>订单详情 #{{ detail.id }}</DialogTitle>
          <RouterLink
            v-if="detail.streamerName"
            :to="{ name: 'user-goods', params: { id: detail.streamerName } }"
            class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            <Store class="size-3.5" />
            前往「{{ detail.streamerName }}」商城
          </RouterLink>
        </div>
      </DialogHeader>
      <ScrollArea class="flex-1 max-h-[65vh] pr-4">
        <div class="order-detail space-y-4">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-muted/40 text-xs">
            <div>
              <span class="text-muted-foreground block mb-0.5">订单号</span>
              <strong class="font-mono text-foreground text-sm">#{{ detail.id }}</strong>
            </div>
            <div>
              <span class="text-muted-foreground block mb-0.5">兑换时间</span>
              <span class="text-foreground">{{ formatDateTime(detail.createAt) }}</span>
            </div>
            <div>
              <span class="text-muted-foreground block mb-0.5">使用积分</span>
              <strong class="text-foreground text-sm font-mono">{{ Number(detail.point.toFixed(1)) }}</strong>
            </div>
            <div>
              <span class="text-muted-foreground block mb-0.5">当前状态</span>
              <Tag
                :type="statusMeta[detail.status].type"
                size="small"
                :bordered="false"
              >
                {{ statusLabel(detail) }}
              </Tag>
            </div>
          </div>

          <Alert
            v-if="detail.status === PointOrderStatus.Cancelled || detail.status === PointOrderStatus.Rejected"
            size="sm"
            variant="warning"
          >
            <AlertDescription class="text-xs">
              订单已{{ detail.status === PointOrderStatus.Cancelled ? '取消' : '拒绝' }}
              <template v-if="detail.refundedAt"> · 积分已于 {{ formatDateTime(detail.refundedAt) }} 退回</template>
              <template v-if="detail.cancelReason"> · 原因：{{ detail.cancelReason }}</template>
            </AlertDescription>
          </Alert>

          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold text-muted-foreground">礼物快照</span>
              <Separator class="flex-1" />
            </div>
            <PointGoodsItem
              class="detail-goods"
              :goods="detail.goods"
            />
          </div>

          <template v-if="detail.selectedSubItems?.length">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-muted-foreground">已选款式</span>
                <Separator class="flex-1" />
              </div>
              <div class="grid gap-2">
                <div
                  v-for="item in detail.selectedSubItems"
                  :key="item.subItemId"
                  class="flex-between p-2.5 rounded border border-border bg-card text-xs"
                >
                  <div class="flex items-center gap-2">
                    <strong class="text-foreground">{{ item.nameSnapshot }}</strong>
                    <span class="text-muted-foreground">x {{ item.quantity }}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <Tag
                      size="tiny"
                      type="info"
                      :bordered="false"
                    >
                      {{ item.priceSnapshot }} 积分
                    </Tag>
                    <span
                      v-if="item.assignedVirtualKeys?.length"
                      class="text-emerald-600 dark:text-emerald-400 text-[11px]"
                    >
                      已分配 {{ item.assignedVirtualKeys.length }} 个兑换码
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- 虚拟卡密明文 -->
          <template v-if="detailVirtualKeys.length > 0">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-muted-foreground inline-flex items-center gap-1">
                  <KeyRound class="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  专属兑换码（{{ detailVirtualKeys.length }}）
                </span>
                <Separator class="flex-1" />
                <Button
                  size="xs"
                  variant="ghost"
                  class="gap-1"
                  @click="copyToClipboard(detailVirtualKeys.join('\n'), '已复制全部兑换码')"
                >
                  <Copy class="size-3" />
                  复制全部
                </Button>
              </div>
              <div class="space-y-1.5">
                <div
                  v-for="(keyText, idx) in detailVirtualKeys"
                  :key="`${detail.id}-k-${idx}`"
                  class="flex-between gap-2 px-3 py-2 rounded border border-border bg-muted/30 text-xs font-mono"
                >
                  <span class="break-all select-all text-foreground">{{ keyText }}</span>
                  <Button
                    size="xs"
                    variant="outline"
                    class="gap-1 shrink-0"
                    @click="copyToClipboard(keyText, '已复制兑换码')"
                  >
                    <Copy class="size-3" />
                    复制
                  </Button>
                </div>
              </div>
            </div>
          </template>

          <template v-if="detail.remark">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-muted-foreground">订单备注</span>
                <Separator class="flex-1" />
              </div>
              <div class="p-3 rounded bg-muted/40 text-xs text-foreground leading-relaxed whitespace-pre-wrap">
                {{ detail.remark }}
              </div>
            </div>
          </template>

          <template v-if="detail.type === GoodsTypes.Virtual">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-muted-foreground">虚拟礼物内容</span>
                <Separator class="flex-1" />
                <Button
                  v-if="detail.goods.content"
                  size="xs"
                  variant="ghost"
                  class="gap-1"
                  @click="copyToClipboard(detail.goods.content!, '已复制虚拟内容')"
                >
                  <Copy class="size-3" />
                  复制内容
                </Button>
              </div>
              <Textarea
                :model-value="detail.goods.content"
                readonly
                placeholder="暂无内容"
                rows="4"
              />
              <div
                v-if="detail.privateAttachments?.length"
                class="space-y-1.5 pt-1"
              >
                <div class="text-xs font-medium text-muted-foreground">专属附件（下载链接 15 分钟内有效）</div>
                <div
                  v-for="file in detail.privateAttachments"
                  :key="file.id"
                  class="flex-between p-2 rounded border border-border bg-muted/30 text-xs"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="truncate font-medium">{{ file.name }}</span>
                    <span class="text-muted-foreground shrink-0 tabular-nums">{{ formatAttachmentSize(file.size) }}</span>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    :loading="downloadingAttachmentId === file.id"
                    @click="downloadPrivateAttachment(detail.id, file.id)"
                  >
                    <component
                      :is="ArrowDownload24Regular"
                      class="size-3.5 mr-1"
                    />
                    下载
                  </Button>
                </div>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-muted-foreground">收货与物流</span>
                <Separator class="flex-1" />
              </div>
              <div class="delivery-panel space-y-2 text-xs">
                <AddressDisplay :address="detail.address" />
                <div
                  v-if="detail.trackingNumber"
                  class="flex items-center gap-2 pt-2 flex-wrap"
                >
                  <Tag
                    size="small"
                    :bordered="false"
                  >
                    {{ detail.expressCompany || '物流单号' }}
                  </Tag>
                  <span class="font-mono text-foreground">{{ detail.trackingNumber }}</span>
                  <Button
                    size="xs"
                    variant="outline"
                    class="gap-1"
                    @click="copyToClipboard(detail.trackingNumber, '已复制物流单号')"
                  >
                    <Copy class="size-3" />
                    复制单号
                  </Button>
                </div>
                <span
                  v-else
                  class="text-muted-foreground block pt-1"
                >
                  暂无物流信息
                </span>
              </div>
            </div>

            <template v-if="detail.status === PointOrderStatus.Pending && safeCollectUrl">
              <div class="space-y-2">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-muted-foreground">填写收货信息</span>
                  <Separator class="flex-1" />
                </div>
                <a
                  :href="safeCollectUrl.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerpolicy="no-referrer"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs hover:bg-primary/90 transition-colors"
                >
                  <component
                    :is="Open24Regular"
                    class="size-4"
                  />
                  打开地址填写页面
                </a>
                <iframe
                  v-if="detail.goods.embedCollectUrl && safeCollectUrl.canEmbed"
                  class="w-full h-80 rounded-lg border border-border mt-2"
                  :src="safeCollectUrl.href"
                  title="收货地址填写"
                  referrerpolicy="no-referrer"
                  sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                />
              </div>
            </template>
          </template>
        </div>
      </ScrollArea>

      <DialogFooter
        v-if="canBuyerCancel || canBuyerChangeAddress || canBuyerConfirmReceipt"
        class="pt-3 border-t border-border/60 flex flex-wrap items-center justify-end gap-2"
      >
        <Button
          v-if="canBuyerChangeAddress"
          variant="outline"
          class="gap-1.5"
          :disabled="actionLoading"
          @click="openAddressDialog"
        >
          <MapPin class="size-3.5" />
          修改收货地址
        </Button>
        <Button
          v-if="canBuyerCancel"
          variant="destructive"
          :disabled="actionLoading"
          @click="openCancelDialog"
        >
          取消订单
        </Button>
        <Popconfirm
          v-if="canBuyerConfirmReceipt"
          title="确认收货"
          positive-text="确认已收到"
          negative-text="取消"
          :disabled="actionLoading"
          @positive-click="submitConfirmReceipt()"
        >
          <template #trigger>
            <Button
              class="gap-1.5"
              :disabled="actionLoading"
            >
              <CheckCircle2 class="size-3.5" />
              确认收货
            </Button>
          </template>
          确认已收到该实物礼物并完成订单吗？
        </Popconfirm>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 取消订单弹窗 -->
  <Dialog v-model:open="showCancelDialog">
    <DialogContent class="sm:max-w-md p-4 space-y-3">
      <DialogHeader class="pb-2 border-b border-border/60">
        <DialogTitle class="text-sm">取消订单 #{{ detail?.id }}</DialogTitle>
      </DialogHeader>
      <div class="space-y-2 text-xs">
        <p class="text-muted-foreground m-0">
          取消后将立即退回 <strong class="text-foreground font-mono">{{ detail?.point ?? 0 }}</strong> 积分并恢复礼物库存，该操作不可撤销。
        </p>
        <Input
          v-model="cancelReason"
          placeholder="取消原因（可选）"
          maxlength="200"
        />
      </div>
      <DialogFooter class="pt-2 border-t border-border/60">
        <Button
          variant="outline"
          :disabled="actionLoading"
          @click="showCancelDialog = false"
        >
          返回
        </Button>
        <Button
          variant="destructive"
          :loading="actionLoading"
          @click="submitCancelOrder"
        >
          确认取消
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <!-- 修改收货地址弹窗 -->
  <Dialog v-model:open="showAddressDialog">
    <DialogContent class="sm:max-w-md p-4 space-y-3">
      <DialogHeader class="pb-2 border-b border-border/60">
        <DialogTitle class="text-sm">修改收货地址 · 订单 #{{ detail?.id }}</DialogTitle>
      </DialogHeader>
      <ShippingAddressPicker v-model="editingAddress" />
      <DialogFooter class="pt-2 border-t border-border/60">
        <Button
          variant="outline"
          :disabled="actionLoading"
          @click="showAddressDialog = false"
        >
          取消
        </Button>
        <Button
          :disabled="!editingAddress?.id || actionLoading"
          :loading="actionLoading"
          @click="submitUpdateAddress"
        >
          保存新地址
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <ServiceOrderPanel
    v-if="serviceDetail"
    v-model:show="showServiceDetail"
    :order="serviceDetail"
    role="buyer"
    @updated="(updated) => { Object.assign(serviceDetail!, updated); emit('updated', updated) }"
  />
</template>
