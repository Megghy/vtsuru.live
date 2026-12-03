import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@vtsuru/ui'
import { Download, Edit3, FilterX, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { getOrderStatusLabel, getOrderStatusTone } from '../manage/point/PointOrderDetailSheet'
import {
  downloadCsv,
  formatDateTime,
  formatRelativeTime,
  getGoodsTypeText,
  GoodsTypes,
  PointOrderStatus,
  type ResponsePointOrder2OwnerModel,
} from '../manage/point/types'
import { orgGetPointsOrders, orgUpdateOrdersStatus } from './api'
import { OrgOrderDetailSheet, OrgServiceOrderDialog } from './OrgOrderDialogs'
import { createDemoOrgOrders, type StreamerOption } from './types'

const ORDER_STATUS_TEXT: Record<PointOrderStatus, string> = {
  [PointOrderStatus.Completed]: '已完成',
  [PointOrderStatus.Pending]: '待处理',
  [PointOrderStatus.Shipped]: '已发货',
  [PointOrderStatus.InProgress]: '进行中',
  [PointOrderStatus.Rejected]: '已拒绝',
  [PointOrderStatus.Cancelled]: '已取消',
}

interface OrgOrdersTabProps {
  orgId: number
  streamerOptions: StreamerOption[]
  refreshTick: number
}

export function OrgOrdersTab({ orgId, streamerOptions, refreshTick }: OrgOrdersTabProps) {
  const isDemoMode = useAccountDemoMode()
  const queryClient = useQueryClient()

  const [streamerFilter, setStreamerFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [customerInput, setCustomerInput] = useState('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 20

  const [detailOrder, setDetailOrder] = useState<ResponsePointOrder2OwnerModel | null>(null)
  const [showDetailSheet, setShowDetailSheet] = useState(false)
  const [serviceOrder, setServiceOrder] = useState<ResponsePointOrder2OwnerModel | null>(null)
  const [showServiceDialog, setShowServiceDialog] = useState(false)

  const [showBatchStatusModal, setShowBatchStatusModal] = useState(false)
  const [targetStatus, setTargetStatus] = useState<string>('')
  const [isBatchSubmitting, setIsBatchSubmitting] = useState(false)

  const streamerIdNum = streamerFilter !== 'all' ? Number(streamerFilter) : undefined
  const statusNum = statusFilter !== 'all' ? (Number(statusFilter) as PointOrderStatus) : undefined
  const customerIdNum = /^\d+$/.test(customerInput.trim())
    ? Number(customerInput.trim())
    : undefined

  const ordersQueryKey = [
    'org',
    orgId,
    'orders',
    streamerIdNum ?? 'all',
    statusNum ?? 'all',
    customerIdNum ?? '',
    page,
    refreshTick,
    isDemoMode,
  ] as const

  const ordersQuery = useQuery<{ items: ResponsePointOrder2OwnerModel[]; total: number }>({
    queryKey: ordersQueryKey,
    queryFn: async () => {
      if (isDemoMode) {
        let items = createDemoOrgOrders()
        if (streamerIdNum) items = items.filter((o) => o.vTsuruId === streamerIdNum)
        if (statusNum !== undefined) items = items.filter((o) => o.status === statusNum)
        if (customerIdNum) items = items.filter((o) => o.customer?.userId === customerIdNum)
        return { items, total: items.length }
      }
      return orgGetPointsOrders(orgId, {
        streamerId: streamerIdNum,
        customerId: customerIdNum,
        status: statusNum,
        page,
        pageSize,
      })
    },
    staleTime: 15_000,
  })

  const streamerNameMap = useMemo(
    () => new Map(streamerOptions.map((s) => [s.value, s.label])),
    [streamerOptions],
  )

  const filteredOrders = useMemo(() => {
    const list = ordersQuery.data?.items ?? []
    const kw = searchKeyword.trim().toLowerCase()
    if (!kw) return list
    return list.filter(
      (o) =>
        String(o.id).includes(kw) ||
        (o.customer?.name ?? '').toLowerCase().includes(kw) ||
        (o.goods?.name ?? '').toLowerCase().includes(kw) ||
        (o.trackingNumber ?? '').toLowerCase().includes(kw),
    )
  }, [ordersQuery.data?.items, searchKeyword])

  const selectedOrders = useMemo(
    () => filteredOrders.filter((o) => selectedIds.includes(o.id)),
    [filteredOrders, selectedIds],
  )

  const patchOrderLocally = (updated: ResponsePointOrder2OwnerModel) => {
    queryClient.setQueryData<{ items: ResponsePointOrder2OwnerModel[]; total: number }>(
      ordersQueryKey,
      (prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((o) => (o.id === updated.id ? updated : o)),
            }
          : prev,
    )
    setDetailOrder((cur) => (cur?.id === updated.id ? updated : cur))
    setServiceOrder((cur) => (cur?.id === updated.id ? updated : cur))
  }

  const handleToggleAll = (checked: boolean) => {
    if (!checked) {
      setSelectedIds([])
      return
    }
    setSelectedIds(filteredOrders.map((o) => o.id))
  }

  const handleToggleRow = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    )
  }

  const handleBatchUpdateStatus = async () => {
    if (selectedIds.length === 0 || targetStatus === '') return
    const nextStatus = Number(targetStatus) as PointOrderStatus
    setIsBatchSubmitting(true)
    try {
      if (!isDemoMode) {
        await orgUpdateOrdersStatus(orgId, {
          orderIds: selectedIds,
          status: nextStatus,
        })
      }
      queryClient.setQueryData<{ items: ResponsePointOrder2OwnerModel[]; total: number }>(
        ordersQueryKey,
        (prev) =>
          prev
            ? {
                ...prev,
                items: prev.items.map((o) =>
                  selectedIds.includes(o.id)
                    ? { ...o, status: nextStatus, updateAt: Date.now() }
                    : o,
                ),
              }
            : prev,
      )
      toast.success(`已更新 ${selectedIds.length} 笔订单状态`)
      setShowBatchStatusModal(false)
      setTargetStatus('')
      setSelectedIds([])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量更新失败')
    } finally {
      setIsBatchSubmitting(false)
    }
  }

  const handleExportCsv = () => {
    if (filteredOrders.length === 0) {
      toast.warning('当前没有可导出的订单')
      return
    }
    const rows = filteredOrders.map((o) => ({
      订单ID: o.id,
      所属主播: streamerNameMap.get(o.vTsuruId) ?? `UID ${o.vTsuruId}`,
      礼物名称: o.goods?.name ?? '-',
      类型: getGoodsTypeText(o.type),
      数量: o.count,
      积分: o.point,
      状态: ORDER_STATUS_TEXT[o.status] ?? String(o.status),
      买家: o.customer?.name ?? '-',
      快递公司: o.expressCompany ?? '',
      快递单号: o.trackingNumber ?? '',
      创建时间: formatDateTime(o.createAt),
    }))
    downloadCsv(rows, `org_${orgId}_orders_${Date.now()}.csv`)
    toast.success(`已导出 ${filteredOrders.length} 笔订单`)
  }

  const total = ordersQuery.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="space-y-3.5 text-xs">
      <div className="p-3 rounded-lg border border-border/80 bg-card flex flex-wrap items-center gap-2">
        <Select
          value={streamerFilter}
          onValueChange={(v) => {
            if (v) {
              setStreamerFilter(v)
              setPage(1)
            }
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-56">
            <SelectItem value="all">全部允许代管主播</SelectItem>
            {streamerOptions.map((opt) => (
              <SelectItem
                key={opt.value}
                value={String(opt.value)}
              >
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            if (v) {
              setStatusFilter(v)
              setPage(1)
            }
          }}
        >
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value={String(PointOrderStatus.Pending)}>待处理</SelectItem>
            <SelectItem value={String(PointOrderStatus.InProgress)}>进行中</SelectItem>
            <SelectItem value={String(PointOrderStatus.Shipped)}>已发货</SelectItem>
            <SelectItem value={String(PointOrderStatus.Completed)}>已完成</SelectItem>
            <SelectItem value={String(PointOrderStatus.Rejected)}>已拒绝</SelectItem>
            <SelectItem value={String(PointOrderStatus.Cancelled)}>已取消</SelectItem>
          </SelectContent>
        </Select>

        <Input
          value={customerInput}
          onChange={(e) => {
            setCustomerInput(e.target.value)
            setPage(1)
          }}
          placeholder="买家 ID (精确)"
          className="w-32 font-mono"
        />

        <div className="relative flex-1 min-w-44">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            placeholder="搜索订单号 / 商品 / 买家 / 物流单号"
            className="pl-8"
          />
        </div>

        {streamerFilter !== 'all' || statusFilter !== 'all' || customerInput || searchKeyword ? (
          <Button
            variant="ghost"
            onClick={() => {
              setStreamerFilter('all')
              setStatusFilter('all')
              setCustomerInput('')
              setSearchKeyword('')
              setPage(1)
            }}
          >
            <FilterX className="size-3.5" />
            重置
          </Button>
        ) : null}

        <div className="flex items-center gap-2 ml-auto">
          {selectedIds.length > 0 ? (
            <Button
              variant="brand"
              onClick={() => {
                setTargetStatus('')
                setShowBatchStatusModal(true)
              }}
            >
              <Edit3 className="size-3.5" />
              批量更新状态 ({selectedIds.length})
            </Button>
          ) : null}
          <Button
            variant="outline"
            disabled={filteredOrders.length === 0}
            onClick={handleExportCsv}
          >
            <Download className="size-3.5" />
            导出 CSV
          </Button>
          <Button
            variant="outline"
            disabled={ordersQuery.isFetching}
            onClick={() => void ordersQuery.refetch()}
          >
            <RefreshCw className={ordersQuery.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'} />
            刷新
          </Button>
        </div>
      </div>

      {ordersQuery.error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex-between gap-2">
            <span>
              {ordersQuery.error instanceof Error ? ordersQuery.error.message : '获取订单失败'}
            </span>
            <Button
              variant="outline"
              onClick={() => void ordersQuery.refetch()}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : ordersQuery.isLoading && filteredOrders.length === 0 ? (
        <div className="py-12 flex-center">
          <Spin />
        </div>
      ) : filteredOrders.length === 0 ? (
        <Empty
          description="暂无匹配的组织订单"
          className="py-10"
        />
      ) : (
        <>
          <div className="rounded-lg border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-9">
                    <Checkbox
                      checked={
                        filteredOrders.length > 0 && selectedIds.length === filteredOrders.length
                      }
                      onCheckedChange={(v) => handleToggleAll(Boolean(v))}
                    />
                  </TableHead>
                  <TableHead>订单</TableHead>
                  <TableHead>主播</TableHead>
                  <TableHead>商品</TableHead>
                  <TableHead>观众</TableHead>
                  <TableHead>积分</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>时间</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map((order) => (
                  <TableRow
                    key={order.id}
                    className="cursor-pointer"
                    onClick={() => {
                      if (order.type === GoodsTypes.Service) {
                        setServiceOrder(order)
                        setShowServiceDialog(true)
                      } else {
                        setDetailOrder(order)
                        setShowDetailSheet(true)
                      }
                    }}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.includes(order.id)}
                        onCheckedChange={(v) => handleToggleRow(order.id, Boolean(v))}
                      />
                    </TableCell>
                    <TableCell className="font-mono">#{order.id}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        size="xs"
                      >
                        {streamerNameMap.get(order.vTsuruId) ?? `UID ${order.vTsuruId}`}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-44">
                      <div className="font-medium text-foreground truncate">
                        {order.goods?.name ?? '-'}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {getGoodsTypeText(order.type)} × {order.count}
                      </div>
                    </TableCell>
                    <TableCell className="truncate max-w-32">
                      {order.customer?.name || `UID ${order.customer?.userId ?? ''}`}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {Number(order.point.toFixed(1))}
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={getOrderStatusTone(order)}>
                        {getOrderStatusLabel(order)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {formatRelativeTime(order.createAt)}
                    </TableCell>
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="outline"
                        onClick={() => {
                          if (order.type === GoodsTypes.Service) {
                            setServiceOrder(order)
                            setShowServiceDialog(true)
                          } else {
                            setDetailOrder(order)
                            setShowDetailSheet(true)
                          }
                        }}
                      >
                        {order.type === GoodsTypes.Service ? '处理服务' : '查看详情'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 ? (
            <div className="flex-between pt-1 text-xs text-muted-foreground">
              <span>
                第 {page} / {totalPages} 页 · 共 {total} 笔
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  上一页
                </Button>
                <Button
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  下一页
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <OrgOrderDetailSheet
        open={showDetailSheet}
        onOpenChange={setShowDetailSheet}
        orgId={orgId}
        order={detailOrder}
        allOrders={filteredOrders}
        isDemoMode={isDemoMode}
        onSelectOrder={setDetailOrder}
        onOrderUpdated={patchOrderLocally}
      />

      <OrgServiceOrderDialog
        open={showServiceDialog}
        onOpenChange={setShowServiceDialog}
        orgId={orgId}
        order={serviceOrder}
        isDemoMode={isDemoMode}
        onUpdated={patchOrderLocally}
      />

      <Dialog
        open={showBatchStatusModal}
        onOpenChange={setShowBatchStatusModal}
      >
        <DialogContent className="sm:max-w-md p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm font-semibold">
              批量更新状态 ({selectedOrders.length} 笔)
            </DialogTitle>
          </DialogHeader>
          <FormField label="目标订单状态">
            <Select
              value={targetStatus}
              onValueChange={(v) => {
                if (v) setTargetStatus(v)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="请选择状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={String(PointOrderStatus.Pending)}>等待处理</SelectItem>
                <SelectItem value={String(PointOrderStatus.InProgress)}>进行中</SelectItem>
                <SelectItem value={String(PointOrderStatus.Shipped)}>已发货</SelectItem>
                <SelectItem value={String(PointOrderStatus.Completed)}>已完成</SelectItem>
                <SelectItem value={String(PointOrderStatus.Cancelled)}>已取消</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <DialogFooter className="pt-2 border-t border-border/60">
            <Button
              variant="outline"
              onClick={() => setShowBatchStatusModal(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={!targetStatus || isBatchSubmitting}
              onClick={() => void handleBatchUpdateStatus()}
            >
              {isBatchSubmitting ? '更新中...' : '确认更新'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
