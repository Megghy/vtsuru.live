import type {
  RequestBatchUpdateOrderStatusModel,
  RequestUpdateOrderExpressModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Input,
  Popconfirm,
  ScrollArea,
  Separator,
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  StatusBadge,
  toast,
} from '@vtsuru/ui'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { useState } from 'react'

import { studioPost } from '../../../auth/account'
import { GoodsCard } from './GoodsCard'
import {
  formatRelativeTime,
  GoodsTypes,
  PointOrderStatus,
  type ResponsePointOrder2OwnerModel,
} from './types'

export function getOrderStatusLabel(row: ResponsePointOrder2OwnerModel): string {
  if (row.type === GoodsTypes.Service && row.status === PointOrderStatus.Pending) return '待接单'
  if (row.status === PointOrderStatus.Shipped && !row.trackingNumber) return '已发货 · 待填单号'
  switch (row.status) {
    case PointOrderStatus.Pending:
      return '等待发货'
    case PointOrderStatus.Shipped:
      return '已发货'
    case PointOrderStatus.Completed:
      return '已完成'
    case PointOrderStatus.InProgress:
      return '进行中'
    case PointOrderStatus.Rejected:
      return '已拒绝'
    case PointOrderStatus.Cancelled:
      return '已取消'
  }
}

export function getOrderStatusTone(
  row: ResponsePointOrder2OwnerModel,
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (row.status === PointOrderStatus.Shipped && !row.trackingNumber) return 'warning'
  switch (row.status) {
    case PointOrderStatus.Completed:
      return 'success'
    case PointOrderStatus.Pending:
      return 'warning'
    case PointOrderStatus.Shipped:
    case PointOrderStatus.InProgress:
      return 'info'
    case PointOrderStatus.Rejected:
      return 'danger'
    case PointOrderStatus.Cancelled:
      return 'neutral'
  }
}

const ORDER_STATUS_HINT: Record<PointOrderStatus, string> = {
  [PointOrderStatus.Pending]: '订单已创建，等待处理',
  [PointOrderStatus.Shipped]: '订单已发货，可填写或更新物流信息',
  [PointOrderStatus.Completed]: '订单流程已完成',
  [PointOrderStatus.InProgress]: '服务已接单，正在安排或制作',
  [PointOrderStatus.Rejected]: '服务订单已拒绝，积分已退回',
  [PointOrderStatus.Cancelled]: '订单已取消，积分已退回',
}

interface OrderDetailSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: ResponsePointOrder2OwnerModel | null
  allOrders: ResponsePointOrder2OwnerModel[]
  isDemoMode: boolean
  onSelectOrder: (order: ResponsePointOrder2OwnerModel) => void
  onOrderUpdated: (updated: ResponsePointOrder2OwnerModel) => void
}

export function OrderDetailSheet({
  open,
  onOpenChange,
  order,
  allOrders,
  isDemoMode,
  onSelectOrder,
  onOrderUpdated,
}: OrderDetailSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && order ? (
        <OrderDetailSheetBody
          key={`${order.id}:${order.expressCompany ?? ''}:${order.trackingNumber ?? ''}`}
          order={order}
          allOrders={allOrders}
          isDemoMode={isDemoMode}
          onSelectOrder={onSelectOrder}
          onOrderUpdated={onOrderUpdated}
        />
      ) : null}
    </Sheet>
  )
}

function OrderDetailSheetBody({
  order,
  allOrders,
  isDemoMode,
  onSelectOrder,
  onOrderUpdated,
}: {
  order: ResponsePointOrder2OwnerModel
  allOrders: ResponsePointOrder2OwnerModel[]
  isDemoMode: boolean
  onSelectOrder: (order: ResponsePointOrder2OwnerModel) => void
  onOrderUpdated: (updated: ResponsePointOrder2OwnerModel) => void
}) {
  const [expressCompany, setExpressCompany] = useState(order.expressCompany ?? '')
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? '')
  const [busy, setBusy] = useState(false)

  const currentIdx = allOrders.findIndex((o) => o.id === order.id)
  const canPrev = currentIdx > 0
  const canNext = currentIdx >= 0 && currentIdx < allOrders.length - 1

  const nextStatus = (() => {
    if (order.type === GoodsTypes.Service) return null
    if (order.type === GoodsTypes.Virtual && order.status === PointOrderStatus.Pending) {
      return PointOrderStatus.Completed
    }
    if (order.status === PointOrderStatus.Pending) return PointOrderStatus.Shipped
    if (order.status === PointOrderStatus.Shipped) return PointOrderStatus.Completed
    return null
  })()

  const prevStatus =
    order.type === GoodsTypes.Physical && order.status === PointOrderStatus.Shipped
      ? PointOrderStatus.Pending
      : null

  const updateStatus = async (status: PointOrderStatus) => {
    setBusy(true)
    try {
      if (!isDemoMode) {
        await studioPost<number[]>('/api/point/batch-update-order-status', {
          orderIds: [order.id],
          status,
        } satisfies RequestBatchUpdateOrderStatusModel)
      }
      onOrderUpdated({ ...order, status, updateAt: Date.now() })
      toast.success('订单状态已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新订单状态失败')
    } finally {
      setBusy(false)
    }
  }

  const saveExpress = async (andMarkShipped: boolean) => {
    const tn = trackingNumber.trim()
    const company = expressCompany.trim()
    if (!tn) {
      toast.error('请填写快递单号')
      return
    }
    setBusy(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/point/update-order-express', {
          id: order.id,
          trackingNumber: tn,
          expressCompany: company,
        } satisfies RequestUpdateOrderExpressModel)
        if (andMarkShipped && order.status === PointOrderStatus.Pending) {
          await studioPost<number[]>('/api/point/batch-update-order-status', {
            orderIds: [order.id],
            status: PointOrderStatus.Shipped,
          } satisfies RequestBatchUpdateOrderStatusModel)
        }
      }
      onOrderUpdated({
        ...order,
        trackingNumber: tn,
        expressCompany: company,
        status:
          andMarkShipped && order.status === PointOrderStatus.Pending
            ? PointOrderStatus.Shipped
            : order.status,
        updateAt: Date.now(),
      })
      toast.success(andMarkShipped ? '已保存物流单号并标记发货' : '物流信息已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新物流信息失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetContent
      side="right"
      className="w-full sm:max-w-lg flex flex-col p-0 gap-0"
    >
      <SheetHeader className="px-5 py-3.5 pr-12 border-b border-border/70 flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2 min-w-0">
          <SheetTitle className="text-sm font-semibold font-mono truncate">
            订单 #{order.id}
          </SheetTitle>
          <StatusBadge tone={getOrderStatusTone(order)}>{getOrderStatusLabel(order)}</StatusBadge>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <SimpleTooltip content="上一单">
            <Button
              variant="outline"
              size="icon-xs"
              aria-label="上一单"
              disabled={!canPrev}
              onClick={() => {
                const target = allOrders[currentIdx - 1]
                if (target) onSelectOrder(target)
              }}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="下一单">
            <Button
              variant="outline"
              size="icon-xs"
              aria-label="下一单"
              disabled={!canNext}
              onClick={() => {
                const target = allOrders[currentIdx + 1]
                if (target) onSelectOrder(target)
              }}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      </SheetHeader>

      <ScrollArea className="flex-1 min-h-0 px-5 py-4">
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5 p-3 rounded-lg bg-muted/30 border border-border/60">
            <div>
              <span className="text-muted-foreground block text-[11px]">下单用户</span>
              <a
                href={`https://space.bilibili.com/${order.customer?.userId || ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                {order.customer?.name || '未知用户'}
                <ExternalLink className="size-3" />
              </a>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">消耗积分</span>
              <strong className="font-mono text-foreground">
                {Number(order.point.toFixed(1))}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">兑换数量</span>
              <strong className="font-mono text-foreground">{order.count} 件</strong>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">下单时间</span>
              <span className="text-foreground">{formatRelativeTime(order.createAt)}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-muted-foreground block">礼物快照</span>
            <GoodsCard
              goods={order.goods}
              isManage={false}
            />
          </div>

          {(order.selectedSubItems?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-muted-foreground block">已选款式</span>
              <div className="space-y-1">
                {order.selectedSubItems?.map((item) => (
                  <div
                    key={item.subItemId}
                    className="flex-between p-2 rounded bg-muted/40 text-xs"
                  >
                    <strong className="font-medium text-foreground">{item.nameSnapshot}</strong>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">x {item.quantity}</span>
                      <Badge
                        variant="secondary"
                        size="xs"
                        className="font-mono"
                      >
                        {item.priceSnapshot} 积分
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {order.remark && (
            <Alert>
              <AlertTitle>订单备注</AlertTitle>
              <AlertDescription className="text-muted-foreground">{order.remark}</AlertDescription>
            </Alert>
          )}

          <Alert className="bg-muted/40 border-border/80">
            <AlertTitle>状态说明</AlertTitle>
            <AlertDescription className="text-muted-foreground">
              {ORDER_STATUS_HINT[order.status]}
            </AlertDescription>
          </Alert>

          {order.type === GoodsTypes.Physical && (
            <>
              <Separator />
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted-foreground block">
                  收货地址
                </span>
                <div className="p-2.5 rounded-lg border border-border/60 bg-muted/20">
                  {order.goods.collectUrl ? (
                    <a
                      href={order.goods.collectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline text-xs"
                    >
                      通过站外链接收集
                    </a>
                  ) : order.address ? (
                    <div className="space-y-1 text-xs">
                      <div className="font-medium text-foreground">
                        {order.address.province} {order.address.city} {order.address.district}{' '}
                        {order.address.street}
                      </div>
                      <div className="text-muted-foreground">{order.address.address}</div>
                      <div className="text-muted-foreground font-mono">
                        {order.address.name} · {order.address.phone}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs italic text-muted-foreground">暂无地址</span>
                  )}
                </div>
              </div>

              {(order.status === PointOrderStatus.Pending ||
                order.status === PointOrderStatus.Shipped) && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <span className="text-[11px] font-medium text-muted-foreground block">
                      物流发货信息
                    </span>
                    <div className="flex flex-col gap-2 p-3 rounded-lg border border-border/60 bg-muted/20">
                      <Input
                        value={expressCompany}
                        onChange={(e) => setExpressCompany(e.target.value)}
                        placeholder="快递公司 (如: 顺丰速运)"
                      />
                      <Input
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="填写快递单号"
                        className="font-mono"
                      />
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() => void saveExpress(false)}
                        >
                          仅保存单号
                        </Button>
                        {order.status === PointOrderStatus.Pending && (
                          <Button
                            variant="brand"
                            disabled={busy}
                            onClick={() => void saveExpress(true)}
                          >
                            保存单号并发货
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </ScrollArea>

      <SheetFooter className="px-5 py-3 border-t border-border/70 bg-muted/20 flex-row justify-end gap-2">
        {prevStatus !== null && (
          <Popconfirm
            title={`确认将订单 #${order.id} 回退到「等待发货」？`}
            confirmText="确认回退"
            onConfirm={() => updateStatus(prevStatus)}
          >
            <Button
              variant="outline"
              disabled={busy}
            >
              回退到等待发货
            </Button>
          </Popconfirm>
        )}
        {nextStatus !== null && (
          <Popconfirm
            title={`确认更新订单 #${order.id} 状态？`}
            confirmText="确认"
            onConfirm={() => updateStatus(nextStatus)}
          >
            <Button
              variant="brand"
              disabled={busy}
            >
              {order.type === GoodsTypes.Virtual
                ? '完成订单'
                : order.status === PointOrderStatus.Pending
                  ? '确认发货'
                  : '完成订单'}
            </Button>
          </Popconfirm>
        )}
      </SheetFooter>
    </SheetContent>
  )
}
