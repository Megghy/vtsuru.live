import { useQuery } from '@tanstack/react-query'
import type { GetApiPointServiceOrderUserParams } from '@vtsuru/api/generated'
import {
  PointOrderStatus,
  ServiceTimelineActor,
  ServiceTimelineType,
  type ResponsePointOrder2UserModel,
  type ServiceAnswer,
  type ServiceField,
  type ServiceUserUpdateRequest,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  ScrollArea,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Spin,
  StatusBadge,
  Textarea,
  toast,
  type StatusTone,
} from '@vtsuru/ui'
import { ExternalLink, RefreshCw, Send, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'

import { biliGet, biliPost } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage, formatFullDateTime } from './userCenterApi'

const SERVICE_STATUS_META: Record<
  PointOrderStatus,
  { label: string; tone: StatusTone; hint: string }
> = {
  [PointOrderStatus.Pending]: {
    label: '待接单',
    tone: 'warning',
    hint: '需求已提交，等待创作者确认。',
  },
  [PointOrderStatus.Shipped]: {
    label: '已发货',
    tone: 'info',
    hint: '订单已发货。',
  },
  [PointOrderStatus.Completed]: {
    label: '已完成',
    tone: 'success',
    hint: '服务已完成。',
  },
  [PointOrderStatus.InProgress]: {
    label: '进行中',
    tone: 'info',
    hint: '创作者已接单，正在安排或制作。',
  },
  [PointOrderStatus.Rejected]: {
    label: '已拒绝',
    tone: 'danger',
    hint: '创作者无法承接，积分已退回。',
  },
  [PointOrderStatus.Cancelled]: {
    label: '已取消',
    tone: 'neutral',
    hint: '订单已取消，符合条件的积分已退回。',
  },
}

const ACTOR_LABEL: Record<ServiceTimelineActor, string> = {
  [ServiceTimelineActor.Buyer]: '买家',
  [ServiceTimelineActor.Owner]: '创作者',
  [ServiceTimelineActor.System]: '系统',
}

function displayAnswer(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value.length ? value.join('、') : '未填写'
  return value || '未填写'
}

function ServiceOrderDrawerBody({
  order,
  onUpdated,
}: {
  order: ResponsePointOrder2UserModel
  onUpdated: (updated: ResponsePointOrder2UserModel) => void
}) {
  const { account, isDemoMode } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [overrideOrder, setOverrideOrder] = useState<ResponsePointOrder2UserModel | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [messageText, setMessageText] = useState('')
  const [cancelReason, setCancelReason] = useState('')

  const detailQuery = useQuery({
    queryKey: ['user-center', 'service-order', order.id, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return order
      return biliGet<ResponsePointOrder2UserModel>(
        '/api/point/service-order/user',
        { params: { id: order.id } satisfies GetApiPointServiceOrderUserParams },
        hasStationSession,
      )
    },
    staleTime: 10_000,
  })

  const current = overrideOrder ?? detailQuery.data ?? order

  const fields = useMemo<ServiceField[]>(() => current.goods.serviceConfig?.fields ?? [], [current])
  const answersMap = useMemo(() => {
    const map = new Map<string, ServiceAnswer>()
    for (const ans of current.serviceData?.answers ?? []) {
      map.set(ans.fieldId, ans)
    }
    return map
  }, [current])

  const applyBuyerUpdate = async (cancel: boolean) => {
    if (cancel && !cancelReason.trim()) {
      toast.warning('请填写取消原因')
      return
    }
    if (!cancel && !messageText.trim()) {
      toast.warning('请输入留言内容')
      return
    }

    setActionLoading(true)
    try {
      if (isDemoMode) {
        const nextTimeline = [...(current.serviceData?.timeline ?? [])]
        if (messageText.trim()) {
          nextTimeline.push({
            id: `msg-${Date.now()}`,
            actor: ServiceTimelineActor.Buyer,
            type: ServiceTimelineType.Message,
            message: messageText.trim(),
            createdAt: new Date().toISOString(),
          })
        }
        if (cancel) {
          nextTimeline.push({
            id: `cancel-${Date.now()}`,
            actor: ServiceTimelineActor.Buyer,
            type: ServiceTimelineType.Status,
            message: `买家取消订单：${cancelReason.trim()}`,
            createdAt: new Date().toISOString(),
          })
        }
        const updated: ResponsePointOrder2UserModel = {
          ...current,
          status: cancel ? PointOrderStatus.Cancelled : current.status,
          serviceData: {
            answers: current.serviceData?.answers ?? [],
            appointmentAt: current.serviceData?.appointmentAt,
            deliveryUrl: current.serviceData?.deliveryUrl,
            cancelReason: cancel ? cancelReason.trim() : current.serviceData?.cancelReason,
            refundedAt: cancel ? new Date().toISOString() : current.serviceData?.refundedAt,
            refundHistoryId: current.serviceData?.refundHistoryId,
            timeline: nextTimeline,
          },
        }
        setOverrideOrder(updated)
        setMessageText('')
        setCancelReason('')
        onUpdated(updated)
        toast.success(cancel ? '订单已取消，积分将按规则退回' : '留言已发送')
        return
      }

      const payload: ServiceUserUpdateRequest = {
        orderId: current.id,
        cancel,
        ...(cancel ? { reason: cancelReason.trim() } : {}),
        ...(messageText.trim() ? { message: messageText.trim() } : {}),
      }
      const updated = await biliPost<ResponsePointOrder2UserModel>(
        '/api/point/service-order/user/update',
        payload satisfies ServiceUserUpdateRequest,
        undefined,
        hasStationSession,
      )
      setOverrideOrder(updated)
      setMessageText('')
      setCancelReason('')
      onUpdated(updated)
      toast.success(cancel ? '订单已取消，积分将按规则退回' : '留言已发送')
    } catch (err) {
      toast.error(`更新失败：${extractErrorMessage(err)}`)
    } finally {
      setActionLoading(false)
    }
  }

  const meta = SERVICE_STATUS_META[current.status]
  const canMessage =
    current.status === PointOrderStatus.Pending || current.status === PointOrderStatus.InProgress
  const canBuyerCancel = current.status === PointOrderStatus.Pending

  return (
    <>
      <SheetHeader className="px-5 py-4 border-b border-border/60">
        <SheetTitle className="flex items-center gap-2">
          <span>服务订单详情</span>
          <span className="font-mono text-xs text-muted-foreground">#{current.id}</span>
        </SheetTitle>
        <SheetDescription>查看服务预约进度、创作者交付信息并与创作者沟通。</SheetDescription>
      </SheetHeader>

      <ScrollArea className="flex-1 min-h-0 px-5 py-4">
        {detailQuery.isPending && !overrideOrder ? (
          <div className="py-16 flex-center">
            <Spin label="正在加载服务订单..." />
          </div>
        ) : detailQuery.isError ? (
          <div className="space-y-3 py-6">
            <Alert variant="destructive">
              <AlertTitle>服务订单加载失败</AlertTitle>
              <AlertDescription>{extractErrorMessage(detailQuery.error)}</AlertDescription>
            </Alert>
            <Button
              variant="outline"
              onClick={() => void detailQuery.refetch()}
            >
              <RefreshCw className="size-3.5" />
              重试
            </Button>
          </div>
        ) : (
          <div className="space-y-4 text-xs pb-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg border border-border/80 bg-muted/20">
              <div>
                <span className="text-muted-foreground block mb-0.5">订单号</span>
                <strong className="font-mono text-foreground">#{current.id}</strong>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">兑换时间</span>
                <span className="text-foreground">{formatFullDateTime(current.createAt)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">消耗积分</span>
                <strong className="font-mono text-foreground">
                  {Number(current.point.toFixed(1))}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground block mb-0.5">状态</span>
                <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
              </div>
            </div>

            <Alert>
              <AlertDescription className="text-xs text-muted-foreground">
                {meta.hint}
              </AlertDescription>
            </Alert>

            {current.serviceData?.cancelReason ? (
              <Alert variant="destructive">
                <AlertTitle>处理原因</AlertTitle>
                <AlertDescription className="text-xs">
                  {current.serviceData.cancelReason}
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">服务与需求快照</span>
                <Separator className="flex-1" />
              </div>
              <div className="p-3 rounded-lg border border-border/80 bg-card space-y-2">
                <strong className="text-sm font-semibold text-foreground block">
                  {current.goods.name}
                </strong>
                {current.goods.serviceConfig?.rules ? (
                  <p className="text-muted-foreground leading-relaxed">
                    规则：{current.goods.serviceConfig.rules}
                  </p>
                ) : null}
                {current.goods.serviceConfig?.estimatedDays ? (
                  <span className="text-muted-foreground block">
                    预计周期：{current.goods.serviceConfig.estimatedDays} 天
                  </span>
                ) : null}

                {fields.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/50">
                    {fields.map((field) => (
                      <div
                        key={field.id}
                        className="space-y-0.5"
                      >
                        <span className="text-muted-foreground block">{field.label}</span>
                        <strong className="text-foreground">
                          {displayAnswer(answersMap.get(field.id)?.value)}
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : current.serviceData?.answers?.length ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border/50">
                    {current.serviceData.answers.map((ans) => (
                      <div
                        key={ans.fieldId}
                        className="space-y-0.5"
                      >
                        <span className="text-muted-foreground block">{ans.label}</span>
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
              <div className="p-3 rounded-lg border border-border/80 bg-card space-y-2.5">
                <div>
                  <span className="text-muted-foreground block mb-0.5">预约时间</span>
                  {current.serviceData?.appointmentAt ? (
                    <span className="text-foreground font-mono">
                      {formatFullDateTime(current.serviceData.appointmentAt)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">尚未安排</span>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground block mb-0.5">交付链接</span>
                  {current.serviceData?.deliveryUrl ? (
                    <Button
                      variant="link"
                      className="h-auto p-0 text-xs"
                      onClick={() =>
                        window.open(
                          current.serviceData?.deliveryUrl ?? '',
                          '_blank',
                          'noopener,noreferrer',
                        )
                      }
                    >
                      <ExternalLink className="size-3.5" />
                      打开交付链接
                    </Button>
                  ) : (
                    <span className="text-muted-foreground">尚未提供</span>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">沟通记录</span>
                <Separator className="flex-1" />
              </div>
              {current.serviceData?.timeline?.length ? (
                <div className="space-y-2.5 pl-3 border-l-2 border-border">
                  {current.serviceData.timeline.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-0.5"
                    >
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <strong className="text-foreground">
                          {ACTOR_LABEL[item.actor] ?? '系统'}
                        </strong>
                        <span className="font-mono">{formatFullDateTime(item.createdAt)}</span>
                      </div>
                      <p className="text-foreground leading-relaxed whitespace-pre-wrap">
                        {item.message}
                      </p>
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
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder="补充留言、需求确认或进度说明..."
                    className="resize-none"
                  />
                  <div className="flex justify-end">
                    <Button
                      variant="brand"
                      disabled={actionLoading || !messageText.trim()}
                      onClick={() => void applyBuyerUpdate(false)}
                    >
                      <Send className="size-3.5" />
                      发送留言
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            {canBuyerCancel ? (
              <div className="space-y-2 pt-3 border-t border-border/60">
                <span className="font-semibold text-foreground block">订单操作</span>
                <Textarea
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="如需取消订单，请填写取消原因（必填）"
                  className="resize-none"
                />
                <div className="flex justify-end">
                  <Button
                    variant="destructive"
                    disabled={actionLoading}
                    onClick={() => void applyBuyerUpdate(true)}
                  >
                    <XCircle className="size-3.5" />
                    取消订单并退回积分
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </ScrollArea>
    </>
  )
}

export function ServiceOrderDrawer({
  open,
  onOpenChange,
  order,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: ResponsePointOrder2UserModel | null
  onUpdated: (updated: ResponsePointOrder2UserModel) => void
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl p-0 flex flex-col gap-0"
      >
        {open && order ? (
          <ServiceOrderDrawerBody
            key={order.id}
            order={order}
            onUpdated={onUpdated}
          />
        ) : (
          <div className="p-6">
            <Empty title="没有可查看的服务订单" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
