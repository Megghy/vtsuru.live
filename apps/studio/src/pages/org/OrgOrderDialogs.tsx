import { ServiceTimelineType } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  FormField,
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
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
  Send,
  XCircle,
} from 'lucide-react'
import { useState } from 'react'

import { GoodsCard } from '../manage/point/GoodsCard'
import { getOrderStatusLabel, getOrderStatusTone } from '../manage/point/PointOrderDetailSheet'
import {
  formatDateTime,
  formatRelativeTime,
  GoodsTypes,
  normalizeTs,
  PointOrderStatus,
  ServiceTimelineActor,
  type ResponsePointOrder2OwnerModel,
  type ServiceField,
} from '../manage/point/types'
import { orgUpdateOrderExpress, orgUpdateOrdersStatus, orgUpdateServiceOrder } from './api'

export function OrgOrderDetailSheet({
  open,
  onOpenChange,
  orgId,
  order,
  allOrders,
  isDemoMode,
  onSelectOrder,
  onOrderUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orgId: number
  order: ResponsePointOrder2OwnerModel | null
  allOrders: ResponsePointOrder2OwnerModel[]
  isDemoMode: boolean
  onSelectOrder: (order: ResponsePointOrder2OwnerModel) => void
  onOrderUpdated: (updated: ResponsePointOrder2OwnerModel) => void
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && order ? (
        <OrgOrderDetailBody
          key={`${order.id}:${order.expressCompany ?? ''}:${order.trackingNumber ?? ''}`}
          orgId={orgId}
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

function OrgOrderDetailBody({
  orgId,
  order,
  allOrders,
  isDemoMode,
  onSelectOrder,
  onOrderUpdated,
}: {
  orgId: number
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
        await orgUpdateOrdersStatus(orgId, {
          orderIds: [order.id],
          status,
        })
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
        await orgUpdateOrderExpress(orgId, {
          orderId: order.id,
          trackingNumber: tn,
          expressCompany: company || null,
        })
        if (andMarkShipped && order.status === PointOrderStatus.Pending) {
          await orgUpdateOrdersStatus(orgId, {
            orderIds: [order.id],
            status: PointOrderStatus.Shipped,
          })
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

          {order.remark ? (
            <Alert>
              <AlertTitle>订单备注</AlertTitle>
              <AlertDescription className="text-muted-foreground">{order.remark}</AlertDescription>
            </Alert>
          ) : null}

          {order.type === GoodsTypes.Physical ? (
            <>
              <Separator />
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted-foreground block">
                  收货地址
                </span>
                <div className="p-2.5 rounded-lg border border-border/60 bg-muted/20">
                  {order.address ? (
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

              {order.status === PointOrderStatus.Pending ||
              order.status === PointOrderStatus.Shipped ? (
                <div className="space-y-2 p-3 rounded-lg border border-border/60 bg-muted/20">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    物流发货信息
                  </span>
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
                    {order.status === PointOrderStatus.Pending ? (
                      <Button
                        variant="brand"
                        disabled={busy}
                        onClick={() => void saveExpress(true)}
                      >
                        保存单号并发货
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </ScrollArea>

      <SheetFooter className="px-5 py-3 border-t border-border/70 bg-muted/20 flex-row justify-end gap-2">
        {prevStatus !== null ? (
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
        ) : null}
        {nextStatus !== null ? (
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
        ) : null}
      </SheetFooter>
    </SheetContent>
  )
}

function formatAppointmentInput(raw?: number | string | null): string {
  const ts = normalizeTs(raw)
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function OrgServiceOrderDialog({
  open,
  onOpenChange,
  orgId,
  order,
  isDemoMode,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orgId: number
  order: ResponsePointOrder2OwnerModel | null
  isDemoMode: boolean
  onUpdated: (updated: ResponsePointOrder2OwnerModel) => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && order ? (
        <OrgServiceOrderDialogBody
          key={order.id}
          orgId={orgId}
          order={order}
          isDemoMode={isDemoMode}
          onUpdated={onUpdated}
        />
      ) : null}
    </Dialog>
  )
}

function OrgServiceOrderDialogBody({
  orgId,
  order,
  isDemoMode,
  onUpdated,
}: {
  orgId: number
  order: ResponsePointOrder2OwnerModel
  isDemoMode: boolean
  onUpdated: (updated: ResponsePointOrder2OwnerModel) => void
}) {
  const [current, setCurrent] = useState<ResponsePointOrder2OwnerModel>(order)
  const [actionLoading, setActionLoading] = useState(false)
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [deliveryUrl, setDeliveryUrl] = useState(order.serviceData?.deliveryUrl ?? '')
  const [appointmentAt, setAppointmentAt] = useState(() =>
    formatAppointmentInput(order.serviceData?.appointmentAt),
  )

  const serviceData = current.serviceData
  const fields: ServiceField[] = current.goods.serviceConfig?.fields ?? []
  const answerMap = new Map((serviceData?.answers ?? []).map((a) => [a.fieldId, a]))
  const canMessage =
    current.status === PointOrderStatus.Pending || current.status === PointOrderStatus.InProgress

  const displayAnswer = (value: string | string[] | undefined) => {
    if (Array.isArray(value)) return value.length ? value.join('、') : '未填写'
    return value || '未填写'
  }

  const applyUpdate = async (status?: PointOrderStatus) => {
    if (
      (status === PointOrderStatus.Rejected || status === PointOrderStatus.Cancelled) &&
      !reason.trim()
    ) {
      toast.warning('请填写取消或拒绝原因')
      return
    }
    setActionLoading(true)
    try {
      const appointmentTs = appointmentAt
        ? Math.floor(new Date(appointmentAt).getTime() / 1000)
        : undefined
      let updated: ResponsePointOrder2OwnerModel
      if (isDemoMode) {
        const nextTimeline = [...(serviceData?.timeline ?? [])]
        if (note.trim()) {
          nextTimeline.push({
            id: `t-${Date.now()}`,
            actor: ServiceTimelineActor.Owner,
            type: ServiceTimelineType.Message,
            message: note.trim(),
            createdAt: new Date().toISOString(),
          })
        }
        updated = {
          ...current,
          status: status ?? current.status,
          updateAt: Date.now(),
          serviceData: {
            answers: serviceData?.answers ?? [],
            appointmentAt: appointmentAt ? new Date(appointmentAt).toISOString() : null,
            deliveryUrl: deliveryUrl.trim() || null,
            cancelReason: reason.trim() || serviceData?.cancelReason || null,
            timeline: nextTimeline,
          },
        }
      } else {
        updated = await orgUpdateServiceOrder(orgId, {
          orderId: current.id,
          ...(status === undefined ? {} : { status }),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(appointmentTs ? { appointmentAt: appointmentTs } : {}),
          ...(deliveryUrl.trim() ? { deliveryUrl: deliveryUrl.trim() } : {}),
          ...(note.trim() ? { message: note.trim() } : {}),
        })
      }
      setCurrent(updated)
      setAppointmentAt(formatAppointmentInput(updated.serviceData?.appointmentAt))
      setDeliveryUrl(updated.serviceData?.deliveryUrl ?? '')
      setNote('')
      setReason('')
      onUpdated(updated)
      toast.success('服务订单已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新服务订单失败')
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col p-4 gap-3">
      <DialogHeader className="pb-2 border-b border-border/60">
        <DialogTitle className="text-sm font-semibold">服务订单 #{current.id}</DialogTitle>
      </DialogHeader>

      <ScrollArea className="flex-1 min-h-0 pr-2">
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-lg border border-border/80 bg-muted/20">
            <div>
              <span className="text-muted-foreground block text-[11px]">下单观众</span>
              <strong className="text-foreground">{current.customer?.name || '未知'}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">兑换时间</span>
              <span className="text-foreground">{formatDateTime(current.createAt)}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">使用积分</span>
              <strong className="font-mono text-primary">{Number(current.point.toFixed(1))}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">状态</span>
              <StatusBadge tone={getOrderStatusTone(current)}>
                {getOrderStatusLabel(current)}
              </StatusBadge>
            </div>
          </div>

          {serviceData?.cancelReason ? (
            <Alert variant="destructive">
              <AlertTitle>处理原因</AlertTitle>
              <AlertDescription>{serviceData.cancelReason}</AlertDescription>
            </Alert>
          ) : null}

          <div className="p-3 rounded-lg border border-border/80 bg-background space-y-2">
            <strong className="text-sm font-semibold text-foreground block">
              {current.goods.name}
            </strong>
            {fields.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/50">
                {fields.map((field) => (
                  <div
                    key={field.id}
                    className="space-y-0.5"
                  >
                    <span className="text-muted-foreground text-[11px] block">{field.label}</span>
                    <strong className="text-foreground">
                      {displayAnswer(answerMap.get(field.id)?.value)}
                    </strong>
                  </div>
                ))}
              </div>
            ) : (serviceData?.answers?.length ?? 0) > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/50">
                {serviceData?.answers.map((ans) => (
                  <div
                    key={ans.fieldId}
                    className="space-y-0.5"
                  >
                    <span className="text-muted-foreground text-[11px] block">{ans.label}</span>
                    <strong className="text-foreground">{displayAnswer(ans.value)}</strong>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="p-3 rounded-lg border border-border/80 bg-background space-y-3">
            <FormField label="预约时间">
              {canMessage ? (
                <Input
                  type="datetime-local"
                  value={appointmentAt}
                  onChange={(e) => setAppointmentAt(e.target.value)}
                  className="font-mono max-w-xs"
                />
              ) : (
                <span className="text-foreground">
                  {serviceData?.appointmentAt
                    ? formatDateTime(serviceData.appointmentAt)
                    : '尚未安排'}
                </span>
              )}
            </FormField>

            <FormField label="交付链接">
              {canMessage ? (
                <Input
                  value={deliveryUrl}
                  onChange={(e) => setDeliveryUrl(e.target.value)}
                  placeholder="可选，填写外部交付链接"
                />
              ) : serviceData?.deliveryUrl ? (
                <a
                  href={serviceData.deliveryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <Link2 className="size-3.5" />
                  打开交付链接
                </a>
              ) : (
                <span className="text-muted-foreground">尚未提供</span>
              )}
            </FormField>

            {canMessage ? (
              <Button
                variant="outline"
                disabled={actionLoading}
                onClick={() => void applyUpdate()}
              >
                保存安排与交付信息
              </Button>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">沟通记录</span>
              <Separator className="flex-1" />
            </div>
            {(serviceData?.timeline?.length ?? 0) > 0 ? (
              <div className="space-y-2 pl-2 border-l-2 border-border/80">
                {serviceData?.timeline.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-0.5"
                  >
                    <div className="flex items-center gap-2 text-muted-foreground text-[11px]">
                      <strong className="text-foreground">
                        {item.actor === ServiceTimelineActor.Buyer
                          ? '买家'
                          : item.actor === ServiceTimelineActor.Owner
                            ? '创作者'
                            : '系统'}
                      </strong>
                      <span>{formatDateTime(item.createdAt)}</span>
                    </div>
                    <p className="text-foreground m-0 leading-relaxed">{item.message}</p>
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-muted-foreground block">暂无沟通记录</span>
            )}

            {canMessage ? (
              <div className="space-y-2 pt-2">
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="补充留言、需求确认或进度说明..."
                  className="resize-none"
                />
                <div className="flex justify-end">
                  <Button
                    disabled={actionLoading || !note.trim()}
                    onClick={() => void applyUpdate()}
                  >
                    <Send className="size-3.5" />
                    发送留言
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          {canMessage ? (
            <div className="space-y-2 pt-2 border-t border-border/60">
              <span className="font-semibold text-foreground block">订单处理</span>
              <Textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="取消或拒绝原因（拒绝/取消时必填）"
                className="resize-none"
              />
              <div className="flex items-center justify-end gap-2 flex-wrap">
                {current.status === PointOrderStatus.Pending ? (
                  <>
                    <Button
                      variant="brand"
                      disabled={actionLoading}
                      onClick={() => void applyUpdate(PointOrderStatus.InProgress)}
                    >
                      <CheckCircle2 className="size-3.5" />
                      接单
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={actionLoading}
                      onClick={() => void applyUpdate(PointOrderStatus.Rejected)}
                    >
                      <XCircle className="size-3.5" />
                      拒绝并退回积分
                    </Button>
                  </>
                ) : null}
                {current.status === PointOrderStatus.InProgress ? (
                  <>
                    <Button
                      variant="brand"
                      disabled={actionLoading}
                      onClick={() => void applyUpdate(PointOrderStatus.Completed)}
                    >
                      <CheckCircle2 className="size-3.5" />
                      标记完成
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={actionLoading}
                      onClick={() => void applyUpdate(PointOrderStatus.Cancelled)}
                    >
                      <XCircle className="size-3.5" />
                      取消并退回积分
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </ScrollArea>
    </DialogContent>
  )
}
