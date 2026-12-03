import { useQuery } from '@tanstack/react-query'
import { type OrgPointGoodsItem, type OrgPointStatsModel } from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Empty,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  Clock,
  Coins,
  Gift,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Truck,
  Users,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { useAccountDemoMode } from '../../auth/useAccount'
import { orgGetPointsGoods, orgGetPointsStats } from './api'
import { OrgPointSettingsEditor } from './OrgPointSettingsEditor'
import { createDemoOrgPointGoods, type StreamerOption } from './types'

interface OrgPointsTabProps {
  orgId: number
  streamerOptions: StreamerOption[]
  refreshTick: number
}

export function OrgPointsTab({ orgId, streamerOptions, refreshTick }: OrgPointsTabProps) {
  const isDemoMode = useAccountDemoMode()
  const [selectedStreamerId, setSelectedStreamerId] = useState<number | null>(null)
  const [pendingStreamerId, setPendingStreamerId] = useState<number | null | undefined>(undefined)
  const [goodsSearch, setGoodsSearch] = useState('')
  const [showAllGoods, setShowAllGoods] = useState(false)
  const settingsDirtyRef = useRef(false)

  const statsQuery = useQuery<OrgPointStatsModel>({
    queryKey: ['org', orgId, 'points-stats', selectedStreamerId ?? 'all', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        return {
          totalPointsIssued: 42680,
          totalPointsUsed: 18400,
          activeUsers: 164,
          totalOrders: 29,
          pendingOrders: 3,
          shippedOrders: 7,
          completedOrders: 19,
        }
      }
      return orgGetPointsStats(
        orgId,
        selectedStreamerId ? { streamerId: selectedStreamerId } : undefined,
      )
    },
    staleTime: 20_000,
  })

  const goodsQuery = useQuery<OrgPointGoodsItem[]>({
    queryKey: ['org', orgId, 'points-goods', selectedStreamerId ?? 'all', refreshTick, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) {
        const all = createDemoOrgPointGoods()
        return selectedStreamerId ? all.filter((g) => g.streamerId === selectedStreamerId) : all
      }
      return orgGetPointsGoods(orgId, {
        ...(selectedStreamerId ? { streamerId: selectedStreamerId } : {}),
        page: 1,
        pageSize: 100,
      })
    },
    staleTime: 20_000,
  })

  const filteredGoods = useMemo(() => {
    const list = goodsQuery.data ?? []
    const q = goodsSearch.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.description ?? '').toLowerCase().includes(q) ||
        (g.streamerName ?? '').toLowerCase().includes(q),
    )
  }, [goodsQuery.data, goodsSearch])

  const displayedGoods = showAllGoods ? filteredGoods : filteredGoods.slice(0, 8)

  const handleStreamerChange = (val: string) => {
    const nextId = val === 'all' ? null : Number(val)
    if (nextId === selectedStreamerId) return
    if (settingsDirtyRef.current) {
      setPendingStreamerId(nextId)
      return
    }
    setSelectedStreamerId(nextId)
  }

  const handleConfirmDiscardSwitch = () => {
    if (pendingStreamerId === undefined) return
    settingsDirtyRef.current = false
    setSelectedStreamerId(pendingStreamerId)
    setPendingStreamerId(undefined)
  }

  const stats = statsQuery.data
  const statItems = [
    { label: '总发放积分', value: stats?.totalPointsIssued ?? 0, icon: Coins },
    { label: '总使用积分', value: stats?.totalPointsUsed ?? 0, icon: Gift },
    { label: '活跃用户', value: stats?.activeUsers ?? 0, icon: Users },
    { label: '总订单数', value: stats?.totalOrders ?? 0, icon: ShoppingBag },
  ]
  const orderItems = [
    { label: '待处理订单', value: stats?.pendingOrders ?? 0, icon: Clock, color: 'text-amber-500' },
    { label: '已发货订单', value: stats?.shippedOrders ?? 0, icon: Truck, color: 'text-primary' },
    {
      label: '已完成订单',
      value: stats?.completedOrders ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-500',
    },
  ]

  const isLoadingInitial =
    (statsQuery.isLoading && !stats) || (goodsQuery.isLoading && !goodsQuery.data)
  const loadError = statsQuery.error || goodsQuery.error

  return (
    <div className="space-y-4 text-xs">
      <div className="p-3 rounded-lg border border-border/80 bg-card flex-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <span className="text-muted-foreground shrink-0">主播范围</span>
          <Select
            value={selectedStreamerId ? String(selectedStreamerId) : 'all'}
            onValueChange={(v) => {
              if (v) handleStreamerChange(v)
            }}
          >
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-56">
              <SelectItem value="all">全部允许代管的主播</SelectItem>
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
        </div>

        <Button
          variant="outline"
          disabled={statsQuery.isFetching || goodsQuery.isFetching}
          onClick={() => {
            void statsQuery.refetch()
            void goodsQuery.refetch()
          }}
        >
          <RefreshCw
            className={
              statsQuery.isFetching || goodsQuery.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'
            }
          />
          刷新
        </Button>
      </div>

      {loadError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex-between gap-2">
            <span>{loadError instanceof Error ? loadError.message : '加载积分数据失败'}</span>
            <Button
              variant="outline"
              onClick={() => {
                void statsQuery.refetch()
                void goodsQuery.refetch()
              }}
            >
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : isLoadingInitial ? (
        <div className="py-12 flex-center">
          <Spin />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {statItems.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.label}>
                  <CardContent className="p-3 flex-between gap-2">
                    <div className="space-y-0.5">
                      <span className="text-[11px] text-muted-foreground block">{item.label}</span>
                      <span className="text-base font-semibold font-mono tabular-nums text-foreground">
                        {item.value}
                      </span>
                    </div>
                    <Icon className="size-4 text-muted-foreground/70 shrink-0" />
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {orderItems.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.label}>
                  <CardContent className="p-3 flex-between gap-2">
                    <div className="space-y-0.5">
                      <span className="text-[11px] text-muted-foreground block">{item.label}</span>
                      <span
                        className={`text-base font-semibold font-mono tabular-nums ${item.color}`}
                      >
                        {item.value}
                      </span>
                    </div>
                    <Icon className="size-4 text-muted-foreground/70 shrink-0" />
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <Card>
            <CardHeader className="p-3 border-b border-border/60 flex flex-row items-center justify-between flex-wrap gap-2 space-y-0">
              <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                <Package className="size-3.5 text-primary" />
                在售积分商品 ({filteredGoods.length})
              </CardTitle>

              {(goodsQuery.data?.length ?? 0) > 0 ? (
                <div className="relative w-52 max-w-full">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={goodsSearch}
                    onChange={(e) => setGoodsSearch(e.target.value)}
                    placeholder="搜索商品名称 / 主播"
                    className="pl-8"
                  />
                </div>
              ) : null}
            </CardHeader>

            <CardContent className="p-3">
              {filteredGoods.length === 0 ? (
                <Empty
                  description="暂无在售积分商品"
                  className="py-6"
                />
              ) : (
                <div className="space-y-2">
                  <div className="divide-y divide-border/60">
                    {displayedGoods.map((goods) => (
                      <div
                        key={goods.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex-between gap-3 flex-wrap text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="font-medium text-foreground text-xs truncate">
                              {goods.name}
                            </strong>
                            {goods.streamerName && !selectedStreamerId ? (
                              <Badge
                                variant="outline"
                                size="xs"
                                className="text-muted-foreground"
                              >
                                {goods.streamerName}
                              </Badge>
                            ) : null}
                          </div>
                          {goods.description ? (
                            <p className="text-[11px] text-muted-foreground truncate m-0">
                              {goods.description}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            {goods.price} 积分
                          </Badge>
                          <Badge
                            variant={goods.stock > 0 ? 'success' : 'destructive'}
                            size="xs"
                          >
                            {goods.stock > 0 ? `库存: ${goods.stock}` : '缺货'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>

                  {filteredGoods.length > 8 ? (
                    <div className="pt-2 border-t border-border/60 flex-center">
                      <Button
                        variant="ghost"
                        onClick={() => setShowAllGoods((v) => !v)}
                      >
                        {showAllGoods ? '收起商品列表' : `展开全部 ${filteredGoods.length} 件商品`}
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3 border-b border-border/60">
              <CardTitle className="text-xs font-semibold">积分规则配置</CardTitle>
            </CardHeader>
            <CardContent className="p-3">
              {!selectedStreamerId ? (
                <Alert>
                  <AlertDescription>
                    请在顶部选择一个具体主播后查看并修改其积分规则。
                  </AlertDescription>
                </Alert>
              ) : (
                <OrgPointSettingsEditor
                  key={`${orgId}:${selectedStreamerId}`}
                  orgId={orgId}
                  streamerId={selectedStreamerId}
                  dirtyRef={settingsDirtyRef}
                />
              )}
            </CardContent>
          </Card>
        </>
      )}

      <AlertDialog
        open={pendingStreamerId !== undefined}
        onOpenChange={(v) => {
          if (!v) setPendingStreamerId(undefined)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>放弃未保存的积分规则修改？</AlertDialogTitle>
            <AlertDialogDescription>
              当前主播的积分规则尚有未保存的更改，切换主播后这些更改将丢失。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续编辑</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={handleConfirmDiscardSwitch}
            >
              放弃并切换
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
