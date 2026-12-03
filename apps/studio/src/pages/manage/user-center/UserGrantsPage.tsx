import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { GetApiPointUserOrderAttachmentParams } from '@vtsuru/api/generated'
import {
  GoodsStatus,
  GoodsTypes,
  GuardLevel,
  PointOrderStatus,
  RewardGrantSource,
  RewardGrantStatus,
  ServiceFieldType,
  VirtualKeySelectionMode,
  type ClaimGrantRequest,
  type ResponsePointOrder2UserModel,
  type ShippingAddressInfo,
  type UserGrantRecordModel,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Avatar,
  AvatarFallback,
  AvatarImage,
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
  NumberField,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spin,
  StatusBadge,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
  type StatusTone,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Gift,
  Package,
  Paperclip,
  RefreshCw,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { biliGet, biliPost } from '../../../auth/biliAuth'
import { useAccount } from '../../../auth/useAccount'
import { ShippingAddressPicker } from './ShippingAddressPicker'
import {
  extractErrorMessage,
  formatDateTime,
  formatFileSize,
  normalizeTimestamp,
} from './userCenterApi'
import { createDemoGrants } from './userDemoData'

type GrantFilterTab = 'unclaimed' | 'claimed' | 'expired' | 'revoked'

function typeMeta(type: GoodsTypes) {
  if (type === GoodsTypes.Physical) return { label: '实物', Icon: Package }
  if (type === GoodsTypes.Service) return { label: '服务', Icon: Wrench }
  return { label: '虚拟', Icon: Sparkles }
}

function statusMeta(status: RewardGrantStatus): { label: string; tone: StatusTone } {
  switch (status) {
    case RewardGrantStatus.Unclaimed:
      return { label: '待领取', tone: 'warning' }
    case RewardGrantStatus.Claimed:
      return { label: '已领取', tone: 'success' }
    case RewardGrantStatus.Expired:
      return { label: '已过期', tone: 'neutral' }
    case RewardGrantStatus.Revoked:
      return { label: '已撤销', tone: 'danger' }
    default:
      return { label: '不可用', tone: 'neutral' }
  }
}

function formatRemaining(expireAt?: number | null): string {
  const ms = normalizeTimestamp(expireAt)
  if (!ms) return '长期有效'
  const diff = ms - Date.now()
  if (diff <= 0) return '已过期'
  const days = Math.floor(diff / 86_400_000)
  if (days >= 1) return `剩余 ${days} 天`
  const hours = Math.max(1, Math.floor(diff / 3_600_000))
  return `剩余 ${hours} 小时`
}

export function UserGrantsPage() {
  const navigate = useNavigate()
  const { account, biliAuth, isDemoMode, refreshGrantCount } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [demoGrants, setDemoGrants] = useState<UserGrantRecordModel[]>(createDemoGrants)
  const [filterTab, setFilterTab] = useState<GrantFilterTab>('unclaimed')

  const [claimTarget, setClaimTarget] = useState<UserGrantRecordModel | null>(null)
  const [selectedAddress, setSelectedAddress] = useState<ShippingAddressInfo | undefined>(undefined)
  const [serviceAnswers, setServiceAnswers] = useState<Record<string, string>>({})
  const [claimRemark, setClaimRemark] = useState('')
  const [claiming, setClaiming] = useState(false)

  const [claimedOrder, setClaimedOrder] = useState<ResponsePointOrder2UserModel | null>(null)
  const [downloadingFileId, setDownloadingFileId] = useState<number | null>(null)

  const grantsQuery = useQuery({
    queryKey: ['user-center', 'grants', account?.id ?? 0, biliAuth?.id ?? 0, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoGrants
      return biliGet<UserGrantRecordModel[]>('/api/point/user/grants', undefined, hasStationSession)
    },
    staleTime: 20_000,
  })

  const grants = useMemo(
    () => (isDemoMode ? demoGrants : (grantsQuery.data ?? [])),
    [isDemoMode, demoGrants, grantsQuery.data],
  )

  const counts = useMemo(() => {
    let unclaimed = 0
    let claimed = 0
    let expired = 0
    let revoked = 0
    for (const g of grants) {
      if (g.status === RewardGrantStatus.Unclaimed) unclaimed += 1
      else if (g.status === RewardGrantStatus.Claimed) claimed += 1
      else if (g.status === RewardGrantStatus.Expired) expired += 1
      else if (g.status === RewardGrantStatus.Revoked) revoked += 1
    }
    return { unclaimed, claimed, expired, revoked }
  }, [grants])

  const filteredGrants = useMemo(() => {
    const statusMap: Record<GrantFilterTab, RewardGrantStatus> = {
      unclaimed: RewardGrantStatus.Unclaimed,
      claimed: RewardGrantStatus.Claimed,
      expired: RewardGrantStatus.Expired,
      revoked: RewardGrantStatus.Revoked,
    }
    const targetStatus = statusMap[filterTab]
    return grants.filter((item) => item.status === targetStatus)
  }, [grants, filterTab])

  const openClaimDialog = (grant: UserGrantRecordModel) => {
    setClaimTarget(grant)
    setSelectedAddress(undefined)
    setServiceAnswers({})
    setClaimRemark('')
  }

  const getMultiSelectValues = (fieldId: string): string[] => {
    const raw = serviceAnswers[fieldId]
    return raw ? raw.split('\n').filter(Boolean) : []
  }

  const toggleMultiSelectOption = (fieldId: string, opt: string, checked: boolean) => {
    const current = getMultiSelectValues(fieldId)
    const next = checked
      ? current.includes(opt)
        ? current
        : [...current, opt]
      : current.filter((item) => item !== opt)
    setServiceAnswers((prev) => ({ ...prev, [fieldId]: next.join('\n') }))
  }

  const handleConfirmClaim = async () => {
    if (!claimTarget) return
    if (claimTarget.needAddress && !selectedAddress) {
      toast.warning('请选择收货地址')
      return
    }
    if (claimTarget.goodsType === GoodsTypes.Service && claimTarget.serviceConfig?.fields?.length) {
      for (const field of claimTarget.serviceConfig.fields) {
        if (field.required && !serviceAnswers[field.id]?.trim()) {
          toast.warning(`请填写：${field.label}`)
          return
        }
      }
    }

    const payload: ClaimGrantRequest = {
      grantId: claimTarget.id,
      address: claimTarget.needAddress ? selectedAddress : undefined,
      answers: claimTarget.goodsType === GoodsTypes.Service ? serviceAnswers : undefined,
      remark: claimRemark.trim() || undefined,
    }

    setClaiming(true)
    try {
      if (isDemoMode) {
        const orderId = 5100 + claimTarget.id
        const mockOrder: ResponsePointOrder2UserModel = {
          id: orderId,
          point: 0,
          type: claimTarget.goodsType,
          address: selectedAddress,
          goods: {
            id: claimTarget.goodsId,
            name: claimTarget.goodsName,
            description: claimTarget.goodsDescription,
            price: 0,
            originalPrice: 0,
            isOnDiscount: false,
            salePhase: 0,
            tags: [],
            images: [],
            status: GoodsStatus.Normal,
            type: claimTarget.goodsType,
            isPinned: false,
            isAllowRebuy: false,
            maxBuyCount: 1,
            createAt: claimTarget.createAt,
            canFreeBuy: true,
            hasGuardFreePrivilege: false,
            allowGuardLevel: GuardLevel.None,
            grantOnly: true,
            purchasedCount: 1,
            soldCount: 1,
            hasPurchased: true,
            canPurchase: false,
            collectUrl: claimTarget.collectUrl,
            embedCollectUrl: claimTarget.embedCollectUrl,
            serviceConfig: claimTarget.serviceConfig,
            content:
              claimTarget.goodsType === GoodsTypes.Virtual
                ? 'VTSURU-GRANT-DEMO-KEY-2026'
                : undefined,
            keySelectionMode: VirtualKeySelectionMode.Random,
            setting: {
              grantOnly: true,
            },
          },
          status:
            claimTarget.goodsType === GoodsTypes.Virtual
              ? PointOrderStatus.Completed
              : PointOrderStatus.Pending,
          remark: claimRemark.trim() || null,
          createAt: Date.now(),
        }
        setDemoGrants((prev) =>
          prev.map((item) =>
            item.id === claimTarget.id
              ? {
                  ...item,
                  status: RewardGrantStatus.Claimed,
                  claimedAt: Date.now(),
                  orderId,
                }
              : item,
          ),
        )
        setClaimTarget(null)
        setClaimedOrder(mockOrder)
        toast.success('领取成功，已存入「我的订单」')
        return
      }

      const order = await biliPost<ResponsePointOrder2UserModel>(
        '/api/point/user/grants/claim',
        payload satisfies ClaimGrantRequest,
        undefined,
        hasStationSession,
      )
      setClaimTarget(null)
      setClaimedOrder(order)
      toast.success('领取成功，已存入「我的订单」')
      await Promise.all([grantsQuery.refetch(), refreshGrantCount()])
    } catch (err) {
      toast.error(`领取失败：${extractErrorMessage(err)}`)
    } finally {
      setClaiming(false)
    }
  }

  const handleDownloadAttachment = async (orderId: number, fileId: number) => {
    if (isDemoMode) {
      toast.info('演示模式下暂不提供真实文件下载')
      return
    }
    setDownloadingFileId(fileId)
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
      setDownloadingFileId(null)
    }
  }

  const claimedAssignedKeys = useMemo(() => {
    const subs = claimedOrder?.selectedSubItems ?? []
    return subs.flatMap((s) => s.assignedVirtualKeys ?? []).filter(Boolean)
  }, [claimedOrder])

  return (
    <div className="space-y-4">
      <PageHeader
        title="待领取礼物"
        description="主播为你发放的上舰礼遇与定向赠礼会直接出现在这里，领取后自动生成订单记录。"
        actions={
          <Button
            variant="outline"
            disabled={grantsQuery.isFetching}
            onClick={() => void grantsQuery.refetch()}
          >
            <RefreshCw className={`size-3.5 ${grantsQuery.isFetching ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        }
      />

      <div className="flex-between flex-wrap gap-2">
        <Tabs
          value={filterTab}
          onValueChange={(val) => setFilterTab((val as GrantFilterTab) || 'unclaimed')}
        >
          <TabsList>
            <TabsTrigger value="unclaimed">
              待领取
              {counts.unclaimed > 0 ? (
                <Badge
                  variant="warning"
                  size="xs"
                  className="ml-1 font-mono"
                >
                  {counts.unclaimed}
                </Badge>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="claimed">
              已领取
              {counts.claimed > 0 ? (
                <span className="ml-1 text-muted-foreground tabular-nums">({counts.claimed})</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="expired">
              已过期
              {counts.expired > 0 ? (
                <span className="ml-1 text-muted-foreground tabular-nums">({counts.expired})</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="revoked">
              已撤销
              {counts.revoked > 0 ? (
                <span className="ml-1 text-muted-foreground tabular-nums">({counts.revoked})</span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Button
          variant="ghost"
          size="xs"
          onClick={() => void navigate({ to: '/manage/user/orders' })}
        >
          查看我的全部订单
          <ExternalLink className="size-3" />
        </Button>
      </div>

      {grantsQuery.isPending ? (
        <div className="py-14 flex-center">
          <Spin label="正在加载待领取礼物..." />
        </div>
      ) : filteredGrants.length === 0 ? (
        <SurfaceCard padding="lg">
          <Empty
            icon={<Gift className="size-8" />}
            title={filterTab === 'unclaimed' ? '当前没有待领取的礼物' : '暂无对应状态的记录'}
            description="在支持自动发礼的主播直播间上舰，或主播向你的账号定向发放礼物后，会出现在这里。"
          />
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredGrants.map((item) => {
            const meta = statusMeta(item.status)
            const tMeta = typeMeta(item.goodsType)
            const TypeIcon = tMeta.Icon
            const isUnclaimed = item.status === RewardGrantStatus.Unclaimed

            return (
              <SurfaceCard
                key={item.id}
                padding="md"
                className={`space-y-3 ${isUnclaimed ? '' : 'opacity-75'}`}
              >
                <div className="flex-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar className="size-5 shrink-0 border border-border/60">
                      <AvatarImage src={item.owner?.faceUrl ?? undefined} />
                      <AvatarFallback>{(item.owner?.name || '主').slice(0, 1)}</AvatarFallback>
                    </Avatar>
                    <span className="font-medium text-foreground truncate">
                      {item.owner?.name || '主播'}
                    </span>
                    <Badge
                      variant="outline"
                      size="xs"
                    >
                      {item.source === RewardGrantSource.GuardAuto ? '上舰礼遇' : '定向发放'}
                    </Badge>
                  </div>

                  <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                </div>

                <div className="flex items-start gap-3">
                  {item.cover?.path ? (
                    <img
                      src={item.cover.path}
                      alt={item.goodsName}
                      referrerPolicy="no-referrer"
                      className="size-16 rounded-md object-cover shrink-0 border border-border/60 bg-muted"
                    />
                  ) : (
                    <div className="size-16 rounded-md shrink-0 border border-border/60 bg-muted flex-center text-muted-foreground">
                      <Gift className="size-6" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-semibold text-foreground line-clamp-1">
                        {item.goodsName}
                      </span>
                      <Badge
                        variant="secondary"
                        size="xs"
                        className="tabular-nums"
                      >
                        ×{item.quantity}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <TypeIcon className="size-3" />
                        {tMeta.label}
                      </span>
                      {item.subItemName ? (
                        <>
                          <span>·</span>
                          <span>款式：{item.subItemName}</span>
                        </>
                      ) : null}
                      {item.hasPrivateAttachments ? (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 text-brand">
                            <Paperclip className="size-3" />
                            含专属附件
                          </span>
                        </>
                      ) : null}
                    </div>

                    {item.remark ? (
                      <p className="text-xs text-muted-foreground bg-muted/40 rounded px-2 py-1 line-clamp-2">
                        {item.remark}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex-between gap-2 pt-2 border-t border-border/60 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="tabular-nums">发放：{formatDateTime(item.createAt)}</span>
                    {isUnclaimed ? (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                        <Clock className="size-3" />
                        {formatRemaining(item.expireAt)}
                      </span>
                    ) : item.claimedAt ? (
                      <span className="tabular-nums">领取：{formatDateTime(item.claimedAt)}</span>
                    ) : null}
                  </div>

                  <div className="shrink-0">
                    {isUnclaimed ? (
                      <Button
                        variant="brand"
                        onClick={() => openClaimDialog(item)}
                      >
                        <Gift className="size-3.5" />
                        立即领取
                      </Button>
                    ) : item.status === RewardGrantStatus.Claimed && item.orderId ? (
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => void navigate({ to: '/manage/user/orders' })}
                      >
                        查看订单 #{item.orderId}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </SurfaceCard>
            )
          })}
        </div>
      )}

      {/* 领取弹窗 */}
      <Dialog
        open={Boolean(claimTarget)}
        onOpenChange={(open) => !open && setClaimTarget(null)}
      >
        <DialogContent className="sm:max-w-lg max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>领取礼物：{claimTarget?.goodsName}</DialogTitle>
            <DialogDescription>
              无需消耗积分，领取后将自动生成订单并保存在「我的订单」中以便随时查看。
            </DialogDescription>
          </DialogHeader>

          {claimTarget ? (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin pr-1 space-y-4">
              <div className="p-3 rounded-lg border border-border/70 bg-muted/20 flex items-center gap-3">
                {claimTarget.cover?.path ? (
                  <img
                    src={claimTarget.cover.path}
                    alt={claimTarget.goodsName}
                    referrerPolicy="no-referrer"
                    className="size-12 rounded-md object-cover shrink-0 border border-border/60"
                  />
                ) : (
                  <div className="size-12 rounded-md shrink-0 border border-border/60 bg-muted flex-center text-muted-foreground">
                    <Gift className="size-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1 text-xs space-y-0.5">
                  <div className="font-semibold text-foreground truncate">
                    {claimTarget.goodsName}
                    {claimTarget.subItemName ? ` · ${claimTarget.subItemName}` : ''} ×
                    {claimTarget.quantity}
                  </div>
                  {claimTarget.goodsDescription ? (
                    <p className="text-muted-foreground line-clamp-2">
                      {claimTarget.goodsDescription}
                    </p>
                  ) : null}
                </div>
              </div>

              {claimTarget.needAddress ? (
                <FormField
                  label="收货地址"
                  required
                  description="用于主播寄送实物礼物"
                >
                  <ShippingAddressPicker
                    value={selectedAddress}
                    onChange={setSelectedAddress}
                  />
                </FormField>
              ) : claimTarget.goodsType === GoodsTypes.Physical && claimTarget.collectUrl ? (
                <Alert>
                  <AlertDescription className="text-xs">
                    该实物礼物由主播通过外部表单收集收货信息，确认领取后即可打开收集链接填写。
                  </AlertDescription>
                </Alert>
              ) : null}

              {claimTarget.goodsType === GoodsTypes.Service ? (
                <div className="space-y-3">
                  {claimTarget.serviceConfig?.rules ? (
                    <Alert>
                      <AlertDescription className="text-xs whitespace-pre-wrap">
                        {claimTarget.serviceConfig.rules}
                      </AlertDescription>
                    </Alert>
                  ) : null}

                  {claimTarget.serviceConfig?.fields?.length ? (
                    <div className="space-y-3 p-3 rounded-lg bg-muted/20 border border-border/60">
                      {claimTarget.serviceConfig.fields.map((field) => (
                        <FormField
                          key={field.id}
                          label={field.label}
                          required={field.required}
                        >
                          {field.type === ServiceFieldType.Select ? (
                            <Select
                              value={serviceAnswers[field.id] ?? ''}
                              onValueChange={(val) =>
                                setServiceAnswers((prev) => ({
                                  ...prev,
                                  [field.id]: val ?? '',
                                }))
                              }
                            >
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder={`请选择${field.label}`} />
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
                          ) : field.type === ServiceFieldType.MultiSelect ? (
                            <div className="flex flex-wrap gap-3 pt-1">
                              {field.options.map((opt) => (
                                <label
                                  key={opt}
                                  className="inline-flex items-center gap-1.5 text-xs cursor-pointer"
                                >
                                  <Checkbox
                                    checked={getMultiSelectValues(field.id).includes(opt)}
                                    onCheckedChange={(checked) =>
                                      toggleMultiSelectOption(field.id, opt, Boolean(checked))
                                    }
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))}
                            </div>
                          ) : field.type === ServiceFieldType.Date ? (
                            <Input
                              type="date"
                              value={serviceAnswers[field.id] ?? ''}
                              onChange={(e) =>
                                setServiceAnswers((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                            />
                          ) : field.type === ServiceFieldType.Number ? (
                            <NumberField
                              value={
                                serviceAnswers[field.id]
                                  ? Number(serviceAnswers[field.id])
                                  : undefined
                              }
                              showButtons={false}
                              onValueChange={(val) =>
                                setServiceAnswers((prev) => ({
                                  ...prev,
                                  [field.id]: val == null ? '' : String(val),
                                }))
                              }
                            />
                          ) : field.type === ServiceFieldType.Textarea ? (
                            <Textarea
                              rows={3}
                              maxLength={2000}
                              className="resize-none"
                              value={serviceAnswers[field.id] ?? ''}
                              placeholder={`请输入${field.label}`}
                              onChange={(e) =>
                                setServiceAnswers((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                            />
                          ) : (
                            <Input
                              type={field.type === ServiceFieldType.Url ? 'url' : 'text'}
                              maxLength={300}
                              value={serviceAnswers[field.id] ?? ''}
                              placeholder={
                                field.type === ServiceFieldType.Url
                                  ? '请输入完整链接'
                                  : `请输入${field.label}`
                              }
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
                  ) : null}
                </div>
              ) : null}

              {claimTarget.goodsType === GoodsTypes.Virtual ? (
                <Alert>
                  <AlertDescription className="text-xs">
                    点击确认后将立即解锁该虚拟礼物的交付内容
                    {claimTarget.hasPrivateAttachments ? '与专属附件下载' : ''}。
                  </AlertDescription>
                </Alert>
              ) : (
                <FormField label="给主播的备注（可选）">
                  <Input
                    value={claimRemark}
                    maxLength={300}
                    onChange={(e) => setClaimRemark(e.target.value)}
                    placeholder="如有特殊说明可在此填写"
                  />
                </FormField>
              )}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setClaimTarget(null)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={claiming}
              onClick={() => void handleConfirmClaim()}
            >
              {claiming ? '领取中...' : '确认领取'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 领取结果弹窗 */}
      <Dialog
        open={Boolean(claimedOrder)}
        onOpenChange={(open) => !open && setClaimedOrder(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-emerald-600" />
              领取成功
            </DialogTitle>
            <DialogDescription>
              已生成订单 #{claimedOrder?.id}，后续随时可在「我的订单」中重新查看。
            </DialogDescription>
          </DialogHeader>

          {claimedOrder ? (
            <div className="space-y-3 text-xs">
              {claimedOrder.type === GoodsTypes.Virtual && claimedOrder.goods.content ? (
                <div className="space-y-1.5">
                  <div className="flex-between">
                    <span className="font-medium text-foreground">交付内容</span>
                    <CopyButton
                      text={claimedOrder.goods.content}
                      label="复制内容"
                    />
                  </div>
                  <div className="p-3 rounded-md border border-border bg-muted/30 whitespace-pre-wrap break-all font-mono">
                    {claimedOrder.goods.content}
                  </div>
                </div>
              ) : null}

              {claimedAssignedKeys.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex-between">
                    <span className="font-medium text-foreground">专属兑换码 / 卡密</span>
                    <CopyButton
                      text={claimedAssignedKeys.join('\n')}
                      label="复制全部"
                    />
                  </div>
                  <div className="p-3 rounded-md border border-border bg-muted/30 font-mono space-y-1">
                    {claimedAssignedKeys.map((key) => (
                      <div
                        key={key}
                        className="break-all"
                      >
                        {key}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {claimedOrder.privateAttachments?.length ? (
                <div className="space-y-1.5">
                  <span className="font-medium text-foreground block">专属附件</span>
                  <div className="space-y-1.5">
                    {claimedOrder.privateAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex-between gap-2 p-2.5 rounded-md border border-border bg-card"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Paperclip className="size-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate font-medium text-foreground">{att.name}</span>
                          <span className="text-muted-foreground shrink-0">
                            ({formatFileSize(att.size)})
                          </span>
                        </div>
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={downloadingFileId === att.id}
                          onClick={() => void handleDownloadAttachment(claimedOrder.id, att.id)}
                        >
                          <Download className="size-3" />
                          下载
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {claimedOrder.type === GoodsTypes.Physical && claimedOrder.goods.collectUrl ? (
                <div className="p-3 rounded-md border border-border bg-muted/20 flex-between gap-2">
                  <span className="text-muted-foreground">
                    请前往主播提供的收集表填写收货地址：
                  </span>
                  <Button
                    size="xs"
                    onClick={() =>
                      window.open(
                        claimedOrder.goods.collectUrl ?? '',
                        '_blank',
                        'noopener,noreferrer',
                      )
                    }
                  >
                    前往填写
                    <ExternalLink className="size-3" />
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setClaimedOrder(null)}
            >
              留在此页
            </Button>
            <Button
              variant="brand"
              onClick={() => {
                setClaimedOrder(null)
                void navigate({ to: '/manage/user/orders' })
              }}
            >
              前往我的订单
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
