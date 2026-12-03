import { unwrapOk } from '@vtsuru/api'
import {
  GoodsTypes,
  PointOrderStatus,
  type ResponsePointOrder2OwnerModel,
} from '@vtsuru/api/generated'
import {
  getApiPointGetOrders,
  postApiPointBatchUpdateOrderStatus,
  postApiPointServiceOrderOwnerUpdate,
} from '@vtsuru/api/generated/point'
import { transformImageUrl } from '@vtsuru/shared'
import {
  Badge,
  Button,
  Empty,
  Popconfirm,
  SimpleTooltip,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Check,
  ExternalLink,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Truck,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { hasAuthToken } from '../api'
import { INITIAL_REDEEMS } from '../demoStream'

const STATUS_LABELS: Record<number, string> = {
  [PointOrderStatus.Pending]: '待处理',
  [PointOrderStatus.Shipped]: '已发货',
  [PointOrderStatus.Completed]: '已完成',
  [PointOrderStatus.InProgress]: '进行中',
  [PointOrderStatus.Rejected]: '已拒绝',
  [PointOrderStatus.Cancelled]: '已取消',
}

const TYPE_LABELS: Record<number, string> = {
  [GoodsTypes.Physical]: '实物',
  [GoodsTypes.Virtual]: '虚拟',
  [GoodsTypes.Service]: '服务',
}

type DashboardPointOrder = Omit<ResponsePointOrder2OwnerModel, 'goods'> & {
  goods?: { id?: number; name?: string; images?: number[] } | null
}

function demoOrders(): DashboardPointOrder[] {
  return INITIAL_REDEEMS.map((r, idx) => ({
    id: idx + 1,
    point: r.costPoints,
    vTsuruId: idx + 1,
    type: GoodsTypes.Virtual,
    customer: {
      id: idx + 1,
      userId: 102400 + idx,
      openId: `demo-open-${idx + 1}`,
      name: r.username,
      createAt: r.createdAt,
    },
    goods: {
      id: idx + 1,
      name: r.rewardName,
      images: [],
    },
    count: 1,
    createAt: r.createdAt,
    status: r.fulfilled ? PointOrderStatus.Completed : PointOrderStatus.Pending,
  }))
}

export function PointRedeemPanel({
  isDemoMode,
  onNavigateManage,
}: {
  isDemoMode: boolean
  onNavigateManage?: (path: string) => void
}) {
  const [orders, setOrders] = useState<DashboardPointOrder[]>(() =>
    isDemoMode ? demoOrders() : [],
  )
  const [filterMode, setFilterMode] = useState<'pending' | 'all'>('pending')
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)

  const isLocalOffline = isDemoMode || !hasAuthToken()

  const refresh = useCallback(async () => {
    if (isLocalOffline) return
    setLoading(true)
    try {
      const list = unwrapOk(await getApiPointGetOrders())
      const sorted = Array.isArray(list) ? list.toSorted((a, b) => b.createAt - a.createAt) : []
      setOrders(sorted)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取积分兑换订单失败')
    } finally {
      setLoading(false)
    }
  }, [isLocalOffline])

  useEffect(() => {
    if (isLocalOffline) return
    const timer = window.setTimeout(() => void refresh(), 0)
    const interval = window.setInterval(() => void refresh(), 45_000)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(interval)
    }
  }, [isLocalOffline, refresh])

  const pendingOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status === PointOrderStatus.Pending || o.status === PointOrderStatus.InProgress,
      ),
    [orders],
  )

  const visibleOrders = useMemo(
    () => (filterMode === 'pending' ? pendingOrders : orders),
    [filterMode, orders, pendingOrders],
  )

  const handleAction = async (
    order: DashboardPointOrder,
    status: PointOrderStatus,
    reason?: string,
  ) => {
    if (busyId !== null) return
    if (isLocalOffline) {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status } : o)))
      toast.success(`订单已更新为「${STATUS_LABELS[status] ?? '已处理'}」`)
      return
    }
    setBusyId(order.id)
    try {
      if (order.type === GoodsTypes.Service) {
        unwrapOk(
          await postApiPointServiceOrderOwnerUpdate({
            orderId: order.id,
            status,
            reason,
          }),
        )
      } else {
        unwrapOk(
          await postApiPointBatchUpdateOrderStatus({
            orderIds: [order.id],
            status,
          }),
        )
      }
      toast.success(`订单已更新为「${STATUS_LABELS[status] ?? '已处理'}」`)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新订单失败')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 text-xs">
      <div className="flex-between gap-1.5">
        <Tabs
          value={filterMode}
          onValueChange={(v) => setFilterMode(v as 'pending' | 'all')}
          className="flex-1"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="pending">待处理 ({pendingOrders.length})</TabsTrigger>
            <TabsTrigger value="all">全部 ({orders.length})</TabsTrigger>
          </TabsList>
        </Tabs>

        {!isLocalOffline && (
          <SimpleTooltip content="刷新积分订单">
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => void refresh()}
              aria-label="刷新积分订单"
            >
              <RefreshCw className={cn(loading && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
        )}
        <SimpleTooltip content="打开积分商城管理">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() =>
              onNavigateManage
                ? onNavigateManage('/manage/point')
                : window.open('/manage/point', '_blank', 'noopener,noreferrer')
            }
            aria-label="打开积分商城管理"
          >
            <ExternalLink />
          </Button>
        </SimpleTooltip>
      </div>

      <div className="scrollbar-thin flex-1 space-y-1.5 overflow-y-auto">
        {visibleOrders.length === 0 ? (
          <Empty
            icon={<ShoppingBag className="size-5" />}
            title={filterMode === 'pending' ? '暂无待核销兑换订单' : '暂无兑换记录'}
          />
        ) : (
          visibleOrders.map((order) => {
            const avatarSrc = order.customer?.avatar
              ? transformImageUrl(order.customer.avatar, '48w')
              : ''
            const ts = order.createAt < 1e12 ? order.createAt * 1000 : order.createAt
            const canOperate =
              order.status === PointOrderStatus.Pending ||
              order.status === PointOrderStatus.InProgress ||
              order.status === PointOrderStatus.Shipped

            return (
              <div
                key={order.id}
                className="space-y-1.5 rounded-md border border-border bg-card/70 p-2"
              >
                <div className="flex items-start gap-2">
                  {avatarSrc && (
                    <img
                      src={avatarSrc}
                      alt={order.customer?.name ?? ''}
                      referrerPolicy="no-referrer"
                      className="mt-0.5 size-6 shrink-0 rounded-full object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="truncate font-semibold text-foreground">
                        {order.goods?.name || '未知商品'}
                      </span>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        ×{order.count}
                      </span>
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {TYPE_LABELS[order.type] ?? '商品'}
                      </Badge>
                      <Badge
                        variant={
                          order.status === PointOrderStatus.Pending
                            ? 'warning'
                            : order.status === PointOrderStatus.Completed
                              ? 'success'
                              : 'outline'
                        }
                        size="xs"
                        className="ml-auto"
                      >
                        {STATUS_LABELS[order.status] ?? order.status}
                      </Badge>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                      <span className="truncate">
                        {order.customer?.name || `UID ${order.customer?.userId || '-'}`}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">{order.point} 积分</span>
                      <span>·</span>
                      <span className="tabular-nums">{dayjs(ts).format('MM-DD HH:mm')}</span>
                    </div>
                    {order.remark && (
                      <div className="mt-1 break-words rounded bg-muted/60 px-1.5 py-1 text-[11px] text-foreground/90">
                        备注：{order.remark}
                      </div>
                    )}
                  </div>
                </div>

                {canOperate && (
                  <div className="flex items-center justify-end gap-1 border-t border-border/60 pt-1">
                    {order.type === GoodsTypes.Service ? (
                      <>
                        {order.status === PointOrderStatus.Pending && (
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={busyId === order.id}
                            onClick={() => void handleAction(order, PointOrderStatus.InProgress)}
                          >
                            接单
                          </Button>
                        )}
                        <Button
                          size="xs"
                          variant="brand"
                          disabled={busyId === order.id}
                          onClick={() => void handleAction(order, PointOrderStatus.Completed)}
                        >
                          <Check />
                          完成核销
                        </Button>
                        <Popconfirm
                          title="确定取消该订单并退还积分给观众？"
                          onConfirm={() =>
                            void handleAction(
                              order,
                              order.status === PointOrderStatus.Pending
                                ? PointOrderStatus.Rejected
                                : PointOrderStatus.Cancelled,
                              '中控台退回积分',
                            )
                          }
                        >
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={busyId === order.id}
                          >
                            <RotateCcw className="text-destructive" />
                            退分
                          </Button>
                        </Popconfirm>
                      </>
                    ) : (
                      <>
                        {order.type === GoodsTypes.Physical &&
                          order.status === PointOrderStatus.Pending && (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={busyId === order.id}
                              onClick={() => void handleAction(order, PointOrderStatus.Shipped)}
                            >
                              <Truck />
                              标记发货
                            </Button>
                          )}
                        <Button
                          size="xs"
                          variant="brand"
                          disabled={busyId === order.id}
                          onClick={() => void handleAction(order, PointOrderStatus.Completed)}
                        >
                          <PackageCheck />
                          核销完成
                        </Button>
                        {order.status === PointOrderStatus.Pending && (
                          <Popconfirm
                            title="确定取消该订单并退还积分给观众？"
                            onConfirm={() => void handleAction(order, PointOrderStatus.Cancelled)}
                          >
                            <Button
                              size="xs"
                              variant="ghost"
                              disabled={busyId === order.id}
                            >
                              <RotateCcw className="text-destructive" />
                              退分
                            </Button>
                          </Popconfirm>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
