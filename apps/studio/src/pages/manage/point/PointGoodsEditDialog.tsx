import { GoodsSalePhase } from '@vtsuru/api/generated'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { Upload, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { AssistantTrigger } from '../../../assistant/AssistantHost'
import { studioPost } from '../../../auth/account'
import { GoodsCard } from './GoodsCard'
import { GoodsDeliverySection } from './PointGoodsDeliverySection'
import { GoodsPrivilegeSection, GoodsScheduleSection } from './PointGoodsRuleSections'
import { GoodsSubItemsSection, nextTempSubItemId } from './PointGoodsSubItemsSection'
import {
  buildGoodsCategoryMap,
  buildGoodsCategoryTree,
  flattenCategorySelectOptions,
  getCategoryPathLabel,
  GoodsStatus,
  GoodsTypes,
  GuardLevel,
  uploadPointFiles,
  VirtualKeySelectionMode,
  type APIFileModel,
  type GoodsCategoryModel,
  type RequestPointGoodsModel,
  type ResponsePointGoodsModel,
  type ResponseSubPointGoodsModel,
  type TempGuardFreeDate,
  type VirtualAttachmentModel,
} from './types'

interface PointGoodsEditDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingGoods?: ResponsePointGoodsModel
  duplicateFrom?: ResponsePointGoodsModel
  existTags: string[]
  categories: GoodsCategoryModel[]
  isDemoMode: boolean
  onSaved: (goods: ResponsePointGoodsModel) => void
  onOpenCategoryManager: () => void
}

function createDefaultGoodsRequest(): RequestPointGoodsModel {
  return {
    name: '',
    price: 100,
    status: GoodsStatus.Normal,
    type: GoodsTypes.Virtual,
    description: '',
    content: '',
    isAllowRebuy: true,
    maxBuyCount: 1,
    count: undefined,
    isPinned: false,
    categoryId: null,
    tags: [],
    virtualKeys: [],
    keySelectionMode: VirtualKeySelectionMode.None,
    subItems: [],
    maxSubItemSelections: 0,
    saleStartTime: undefined,
    saleEndTime: undefined,
    discountPrice: undefined,
    discountStartTime: undefined,
    discountEndTime: undefined,
    setting: {
      allowGuardLevel: GuardLevel.None,
      allowGuardFreeMinLevel: GuardLevel.None,
      grantOnly: false,
    },
  }
}

function initFromGoods(item: ResponsePointGoodsModel | undefined, duplicate: boolean) {
  if (!item) {
    return {
      goods: createDefaultGoodsRequest(),
      privateAttachments: [] as VirtualAttachmentModel[],
      isAllowedPrivacyPolicy: false,
      defaultAccordions: [] as string[],
    }
  }
  const copied: RequestPointGoodsModel = {
    id: duplicate ? undefined : item.id,
    name: duplicate ? `${item.name} (副本)` : item.name,
    price: item.originalPrice ?? item.price,
    status: duplicate ? GoodsStatus.Normal : item.status,
    type: item.type,
    description: item.description ?? '',
    content: item.content ?? '',
    collectUrl: item.collectUrl?.trim() ? item.collectUrl : undefined,
    embedCollectUrl: item.embedCollectUrl,
    count: item.count ?? undefined,
    categoryId: item.categoryId ?? null,
    tags: [...(item.tags ?? [])],
    cover: item.cover ? { ...item.cover } : undefined,
    virtualKeys: [...(item.virtualKeys ?? [])],
    keySelectionMode: item.keySelectionMode ?? VirtualKeySelectionMode.None,
    isPinned: duplicate ? false : item.isPinned,
    isAllowRebuy: item.isAllowRebuy,
    maxBuyCount: item.maxBuyCount,
    maxSubItemSelections: item.maxSubItemSelections ?? 0,
    saleStartTime: item.saleStartTime ?? undefined,
    saleEndTime: item.saleEndTime ?? undefined,
    discountPrice: item.discountPrice ?? undefined,
    discountStartTime: item.discountStartTime ?? undefined,
    discountEndTime: item.discountEndTime ?? undefined,
    serviceConfig: item.serviceConfig ? structuredClone(item.serviceConfig) : undefined,
    setting: item.setting
      ? {
          ...structuredClone(item.setting),
          guardFreeMonths:
            item.setting.guardFree && !item.setting.guardFreeMonths?.length
              ? [item.setting.guardFree]
              : item.setting.guardFreeMonths,
        }
      : {
          allowGuardLevel: GuardLevel.None,
          allowGuardFreeMinLevel: GuardLevel.None,
          grantOnly: false,
        },
    subItems: (item.subItems ?? []).map((sub) => {
      const isInherited =
        sub.cover?.id != null && item.cover?.id != null && sub.cover.id === item.cover.id
      return {
        id: duplicate ? nextTempSubItemId() : sub.id,
        name: sub.name ?? '',
        price: sub.originalPrice ?? sub.price,
        stock: sub.count ?? undefined,
        description: sub.description ?? undefined,
        cover: isInherited ? undefined : sub.cover ? { ...sub.cover } : undefined,
        isAllowRebuy: sub.isAllowRebuy,
        maxBuyCount: sub.maxBuyCount,
      }
    }),
  }

  const accordions: string[] = []
  if ((copied.subItems?.length ?? 0) > 0) accordions.push('subItems')
  if (
    copied.saleStartTime != null ||
    copied.saleEndTime != null ||
    copied.discountPrice != null ||
    copied.discountStartTime != null ||
    copied.discountEndTime != null
  ) {
    accordions.push('schedule')
  }
  if (
    !copied.isAllowRebuy ||
    copied.maxBuyCount > 1 ||
    (copied.setting.allowGuardLevel ?? GuardLevel.None) !== GuardLevel.None ||
    copied.setting.guardFreeMonths != null ||
    copied.setting.grantOnly
  ) {
    accordions.push('rules')
  }

  return {
    goods: copied,
    privateAttachments: [...(item.privateAttachments ?? [])],
    isAllowedPrivacyPolicy:
      !duplicate && item.type === GoodsTypes.Physical && item.collectUrl == null,
    defaultAccordions: accordions,
  }
}

function hasDuplicateMonths(months?: TempGuardFreeDate[] | null): boolean {
  if (!months || months.length <= 1) return false
  const seen = new Set<string>()
  for (const m of months) {
    const key = `${m.year}-${m.month}`
    if (seen.has(key)) return true
    seen.add(key)
  }
  return false
}

function buildPreviewGoods(
  g: RequestPointGoodsModel,
  privateAttachments: VirtualAttachmentModel[],
): ResponsePointGoodsModel {
  const now = Date.now()
  const basePrice = g.price ?? 0
  const isDiscountActive =
    g.discountPrice != null &&
    g.discountPrice >= 0 &&
    g.discountPrice < basePrice &&
    (!g.discountStartTime || now >= g.discountStartTime) &&
    (!g.discountEndTime || now <= g.discountEndTime)
  const effectivePrice = isDiscountActive ? g.discountPrice! : basePrice
  const ratio =
    isDiscountActive && basePrice > 0 ? Math.max(0, Math.min(1, effectivePrice / basePrice)) : 1
  const salePhase =
    g.saleStartTime && now < g.saleStartTime
      ? GoodsSalePhase.NotStarted
      : g.saleEndTime && now > g.saleEndTime
        ? GoodsSalePhase.Ended
        : GoodsSalePhase.Active
  const hasGuardFree = g.setting.guardFreeMonths != null
  const previewSubItems: ResponseSubPointGoodsModel[] = (g.subItems ?? []).map((sub, idx) => ({
    id: sub.id ?? -(idx + 1),
    name: sub.name?.trim() || `款式 #${idx + 1}`,
    originalPrice: sub.price ?? 0,
    price: isDiscountActive ? Number(((sub.price ?? 0) * ratio).toFixed(2)) : (sub.price ?? 0),
    count: sub.stock ?? null,
    description: sub.description ?? undefined,
    tags: g.tags ?? [],
    type: g.type,
    embedCollectUrl: Boolean(g.embedCollectUrl),
    isAllowRebuy: sub.isAllowRebuy ?? g.isAllowRebuy,
    maxBuyCount: sub.maxBuyCount ?? g.maxBuyCount,
    canFreeBuy: hasGuardFree,
    allowGuardLevel: g.setting.allowGuardLevel ?? GuardLevel.None,
    setting: g.setting,
    cover: sub.cover,
  }))

  return {
    id: g.id ?? Date.now(),
    name: g.name?.trim() || '未命名礼物',
    description: g.description?.trim() || '暂无描述',
    content: g.content ?? null,
    collectUrl: g.collectUrl ?? null,
    embedCollectUrl: Boolean(g.embedCollectUrl),
    setting: g.setting,
    serviceConfig: g.serviceConfig,
    virtualKeys: g.virtualKeys ?? [],
    keySelectionMode: g.keySelectionMode,
    privateAttachments,
    count: g.count ?? null,
    originalPrice: basePrice,
    price: effectivePrice,
    isOnDiscount: isDiscountActive,
    discountPrice: g.discountPrice ?? null,
    discountStartTime: g.discountStartTime ?? null,
    discountEndTime: g.discountEndTime ?? null,
    saleStartTime: g.saleStartTime ?? null,
    saleEndTime: g.saleEndTime ?? null,
    salePhase,
    categoryId: g.categoryId ?? null,
    tags: g.tags ?? [],
    images: [],
    status: g.status,
    type: g.type,
    isPinned: Boolean(g.isPinned),
    isAllowRebuy: g.isAllowRebuy,
    maxBuyCount: g.maxBuyCount,
    maxSubItemSelections: g.maxSubItemSelections || null,
    createAt: now,
    canFreeBuy: hasGuardFree,
    hasGuardFreePrivilege: hasGuardFree,
    allowGuardLevel: g.setting.allowGuardLevel ?? GuardLevel.None,
    grantOnly: Boolean(g.setting.grantOnly),
    cover: g.cover,
    purchasedCount: 0,
    soldCount: 0,
    hasPurchased: false,
    canPurchase: true,
    subItems: previewSubItems.length > 0 ? previewSubItems : null,
  }
}

export function PointGoodsEditDialog({
  open,
  onOpenChange,
  editingGoods,
  duplicateFrom,
  existTags,
  categories,
  isDemoMode,
  onSaved,
  onOpenCategoryManager,
}: PointGoodsEditDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      {open ? (
        <PointGoodsEditDialogBody
          key={`${editingGoods?.id ?? 'new'}:${duplicateFrom?.id ?? 'none'}`}
          onOpenChange={onOpenChange}
          editingGoods={editingGoods}
          duplicateFrom={duplicateFrom}
          existTags={existTags}
          categories={categories}
          isDemoMode={isDemoMode}
          onSaved={onSaved}
          onOpenCategoryManager={onOpenCategoryManager}
        />
      ) : null}
    </Dialog>
  )
}

function PointGoodsEditDialogBody({
  onOpenChange,
  editingGoods,
  duplicateFrom,
  existTags,
  categories,
  isDemoMode,
  onSaved,
  onOpenCategoryManager,
}: Omit<PointGoodsEditDialogProps, 'open'>) {
  const [initialState] = useState(() =>
    duplicateFrom ? initFromGoods(duplicateFrom, true) : initFromGoods(editingGoods, false),
  )
  const [goods, setGoods] = useState<RequestPointGoodsModel>(() => initialState.goods)
  const [privateAttachments, setPrivateAttachments] = useState<VirtualAttachmentModel[]>(
    () => initialState.privateAttachments,
  )
  const [isAllowedPrivacyPolicy, setIsAllowedPrivacyPolicy] = useState(
    () => initialState.isAllowedPrivacyPolicy,
  )
  const [openAccordions, setOpenAccordions] = useState<string[]>(
    () => initialState.defaultAccordions,
  )
  const [tagInput, setTagInput] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingCover, setIsUploadingCover] = useState(false)
  const coverInputRef = useRef<HTMLInputElement>(null)

  const isEditMode = Boolean(goods.id)
  const categoryTree = useMemo(() => buildGoodsCategoryTree(categories), [categories])
  const categoryMap = useMemo(() => buildGoodsCategoryMap(categories), [categories])
  const categoryOptions = useMemo(() => flattenCategorySelectOptions(categoryTree), [categoryTree])
  const previewCategoryLabel = getCategoryPathLabel(goods.categoryId, categoryMap)
  const previewGoods = useMemo(
    () => buildPreviewGoods(goods, privateAttachments),
    [goods, privateAttachments],
  )

  const selectedCategoryVal =
    goods.categoryId && categoryMap.has(goods.categoryId) ? String(goods.categoryId) : '__none__'

  const availableQuickTags = useMemo(() => {
    const current = new Set(goods.tags ?? [])
    return existTags.filter((t) => !current.has(t))
  }, [existTags, goods.tags])

  const addTag = (raw?: string) => {
    const val = (raw ?? tagInput).trim()
    if (!val) return
    if (!(goods.tags ?? []).includes(val)) {
      setGoods((prev) => ({ ...prev, tags: [...(prev.tags ?? []), val] }))
    }
    if (!raw) setTagInput('')
  }

  const handleCoverUpload = async (file: File) => {
    setIsUploadingCover(true)
    try {
      const uploaded: APIFileModel | undefined = isDemoMode
        ? {
            id: Date.now(),
            name: file.name,
            size: file.size,
            path: URL.createObjectURL(file),
            store: 'goods',
          }
        : (await uploadPointFiles([file], 'goods'))[0]
      if (uploaded) {
        setGoods((prev) => ({ ...prev, cover: uploaded }))
        toast.success('封面上传成功')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '封面上传失败')
    } finally {
      setIsUploadingCover(false)
    }
  }

  const validate = (): { msg: string; accordion?: string } | null => {
    if (!goods.name?.trim()) return { msg: '请输入礼物名称' }
    if (goods.price < 0) return { msg: '所需积分不能小于 0' }
    if (goods.count != null && goods.count < 0) return { msg: '礼物库存不能小于 0' }
    if (goods.type === GoodsTypes.Physical) {
      if (goods.collectUrl == null && !isAllowedPrivacyPolicy) {
        return { msg: '请先阅读并同意本站收货隐私协议' }
      }
      if (goods.collectUrl != null && !goods.collectUrl.trim()) {
        return { msg: '请填写站外收集链接' }
      }
    } else if (goods.type === GoodsTypes.Virtual) {
      if (!goods.content?.trim()) return { msg: '请填写虚拟礼物交付内容' }
    }
    if (goods.saleStartTime && goods.saleEndTime && goods.saleStartTime >= goods.saleEndTime) {
      return { msg: '停售时间必须晚于开售时间', accordion: 'schedule' }
    }
    if (goods.discountPrice != null) {
      if (goods.discountPrice < 0) return { msg: '折扣积分不能小于 0', accordion: 'schedule' }
      if (goods.price > 0 && goods.discountPrice >= goods.price) {
        return { msg: '限时折扣积分必须低于原价', accordion: 'schedule' }
      }
    }
    if (
      goods.discountStartTime &&
      goods.discountEndTime &&
      goods.discountStartTime >= goods.discountEndTime
    ) {
      return { msg: '折扣结束时间必须晚于开始时间', accordion: 'schedule' }
    }
    for (const sub of goods.subItems ?? []) {
      if (!sub.name?.trim()) return { msg: '存在未填写名称的款式', accordion: 'subItems' }
      if (sub.price < 0) return { msg: `款式「${sub.name}」积分不能小于 0`, accordion: 'subItems' }
      if (sub.stock != null && sub.stock < 0) {
        return { msg: `款式「${sub.name}」库存不能小于 0`, accordion: 'subItems' }
      }
    }
    if (goods.isAllowRebuy && goods.maxBuyCount <= 0) {
      return { msg: '单人最大兑换数量必须大于 0', accordion: 'rules' }
    }
    if (hasDuplicateMonths(goods.setting.guardFreeMonths)) {
      return { msg: '免费兑换月份不能存在重复月份', accordion: 'rules' }
    }
    if (hasDuplicateMonths(goods.setting.guardLevelMonths)) {
      return { msg: '限定上舰月份不能存在重复月份', accordion: 'rules' }
    }
    return null
  }

  const handleSave = async () => {
    const err = validate()
    if (err) {
      toast.error(err.msg)
      if (err.accordion && !openAccordions.includes(err.accordion)) {
        setOpenAccordions((prev) => [...prev, err.accordion!])
      }
      return
    }

    const payload: RequestPointGoodsModel = {
      ...goods,
      name: goods.name.trim(),
      description: goods.description?.trim() ? goods.description.trim() : undefined,
      categoryId: goods.categoryId && goods.categoryId > 0 ? goods.categoryId : null,
      maxSubItemSelections: goods.maxSubItemSelections || undefined,
      collectUrl:
        goods.type === GoodsTypes.Physical && goods.collectUrl?.trim()
          ? goods.collectUrl.trim()
          : undefined,
      embedCollectUrl: goods.type === GoodsTypes.Physical ? goods.embedCollectUrl : undefined,
      content: goods.type === GoodsTypes.Virtual ? goods.content : undefined,
      virtualKeys:
        goods.type === GoodsTypes.Virtual && goods.keySelectionMode !== VirtualKeySelectionMode.None
          ? goods.virtualKeys
          : [],
      keySelectionMode:
        goods.type === GoodsTypes.Virtual ? goods.keySelectionMode : VirtualKeySelectionMode.None,
      serviceConfig: goods.type === GoodsTypes.Service ? goods.serviceConfig : undefined,
      setting: {
        ...goods.setting,
        privateFileIds:
          goods.type === GoodsTypes.Virtual && privateAttachments.length > 0
            ? privateAttachments.map((f) => f.id)
            : [],
      },
      subItems: (goods.subItems ?? []).map((sub) => ({
        id: sub.id && sub.id > 0 ? sub.id : undefined,
        name: sub.name.trim(),
        price: sub.price,
        stock: sub.stock ?? undefined,
        description: sub.description?.trim() || undefined,
        cover: sub.cover,
        isAllowRebuy: sub.isAllowRebuy === goods.isAllowRebuy ? undefined : sub.isAllowRebuy,
        maxBuyCount: sub.maxBuyCount === goods.maxBuyCount ? undefined : sub.maxBuyCount,
      })),
    }

    setIsSaving(true)
    try {
      const saved = isDemoMode
        ? previewGoods
        : await studioPost<ResponsePointGoodsModel>('/api/point/update-goods', payload)
      toast.success(isEditMode ? '修改礼物成功' : '添加礼物成功')
      onSaved(saved)
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '保存失败')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
      <DialogHeader className="flex flex-row flex-wrap items-center gap-2 border-b border-border/70 px-5 py-3.5 pr-12">
        <DialogTitle className="text-sm font-semibold">
          {isEditMode ? `修改礼物 · ${goods.name || ''}` : '添加礼物'}
        </DialogTitle>
        {!isEditMode && !duplicateFrom && (
          <AssistantTrigger
            label="AI 口述上架"
            beforeOpen={() => onOpenChange(false)}
            docked
            entity={{ entityType: 'goods', entityLabel: '积分商城礼物' }}
            prompt="帮我上架一个新的积分商城礼物，我来告诉你名称、所需积分、类型和说明。"
          />
        )}
      </DialogHeader>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 scrollbar-thin">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_272px] gap-6 items-start">
          <div className="space-y-5 min-w-0">
            <section className="space-y-3.5">
              <div className="text-xs font-semibold text-muted-foreground border-b pb-1">
                基本信息
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <FormField
                  label="礼物名称"
                  required
                >
                  <Input
                    value={goods.name}
                    onChange={(e) => setGoods((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="请输入礼物名称"
                    maxLength={200}
                  />
                </FormField>

                <FormField
                  label="所需积分"
                  required
                >
                  <NumberField
                    min={0}
                    value={goods.price}
                    onValueChange={(v) => setGoods((prev) => ({ ...prev, price: v ?? 0 }))}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <FormField label="库存设置">
                  <div className="flex items-center gap-3 min-h-8">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Checkbox
                        id="goods-unlimited-stock"
                        checked={goods.count == null}
                        onCheckedChange={(v) =>
                          setGoods((prev) => ({ ...prev, count: v ? undefined : 10 }))
                        }
                      />
                      <label
                        htmlFor="goods-unlimited-stock"
                        className="text-xs cursor-pointer"
                      >
                        不限库存
                      </label>
                    </div>
                    {goods.count != null && (
                      <NumberField
                        min={0}
                        className="flex-1"
                        value={goods.count}
                        onValueChange={(v) => setGoods((prev) => ({ ...prev, count: v ?? 0 }))}
                      />
                    )}
                  </div>
                </FormField>

                <FormField label="展示与置顶">
                  <div className="flex items-center gap-2 min-h-8">
                    <Checkbox
                      id="goods-pinned"
                      checked={Boolean(goods.isPinned)}
                      onCheckedChange={(v) =>
                        setGoods((prev) => ({ ...prev, isPinned: Boolean(v) }))
                      }
                    />
                    <label
                      htmlFor="goods-pinned"
                      className="text-xs cursor-pointer"
                    >
                      在礼物列表顶部置顶显示
                    </label>
                  </div>
                </FormField>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <FormField label="礼物类型">
                  <ToggleGroup
                    value={[String(goods.type)]}
                    onValueChange={(vals) => {
                      const raw = vals[vals.length - 1]
                      if (raw === undefined) return
                      const type = Number(raw) as GoodsTypes
                      setGoods((prev) => ({
                        ...prev,
                        type,
                        serviceConfig:
                          type === GoodsTypes.Service
                            ? (prev.serviceConfig ?? { fields: [], rules: '', paused: false })
                            : prev.serviceConfig,
                      }))
                    }}
                  >
                    <ToggleGroupItem value={String(GoodsTypes.Virtual)}>虚拟礼物</ToggleGroupItem>
                    <ToggleGroupItem value={String(GoodsTypes.Physical)}>实体礼物</ToggleGroupItem>
                    <ToggleGroupItem value={String(GoodsTypes.Service)}>服务礼物</ToggleGroupItem>
                  </ToggleGroup>
                </FormField>

                <FormField label="所属分类">
                  <div className="flex items-center gap-2">
                    <Select
                      value={selectedCategoryVal}
                      onValueChange={(val) =>
                        setGoods((prev) => ({
                          ...prev,
                          categoryId: val === '__none__' || val == null ? null : Number(val),
                        }))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="未分类" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">未分类</SelectItem>
                        {categoryOptions.map((opt) => (
                          <SelectItem
                            key={opt.value}
                            value={opt.value}
                          >
                            {opt.isChild ? `└ ${opt.displayLabel}` : opt.displayLabel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onOpenCategoryManager}
                    >
                      管理
                    </Button>
                  </div>
                </FormField>
              </div>

              <FormField
                label="礼物描述"
                extra={`${(goods.description ?? '').length}/500`}
              >
                <Textarea
                  rows={2}
                  maxLength={500}
                  value={goods.description ?? ''}
                  placeholder="可选，输入关于礼物的详细介绍与说明"
                  onChange={(e) => setGoods((prev) => ({ ...prev, description: e.target.value }))}
                />
              </FormField>

              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] gap-3.5 items-start">
                <FormField
                  label="属性标签"
                  description="用于前台辅助筛选（如限时、返场、自印）"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Input
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        placeholder="输入标签名后回车添加"
                        className="flex-1"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            addTag()
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!tagInput.trim()}
                        onClick={() => addTag()}
                      >
                        添加
                      </Button>
                    </div>
                    {(goods.tags?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {goods.tags?.map((tag) => (
                          <Badge
                            key={tag}
                            variant="brand"
                            className="gap-1"
                          >
                            <span>{tag}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`移除标签 ${tag}`}
                              onClick={() =>
                                setGoods((prev) => ({
                                  ...prev,
                                  tags: (prev.tags ?? []).filter((t) => t !== tag),
                                }))
                              }
                            >
                              <X className="size-3" />
                            </Button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    {availableQuickTags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs text-muted-foreground">快速添加:</span>
                        {availableQuickTags.map((tag) => (
                          <Button
                            key={tag}
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => addTag(tag)}
                          >
                            + {tag}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                </FormField>

                <FormField label="礼物封面">
                  <div className="space-y-1.5">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        if (file) void handleCoverUpload(file)
                      }}
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isUploadingCover}
                        onClick={() => coverInputRef.current?.click()}
                      >
                        <Upload className="size-3.5" />
                        {isUploadingCover ? '上传中...' : goods.cover ? '更换封面' : '上传封面'}
                      </Button>
                      {goods.cover && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setGoods((prev) => ({ ...prev, cover: undefined }))}
                        >
                          清除
                        </Button>
                      )}
                    </div>
                  </div>
                </FormField>
              </div>
            </section>

            <section className="space-y-3">
              <div className="text-xs font-semibold text-muted-foreground border-b pb-1">
                交付配置
              </div>
              <GoodsDeliverySection
                goods={goods}
                onGoodsChange={setGoods}
                privateAttachments={privateAttachments}
                onPrivateAttachmentsChange={setPrivateAttachments}
                isAllowedPrivacyPolicy={isAllowedPrivacyPolicy}
                onPrivacyPolicyChange={setIsAllowedPrivacyPolicy}
                isDemoMode={isDemoMode}
              />
            </section>

            <Accordion
              multiple
              value={openAccordions}
              onValueChange={(vals) => setOpenAccordions(vals.map(String))}
              className="space-y-2"
            >
              <AccordionItem
                value="subItems"
                className="rounded-lg border border-border/70 px-3"
              >
                <AccordionTrigger className="py-2.5 text-xs font-semibold hover:no-underline">
                  <div className="flex items-center gap-2">
                    <span>多款式 / 规格配置</span>
                    {(goods.subItems?.length ?? 0) > 0 && (
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        {goods.subItems?.length} 个款式
                      </Badge>
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pt-1 pb-3">
                  <GoodsSubItemsSection
                    goods={goods}
                    onGoodsChange={setGoods}
                    isDemoMode={isDemoMode}
                  />
                </AccordionContent>
              </AccordionItem>

              <AccordionItem
                value="schedule"
                className="rounded-lg border border-border/70 px-3"
              >
                <AccordionTrigger className="py-2.5 text-xs font-semibold hover:no-underline">
                  <div className="flex items-center gap-2">
                    <span>定时售卖与限时折扣</span>
                    {goods.discountPrice != null ? (
                      <Badge
                        variant="destructive"
                        size="xs"
                      >
                        限时 {goods.discountPrice} 积分
                      </Badge>
                    ) : goods.saleStartTime || goods.saleEndTime ? (
                      <Badge
                        variant="secondary"
                        size="xs"
                      >
                        定时窗口
                      </Badge>
                    ) : null}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pt-1 pb-3">
                  <GoodsScheduleSection
                    goods={goods}
                    onGoodsChange={setGoods}
                  />
                </AccordionContent>
              </AccordionItem>

              <AccordionItem
                value="rules"
                className="rounded-lg border border-border/70 px-3"
              >
                <AccordionTrigger className="py-2.5 text-xs font-semibold hover:no-underline">
                  <div className="flex items-center gap-2">
                    <span>限购规则与舰长特权</span>
                    {goods.setting.guardFreeMonths != null && (
                      <Badge
                        variant="success"
                        size="xs"
                      >
                        舰长免费
                      </Badge>
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pt-1 pb-3">
                  <GoodsPrivilegeSection
                    goods={goods}
                    onGoodsChange={setGoods}
                  />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>

          <aside className="lg:sticky lg:top-0 space-y-2.5">
            <div className="flex-between text-xs">
              <span className="font-semibold text-muted-foreground">前台卡片预览</span>
              <Badge
                variant="outline"
                size="xs"
              >
                实时
              </Badge>
            </div>
            <GoodsCard
              goods={previewGoods}
              categoryLabel={previewCategoryLabel}
            />
            <p className="text-[11px] text-muted-foreground leading-relaxed m-0">
              实际展示将根据观众认证状态、在舰等级与已兑换次数动态计算是否免费或限购。
            </p>
          </aside>
        </div>
      </div>

      <DialogFooter className="px-5 py-3 border-t bg-muted/20">
        <Button
          type="button"
          variant="ghost"
          onClick={() => onOpenChange(false)}
        >
          取消
        </Button>
        <Button
          type="button"
          variant="brand"
          disabled={isSaving}
          onClick={() => void handleSave()}
        >
          {isSaving ? '保存中...' : '保存礼物'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
