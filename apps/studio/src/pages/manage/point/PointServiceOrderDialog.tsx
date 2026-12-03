import type {
  GetApiPointServiceOrderOwnerParams,
  ServiceOwnerUpdateRequest,
} from '@vtsuru/api/generated'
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
  ScrollArea,
  Separator,
  Spin,
  StatusBadge,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { CheckCircle2, Link2, Send, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { getOrderStatusLabel, getOrderStatusTone } from './PointOrderDetailSheet'
import {
  formatDateTime,
  GoodsTypes,
  normalizeTs,
  PointOrderStatus,
  ServiceTimelineActor,
  type ResponsePointOrder2OwnerModel,
  type ServiceField,
} from './types'

interface ServiceOrderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: ResponsePointOrder2OwnerModel | null
  isDemoMode: boolean
  onUpdated: (updated: ResponsePointOrder2OwnerModel) => void
}

function formatAppointmentInput(raw?: number | string | null): string {
  const ts = normalizeTs(raw)
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ServiceOrderDialog({
  open,
  onOpenChange,
  order,
  isDemoMode,
  onUpdated,
}: ServiceOrderDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {open && order ? (
        <ServiceOrderDialogBody
          key={order.id}
          order={order}
          isDemoMode={isDemoMode}
          onUpdated={onUpdated}
        />
      ) : null}
    </Dialog>
  )
}

function ServiceOrderDialogBody({
  order,
  isDemoMode,
  onUpdated,
}: {
  order: ResponsePointOrder2OwnerModel
  isDemoMode: boolean
  onUpdated: (updated: ResponsePointOrder2OwnerModel) => void
}) {
  const [current, setCurrent] = useState<ResponsePointOrder2OwnerModel>(order)
  const [loading, setLoading] = useState(!isDemoMode && order.type === GoodsTypes.Service)
  const [actionLoading, setActionLoading] = useState(false)
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [deliveryUrl, setDeliveryUrl] = useState(order.serviceData?.deliveryUrl ?? '')
  const [appointmentAt, setAppointmentAt] = useState(() =>
    formatAppointmentInput(order.serviceData?.appointmentAt),
  )

  useEffect(() => {
    if (isDemoMode || order.type !== GoodsTypes.Service) return
    let cancelled = false
    const fetchDetail = async () => {
      try {
        const detail = await studioGet<ResponsePointOrder2OwnerModel>(
          '/api/point/service-order/owner',
          { params: { id: order.id } satisfies GetApiPointServiceOrderOwnerParams },
        )
        if (cancelled) return
        setCurrent(detail)
        setAppointmentAt(formatAppointmentInput(detail.serviceData?.appointmentAt))
        setDeliveryUrl(detail.serviceData?.deliveryUrl ?? '')
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : '加载服务订单失败')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void fetchDetail()
    return () => {
      cancelled = true
    }
  }, [isDemoMode, order.id, order.type])

  const activeOrder = current
  const serviceData = activeOrder.serviceData
  const fields: ServiceField[] = activeOrder.goods.serviceConfig?.fields ?? []
  const answerMap = new Map((serviceData?.answers ?? []).map((a) => [a.fieldId, a]))

  const displayAnswer = (value: string | string[] | undefined) => {
    if (Array.isArray(value)) return value.length ? value.join('、') : '未填写'
    return value || '未填写'
  }

  const canMessage =
    activeOrder.status === PointOrderStatus.Pending ||
    activeOrder.status === PointOrderStatus.InProgress

  const applyOwner = async (status?: PointOrderStatus) => {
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
          ...activeOrder,
          status: status ?? activeOrder.status,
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
        updated = await studioPost<ResponsePointOrder2OwnerModel>(
          '/api/point/service-order/owner/update',
          {
            orderId: activeOrder.id,
            ...(status === undefined ? {} : { status }),
            ...(reason.trim() ? { reason: reason.trim() } : {}),
            ...(appointmentTs ? { appointmentAt: appointmentTs } : {}),
            ...(deliveryUrl.trim() ? { deliveryUrl: deliveryUrl.trim() } : {}),
            ...(note.trim() ? { message: note.trim() } : {}),
          } satisfies ServiceOwnerUpdateRequest,
        )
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
        <DialogTitle className="text-sm font-semibold">服务订单 #{activeOrder.id}</DialogTitle>
      </DialogHeader>

      <ScrollArea className="flex-1 min-h-0 pr-2">
        {loading ? (
          <div className="py-16 flex-center">
            <Spin />
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-lg border border-border/80 bg-muted/20">
              <div>
                <span className="text-muted-foreground block text-[11px]">下单观众</span>
                <strong className="text-foreground">{activeOrder.customer?.name || '未知'}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block text-[11px]">兑换时间</span>
                <span className="text-foreground">{formatDateTime(activeOrder.createAt)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-[11px]">使用积分</span>
                <strong className="font-mono text-primary">
                  {Number(activeOrder.point.toFixed(1))}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block text-[11px]">状态</span>
                <StatusBadge tone={getOrderStatusTone(activeOrder)}>
                  {getOrderStatusLabel(activeOrder)}
                </StatusBadge>
              </div>
            </div>

            {serviceData?.cancelReason && (
              <Alert variant="destructive">
                <AlertTitle>处理原因</AlertTitle>
                <AlertDescription>{serviceData.cancelReason}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">服务与需求快照</span>
                <Separator className="flex-1" />
              </div>
              <div className="p-3 rounded-lg border border-border/80 bg-background space-y-2">
                <strong className="text-sm font-semibold text-foreground block">
                  {activeOrder.goods.name}
                </strong>
                {activeOrder.goods.serviceConfig?.rules && (
                  <p className="text-muted-foreground leading-relaxed m-0">
                    规则：{activeOrder.goods.serviceConfig.rules}
                  </p>
                )}
                {fields.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/50">
                    {fields.map((field) => (
                      <div
                        key={field.id}
                        className="space-y-0.5"
                      >
                        <span className="text-muted-foreground text-[11px] block">
                          {field.label}
                        </span>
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
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">安排与交付</span>
                <Separator className="flex-1" />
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

                {canMessage && (
                  <Button
                    variant="outline"
                    disabled={actionLoading}
                    onClick={() => void applyOwner()}
                  >
                    保存安排与交付信息
                  </Button>
                )}
              </div>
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

              {canMessage && (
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
                      onClick={() => void applyOwner()}
                    >
                      <Send className="size-3.5" />
                      发送留言
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {canMessage && (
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
                  {activeOrder.status === PointOrderStatus.Pending && (
                    <>
                      <Button
                        variant="brand"
                        disabled={actionLoading}
                        onClick={() => void applyOwner(PointOrderStatus.InProgress)}
                      >
                        <CheckCircle2 className="size-3.5" />
                        接单
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={actionLoading}
                        onClick={() => void applyOwner(PointOrderStatus.Rejected)}
                      >
                        <XCircle className="size-3.5" />
                        拒绝并退回积分
                      </Button>
                    </>
                  )}
                  {activeOrder.status === PointOrderStatus.InProgress && (
                    <>
                      <Button
                        variant="brand"
                        disabled={actionLoading}
                        onClick={() => void applyOwner(PointOrderStatus.Completed)}
                      >
                        <CheckCircle2 className="size-3.5" />
                        标记完成
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={actionLoading}
                        onClick={() => void applyOwner(PointOrderStatus.Cancelled)}
                      >
                        <XCircle className="size-3.5" />
                        取消并退回积分
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </ScrollArea>
    </DialogContent>
  )
}
