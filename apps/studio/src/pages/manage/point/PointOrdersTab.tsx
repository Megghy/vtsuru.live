import type { RequestBatchUpdateOrderStatusModel } from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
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
import { Download, Edit3, FilterX, RefreshCw, Search, Trash2, Truck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { AssistantTrigger } from '../../../assistant/AssistantHost'
import { subscribeToAssistantChanges } from '../../../assistant/proposal-events'
import { studioGet, studioPost } from '../../../auth/account'
import { createDemoOrders } from './demoData'
import { BatchExpressDialog } from './PointBatchExpressDialog'
import { getOrderStatusLabel, getOrderStatusTone, OrderDetailSheet } from './PointOrderDetailSheet'
import { ServiceOrderDialog } from './PointServiceOrderDialog'
import {
  downloadCsv,
  formatDateTime,
  formatRelativeTime,
  getGoodsTypeText,
  GoodsTypes,
  PointOrderStatus,
  type OrderStatsBadge,
  type ResponsePointOrder2OwnerModel,
} from './types'

type OrderQuickView =
  | 'all'
  | 'pending'
  | 'inProgress'
  | 'shipped'
  | 'needTracking'
  | 'completed'
  | 'closed'

interface PointOrdersTabProps {
  accountName?: string
  isDemoMode: boolean
  onStatsChange: (stats: OrderStatsBadge) => void
}

const ORDER_STATUS_TEXT: Record<PointOrderStatus, string> = {
  [PointOrderStatus.Completed]: '已完成',
  [PointOrderStatus.Pending]: '待处理',
  [PointOrderStatus.Shipped]: '已发货',
  [PointOrderStatus.InProgress]: '进行中',
  [PointOrderStatus.Rejected]: '已拒绝',
  [PointOrderStatus.Cancelled]: '已取消',
}

export function PointOrdersTab({ accountName, isDemoMode, onStatsChange }: PointOrdersTabProps) {
  const [orders, setOrders] = useState<ResponsePointOrder2OwnerModel[]>(() =>
    isDemoMode ? createDemoOrders() : [],
  )
  const [isLoading, setIsLoading] = useState(false)
  const [quickView, setQuickView] = useState<OrderQuickView>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 15

  const [detailOrder, setDetailOrder] = useState<ResponsePointOrder2OwnerModel | null>(null)
  const [showDetailSheet, setShowDetailSheet] = useState(false)
  const [serviceOrder, setServiceOrder] = useState<ResponsePointOrder2OwnerModel | null>(null)
  const [showServiceDialog, setShowServiceDialog] = useState(false)

  const [showBatchStatusModal, setShowBatchStatusModal] = useState(false)
  const [targetStatus, setTargetStatus] = useState<string>('')
  const [isBatchSubmitting, setIsBatchSubmitting] = useState(false)
  const [showBatchExpressModal, setShowBatchExpressModal] = useState(false)

  const loadOrders = useCallback(async () => {
    setIsLoading(true)
    try {
      if (isDemoMode) {
        setOrders((prev) => (prev.length > 0 ? prev : createDemoOrders()))
      } else {
        const list = await studioGet<ResponsePointOrder2OwnerModel[]>('/api/point/get-orders')
        setOrders(Array.isArray(list) ? list : [])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取订单失败')
    } finally {
      setIsLoading(false)
    }
  }, [isDemoMode])

  useEffect(
    () =>
      subscribeToAssistantChanges((proposal) => {
        if (proposal.kind.startsWith('point.')) void loadOrders()
      }),
    [loadOrders],
  )

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const fetchInitial = async () => {
      try {
        const list = await studioGet<ResponsePointOrder2OwnerModel[]>('/api/point/get-orders')
        if (!cancelled) {
          setOrders(Array.isArray(list) ? list : [])
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '获取订单失败')
        }
      }
    }
    void fetchInitial()
    return () => {
      cancelled = true
    }
  }, [isDemoMode])

  const stats = useMemo(() => {
    return {
      total: orders.length,
      pending: orders.filter((o) => o.status === PointOrderStatus.Pending).length,
      inProgress: orders.filter((o) => o.status === PointOrderStatus.InProgress).length,
      shipped: orders.filter((o) => o.status === PointOrderStatus.Shipped).length,
      needTracking: orders.filter(
        (o) =>
          o.type === GoodsTypes.Physical &&
          o.status === PointOrderStatus.Shipped &&
          !o.trackingNumber,
      ).length,
      completed: orders.filter((o) => o.status === PointOrderStatus.Completed).length,
      closed: orders.filter(
        (o) => o.status === PointOrderStatus.Cancelled || o.status === PointOrderStatus.Rejected,
      ).length,
    }
  }, [orders])

  useEffect(() => {
    onStatsChange({
      total: stats.total,
      pending: stats.pending,
      inProgress: stats.inProgress,
      needTracking: stats.needTracking,
    })
  }, [stats, onStatsChange])

  const filteredOrders = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    return orders.filter((o) => {
      if (typeFilter !== 'all' && String(o.type) !== typeFilter) return false
      if (quickView === 'pending' && o.status !== PointOrderStatus.Pending) return false
      if (quickView === 'inProgress' && o.status !== PointOrderStatus.InProgress) return false
      if (quickView === 'shipped' && o.status !== PointOrderStatus.Shipped) return false
      if (
        quickView === 'needTracking' &&
        (o.type !== GoodsTypes.Physical ||
          o.status !== PointOrderStatus.Shipped ||
          Boolean(o.trackingNumber))
      ) {
        return false
      }
      if (quickView === 'completed' && o.status !== PointOrderStatus.Completed) return false
      if (
        quickView === 'closed' &&
        o.status !== PointOrderStatus.Cancelled &&
        o.status !== PointOrderStatus.Rejected
      ) {
        return false
      }
      if (kw) {
        const hit =
          `#${o.id}`.includes(kw) ||
          String(o.id).includes(kw) ||
          o.customer.name?.toLowerCase().includes(kw) ||
          String(o.customer.userId || '').includes(kw) ||
          o.goods?.name?.toLowerCase().includes(kw) ||
          (o.selectedSubItems ?? []).some((s) => s.nameSnapshot?.toLowerCase().includes(kw)) ||
          o.trackingNumber?.toLowerCase().includes(kw) ||
          o.remark?.toLowerCase().includes(kw)
        if (!hit) return false
      }
      return true
    })
  }, [orders, typeFilter, quickView, searchKeyword])

  const filteredPoints = useMemo(
    () => Number(filteredOrders.reduce((sum, o) => sum + o.point, 0).toFixed(1)),
    [filteredOrders],
  )

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedOrders = useMemo(
    () => filteredOrders.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredOrders, currentPage],
  )

  const selectableOrders = useMemo(
    () => filteredOrders.filter((o) => o.type !== GoodsTypes.Service),
    [filteredOrders],
  )
  const isAllSelected =
    selectableOrders.length > 0 && selectableOrders.every((o) => selectedIds.includes(o.id))

  const toggleSelection = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id),
    )
  }

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? selectableOrders.map((o) => o.id) : [])
  }

  const openOrderDetail = (row: ResponsePointOrder2OwnerModel) => {
    if (row.type === GoodsTypes.Service) {
      setServiceOrder(row)
      setShowServiceDialog(true)
      return
    }
    setDetailOrder(row)
    setShowDetailSheet(true)
  }

  const handleOrderUpdated = (updated: ResponsePointOrder2OwnerModel) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
    if (detailOrder?.id === updated.id) setDetailOrder(updated)
    if (serviceOrder?.id === updated.id) setServiceOrder(updated)
  }

  const handleBatchDelete = async () => {
    const ids = selectedIds.filter(
      (id) => orders.find((o) => o.id === id)?.type !== GoodsTypes.Service,
    )
    if (!ids.length) {
      toast.warning('服务订单需要在订单详情中按履约流程取消')
      return
    }
    try {
      if (!isDemoMode) {
        await studioPost('/api/point/delete-orders', ids satisfies number[])
      }
      const delSet = new Set(ids)
      setOrders((prev) => prev.filter((o) => !delSet.has(o.id)))
      setSelectedIds([])
      toast.success('删除成功')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleBatchStatusUpdate = async () => {
    if (!targetStatus) {
      toast.warning('请选择目标状态')
      return
    }
    const status = Number(targetStatus) as PointOrderStatus
    const ids = selectedIds.filter(
      (id) => orders.find((o) => o.id === id)?.type !== GoodsTypes.Service,
    )
    if (!ids.length) {
      toast.warning('服务订单需要在订单详情中按履约流程处理')
      return
    }
    setIsBatchSubmitting(true)
    try {
      if (!isDemoMode) {
        await studioPost<number[]>('/api/point/batch-update-order-status', {
          orderIds: ids,
          status,
        } satisfies RequestBatchUpdateOrderStatusModel)
      }
      const idSet = new Set(ids)
      setOrders((prev) =>
        prev.map((o) => (idSet.has(o.id) ? { ...o, status, updateAt: Date.now() } : o)),
      )
      setTargetStatus('')
      setShowBatchStatusModal(false)
      toast.success(`已更新 ${ids.length} 笔订单状态`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新失败')
    } finally {
      setIsBatchSubmitting(false)
    }
  }

  const exportCsv = () => {
    if (!filteredOrders.length) {
      toast.warning('当前没有可导出的订单')
      return
    }
    downloadCsv(
      filteredOrders.map((s) => ({
        订单号: s.id,
        订单类型: getGoodsTypeText(s.type),
        订单状态: ORDER_STATUS_TEXT[s.status],
        用户名: s.customer.name ?? '未知',
        用户UID: s.customer.userId,
        联系人: s.address?.name ?? '',
        联系电话: s.address?.phone ?? '',
        地址: s.address
          ? `${s.address.province}${s.address.city}${s.address.district}${s.address.street}${s.address.address}`
          : '无',
        礼物名: s.goods?.name ?? '已删除',
        款式:
          (s.selectedSubItems ?? [])
            .map((sub) => `${sub.nameSnapshot} x ${sub.quantity}`)
            .join('; ') || '-',
        礼物数量: s.count,
        礼物总价: Number(s.point.toFixed(1)),
        快递公司: s.expressCompany ?? '',
        快递单号: s.trackingNumber ?? '',
        备注: s.remark ?? '',
        创建时间: formatDateTime(s.createAt),
        更新时间: s.updateAt ? formatDateTime(s.updateAt) : '未更新',
      })),
      `积分订单_${accountName || 'studio'}_${Date.now()}.csv`,
    )
    toast.success('导出成功')
  }

  const quickTabs: Array<{
    key: OrderQuickView
    label: string
    count: number
    highlight?: boolean
  }> = [
    { key: 'all', label: '全部', count: stats.total },
    { key: 'pending', label: '待处理', count: stats.pending, highlight: stats.pending > 0 },
    { key: 'inProgress', label: '服务进行中', count: stats.inProgress },
    {
      key: 'needTracking',
      label: '待填单号',
      count: stats.needTracking,
      highlight: stats.needTracking > 0,
    },
    { key: 'shipped', label: '已发货', count: stats.shipped },
    { key: 'completed', label: '已完成', count: stats.completed },
    { key: 'closed', label: '已取消/拒绝', count: stats.closed },
  ]

  const hasActiveFilter =
    Boolean(searchKeyword.trim()) || typeFilter !== 'all' || quickView !== 'all'

  return (
    <div className="space-y-3.5">
      <div className="flex-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {quickTabs.map((t) => (
            <Button
              key={t.key}
              variant={quickView === t.key ? 'default' : 'outline'}
              size="xs"
              className="gap-1.5"
              onClick={() => {
                setQuickView(t.key)
                setPage(1)
              }}
            >
              <span>{t.label}</span>
              <Badge
                variant={t.highlight && quickView !== t.key ? 'warning' : 'secondary'}
                size="xs"
                className="font-mono"
              >
                {t.count}
              </Badge>
            </Button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground font-mono">
          当前 {filteredOrders.length} 笔 · {filteredPoints} 积分
        </span>
      </div>

      <div className="p-3 rounded-lg border border-border/80 bg-card flex-between flex-wrap gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-56 max-w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={searchKeyword}
              onChange={(e) => {
                setSearchKeyword(e.target.value)
                setPage(1)
              }}
              placeholder="搜订单号 / 用户 / 礼物 / 单号"
              className="pl-8"
            />
          </div>

          <Select
            value={typeFilter}
            onValueChange={(v) => {
              if (!v) return
              setTypeFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-28">
              <SelectValue placeholder="订单类型" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem value={String(GoodsTypes.Physical)}>实体订单</SelectItem>
              <SelectItem value={String(GoodsTypes.Virtual)}>虚拟订单</SelectItem>
              <SelectItem value={String(GoodsTypes.Service)}>服务订单</SelectItem>
            </SelectContent>
          </Select>

          {hasActiveFilter && (
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={() => {
                setSearchKeyword('')
                setTypeFilter('all')
                setQuickView('all')
                setPage(1)
              }}
            >
              <FilterX className="size-3.5" />
              重置筛选
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <AssistantTrigger
            label="AI 批量履约"
            docked
            entity={{ entityType: 'point', entityLabel: '积分兑换订单', extra: { tab: 'orders' } }}
            prompt="帮我查看待处理的积分兑换订单，或根据我上传的发货表批量填写快递单号和更新状态。"
          />
          <Button
            variant="outline"
            disabled={isLoading}
            onClick={() => void loadOrders()}
          >
            <RefreshCw className={isLoading ? 'size-3.5 animate-spin' : 'size-3.5'} />
            刷新
          </Button>
          <Button
            variant="outline"
            onClick={() => setShowBatchExpressModal(true)}
          >
            <Truck className="size-3.5" />
            批量导入单号
          </Button>
          <Button
            variant="outline"
            onClick={exportCsv}
          >
            <Download className="size-3.5" />
            导出 CSV
          </Button>

          {selectedIds.length > 0 && (
            <>
              <Separator
                orientation="vertical"
                className="h-5"
              />
              <Button
                variant="outline"
                onClick={() => {
                  setTargetStatus('')
                  setShowBatchStatusModal(true)
                }}
              >
                <Edit3 className="size-3.5" />
                批量改状态 ({selectedIds.length})
              </Button>
              <Popconfirm
                title="确认删除所选订单？"
                description={`将永久删除选中的 ${selectedIds.length} 笔订单（不含服务订单）。`}
                confirmText="删除"
                destructive
                onConfirm={handleBatchDelete}
              >
                <Button variant="destructive">
                  <Trash2 className="size-3.5" />
                  删除 ({selectedIds.length})
                </Button>
              </Popconfirm>
            </>
          )}
        </div>
      </div>

      {isLoading && orders.length === 0 ? (
        <div className="py-16 flex-center">
          <Spin />
        </div>
      ) : filteredOrders.length === 0 ? (
        <Empty
          description="暂无匹配订单"
          className="py-12"
        />
      ) : (
        <>
          <div className="hidden md:block rounded-lg border border-border/80 overflow-x-auto scrollbar-thin bg-card text-xs">
            <Table>
              <TableHeader>
                <TableRow className="whitespace-nowrap">
                  <TableHead className="w-10 px-3">
                    <Checkbox
                      checked={isAllSelected}
                      onCheckedChange={(v) => toggleAll(Boolean(v))}
                    />
                  </TableHead>
                  <TableHead className="w-20">订单号</TableHead>
                  <TableHead className="w-32">用户</TableHead>
                  <TableHead className="min-w-44">礼物</TableHead>
                  <TableHead className="w-16">数量</TableHead>
                  <TableHead className="w-28">时间</TableHead>
                  <TableHead className="w-20">积分</TableHead>
                  <TableHead className="w-36">状态</TableHead>
                  <TableHead className="w-20">类型</TableHead>
                  <TableHead className="w-28">备注</TableHead>
                  <TableHead className="min-w-36">物流</TableHead>
                  <TableHead className="w-20 text-right pr-3">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedOrders.map((row) => (
                  <TableRow
                    key={row.id}
                    className="hover:bg-muted/30 cursor-pointer"
                    onClick={() => openOrderDetail(row)}
                  >
                    <TableCell
                      className="px-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={selectedIds.includes(row.id)}
                        disabled={row.type === GoodsTypes.Service}
                        onCheckedChange={(v) => toggleSelection(row.id, Boolean(v))}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground">#{row.id}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <a
                        href={`https://space.bilibili.com/${row.customer?.userId || ''}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline truncate block max-w-28"
                      >
                        {row.customer?.name || '未知用户'}
                      </a>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <strong className="font-medium text-foreground">{row.goods.name}</strong>
                        {(row.selectedSubItems?.length ?? 0) > 0 && (
                          <span className="text-[11px] text-muted-foreground truncate">
                            {row.selectedSubItems
                              ?.map((item) => `${item.nameSnapshot} x ${item.quantity}`)
                              .join(' / ')}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono">{row.count}</TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {formatRelativeTime(row.createAt)}
                    </TableCell>
                    <TableCell className="font-mono font-medium">
                      {Number(row.point.toFixed(1))}
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={getOrderStatusTone(row)}>
                        {getOrderStatusLabel(row)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        size="xs"
                        className="text-muted-foreground"
                      >
                        {getGoodsTypeText(row.type)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground truncate max-w-28">
                      {row.remark || '—'}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground truncate max-w-36">
                      {row.trackingNumber ||
                        (row.type === GoodsTypes.Virtual
                          ? '无需发货'
                          : row.type === GoodsTypes.Service
                            ? '服务履约'
                            : '暂无物流')}
                    </TableCell>
                    <TableCell
                      className="text-right pr-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => openOrderDetail(row)}
                      >
                        {row.status === PointOrderStatus.Pending ? '处理' : '详情'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="md:hidden space-y-2.5">
            {pagedOrders.map((item) => (
              <article
                key={item.id}
                className="p-3 rounded-lg border border-border/80 bg-card space-y-2 text-xs"
              >
                <div className="flex-between">
                  <label className="flex items-center gap-1.5 cursor-pointer font-mono text-muted-foreground">
                    <Checkbox
                      checked={selectedIds.includes(item.id)}
                      disabled={item.type === GoodsTypes.Service}
                      onCheckedChange={(v) => toggleSelection(item.id, Boolean(v))}
                    />
                    <span>#{item.id}</span>
                  </label>
                  <StatusBadge tone={getOrderStatusTone(item)}>
                    {getOrderStatusLabel(item)}
                  </StatusBadge>
                </div>
                <strong className="block text-foreground text-sm font-semibold">
                  {item.goods.name}
                </strong>
                <p className="text-xs text-muted-foreground m-0">
                  {item.customer?.name || '未知用户'} · {item.count} 件 ·{' '}
                  {Number(item.point.toFixed(1))} 积分
                </p>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => openOrderDetail(item)}
                >
                  查看与处理
                </Button>
              </article>
            ))}
          </div>

          {filteredOrders.length > pageSize && (
            <div className="flex-between px-1 text-xs text-muted-foreground">
              <span className="tabular-nums">
                共 {filteredOrders.length} 笔订单，第 {currentPage} / {totalPages} 页
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  上一页
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  下一页
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog
        open={showBatchStatusModal}
        onOpenChange={setShowBatchStatusModal}
      >
        <DialogContent className="sm:max-w-sm p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm font-semibold">
              批量更新状态 ({selectedIds.length} 笔)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5 text-xs">
            <p className="text-muted-foreground m-0">
              将已勾选的 {selectedIds.length} 笔订单（不含服务订单）更新为：
            </p>
            <Select
              value={targetStatus}
              onValueChange={(v) => v && setTargetStatus(String(v))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="选择目标状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={String(PointOrderStatus.Pending)}>等待发货</SelectItem>
                <SelectItem value={String(PointOrderStatus.Shipped)}>已发货</SelectItem>
                <SelectItem value={String(PointOrderStatus.Completed)}>已完成</SelectItem>
                <SelectItem value={String(PointOrderStatus.Cancelled)}>已取消</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter className="pt-2 border-t border-border/60">
            <Button
              variant="outline"
              onClick={() => setShowBatchStatusModal(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={isBatchSubmitting || !targetStatus}
              onClick={() => void handleBatchStatusUpdate()}
            >
              {isBatchSubmitting ? '更新中...' : '确认更新'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OrderDetailSheet
        open={showDetailSheet}
        onOpenChange={setShowDetailSheet}
        order={detailOrder}
        allOrders={filteredOrders}
        isDemoMode={isDemoMode}
        onSelectOrder={(o) => {
          if (o.type === GoodsTypes.Service) {
            setShowDetailSheet(false)
            setServiceOrder(o)
            setShowServiceDialog(true)
          } else {
            setDetailOrder(o)
          }
        }}
        onOrderUpdated={handleOrderUpdated}
      />

      <ServiceOrderDialog
        open={showServiceDialog}
        onOpenChange={setShowServiceDialog}
        order={serviceOrder}
        isDemoMode={isDemoMode}
        onUpdated={handleOrderUpdated}
      />

      <BatchExpressDialog
        open={showBatchExpressModal}
        onOpenChange={setShowBatchExpressModal}
        orders={orders}
        isDemoMode={isDemoMode}
        onUpdated={(updatedIds, updates, markShipped) => {
          const idSet = new Set(updatedIds)
          setOrders((prev) =>
            prev.map((order) => {
              if (!idSet.has(order.id)) return order
              const u = updates[order.id]
              return {
                ...order,
                ...u,
                status:
                  markShipped && order.status === PointOrderStatus.Pending
                    ? PointOrderStatus.Shipped
                    : order.status,
                updateAt: Date.now(),
              }
            }),
          )
        }}
      />
    </div>
  )
}
