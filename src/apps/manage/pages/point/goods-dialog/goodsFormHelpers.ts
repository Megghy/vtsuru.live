import type { ResponsePointGoodModel, UploadPointGoodsModel } from '@/api/client-types'
import {
  type APIFileModel,
  GoodsPreviewKind,
  GoodsSalePhase,
  GoodsStatus,
  GoodsTypes,
  GuardLevel,
  type RequestGoodsPreviewModel,
  type RequestPointGoodsModel,
  type ResponseGoodsPreviewModel,
  type ResponseSubPointGoodsModel,
  type TempGuardFreeDate,
  type TempSubPointGoodsModel,
  type VirtualAttachmentModel,
  VirtualKeySelectionMode,
  type VirtualKeyUsageRecord,
} from '@/api/generated/model'
import { FileStore, uploadFiles, UploadStage } from '@/shared/services/fileUpload'
import { fromRemoteImageList, getPendingUploadFiles, type UploadImageItem } from '@/shared/ui/image-upload'
import { toast } from '@/shared/utils'
import { addVtsuruLiveWatermark } from '@/shared/utils/imageWatermark'

export type SubItemsSortMode = 'manual' | 'name' | 'price' | 'stock'

export interface GoodsModel {
  goods: UploadPointGoodsModel
  cover: UploadImageItem[]
}

export interface InitializedGoodsDraft {
  model: GoodsModel
  previews: ResponseGoodsPreviewModel[]
  subItemCoverFiles: Record<number, UploadImageItem[]>
  subItemPreviews: Record<number, ResponseGoodsPreviewModel[]>
  subItemConsumedKeys: Record<number, VirtualKeyUsageRecord[]>
  privateAttachments: VirtualAttachmentModel[]
  isAllowedPrivacyPolicy: boolean
  defaultAccordionValues: string[]
}

export interface GoodsValidationError {
  message: string
  accordion?: 'subItems' | 'rules' | 'schedule'
  fieldId?: string
}

let tempSubItemIdSeed = -1

export function nextTempSubItemId() {
  return tempSubItemIdSeed--
}

export function createDefaultGoodsModel(): GoodsModel {
  return {
    goods: {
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
        showGrantOnlyInShop: false,
      },
    },
    cover: [],
  }
}

export function initGoodsDraft(item?: ResponsePointGoodModel, duplicateMode = false): InitializedGoodsDraft {
  if (!item) {
    return {
      model: createDefaultGoodsModel(),
      previews: [],
      subItemCoverFiles: {},
      subItemPreviews: {},
      subItemConsumedKeys: {},
      privateAttachments: [],
      isAllowedPrivacyPolicy: false,
      defaultAccordionValues: [],
    }
  }

  const copied = JSON.parse(JSON.stringify(item)) as UploadPointGoodsModel
  const rawSubItems = (item.subItems ?? []) as Array<
    TempSubPointGoodsModel & { count?: number | null; originalPrice?: number }
  >

  // 编辑时需保留未打折前的原价作为基础价格，避免折扣期间保存覆盖原价
  copied.price = item.originalPrice ?? item.price
  copied.collectUrl = copied.collectUrl?.trim() ? copied.collectUrl : undefined
  copied.content = copied.content ?? ''
  copied.description = copied.description ?? ''
  copied.count = copied.count ?? undefined
  copied.categoryId = item.categoryId ?? null
  copied.saleStartTime = item.saleStartTime ?? undefined
  copied.saleEndTime = item.saleEndTime ?? undefined
  copied.discountPrice = item.discountPrice ?? undefined
  copied.discountStartTime = item.discountStartTime ?? undefined
  copied.discountEndTime = item.discountEndTime ?? undefined

  if (duplicateMode) {
    copied.id = undefined
    copied.name = `${item.name} (副本)`
    copied.status = GoodsStatus.Normal
    copied.isPinned = false
  }

  if (copied.setting?.guardFree && !copied.setting.guardFreeMonths?.length) {
    copied.setting.guardFreeMonths = [copied.setting.guardFree]
    copied.setting.guardFree = undefined
  }
  if (!copied.setting) {
    copied.setting = {
      allowGuardLevel: GuardLevel.None,
      allowGuardFreeMinLevel: GuardLevel.None,
      grantOnly: false,
      showGrantOnlyInShop: false,
    }
  } else {
    copied.setting.grantOnly = Boolean(copied.setting.grantOnly)
    copied.setting.showGrantOnlyInShop = Boolean(copied.setting.showGrantOnlyInShop)
  }
  copied.tags ??= []
  copied.virtualKeys ??= []
  copied.keySelectionMode ??= VirtualKeySelectionMode.None
  copied.maxSubItemSelections ??= 0

  const coversMap: Record<number, UploadImageItem[]> = {}
  const subPreviewsMap: Record<number, ResponseGoodsPreviewModel[]> = {}
  const subConsumedKeysMap: Record<number, VirtualKeyUsageRecord[]> = {}
  const parentKeysSig = JSON.stringify(item.virtualKeys ?? [])
  const parentAllowGuard = item.setting?.allowGuardLevel ?? GuardLevel.None

  copied.subItems = rawSubItems.map((rawSub) => {
    const sub = JSON.parse(JSON.stringify(rawSub)) as TempSubPointGoodsModel & {
      count?: number | null
      originalPrice?: number
      previews?: ResponseGoodsPreviewModel[]
      consumedVirtualKeys?: VirtualKeyUsageRecord[] | null
    }
    const id = duplicateMode ? nextTempSubItemId() : (sub.id ?? nextTempSubItemId())
    const resolvedStock = sub.stock ?? sub.count ?? undefined
    const isInheritedCover = sub.cover?.id != null && item.cover?.id != null && sub.cover.id === item.cover.id
    let subCover = sub.cover
    if (subCover?.path && !isInheritedCover) {
      coversMap[id] = fromRemoteImageList([subCover], '封面')
    } else {
      coversMap[id] = []
      subCover = undefined
    }
    subPreviewsMap[id] = JSON.parse(JSON.stringify(sub.previews ?? [])) as ResponseGoodsPreviewModel[]
    subConsumedKeysMap[id] = duplicateMode ? [] : [...(sub.consumedVirtualKeys ?? [])]

    const hasCustomContent =
      item.type === GoodsTypes.Virtual && Boolean(sub.content?.trim()) && sub.content !== item.content
    const hasCustomKeyPool =
      item.type === GoodsTypes.Virtual &&
      ((sub.consumedVirtualKeys?.length ?? 0) > 0 ||
        JSON.stringify(sub.virtualKeys ?? []) !== parentKeysSig ||
        (sub.keySelectionMode != null && sub.keySelectionMode !== item.keySelectionMode))
    const hasCustomCollectUrl =
      item.type === GoodsTypes.Physical && Boolean(sub.collectUrl?.trim()) && sub.collectUrl !== item.collectUrl
    const subAllowGuard = sub.setting?.allowGuardLevel ?? GuardLevel.None
    const hasCustomSetting = sub.setting != null && subAllowGuard !== parentAllowGuard

    // 仅保留子项自身覆写字段，剥离由服务端自动从主商品继承的字段，防止修改主商品后回传陈旧值
    const mapped: TempSubPointGoodsModel = {
      id,
      name: sub.name ?? '',
      price: sub.originalPrice ?? sub.price,
      stock: resolvedStock,
      description: sub.description ?? undefined,
      cover: subCover,
      isAllowRebuy: sub.isAllowRebuy ?? undefined,
      maxBuyCount: sub.maxBuyCount ?? undefined,
    }
    if (hasCustomContent && sub.content) mapped.content = sub.content
    if (hasCustomKeyPool) {
      mapped.virtualKeys = [...(sub.virtualKeys ?? [])]
      mapped.keySelectionMode = sub.keySelectionMode
    }
    if (hasCustomCollectUrl && sub.collectUrl) {
      mapped.collectUrl = sub.collectUrl
      mapped.embedCollectUrl = Boolean(sub.embedCollectUrl)
    }
    if (hasCustomSetting && sub.setting) {
      mapped.setting = { ...sub.setting, allowGuardLevel: subAllowGuard }
    }
    return mapped
  })

  const defaultAccordionValues: string[] = []
  if ((copied.subItems?.length ?? 0) > 0) {
    defaultAccordionValues.push('subItems')
  }
  const hasSchedule =
    copied.saleStartTime != null ||
    copied.saleEndTime != null ||
    copied.discountPrice != null ||
    copied.discountStartTime != null ||
    copied.discountEndTime != null
  if (hasSchedule) {
    defaultAccordionValues.push('schedule')
  }
  const hasCustomRules =
    !copied.isAllowRebuy ||
    (copied.maxBuyCount ?? 1) > 1 ||
    (copied.setting.allowGuardLevel ?? GuardLevel.None) !== GuardLevel.None ||
    copied.setting.guardFreeMonths != null ||
    Boolean(copied.setting.grantOnly)
  if (hasCustomRules) {
    defaultAccordionValues.push('rules')
  }

  return {
    model: {
      goods: copied,
      cover: fromRemoteImageList([item.cover], '封面'),
    },
    previews: JSON.parse(JSON.stringify(item.previews ?? [])) as ResponseGoodsPreviewModel[],
    subItemCoverFiles: coversMap,
    subItemPreviews: subPreviewsMap,
    subItemConsumedKeys: subConsumedKeysMap,
    privateAttachments: [...(item.privateAttachments ?? [])],
    isAllowedPrivacyPolicy: !duplicateMode && item.type === GoodsTypes.Physical && item.collectUrl == null,
    defaultAccordionValues,
  }
}

export function hasDuplicateMonths(months?: TempGuardFreeDate[] | null): boolean {
  if (!months || months.length <= 1) return false
  const seen = new Set<string>()
  for (const m of months) {
    const key = `${m.year}-${m.month}`
    if (seen.has(key)) return true
    seen.add(key)
  }
  return false
}

export function validateGoodsDraft(model: GoodsModel, isAllowedPrivacyPolicy: boolean): GoodsValidationError | null {
  const g = model.goods
  if (!g.name?.trim()) return { message: '请输入礼物名称', fieldId: 'goods-field-name' }
  if (g.price === undefined || g.price === null || g.price < 0) {
    return { message: '所需积分不能小于 0', fieldId: 'goods-field-price' }
  }
  if (g.count !== undefined && g.count !== null && g.count < 0) {
    return { message: '礼物库存不能小于 0', fieldId: 'goods-field-stock' }
  }

  if (g.type === GoodsTypes.Physical) {
    if (g.collectUrl == null && !isAllowedPrivacyPolicy) {
      return { message: '请先阅读并同意本站收货隐私协议', fieldId: 'goods-privacy-policy' }
    }
    if (g.collectUrl != null && !g.collectUrl.trim()) {
      return { message: '请填写站外收集链接', fieldId: 'goods-collect-url' }
    }
  } else if (g.type === GoodsTypes.Virtual) {
    if (!g.content?.trim()) {
      return { message: '请填写虚拟礼物交付内容', fieldId: 'goods-virtual-content' }
    }
  }

  if (g.saleStartTime && g.saleEndTime && g.saleStartTime >= g.saleEndTime) {
    return { message: '停售时间必须晚于开售时间', accordion: 'schedule', fieldId: 'goods-sale-end' }
  }
  if (g.discountPrice != null) {
    if (g.discountPrice < 0) {
      return { message: '折扣积分不能小于 0', accordion: 'schedule', fieldId: 'goods-discount-price' }
    }
    if ((g.price ?? 0) > 0 && g.discountPrice >= (g.price ?? 0)) {
      return { message: '限时折扣积分必须低于原价', accordion: 'schedule', fieldId: 'goods-discount-price' }
    }
  }
  if (g.discountStartTime && g.discountEndTime && g.discountStartTime >= g.discountEndTime) {
    return { message: '折扣结束时间必须晚于开始时间', accordion: 'schedule', fieldId: 'goods-discount-end' }
  }

  for (const sub of g.subItems ?? []) {
    if (!sub.name?.trim()) {
      return { message: '存在未填写名称的款式', accordion: 'subItems', fieldId: `sub-name-${sub.id}` }
    }
    if (sub.price === undefined || sub.price < 0) {
      return {
        message: `款式「${sub.name}」的积分不能小于 0`,
        accordion: 'subItems',
        fieldId: `sub-price-${sub.id}`,
      }
    }
    if (sub.stock !== undefined && sub.stock !== null && sub.stock < 0) {
      return {
        message: `款式「${sub.name}」的库存不能小于 0`,
        accordion: 'subItems',
        fieldId: `sub-stock-${sub.id}`,
      }
    }
    const subAllowRebuy = sub.isAllowRebuy ?? g.isAllowRebuy
    if (subAllowRebuy && sub.maxBuyCount !== undefined && sub.maxBuyCount !== null && sub.maxBuyCount <= 0) {
      return {
        message: `款式「${sub.name}」的单人限购数必须大于 0`,
        accordion: 'subItems',
        fieldId: `sub-max-buy-${sub.id}`,
      }
    }
  }

  if (!g.setting?.grantOnly) {
    if (g.isAllowRebuy && g.maxBuyCount !== undefined && g.maxBuyCount !== null && g.maxBuyCount <= 0) {
      return { message: '单人最大兑换数量必须大于 0', accordion: 'rules', fieldId: 'goods-max-buy-count' }
    }
    if (hasDuplicateMonths(g.setting?.guardFreeMonths)) {
      return { message: '免费兑换月份不能存在重复月份', accordion: 'rules', fieldId: 'goods-guard-free' }
    }
    if (hasDuplicateMonths(g.setting?.guardLevelMonths)) {
      return {
        message: '限定上舰月份不能存在重复月份',
        accordion: 'rules',
        fieldId: 'goods-guard-level-limit',
      }
    }
  }
  return null
}

async function uploadCover(file: File, shouldWatermark: boolean): Promise<APIFileModel> {
  let fileToUpload = file
  if (shouldWatermark) {
    try {
      fileToUpload = await addVtsuruLiveWatermark(file)
    } catch (err) {
      console.warn('水印添加失败，将使用原图上传:', err)
    }
  }
  const uploaded = await uploadFiles(fileToUpload, FileStore.Goods, (stage: string) => {
    if (stage === UploadStage.Preparing) toast.info('正在处理图片...')
    else if (stage === UploadStage.Uploading) toast.info('正在上传到云存储...')
  })
  if (!uploaded.length) {
    throw new Error('图片上传失败')
  }
  return uploaded[0]
}

async function resolveUploadItemFile(
  items: UploadImageItem[],
  shouldWatermark: boolean,
  existingCover?: APIFileModel,
): Promise<APIFileModel | undefined> {
  if (!items.length) return undefined
  const pendingFiles = getPendingUploadFiles(items)
  if (pendingFiles.length > 0) {
    return await uploadCover(pendingFiles[0], shouldWatermark)
  }
  return existingCover
}

function toRequestPreviews(items?: ResponseGoodsPreviewModel[] | null): RequestGoodsPreviewModel[] {
  if (!items?.length) return []
  return items
    .filter((item) =>
      item.kind === GoodsPreviewKind.Bilibili ? Boolean(item.bvid?.trim()) : Boolean(item.file?.id && item.file.id > 0),
    )
    .map((item) => ({
      kind: item.kind,
      title: item.title?.trim() || null,
      fileId: item.kind === GoodsPreviewKind.Bilibili ? null : (item.file?.id ?? null),
      bvid: item.kind === GoodsPreviewKind.Bilibili ? (item.bvid?.trim() ?? null) : null,
      page: item.kind === GoodsPreviewKind.Bilibili ? (item.page ?? 1) : null,
      startTime: item.kind === GoodsPreviewKind.Bilibili ? (item.startTime ?? null) : null,
      durationSec: item.durationSec ?? null,
    }))
}

export async function buildGoodsSubmitPayload(params: {
  model: GoodsModel
  previews?: ResponseGoodsPreviewModel[]
  subItemCoverFiles: Record<number, UploadImageItem[]>
  subItemPreviews?: Record<number, ResponseGoodsPreviewModel[]>
  privateAttachments: VirtualAttachmentModel[]
  shouldWatermarkCover: boolean
}): Promise<RequestPointGoodsModel> {
  const { model, previews, subItemCoverFiles, subItemPreviews, privateAttachments, shouldWatermarkCover } = params
  const coverFile = await resolveUploadItemFile(model.cover, shouldWatermarkCover, model.goods.cover)
  const subCoverResults = new Map<number, APIFileModel>()
  for (const sub of model.goods.subItems ?? []) {
    if (sub.id == null) continue
    const items = subItemCoverFiles[sub.id] ?? []
    const resolved = await resolveUploadItemFile(items, shouldWatermarkCover, sub.cover)
    if (resolved) subCoverResults.set(sub.id, resolved)
  }

  const g = JSON.parse(JSON.stringify(model.goods)) as UploadPointGoodsModel
  g.name = g.name?.trim()
  g.description = g.description?.trim() ? g.description.trim() : undefined
  g.categoryId = g.categoryId && g.categoryId > 0 ? g.categoryId : null
  g.cover = coverFile
  g.previews = toRequestPreviews(previews)
  g.maxSubItemSelections = g.maxSubItemSelections || undefined

  // 仅保留当前商品类型生效的交付字段，避免切换类型时提前破坏未提交草稿
  if (g.type === GoodsTypes.Physical) {
    g.collectUrl = g.collectUrl?.trim() ? g.collectUrl.trim() : undefined
  } else {
    g.collectUrl = undefined
    g.embedCollectUrl = undefined
  }

  if (g.type === GoodsTypes.Virtual) {
    if (g.keySelectionMode === VirtualKeySelectionMode.None) {
      g.virtualKeys = []
    }
  } else {
    g.content = undefined
    g.virtualKeys = []
    g.keySelectionMode = VirtualKeySelectionMode.None
  }

  if (g.type !== GoodsTypes.Service) {
    g.serviceConfig = undefined
  }

  if (g.setting) {
    g.setting.grantOnly = Boolean(g.setting.grantOnly)
    g.setting.showGrantOnlyInShop = Boolean(g.setting.grantOnly && g.setting.showGrantOnlyInShop)
    g.setting.privateFileIds =
      g.type === GoodsTypes.Virtual && privateAttachments.length > 0 ? privateAttachments.map((f) => f.id) : []
  }

  if (g.subItems) {
    g.subItems = g.subItems.map((sub) => {
      const subId = sub.id
      const resolvedCover = subId != null ? subCoverResults.get(subId) : undefined
      const resolvedPreviews = subId != null ? toRequestPreviews(subItemPreviews?.[subId]) : []
      const isVirtual = g.type === GoodsTypes.Virtual
      const isPhysical = g.type === GoodsTypes.Physical
      const subContent = isVirtual && sub.content?.trim() ? sub.content.trim() : undefined
      const hasSubKeyMode = isVirtual && sub.keySelectionMode != null
      const subVirtualKeys =
        hasSubKeyMode && sub.keySelectionMode !== VirtualKeySelectionMode.None
          ? (sub.virtualKeys ?? []).map((k) => k.trim()).filter(Boolean)
          : hasSubKeyMode
            ? []
            : undefined
      const subCollectUrl = isPhysical && sub.collectUrl?.trim() ? sub.collectUrl.trim() : undefined
      const subEmbedCollectUrl = subCollectUrl ? Boolean(sub.embedCollectUrl) : undefined
      return {
        id: subId != null && subId > 0 ? subId : undefined,
        name: sub.name?.trim() ?? '',
        price: sub.price,
        stock: sub.stock ?? undefined,
        description: sub.description?.trim() ? sub.description.trim() : undefined,
        cover: resolvedCover,
        previews: resolvedPreviews,
        isAllowRebuy: sub.isAllowRebuy === g.isAllowRebuy ? undefined : sub.isAllowRebuy,
        maxBuyCount: sub.maxBuyCount === g.maxBuyCount ? undefined : sub.maxBuyCount,
        content: subContent,
        virtualKeys: subVirtualKeys,
        keySelectionMode: hasSubKeyMode ? sub.keySelectionMode : undefined,
        collectUrl: subCollectUrl,
        embedCollectUrl: subEmbedCollectUrl,
        setting: sub.setting ? { ...sub.setting } : undefined,
      }
    })
  }

  return g
}

export function buildPreviewGoods(
  model: GoodsModel,
  previews: ResponseGoodsPreviewModel[] = [],
  subItemPreviews: Record<number, ResponseGoodsPreviewModel[]> = {},
): ResponsePointGoodModel {
  const g = model.goods
  const now = Date.now()
  const basePrice = g.price ?? 0
  const isDiscountActive =
    g.discountPrice != null &&
    g.discountPrice >= 0 &&
    g.discountPrice < basePrice &&
    (!g.discountStartTime || now >= g.discountStartTime) &&
    (!g.discountEndTime || now <= g.discountEndTime)
  const effectivePrice = isDiscountActive ? g.discountPrice! : basePrice
  const ratio = isDiscountActive && basePrice > 0 ? Math.max(0, Math.min(1, effectivePrice / basePrice)) : 1

  const salePhase =
    g.saleStartTime && now < g.saleStartTime
      ? GoodsSalePhase.NotStarted
      : g.saleEndTime && now > g.saleEndTime
        ? GoodsSalePhase.Ended
        : GoodsSalePhase.Active

  const coverUrl = model.cover[0]?.url || g.cover?.path
  const isGrantOnly = Boolean(g.setting?.grantOnly)
  const isShowGrantOnlyInShop = isGrantOnly && Boolean(g.setting?.showGrantOnlyInShop)
  const hasGuardFree = !isGrantOnly && g.setting?.guardFreeMonths != null
  const previewGuardLevel = isGrantOnly ? GuardLevel.None : (g.setting?.allowGuardLevel ?? GuardLevel.None)
  const previewDiscountActive = !isGrantOnly && isDiscountActive
  const baseSetting = g.setting ?? {
    allowGuardLevel: GuardLevel.None,
    allowGuardFreeMinLevel: GuardLevel.None,
    grantOnly: false,
    showGrantOnlyInShop: false,
  }
  const previewSubItems: ResponseSubPointGoodsModel[] = (g.subItems ?? []).map((sub, idx) => {
    const subOriginal = sub.price ?? 0
    return {
      id: sub.id ?? -(idx + 1),
      name: sub.name?.trim() || `款式 #${idx + 1}`,
      originalPrice: subOriginal,
      price: previewDiscountActive ? Number((subOriginal * ratio).toFixed(2)) : subOriginal,
      count: sub.stock ?? null,
      description: sub.description ?? undefined,
      tags: g.tags ?? [],
      type: g.type,
      embedCollectUrl: Boolean(g.embedCollectUrl),
      isAllowRebuy: sub.isAllowRebuy ?? g.isAllowRebuy,
      maxBuyCount: sub.maxBuyCount ?? g.maxBuyCount,
      canFreeBuy: hasGuardFree,
      allowGuardLevel: previewGuardLevel,
      setting: baseSetting,
      previews: sub.id != null ? (subItemPreviews[sub.id] ?? []) : [],
    }
  })

  return {
    id: g.id ?? 0,
    name: g.name?.trim() || '未命名礼物',
    description: g.description?.trim() || '暂无描述',
    count: g.count ?? null,
    originalPrice: basePrice,
    price: previewDiscountActive ? effectivePrice : basePrice,
    isOnDiscount: previewDiscountActive,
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
    allowGuardLevel: previewGuardLevel,
    grantOnly: isGrantOnly,
    showGrantOnlyInShop: isShowGrantOnlyInShop,
    cover: coverUrl
      ? { id: g.cover?.id ?? 0, name: g.name || 'cover', path: coverUrl, size: 0, store: 'preview' }
      : undefined,
    previews,
    purchasedCount: 0,
    soldCount: 0,
    hasPurchased: false,
    canPurchase: !isGrantOnly,
    cannotPurchaseReason: isGrantOnly ? '仅限定向发放，不可积分兑换' : null,
    subItems: previewSubItems.length > 0 ? previewSubItems : null,
    collectUrl: g.collectUrl ?? undefined,
    embedCollectUrl: Boolean(g.embedCollectUrl),
    virtualKeys: g.virtualKeys ?? [],
    keySelectionMode: g.keySelectionMode,
  }
}

export function formatGoodsPriceText(goods: ResponsePointGoodModel): string {
  const subItems = goods.subItems ?? []
  if (!subItems.length) {
    return goods.price > 0 ? `${goods.price}` : '免费'
  }
  const prices = subItems.map((s) => s.price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  if (min <= 0 && max <= 0) return '免费'
  return min === max ? `${min}` : `${min}~${max}`
}
