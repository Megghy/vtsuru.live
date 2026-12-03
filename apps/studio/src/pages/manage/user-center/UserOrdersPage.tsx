import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { GetApiPointUserOrderAttachmentParams } from '@vtsuru/api/generated'
import {
  GoodsTypes,
  PointOrderStatus,
  type ResponsePointOrder2UserModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Empty,
  Input,
  PageHeader,
  ScrollArea,
  Separator,
  Spin,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
  type StatusTone,
} from '@vtsuru/ui'
import {
  Download,
  ExternalLink,
  Gift,
  Paperclip,
  Receipt,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { biliGet } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { ServiceOrderDrawer } from './ServiceOrderDrawer'
import {
  extractErrorMessage,
  formatFileSize,
  formatFullDateTime,
  formatRelativeTime,
  resolveSafeCollectUrl,
} from './userCenterApi'
import { AddressDisplay, PaginationBar } from './UserCenterPrimitives'
import { createDemoOrders } from './userDemoData'

const ORDER_STATUS_META: Record<PointOrderStatus, { label: string; tone: StatusTone }> = {
  [PointOrderStatus.Pending]: { label: '等待发货', tone: 'warning' },
  [PointOrderStatus.Shipped]: { label: '已发货', tone: 'info' },
  [PointOrderStatus.Completed]: { label: '已完成', tone: 'success' },
  [PointOrderStatus.InProgress]: { label: '进行中', tone: 'info' },
  [PointOrderStatus.Rejected]: { label: '已拒绝', tone: 'danger' },
  [PointOrderStatus.Cancelled]: { label: '已取消', tone: 'neutral' },
}

function getOrderStatusLabel(order: ResponsePointOrder2UserModel): string {
  if (order.type === GoodsTypes.Service && order.status === PointOrderStatus.Pending) {
    return '待接单'
  }
  return ORDER_STATUS_META[order.status].label
}

export function UserOrdersPage() {
  const navigate = useNavigate()
  const { account, biliAuth, isDemoMode, userUnclaimedGrantCount } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [demoOrders, setDemoOrders] = useState<ResponsePointOrder2UserModel[]>(createDemoOrders)
  const [keyword, setKeyword] = useState('')
  const [statusTab, setStatusTab] = useState<string>('all')
  const [page, setPage] = useState(1)
  const pageSize = 10

  const [detailOrder, setDetailOrder] = useState<ResponsePointOrder2UserModel | null>(null)
  const [serviceOrder, setServiceOrder] = useState<ResponsePointOrder2UserModel | null>(null)
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<number | null>(null)

  const ordersQuery = useQuery({
    queryKey: ['user-center', 'orders', account?.id ?? 0, biliAuth?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoOrders
      return biliGet<ResponsePointOrder2UserModel[]>(
        '/api/point/user/get-orders',
        undefined,
        hasStationSession,
      )
    },
    staleTime: 30_000,
  })

  const orders = useMemo(
    () => (isDemoMode ? demoOrders : (ordersQuery.data ?? [])),
    [isDemoMode, demoOrders, ordersQuery.data],
  )

  const filteredOrders = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const statusNum = statusTab === 'all' ? null : Number(statusTab)
    return orders.filter((order) => {
      const matchesStatus = statusNum === null || order.status === statusNum
      const matchesKeyword =
        !q || order.goods.name.toLowerCase().includes(q) || String(order.id).includes(q)
      return matchesStatus && matchesKeyword
    })
  }, [orders, keyword, statusTab])

  const pagedOrders = useMemo(
    () => filteredOrders.slice((page - 1) * pageSize, page * pageSize),
    [filteredOrders, page],
  )

  const stats = useMemo(() => {
    const pending = orders.filter((o) => o.status === PointOrderStatus.Pending).length
    const inProgress = orders.filter((o) => o.status === PointOrderStatus.InProgress).length
    const shipped = orders.filter((o) => o.status === PointOrderStatus.Shipped).length
    const completed = orders.filter((o) => o.status === PointOrderStatus.Completed).length
    const totalPoints = Number(orders.reduce((s, o) => s + o.point, 0).toFixed(1))
    return { pending, inProgress, shipped, completed, totalPoints }
  }, [orders])

  const openOrderDetail = (order: ResponsePointOrder2UserModel) => {
    if (order.type === GoodsTypes.Service) {
      setServiceOrder(order)
      return
    }
    setDetailOrder(order)
  }

  const handleDownloadAttachment = async (orderId: number, fileId: number) => {
    if (isDemoMode) {
      toast.info('演示模式下暂不提供真实文件下载')
      return
    }
    setDownloadingAttachmentId(fileId)
    try {
      const url = await biliGet<string>(
        '/api/point/user/order-attachment',
        { params: { orderId, fileId } satisfies GetApiPointUserOrderAttachmentParams },
        hasStationSession,
      )
      if (!url) throw new Error('未返回有效下载链接')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(`获取下载链接失败：${extractErrorMessage(err)}`)
    } finally {
      setDownloadingAttachmentId(null)
    }
  }

  const handleServiceOrderUpdated = (updated: ResponsePointOrder2UserModel) => {
    setServiceOrder(updated)
    if (isDemoMode) {
      setDemoOrders((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    } else {
      void ordersQuery.refetch()
    }
  }

  const safeCollectUrl = useMemo(
    () => resolveSafeCollectUrl(detailOrder?.goods?.collectUrl),
    [detailOrder],
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="我的订单"
        description="查看并跟踪你使用积分兑换或领取的实物礼物与互动服务。"
        actions={
          <Button
            variant="outline"
            disabled={ordersQuery.isFetching}
            onClick={() => void ordersQuery.refetch()}
          >
            <RefreshCw className={`size-3.5 ${ordersQuery.isFetching ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        }
      />

      {userUnclaimedGrantCount > 0 ? (
        <Alert className="flex-between gap-3 border-brand/40 bg-brand-soft/40">
          <div className="flex items-center gap-2 min-w-0">
            <Gift className="size-4 text-brand shrink-0" />
            <AlertDescription className="text-xs text-foreground">
              你有 <strong className="tabular-nums">{userUnclaimedGrantCount}</strong>{' '}
              份来自主播的待领取礼物，无需消耗积分即可直接领取。
            </AlertDescription>
          </div>
          <Button
            size="xs"
            variant="brand"
            className="shrink-0"
            onClick={() => void navigate({ to: '/manage/user/grants' })}
          >
            前往领取
          </Button>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatMetric
          label="全部订单"
          value={orders.length}
          icon={<Receipt className="size-3.5" />}
        />
        <StatMetric
          label="待处理"
          value={stats.pending}
        />
        <StatMetric
          label="服务进行中"
          value={stats.inProgress}
        />
        <StatMetric
          label="已发货"
          value={stats.shipped}
        />
        <StatMetric
          label="已完成"
          value={stats.completed}
        />
        <StatMetric
          label="消耗积分"
          value={stats.totalPoints.toLocaleString()}
        />
      </div>

      <SurfaceCard
        padding="md"
        className="space-y-3"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <Tabs
            value={statusTab}
            onValueChange={(val) => {
              setStatusTab(val || 'all')
              setPage(1)
            }}
          >
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="all">全部</TabsTrigger>
              <TabsTrigger value={String(PointOrderStatus.Pending)}>待处理</TabsTrigger>
              <TabsTrigger value={String(PointOrderStatus.InProgress)}>进行中</TabsTrigger>
              <TabsTrigger value={String(PointOrderStatus.Shipped)}>已发货</TabsTrigger>
              <TabsTrigger value={String(PointOrderStatus.Completed)}>已完成</TabsTrigger>
              <TabsTrigger value={String(PointOrderStatus.Rejected)}>已拒绝</TabsTrigger>
              <TabsTrigger value={String(PointOrderStatus.Cancelled)}>已取消</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  setPage(1)
                }}
                placeholder="搜索礼物名或订单号"
                className="pl-8"
              />
            </div>
            <span className="text-xs text-muted-foreground font-mono shrink-0">
              {filteredOrders.length} / {orders.length}
            </span>
          </div>
        </div>

        {ordersQuery.isPending ? (
          <div className="py-14 flex-center">
            <Spin label="正在加载订单记录..." />
          </div>
        ) : filteredOrders.length === 0 ? (
          <Empty
            icon={<Receipt className="size-7" />}
            title="暂无符合条件的订单记录"
            description="在主播频道使用积分兑换礼物或互动服务后，相关进度将在此展示。"
          />
        ) : (
          <>
            <div className="max-md:hidden overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24">订单号</TableHead>
                    <TableHead>礼物</TableHead>
                    <TableHead className="w-32">时间</TableHead>
                    <TableHead className="w-24">积分</TableHead>
                    <TableHead className="w-28">状态</TableHead>
                    <TableHead className="w-20 text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedOrders.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-muted-foreground">#{row.id}</TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <strong className="text-xs font-medium text-foreground">
                            {row.type === GoodsTypes.Service ? '服务 · ' : ''}
                            {row.goods.name}
                          </strong>
                          {row.selectedSubItems?.length ? (
                            <span className="text-xs text-muted-foreground truncate">
                              {row.selectedSubItems
                                .map((item) => `${item.nameSnapshot} × ${item.quantity}`)
                                .join(' / ')}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatRelativeTime(row.createAt)}
                      </TableCell>
                      <TableCell className="font-mono tabular-nums font-medium">
                        {Number(row.point.toFixed(1))}
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={ORDER_STATUS_META[row.status].tone}>
                          {getOrderStatusLabel(row)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => openOrderDetail(row)}
                        >
                          详情
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="hidden max-md:flex flex-col gap-2.5">
              {pagedOrders.map((order) => (
                <SurfaceCard
                  key={order.id}
                  padding="sm"
                  className="space-y-2"
                >
                  <div className="flex-between text-xs">
                    <span className="font-mono text-muted-foreground">#{order.id}</span>
                    <StatusBadge tone={ORDER_STATUS_META[order.status].tone}>
                      {getOrderStatusLabel(order)}
                    </StatusBadge>
                  </div>
                  <div className="text-sm font-medium text-foreground">{order.goods.name}</div>
                  {order.selectedSubItems?.length ? (
                    <div className="text-xs text-muted-foreground truncate">
                      {order.selectedSubItems
                        .map((item) => `${item.nameSnapshot} × ${item.quantity}`)
                        .join(' / ')}
                    </div>
                  ) : null}
                  <div className="flex-between pt-1.5 border-t border-border/50 text-xs">
                    <span className="text-muted-foreground">
                      {formatRelativeTime(order.createAt)} ·{' '}
                      <strong className="text-foreground font-mono">
                        {Number(order.point.toFixed(1))} 积分
                      </strong>
                    </span>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => openOrderDetail(order)}
                    >
                      查看详情
                    </Button>
                  </div>
                </SurfaceCard>
              ))}
            </div>

            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={filteredOrders.length}
              onPageChange={setPage}
            />
          </>
        )}
      </SurfaceCard>

      {/* 常规实物/虚拟订单详情弹窗 */}
      <Dialog
        open={Boolean(detailOrder)}
        onOpenChange={(open) => !open && setDetailOrder(null)}
      >
        <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>订单详情 #{detailOrder?.id}</DialogTitle>
          </DialogHeader>

          {detailOrder ? (
            <ScrollArea className="flex-1 min-h-0 pr-2">
              <div className="space-y-4 text-xs pb-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-muted/40">
                  <div>
                    <span className="text-muted-foreground block mb-0.5">订单号</span>
                    <strong className="font-mono text-foreground">#{detailOrder.id}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">兑换时间</span>
                    <span className="text-foreground">
                      {formatFullDateTime(detailOrder.createAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">使用积分</span>
                    <strong className="font-mono text-foreground">
                      {Number(detailOrder.point.toFixed(1))}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-0.5">当前状态</span>
                    <StatusBadge tone={ORDER_STATUS_META[detailOrder.status].tone}>
                      {getOrderStatusLabel(detailOrder)}
                    </StatusBadge>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-muted-foreground">礼物快照</span>
                    <Separator className="flex-1" />
                  </div>
                  <div className="p-3 rounded-lg border border-border bg-card flex items-start gap-3">
                    {detailOrder.goods.cover?.path ? (
                      <img
                        src={detailOrder.goods.cover.path}
                        alt={detailOrder.goods.name}
                        referrerPolicy="no-referrer"
                        className="size-12 rounded-md object-cover shrink-0 border border-border/60"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-semibold text-foreground">{detailOrder.goods.name}</div>
                      {detailOrder.goods.description ? (
                        <p className="text-muted-foreground">{detailOrder.goods.description}</p>
                      ) : null}
                    </div>
                  </div>
                </div>

                {detailOrder.selectedSubItems?.length ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-muted-foreground">已选款式与卡密</span>
                      <Separator className="flex-1" />
                    </div>
                    <div className="grid gap-2">
                      {detailOrder.selectedSubItems.map((sub) => (
                        <div
                          key={sub.subItemId}
                          className="p-2.5 rounded-md border border-border bg-card space-y-2"
                        >
                          <div className="flex-between gap-2">
                            <div className="flex items-center gap-2">
                              <strong className="text-foreground">{sub.nameSnapshot}</strong>
                              <span className="text-muted-foreground">× {sub.quantity}</span>
                            </div>
                            <Badge variant="secondary">{sub.priceSnapshot} 积分</Badge>
                          </div>
                          {sub.assignedVirtualKeys?.length ? (
                            <div className="p-2 rounded bg-muted/40 border border-border/60 flex-between gap-2">
                              <code className="font-mono break-all text-foreground">
                                {sub.assignedVirtualKeys.join(' / ')}
                              </code>
                              <CopyButton
                                text={sub.assignedVirtualKeys.join('\n')}
                                label="复制密钥"
                              />
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {detailOrder.remark ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-muted-foreground">订单备注</span>
                      <Separator className="flex-1" />
                    </div>
                    <div className="p-3 rounded-md bg-muted/40 text-foreground whitespace-pre-wrap">
                      {detailOrder.remark}
                    </div>
                  </div>
                ) : null}

                {detailOrder.type === GoodsTypes.Virtual ? (
                  <div className="space-y-2">
                    <div className="flex-between gap-2">
                      <span className="font-semibold text-muted-foreground">虚拟礼物内容</span>
                      {detailOrder.goods.content ? (
                        <CopyButton
                          text={detailOrder.goods.content}
                          label="复制内容"
                        />
                      ) : null}
                    </div>
                    <Textarea
                      value={detailOrder.goods.content ?? ''}
                      readOnly
                      placeholder="暂无内容"
                      rows={4}
                    />
                    {detailOrder.privateAttachments?.length ? (
                      <div className="space-y-1.5 pt-1">
                        <div className="font-medium text-muted-foreground">
                          私有附件（点击签发 15 分钟有效下载链接）
                        </div>
                        {detailOrder.privateAttachments.map((file) => (
                          <div
                            key={file.id}
                            className="flex-between gap-2 p-2.5 rounded-md border border-border bg-muted/30"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Paperclip className="size-3.5 text-muted-foreground shrink-0" />
                              <span className="truncate font-medium text-foreground">
                                {file.name}
                              </span>
                              <span className="text-muted-foreground shrink-0 tabular-nums">
                                {formatFileSize(file.size)}
                              </span>
                            </div>
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={downloadingAttachmentId === file.id}
                              onClick={() => void handleDownloadAttachment(detailOrder.id, file.id)}
                            >
                              <Download className="size-3" />
                              下载
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">收货与物流</span>
                        <Separator className="flex-1" />
                      </div>
                      <div className="p-3 rounded-lg border border-border bg-card space-y-2">
                        <AddressDisplay address={detailOrder.address} />
                        {detailOrder.trackingNumber ? (
                          <div className="flex items-center gap-2 pt-2 border-t border-border/50 flex-wrap">
                            <Truck className="size-3.5 text-brand" />
                            <Badge variant="secondary">
                              {detailOrder.expressCompany || '物流单号'}
                            </Badge>
                            <span className="font-mono text-foreground">
                              {detailOrder.trackingNumber}
                            </span>
                            <CopyButton
                              text={detailOrder.trackingNumber}
                              label="复制单号"
                            />
                          </div>
                        ) : (
                          <span className="text-muted-foreground block pt-1">暂无物流信息</span>
                        )}
                      </div>
                    </div>

                    {detailOrder.status === PointOrderStatus.Pending && safeCollectUrl ? (
                      <div className="space-y-2">
                        <Button
                          variant="brand"
                          onClick={() =>
                            window.open(safeCollectUrl.href, '_blank', 'noopener,noreferrer')
                          }
                        >
                          <ExternalLink className="size-3.5" />
                          打开地址填写页面
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </ScrollArea>
          ) : null}
        </DialogContent>
      </Dialog>

      <ServiceOrderDrawer
        open={Boolean(serviceOrder)}
        onOpenChange={(open) => !open && setServiceOrder(null)}
        order={serviceOrder}
        onUpdated={handleServiceOrderUpdated}
      />
    </div>
  )
}
