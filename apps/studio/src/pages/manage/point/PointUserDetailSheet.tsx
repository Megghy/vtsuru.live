import type {
  GetApiPointGetUserOrdersParams,
  GivePointResult,
  PostApiPointGivePointParams,
} from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  NumberField,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Spin,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import { Coins } from 'lucide-react'
import { useEffect, useState } from 'react'

import { studioGet, studioPost } from '../../../auth/account'
import { createDemoOrders, createDemoUserHistories } from './demoData'
import { getOrderStatusLabel, getOrderStatusTone } from './PointOrderDetailSheet'
import {
  EMPTY_OPEN_ID,
  EventDataTypes,
  formatDateTime,
  formatRelativeTime,
  PointFrom,
  type ResponsePointHistoryModel,
  type ResponsePointOrder2OwnerModel,
  type ResponsePointUserModel,
} from './types'

interface PointUserDetailSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: ResponsePointUserModel | null
  isDemoMode: boolean
  onUserUpdated: (payload: { point: number; updateAt: number }) => void
}

function getHistoryLabel(row: ResponsePointHistoryModel): string {
  switch (row.from) {
    case PointFrom.Danmaku:
      if (row.type === EventDataTypes.Guard) return '上舰积分'
      if (row.type === EventDataTypes.Gift) return '礼物积分'
      if (row.type === EventDataTypes.SC) return 'SC 积分'
      return '直播互动'
    case PointFrom.Manual:
      return row.point >= 0 ? '主播赠予' : '主播扣除'
    case PointFrom.Use:
      return '礼物兑换'
    case PointFrom.CheckIn:
      return '每日签到'
    case PointFrom.DailyFirstInteraction:
      return '每日首互动'
  }
}

function getHistoryDetail(row: ResponsePointHistoryModel): string {
  const extra = (row.extra ?? {}) as Record<string, any>
  if (row.from === PointFrom.Manual) return extra.reason || '管理员手动调整'
  if (row.from === PointFrom.Use)
    return extra.goods?.name ? `兑换「${extra.goods.name}」` : '礼物兑换'
  if (row.from === PointFrom.Danmaku) return extra.danmaku?.msg || '直播间互动事件'
  if (row.from === PointFrom.CheckIn) return '每日签到奖励'
  return '积分变动'
}

export function PointUserDetailSheet({
  open,
  onOpenChange,
  user,
  isDemoMode,
  onUserUpdated,
}: PointUserDetailSheetProps) {
  if (!open || !user) {
    return (
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
      >
        <SheetContent className="w-full sm:max-w-2xl p-0 flex flex-col gap-0" />
      </Sheet>
    )
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      <PointUserDetailSheetBody
        key={`${user.info?.id ?? 0}:${user.info?.userId ?? 0}:${user.info?.openId ?? ''}`}
        user={user}
        isDemoMode={isDemoMode}
        onUserUpdated={onUserUpdated}
      />
    </Sheet>
  )
}

function PointUserDetailSheetBody({
  user,
  isDemoMode,
  onUserUpdated,
}: {
  user: ResponsePointUserModel
  isDemoMode: boolean
  onUserUpdated: (user: ResponsePointUserModel, nextPoint: number) => void
}) {
  const info = user.info
  const [loading, setLoading] = useState(!isDemoMode)
  const [orders, setOrders] = useState<ResponsePointOrder2OwnerModel[]>(() =>
    isDemoMode && info?.id && info.id > 0
      ? createDemoOrders().filter((o) => o.customer.id === info.id)
      : [],
  )
  const [histories, setHistories] = useState<ResponsePointHistoryModel[]>(() =>
    isDemoMode ? createDemoUserHistories() : [],
  )
  const [showAdjustModal, setShowAdjustModal] = useState(false)
  const [adjustCount, setAdjustCount] = useState(0)
  const [adjustReason, setAdjustReason] = useState('')
  const [isAdjusting, setIsAdjusting] = useState(false)

  const targetParams = (() => {
    if (!info) return null
    if (info.id > 0) return { authId: info.id }
    if (info.userId > 0) return { uId: info.userId }
    if (info.openId && info.openId !== EMPTY_OPEN_ID) return { oId: info.openId }
    return null
  })()

  useEffect(() => {
    if (isDemoMode) return
    let cancelled = false
    const load = async () => {
      try {
        const historyParams =
          info && info.id > 0
            ? { authId: info.id }
            : info && info.userId > 0
              ? { id: String(info.userId) }
              : info?.openId && info.openId !== EMPTY_OPEN_ID
                ? { id: info.openId }
                : null

        const [histList, orderList] = await Promise.all([
          historyParams
            ? studioGet<ResponsePointHistoryModel[]>('/api/point/get-user-histories', {
                params: historyParams,
              })
            : Promise.resolve([]),
          info && info.id > 0
            ? studioGet<ResponsePointOrder2OwnerModel[]>('/api/point/get-user-orders', {
                params: { authId: info.id } satisfies GetApiPointGetUserOrdersParams,
              })
            : Promise.resolve([]),
        ])
        if (cancelled) return
        setHistories(Array.isArray(histList) ? histList : [])
        setOrders(Array.isArray(orderList) ? orderList : [])
      } catch (err) {
        if (!cancelled) toast.error(err instanceof Error ? err.message : '加载用户详情失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [info, isDemoMode])

  const handleGivePoint = async () => {
    if (!adjustCount || !targetParams) return
    setIsAdjusting(true)
    try {
      let nextPoint = Number((user.point + adjustCount).toFixed(1))
      if (!isDemoMode) {
        const res = await studioPost<GivePointResult>('/api/point/give-point', undefined, {
          params: {
            ...targetParams,
            count: adjustCount,
            reason: adjustReason.trim(),
          } satisfies PostApiPointGivePointParams,
        })
        if (typeof res?.totalPoint === 'number') {
          nextPoint = Number(res.totalPoint.toFixed(1))
        }
      }
      onUserUpdated(user, nextPoint)
      setHistories((prev) => [
        {
          id: Date.now(),
          point: adjustCount,
          from: PointFrom.Manual,
          createAt: Date.now(),
          extra: { reason: adjustReason.trim() || '管理员手动调整' },
        },
        ...prev,
      ])
      setShowAdjustModal(false)
      setAdjustCount(0)
      setAdjustReason('')
      toast.success('积分已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '调整积分失败')
    } finally {
      setIsAdjusting(false)
    }
  }

  return (
    <>
      <SheetContent
        side="right"
        className="w-full sm:max-w-3xl flex flex-col p-0 gap-0"
      >
        <SheetHeader className="px-5 py-3.5 border-b border-border/70">
          <SheetTitle className="text-sm font-semibold">
            用户详情 · {info?.name || '未知用户'}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-4 space-y-4">
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar className="size-12 border border-border shrink-0">
                    <AvatarImage src={info?.avatar ?? undefined} />
                    <AvatarFallback>{info?.name?.slice(0, 2) || '观众'}</AvatarFallback>
                  </Avatar>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground truncate">
                        {info?.name || '未知用户'}
                      </span>
                      <Badge
                        variant={user.isAuthed ? 'success' : 'secondary'}
                        size="xs"
                      >
                        {user.isAuthed ? '已认证' : '未认证'}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 font-mono">
                      {(info?.userId ?? 0) > 0 && <span>UID: {info?.userId}</span>}
                      {info?.openId && info.openId !== EMPTY_OPEN_ID && (
                        <span>OpenId: {info.openId}</span>
                      )}
                    </div>
                  </div>
                </div>
                <Button
                  variant="outline"
                  disabled={!targetParams}
                  onClick={() => {
                    setAdjustCount(0)
                    setAdjustReason('')
                    setShowAdjustModal(true)
                  }}
                >
                  <Coins className="size-3.5" />
                  积分调整
                </Button>
              </div>

              <Separator />

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <span className="text-xs text-muted-foreground block">当前积分</span>
                  <span className="text-lg font-bold font-mono text-foreground mt-0.5 block">
                    {user.point.toFixed(1)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground block">订单总数</span>
                  <span className="text-lg font-bold font-mono text-foreground mt-0.5 block">
                    {user.orderCount}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground block">认证时间</span>
                  <span className="text-xs font-medium text-foreground mt-1.5 block">
                    {user.isAuthed && info?.createAt ? formatDateTime(info.createAt) : '--'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Tabs defaultValue="orders">
            <TabsList>
              <TabsTrigger value="orders">订单记录 ({orders.length})</TabsTrigger>
              <TabsTrigger value="history">积分流水 ({histories.length})</TabsTrigger>
            </TabsList>

            <TabsContent
              value="orders"
              className="pt-3"
            >
              {loading ? (
                <div className="py-10 flex-center">
                  <Spin />
                </div>
              ) : orders.length === 0 ? (
                <Empty
                  description="暂无订单"
                  className="py-8"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>订单号</TableHead>
                      <TableHead>礼物</TableHead>
                      <TableHead>积分</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead>时间</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell className="font-mono">#{o.id}</TableCell>
                        <TableCell className="font-medium">{o.goods.name}</TableCell>
                        <TableCell className="font-mono">{Number(o.point.toFixed(1))}</TableCell>
                        <TableCell>
                          <StatusBadge tone={getOrderStatusTone(o)}>
                            {getOrderStatusLabel(o)}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {formatRelativeTime(o.createAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent
              value="history"
              className="pt-3"
            >
              {loading ? (
                <div className="py-10 flex-center">
                  <Spin />
                </div>
              ) : histories.length === 0 ? (
                <Empty
                  description="暂无积分记录"
                  className="py-8"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>时间</TableHead>
                      <TableHead>来源</TableHead>
                      <TableHead className="text-right">变动</TableHead>
                      <TableHead>详情</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {histories.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell className="font-mono text-muted-foreground">
                          {formatDateTime(h.createAt)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            size="xs"
                          >
                            {getHistoryLabel(h)}
                          </Badge>
                        </TableCell>
                        <TableCell
                          className={`text-right font-mono font-semibold ${
                            h.point >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-destructive'
                          }`}
                        >
                          {h.point >= 0
                            ? `+${Number(h.point.toFixed(2))}`
                            : Number(h.point.toFixed(2))}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {getHistoryDetail(h)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>

      <Dialog
        open={showAdjustModal}
        onOpenChange={setShowAdjustModal}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              给予 / 扣除积分 · {info?.name || '未知用户'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <FormField
              label="积分数量"
              description="正数为给予，负数为扣除"
            >
              <NumberField
                value={adjustCount}
                onValueChange={(v) => setAdjustCount(v ?? 0)}
                placeholder="输入变动分值"
              />
            </FormField>
            <FormField label="备注说明 (可选)">
              <Textarea
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="请输入调整备注"
                maxLength={100}
                rows={3}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAdjustModal(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={isAdjusting || !targetParams || adjustCount === 0}
              onClick={() => void handleGivePoint()}
            >
              {adjustCount === 0 ? '确定' : adjustCount > 0 ? '确认给予' : '确认扣除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
