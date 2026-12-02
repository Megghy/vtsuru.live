import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Badge,
  Button,
  Checkbox,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  Label,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  StatMetric,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
  ZoomableImage,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  Coins,
  Gift,
  MapPin,
  Package,
  Plus,
  Receipt,
  ShoppingBag,
} from 'lucide-react'
import { useState } from 'react'

import { buyPointGood, saveViewerAddress } from '../api/public-mutations'
import {
  fetchPublicPointCategories,
  fetchPublicPointGoods,
  fetchViewerAddresses,
  fetchViewerOrders,
  fetchViewerPoints,
} from '../api/public-queries'
import type { PublicPointGood, PublicPointOrderResult, ViewerShippingAddress } from '../api/types'
import { usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'

function getTypeLabel(type: number): string {
  if (type === 0) return '实物周边'
  if (type === 2) return '定制服务'
  return '虚拟物品'
}

function GoodsPage() {
  const queryClient = useQueryClient()
  const { userInfo, isDemoFallback } = usePublicPage()
  const { isAuthed, openAuthDialog } = useViewerAuth()

  const goodsQuery = useQuery({
    queryKey: ['public-page', 'point-goods', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicPointGoods(userInfo.id, isDemoFallback, signal),
  })
  const categoriesQuery = useQuery({
    queryKey: ['public-page', 'point-categories', userInfo.id, isDemoFallback],
    queryFn: ({ signal }) => fetchPublicPointCategories(userInfo.id, isDemoFallback, signal),
  })
  const pointsQuery = useQuery({
    queryKey: ['public-page', 'viewer-points', userInfo.id, isAuthed, isDemoFallback],
    queryFn: ({ signal }) => fetchViewerPoints(userInfo.id, isDemoFallback, signal),
    enabled: isAuthed && userInfo.id > 0,
  })
  const addressesQuery = useQuery({
    queryKey: ['public-page', 'viewer-addresses', isAuthed, isDemoFallback],
    queryFn: ({ signal }) => fetchViewerAddresses(isDemoFallback, signal),
    enabled: isAuthed,
  })
  const ordersQuery = useQuery({
    queryKey: ['public-page', 'viewer-orders', isAuthed, isDemoFallback],
    queryFn: ({ signal }) => fetchViewerOrders(isDemoFallback, signal),
    enabled: isAuthed,
  })

  const [categoryId, setCategoryId] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('default')
  const [keyword, setKeyword] = useState('')
  const [selectedGood, setSelectedGood] = useState<PublicPointGood | null>(null)
  const [buyCount, setBuyCount] = useState(1)
  const [selectedSubs, setSelectedSubs] = useState<Record<number, number>>({})
  const [selectedAddressId, setSelectedAddressId] = useState('')
  const [remark, setRemark] = useState('')
  const [serviceAnswers, setServiceAnswers] = useState<Record<string, string>>({})
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [addrDraft, setAddrDraft] = useState<ViewerShippingAddress>({
    name: '',
    phone: 0,
    province: '',
    city: '',
    district: '',
    street: '',
    address: '',
  })
  const [successOrder, setSuccessOrder] = useState<PublicPointOrderResult | null>(null)
  const [ordersOpen, setOrdersOpen] = useState(false)
  const [demoOrders, setDemoOrders] = useState<PublicPointOrderResult[]>([])

  const goods = goodsQuery.data ?? []
  const categories = categoriesQuery.data ?? []
  const addresses = addressesQuery.data ?? []
  const currentPoints = pointsQuery.data ?? null
  const kw = keyword.trim().toLowerCase()

  const filteredGoods = goods
    .filter((item) => {
      if (categoryId !== 'all' && String(item.categoryId ?? '') !== categoryId) return false
      if (typeFilter !== 'all' && String(item.type) !== typeFilter) return false
      if (kw) {
        const hay = [item.name, item.description, ...item.tags, item.categoryName ?? '']
          .join(' ')
          .toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
    .toSorted((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price
      if (sortBy === 'price-desc') return b.price - a.price
      return 0
    })

  const openGoodDetail = (item: PublicPointGood) => {
    setSelectedGood(item)
    setBuyCount(1)
    setSelectedSubs({})
    setRemark('')
    setServiceAnswers({})
    setShowAddressForm(false)
    if (addresses[0]?.id) {
      setSelectedAddressId(addresses[0].id)
    }
  }

  const hasSubItems = Boolean(selectedGood?.subItems && selectedGood.subItems.length > 0)
  const activeSubEntries = selectedGood?.subItems
    ? Object.entries(selectedSubs)
        .filter(([, qty]) => qty > 0)
        .map(([id, qty]) => {
          const sub = selectedGood.subItems?.find((s) => s.id === Number(id))
          return sub ? { sub, quantity: qty } : null
        })
        .filter((v): v is NonNullable<typeof v> => Boolean(v))
    : []

  const totalCost = selectedGood
    ? hasSubItems
      ? activeSubEntries.reduce(
          (sum, item) => sum + (item.sub.canFreeBuy ? 0 : item.sub.price * item.quantity),
          0,
        )
      : selectedGood.canFreeBuy
        ? 0
        : selectedGood.price * buyCount
    : 0

  const needAddress = selectedGood?.type === 0

  const saveAddressMutation = useMutation({
    mutationFn: () => saveViewerAddress(addrDraft, isDemoFallback),
    onSuccess: (saved) => {
      queryClient.setQueryData<ViewerShippingAddress[]>(
        ['public-page', 'viewer-addresses', isAuthed, isDemoFallback],
        (prev) => [...(prev ?? []), saved],
      )
      if (saved.id) setSelectedAddressId(saved.id)
      setShowAddressForm(false)
      setAddrDraft({
        name: '',
        phone: 0,
        province: '',
        city: '',
        district: '',
        street: '',
        address: '',
      })
      toast.success('收货地址已保存')
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '保存地址失败')
    },
  })

  const buyMutation = useMutation({
    mutationFn: async () => {
      if (!selectedGood) throw new Error('未选择商品')
      return buyPointGood({
        vId: userInfo.id,
        goodsId: selectedGood.id,
        count: hasSubItems
          ? activeSubEntries.reduce((sum, entry) => sum + entry.quantity, 0)
          : buyCount,
        addressId: needAddress ? selectedAddressId || null : null,
        remark: remark.trim() || undefined,
        selectedSubItems: hasSubItems
          ? activeSubEntries.map((entry) => ({
              subItemId: entry.sub.id,
              quantity: entry.quantity,
            }))
          : null,
        serviceAnswers: selectedGood.type === 2 ? serviceAnswers : undefined,
        goodsName: selectedGood.name,
        goodsContent: selectedGood.content,
        totalCost,
        goodsType: selectedGood.type,
        isDemo: isDemoFallback,
      })
    },
    onSuccess: (order) => {
      if (isDemoFallback) {
        queryClient.setQueryData<number | null>(
          ['public-page', 'viewer-points', userInfo.id, isAuthed, isDemoFallback],
          (prev) => (typeof prev === 'number' ? Math.max(0, prev - order.point) : prev),
        )
        setDemoOrders((prev) => [order, ...prev])
      } else {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-points'] })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'point-goods'] })
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'viewer-orders'] })
      }
      setSelectedGood(null)
      setSuccessOrder(order)
      toast.success(`已成功兑换「${order.goodsName}」`)
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '兑换失败')
    },
  })

  const validateAndBuy = () => {
    if (!selectedGood) return
    if (!isAuthed) {
      openAuthDialog()
      return
    }
    if (!selectedGood.canPurchase) {
      toast.warning(selectedGood.cannotPurchaseReason || '当前商品暂不可兑换')
      return
    }
    if (hasSubItems && activeSubEntries.length === 0) {
      toast.warning('请至少选择一个款式')
      return
    }
    if (needAddress && !selectedAddressId) {
      toast.warning('请选择或新增收货地址')
      return
    }
    const missingField = (selectedGood.serviceFields ?? []).find(
      (f) => f.required && !(serviceAnswers[f.id] ?? '').trim(),
    )
    if (missingField) {
      toast.warning(`请填写「${missingField.label}」`)
      return
    }
    if (currentPoints !== null && totalCost > currentPoints) {
      toast.warning('当前直播间积分不足')
      return
    }
    buyMutation.mutate()
  }

  const combinedOrders = isDemoFallback ? demoOrders : (ordersQuery.data ?? [])

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
            <Gift className="size-5 text-primary" />
            <span>积分商城</span>
          </h1>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            查询当前直播间可用积分，支持在线兑换虚拟卡密、定制语音与限定实物周边。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAuthed && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => setOrdersOpen(true)}
              className="gap-1.5"
            >
              <Receipt className="size-3.5" />
              <span>兑换记录 ({combinedOrders.length})</span>
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <StatMetric
          label="可兑换商品"
          value={goods.filter((g) => g.canPurchase).length}
          hint={`共上架 ${goods.length} 件`}
          icon={<ShoppingBag className="size-3.5" />}
        />
        <StatMetric
          label="我的当前积分"
          value={
            isAuthed
              ? currentPoints !== null
                ? currentPoints.toLocaleString()
                : '加载中'
              : '未认证'
          }
          hint={isAuthed ? '可直接下单兑换' : '点击右侧按钮认证 B站身份'}
          icon={<Coins className="size-3.5" />}
        />
        <SurfaceCard
          padding="sm"
          className="flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-foreground">
              {isAuthed ? '观众身份已连接' : '绑定观众身份'}
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {isAuthed ? '支持在线下单兑换与收货地址管理' : '认证后即可查询积分余额并兑换'}
            </div>
          </div>
          <Button
            variant={isAuthed ? 'outline' : 'default'}
            size="xs"
            onClick={openAuthDialog}
          >
            {isAuthed ? '切换身份' : '立即认证'}
          </Button>
        </SurfaceCard>
      </div>

      <SurfaceCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {categories.length > 0 && (
            <Tabs
              value={categoryId}
              onValueChange={setCategoryId}
            >
              <TabsList>
                <TabsTrigger value="all">全部 ({goods.length})</TabsTrigger>
                {categories.map((cat) => (
                  <TabsTrigger
                    key={cat.id}
                    value={String(cat.id)}
                  >
                    {cat.name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={typeFilter}
              onValueChange={(v) => setTypeFilter(v ?? 'all')}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="类型" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                <SelectItem value="0">实物周边</SelectItem>
                <SelectItem value="1">虚拟物品</SelectItem>
                <SelectItem value="2">定制服务</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sortBy}
              onValueChange={(v) => setSortBy(v ?? 'default')}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder="排序" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">默认排序</SelectItem>
                <SelectItem value="price-asc">积分从低到高</SelectItem>
                <SelectItem value="price-desc">积分从高到低</SelectItem>
              </SelectContent>
            </Select>
            <div className="min-w-44 flex-1 sm:w-48">
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索商品名称或标签..."
                aria-label="搜索积分商品"
              />
            </div>
          </div>
        </div>
      </SurfaceCard>

      {goodsQuery.isLoading ? (
        <div className="flex-center py-12">
          <Spin label="加载积分商品..." />
        </div>
      ) : filteredGoods.length === 0 ? (
        <Empty
          icon={<Gift className="size-5" />}
          title="暂无可展示商品"
          description="当前筛选条件下没有积分商品，请稍后再来查看。"
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredGoods.map((item) => (
            <SurfaceCard
              key={item.id}
              padding="none"
              interactive
              className="flex min-w-0 flex-col overflow-hidden"
            >
              <div className="relative aspect-video w-full overflow-hidden border-b border-border bg-muted/50">
                {item.coverUrl ? (
                  <ZoomableImage
                    src={item.coverUrl}
                    alt={item.name}
                    className="h-full w-full rounded-none"
                  />
                ) : (
                  <div className="flex-center h-full text-muted-foreground">
                    <Package className="size-8 opacity-50" />
                  </div>
                )}
                <Badge
                  variant="secondary"
                  className="absolute top-2 left-2"
                >
                  {getTypeLabel(item.type)}
                </Badge>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="m-0 truncate text-sm font-semibold text-foreground">
                      {item.name}
                    </h2>
                    {item.categoryName && (
                      <div className="text-[11px] text-muted-foreground">{item.categoryName}</div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <Badge
                      variant="default"
                      className="tabular-nums"
                    >
                      {item.price} 积分
                    </Badge>
                    {item.isOnDiscount && item.originalPrice && (
                      <span className="text-[10px] text-muted-foreground line-through tabular-nums">
                        {item.originalPrice}
                      </span>
                    )}
                  </div>
                </div>

                {item.description && (
                  <p className="m-0 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                )}

                {item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {item.tags.map((tag) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                  <span className="truncate text-[11px] text-muted-foreground tabular-nums">
                    {typeof item.count === 'number' ? `剩余 ${item.count} 件` : '不限库存'}
                    {item.soldCount ? ` · 已售 ${item.soldCount}` : ''}
                  </span>
                  <Button
                    variant={item.canPurchase ? 'default' : 'ghost'}
                    size="xs"
                    onClick={() => openGoodDetail(item)}
                  >
                    {item.canPurchase ? '详情与兑换' : item.cannotPurchaseReason || '暂不可兑'}
                  </Button>
                </div>
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}

      {/* 商品详情与兑换下单弹窗 */}
      <Dialog
        open={selectedGood !== null}
        onOpenChange={(open) => !open && setSelectedGood(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {selectedGood && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span>{selectedGood.name}</span>
                  <Badge
                    variant="default"
                    className="tabular-nums"
                  >
                    {selectedGood.price} 积分
                  </Badge>
                  <Badge variant="outline">{getTypeLabel(selectedGood.type)}</Badge>
                </DialogTitle>
                <DialogDescription>
                  {selectedGood.categoryName || '积分兑换商品'} ·{' '}
                  {typeof selectedGood.count === 'number'
                    ? `库存 ${selectedGood.count} 件`
                    : '不限库存'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                {selectedGood.coverUrl && (
                  <ZoomableImage
                    src={selectedGood.coverUrl}
                    alt={selectedGood.name}
                    className="max-h-56 border border-border"
                  />
                )}
                <p className="m-0 whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                  {selectedGood.description || '暂无详细说明。'}
                </p>

                {/* 多款式选择 */}
                {hasSubItems && selectedGood.subItems && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-foreground">选择款式</div>
                    <div className="space-y-2">
                      {selectedGood.subItems.map((sub) => {
                        const qty = selectedSubs[sub.id] ?? 0
                        const checked = qty > 0
                        const outOfStock = sub.count === 0
                        return (
                          <div
                            key={sub.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border bg-muted/30 p-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <Checkbox
                                id={`sub-${sub.id}`}
                                checked={checked}
                                disabled={outOfStock}
                                onCheckedChange={(v) =>
                                  setSelectedSubs((prev) => ({
                                    ...prev,
                                    [sub.id]: v ? 1 : 0,
                                  }))
                                }
                              />
                              <Label
                                htmlFor={`sub-${sub.id}`}
                                className="cursor-pointer text-xs font-medium"
                              >
                                {sub.name}
                              </Label>
                              <Badge
                                variant="secondary"
                                className="tabular-nums"
                              >
                                {sub.price} 积分
                              </Badge>
                            </div>
                            {checked && (
                              <NumberField
                                value={qty}
                                min={1}
                                max={Math.min(sub.maxBuyCount ?? 99, sub.count ?? 99)}
                                onValueChange={(val) =>
                                  setSelectedSubs((prev) => ({
                                    ...prev,
                                    [sub.id]: Math.max(1, val ?? 1),
                                  }))
                                }
                                className="w-28"
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* 单品数量 */}
                {!hasSubItems && selectedGood.canPurchase && (
                  <FormField label="兑换数量">
                    <NumberField
                      value={buyCount}
                      min={1}
                      max={Math.min(selectedGood.maxBuyCount ?? 99, selectedGood.count ?? 99)}
                      onValueChange={(val) => setBuyCount(Math.max(1, val ?? 1))}
                    />
                  </FormField>
                )}

                {/* 服务类自定义表单字段 */}
                {selectedGood.type === 2 &&
                  selectedGood.serviceFields &&
                  selectedGood.serviceFields.length > 0 && (
                    <div className="space-y-3 rounded-[var(--radius)] border border-border bg-muted/25 p-3">
                      <div className="text-xs font-semibold text-foreground">填写定制信息</div>
                      {selectedGood.serviceFields.map((field) => (
                        <FormField
                          key={field.id}
                          label={field.label}
                          required={field.required}
                        >
                          {field.options && field.options.length > 0 ? (
                            <Select
                              value={serviceAnswers[field.id] ?? ''}
                              onValueChange={(v) =>
                                setServiceAnswers((prev) => ({
                                  ...prev,
                                  [field.id]: v ?? '',
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="请选择..." />
                              </SelectTrigger>
                              <SelectContent>
                                {field.options.map((opt) => (
                                  <SelectItem
                                    key={opt}
                                    value={opt}
                                  >
                                    {opt}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              value={serviceAnswers[field.id] ?? ''}
                              placeholder={field.placeholder ?? '请输入...'}
                              onChange={(e) =>
                                setServiceAnswers((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                            />
                          )}
                        </FormField>
                      ))}
                    </div>
                  )}

                {/* 实物收货地址选择与新增 */}
                {needAddress && selectedGood.canPurchase && isAuthed && (
                  <div className="space-y-2.5 rounded-[var(--radius)] border border-border bg-muted/25 p-3">
                    <div className="flex-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <MapPin className="size-3.5 text-primary" />
                        <span>收货地址</span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setShowAddressForm((v) => !v)}
                      >
                        <Plus className="size-3" />
                        <span>{showAddressForm ? '取消新增' : '新增地址'}</span>
                      </Button>
                    </div>

                    {showAddressForm ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <Input
                            placeholder="收件人姓名"
                            value={addrDraft.name}
                            onChange={(e) => setAddrDraft((d) => ({ ...d, name: e.target.value }))}
                          />
                          <Input
                            placeholder="联系电话"
                            value={addrDraft.phone ? String(addrDraft.phone) : ''}
                            onChange={(e) =>
                              setAddrDraft((d) => ({
                                ...d,
                                phone: Number(e.target.value.replace(/\D/g, '')) || 0,
                              }))
                            }
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Input
                            placeholder="省"
                            value={addrDraft.province}
                            onChange={(e) =>
                              setAddrDraft((d) => ({ ...d, province: e.target.value }))
                            }
                          />
                          <Input
                            placeholder="市"
                            value={addrDraft.city}
                            onChange={(e) => setAddrDraft((d) => ({ ...d, city: e.target.value }))}
                          />
                          <Input
                            placeholder="区/县"
                            value={addrDraft.district}
                            onChange={(e) =>
                              setAddrDraft((d) => ({ ...d, district: e.target.value }))
                            }
                          />
                        </div>
                        <Input
                          placeholder="街道（选填）"
                          value={addrDraft.street}
                          onChange={(e) => setAddrDraft((d) => ({ ...d, street: e.target.value }))}
                        />
                        <Input
                          placeholder="详细收货地址"
                          value={addrDraft.address}
                          onChange={(e) => setAddrDraft((d) => ({ ...d, address: e.target.value }))}
                        />
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            size="xs"
                            disabled={
                              saveAddressMutation.isPending ||
                              !addrDraft.name.trim() ||
                              !addrDraft.address.trim()
                            }
                            onClick={() => saveAddressMutation.mutate()}
                          >
                            {saveAddressMutation.isPending ? '保存中...' : '保存并使用地址'}
                          </Button>
                        </div>
                      </div>
                    ) : addresses.length === 0 ? (
                      <div className="text-xs text-muted-foreground">
                        暂无收货地址，请点击右上角「新增地址」。
                      </div>
                    ) : (
                      <Select
                        value={selectedAddressId}
                        onValueChange={(v) => setSelectedAddressId(v ?? '')}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="请选择收货地址..." />
                        </SelectTrigger>
                        <SelectContent>
                          {addresses.map((addr) => (
                            <SelectItem
                              key={addr.id ?? addr.address}
                              value={addr.id ?? ''}
                            >
                              {addr.name} · {addr.province}
                              {addr.city}
                              {addr.district} {addr.address}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}

                {selectedGood.canPurchase && (
                  <FormField label="订单备注（可选）">
                    <Textarea
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      placeholder="填写需要告知主播的补充说明..."
                      rows={2}
                    />
                  </FormField>
                )}

                <div className="flex-between rounded-[var(--radius)] border border-border bg-muted/40 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">
                    合计需要：
                    <strong className="font-mono text-foreground tabular-nums">
                      {totalCost} 积分
                    </strong>
                  </span>
                  {isAuthed && currentPoints !== null ? (
                    <span
                      className={`font-mono tabular-nums ${
                        totalCost > currentPoints ? 'text-destructive' : 'text-foreground'
                      }`}
                    >
                      当前余额 {currentPoints.toLocaleString()} 积分
                    </span>
                  ) : (
                    <Button
                      variant="link"
                      size="xs"
                      onClick={openAuthDialog}
                      className="px-0"
                    >
                      认证查看积分
                    </Button>
                  )}
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  variant="outline"
                  onClick={() => setSelectedGood(null)}
                >
                  关闭
                </Button>
                <Button
                  disabled={
                    !selectedGood.canPurchase ||
                    buyMutation.isPending ||
                    (isAuthed && currentPoints !== null && totalCost > currentPoints)
                  }
                  onClick={validateAndBuy}
                >
                  {!isAuthed
                    ? '先认证 B站账号'
                    : buyMutation.isPending
                      ? '正在兑换...'
                      : !selectedGood.canPurchase
                        ? selectedGood.cannotPurchaseReason || '暂不可兑换'
                        : `确认兑换 (${totalCost} 积分)`}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* 兑换成功回执弹窗 */}
      <Dialog
        open={successOrder !== null}
        onOpenChange={(open) => !open && setSuccessOrder(null)}
      >
        <DialogContent className="sm:max-w-md">
          {successOrder && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-primary" />
                  <span>兑换成功</span>
                </DialogTitle>
                <DialogDescription>
                  订单 #{successOrder.id} · 消耗 {successOrder.point} 积分
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-xs">
                <div className="rounded-[var(--radius)] border border-border bg-muted/40 p-3">
                  <div className="font-semibold text-foreground">{successOrder.goodsName}</div>
                  {successOrder.remark && (
                    <div className="mt-1 text-muted-foreground">备注：{successOrder.remark}</div>
                  )}
                </div>
                {successOrder.goodsContent && (
                  <div className="space-y-1.5 rounded-[var(--radius)] border border-primary/40 bg-primary/8 p-3">
                    <div className="font-semibold text-primary">虚拟商品兑换内容 / 卡密</div>
                    <div className="break-all font-mono text-foreground select-all">
                      {successOrder.goodsContent}
                    </div>
                    <CopyButton
                      text={successOrder.goodsContent}
                      size="xs"
                      label="复制兑换内容"
                      copiedLabel="已复制"
                    />
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button onClick={() => setSuccessOrder(null)}>完成</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* 我的兑换记录弹窗 */}
      <Dialog
        open={ordersOpen}
        onOpenChange={setOrdersOpen}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="size-4 text-primary" />
              <span>我的兑换记录</span>
            </DialogTitle>
            <DialogDescription>展示当前账号下近期的积分兑换订单与虚拟卡密。</DialogDescription>
          </DialogHeader>

          {combinedOrders.length === 0 ? (
            <Empty
              icon={<Receipt className="size-5" />}
              title="暂无兑换记录"
            />
          ) : (
            <div className="space-y-2.5">
              {combinedOrders.map((ord) => (
                <SurfaceCard
                  key={ord.id}
                  padding="sm"
                  className="space-y-1.5"
                >
                  <div className="flex-between gap-2">
                    <span className="text-xs font-semibold text-foreground">{ord.goodsName}</span>
                    <Badge
                      variant="secondary"
                      className="tabular-nums"
                    >
                      -{ord.point} 积分
                    </Badge>
                  </div>
                  {ord.goodsContent && (
                    <div className="rounded bg-muted/50 px-2 py-1 font-mono text-[11px] break-all text-foreground">
                      {ord.goodsContent}
                    </div>
                  )}
                </SurfaceCard>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default GoodsPage
