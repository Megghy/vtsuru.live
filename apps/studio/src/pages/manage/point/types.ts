import { getDefaultApiClient, getDefaultApiEndpoints, unwrapOk, type APIRoot } from '@vtsuru/api'
import {
  EventDataTypes,
  GoodsStatus,
  GoodsTypes,
  GuardLevel,
  PointFrom,
  PointOrderStatus,
  ServiceFieldType,
  ServiceTimelineActor,
  VirtualKeySelectionMode,
  type APIFileModel,
  type PointGuardDuplicateApplyResult,
  type RequestPointGoodsModel,
  type ResponseGlobalPointHistoriesResult,
  type ResponsePointGoodsEligibilityModel,
  type ResponsePointGoodsModel,
  type ResponsePointGuardDuplicateDetailModel,
  type ResponsePointGuardDuplicateScanModel,
  type ResponsePointGuardDuplicateUserModel,
  type ResponsePointHistoryModel,
  type ResponsePointOrder2OwnerModel,
  type ResponsePointUserModel,
  type ResponseSubPointGoodsModel,
  type ResponseUserCheckInModel,
  type ServiceConfigData,
  type ServiceField,
  type SettingPoint,
  type TempGuardFreeDate,
  type TempSubPointGoodsModel,
  type VirtualAttachmentModel,
} from '@vtsuru/api/generated'

export type {
  APIFileModel,
  PointGuardDuplicateApplyResult,
  RequestPointGoodsModel,
  ResponseGlobalPointHistoriesResult,
  ResponsePointGoodsEligibilityModel,
  ResponsePointGoodsModel,
  ResponsePointGuardDuplicateDetailModel,
  ResponsePointGuardDuplicateScanModel,
  ResponsePointGuardDuplicateUserModel,
  ResponsePointHistoryModel,
  ResponsePointOrder2OwnerModel,
  ResponsePointUserModel,
  ResponseSubPointGoodsModel,
  ResponseUserCheckInModel,
  ServiceConfigData,
  ServiceField,
  SettingPoint,
  TempGuardFreeDate,
  TempSubPointGoodsModel,
  VirtualAttachmentModel,
}

export {
  EventDataTypes,
  GoodsStatus,
  GoodsTypes,
  GuardLevel,
  PointFrom,
  PointOrderStatus,
  ServiceFieldType,
  ServiceTimelineActor,
  VirtualKeySelectionMode,
}

export type PointMainTab =
  | 'goods'
  | 'grants'
  | 'orders'
  | 'users'
  | 'settings'
  | 'test'
  | 'guard-duplicates'

export const POINT_MAIN_TABS = new Set<PointMainTab>([
  'goods',
  'grants',
  'orders',
  'users',
  'settings',
  'test',
  'guard-duplicates',
])

export interface GoodsCategoryModel {
  id: number
  name: string
  parentId?: number | null
  sort: number
}

export interface GoodsCategoryTreeNode extends GoodsCategoryModel {
  children: GoodsCategoryModel[]
}

export interface DeleteGoodsCategoryResult {
  deletedCategoryIds: number[]
  affectedGoodsCount: number
  fallbackCategoryId?: number | null
}

export const CATEGORY_FILTER_ALL = 'all'
export const CATEGORY_FILTER_UNCATEGORIZED = 'uncategorized'

export const GuardLevelMatchMode = {
  Exact: 0,
  AtLeast: 1,
} as const
export type GuardLevelMatchMode = (typeof GuardLevelMatchMode)[keyof typeof GuardLevelMatchMode]

export const GuardQuantityMode = {
  Fixed: 0,
  PerMonth: 1,
} as const
export type GuardQuantityMode = (typeof GuardQuantityMode)[keyof typeof GuardQuantityMode]

export const GrantLimitMode = {
  Unlimited: 0,
  OncePerMonth: 1,
  OnceForever: 2,
} as const
export type GrantLimitMode = (typeof GrantLimitMode)[keyof typeof GrantLimitMode]

export const RewardGrantStatus = {
  Unclaimed: 0,
  Claimed: 1,
  Expired: 2,
  Revoked: 3,
  Failed: 4,
} as const
export type RewardGrantStatus = (typeof RewardGrantStatus)[keyof typeof RewardGrantStatus]

export const RewardGrantSource = {
  GuardAuto: 0,
  Manual: 1,
} as const
export type RewardGrantSource = (typeof RewardGrantSource)[keyof typeof RewardGrantSource]

export interface GrantRuleModel {
  id: number
  name: string
  enabled: boolean
  triggerType: number
  guardLevel: GuardLevel
  guardMatchMode: GuardLevelMatchMode
  goodsId: number
  subItemId?: number | null
  goodsName: string
  subItemName?: string | null
  goodsType: GoodsTypes
  goodsStatus: GoodsStatus
  remainingStock?: number | null
  quantityMode: GuardQuantityMode
  quantity: number
  limitMode: GrantLimitMode
  expireDays?: number | null
  remark?: string | null
  createAt: number
}

export interface OwnerGrantRecordModel {
  id: number
  ruleId?: number | null
  source: RewardGrantSource
  ouId: string
  uId?: number | null
  authId?: number | null
  isAuthed: boolean
  receiverName: string
  goodsId: number
  subItemId?: number | null
  goodsName: string
  subItemName?: string | null
  goodsType: GoodsTypes
  quantity: number
  status: RewardGrantStatus
  failReason?: string | null
  remark?: string | null
  createAt: number
  expireAt?: number | null
  claimedAt?: number | null
  orderId?: number | null
}

export interface OwnerGrantListResponse {
  items: OwnerGrantRecordModel[]
  total: number
  unclaimedCount: number
  claimedCount: number
  failedCount: number
}

export interface ActiveGuardMemberItem {
  guardOUId: string
  username: string
  guardLevel: string
  accompanyDays: number
  isActive: boolean
  lastUpdateTime: string
}

export interface OrderStatsBadge {
  total: number
  pending: number
  inProgress: number
  needTracking: number
}

export interface GrantStatsBadge {
  unclaimed: number
  failed: number
}

interface ParsedExpressRow {
  lineNo: number
  orderId: number | null
  expressCompany: string
  trackingNumber: string
  matchedOrder?: ResponsePointOrder2OwnerModel
  error?: string
}

export const EMPTY_OPEN_ID = '00000000-0000-0000-0000-000000000000'

export function resolveFileUrl(path?: string | null): string {
  if (!path) return ''
  return getDefaultApiEndpoints().resolveFileUrl(path)
}

export async function uploadPointFiles(
  files: File[],
  store: 'goods' | 'goods-private',
): Promise<APIFileModel[]> {
  if (files.length === 0) return []
  const formData = new FormData()
  for (const file of files) {
    formData.append('files', file)
  }
  formData.append('store', store)
  const res = await getDefaultApiClient().request<APIRoot<APIFileModel[]>>('/api/files/upload', {
    method: 'POST',
    body: formData,
  })
  return unwrapOk(res, '文件上传失败')
}

export function buildGoodsCategoryTree(categories: GoodsCategoryModel[]): GoodsCategoryTreeNode[] {
  const sorted = [...categories].sort((a, b) => a.sort - b.sort || a.id - b.id)
  const roots: GoodsCategoryTreeNode[] = []
  const rootMap = new Map<number, GoodsCategoryTreeNode>()

  for (const cat of sorted) {
    if (!cat.parentId) {
      const node: GoodsCategoryTreeNode = { ...cat, parentId: null, children: [] }
      roots.push(node)
      rootMap.set(cat.id, node)
    }
  }

  for (const cat of sorted) {
    if (cat.parentId) {
      const parent = rootMap.get(cat.parentId)
      if (parent) {
        parent.children.push(cat)
      } else {
        const orphan: GoodsCategoryTreeNode = { ...cat, parentId: null, children: [] }
        roots.push(orphan)
        rootMap.set(cat.id, orphan)
      }
    }
  }

  for (const root of roots) {
    root.children.sort((a, b) => a.sort - b.sort || a.id - b.id)
  }
  return roots
}

export function buildGoodsCategoryMap(
  categories: GoodsCategoryModel[],
): Map<number, GoodsCategoryModel> {
  return new Map(categories.map((c) => [c.id, c]))
}

export function getCategoryPathLabel(
  categoryId: number | null | undefined,
  categoryMap: Map<number, GoodsCategoryModel>,
): string {
  if (!categoryId) return ''
  const cat = categoryMap.get(categoryId)
  if (!cat) return ''
  if (cat.parentId) {
    const parent = categoryMap.get(cat.parentId)
    return parent ? `${parent.name} / ${cat.name}` : cat.name
  }
  return cat.name
}

interface CategorySelectOption {
  value: string
  label: string
  displayLabel: string
  isChild: boolean
}

export function flattenCategorySelectOptions(
  tree: GoodsCategoryTreeNode[],
): CategorySelectOption[] {
  const options: CategorySelectOption[] = []
  for (const root of tree) {
    options.push({
      value: String(root.id),
      label: root.name,
      displayLabel: root.name,
      isChild: false,
    })
    for (const child of root.children) {
      options.push({
        value: String(child.id),
        label: `${root.name} / ${child.name}`,
        displayLabel: child.name,
        isChild: true,
      })
    }
  }
  return options
}

export function matchesGoodsCategoryFilter(
  itemCategoryId: number | null | undefined,
  filterValue: string,
  tree: GoodsCategoryTreeNode[],
): boolean {
  if (!filterValue || filterValue === CATEGORY_FILTER_ALL) return true
  const validIds = new Set<number>()
  for (const root of tree) {
    validIds.add(root.id)
    for (const child of root.children) validIds.add(child.id)
  }
  if (filterValue === CATEGORY_FILTER_UNCATEGORIZED) {
    return itemCategoryId == null || !validIds.has(itemCategoryId)
  }
  const targetId = Number(filterValue)
  if (!Number.isFinite(targetId)) return true
  if (itemCategoryId === targetId) return true
  const matchedRoot = tree.find((r) => r.id === targetId)
  return matchedRoot ? matchedRoot.children.some((c) => c.id === itemCategoryId) : false
}

export function computeCategoryCounts(
  items: ReadonlyArray<{ categoryId?: number | null }>,
  tree: GoodsCategoryTreeNode[],
): { total: number; uncategorized: number; byId: Map<number, number> } {
  const directCounts = new Map<number, number>()
  const validIds = new Set<number>()
  for (const root of tree) {
    validIds.add(root.id)
    for (const child of root.children) validIds.add(child.id)
  }
  let uncategorized = 0
  for (const item of items) {
    const cid = item.categoryId
    if (cid == null || !validIds.has(cid)) {
      uncategorized += 1
    } else {
      directCounts.set(cid, (directCounts.get(cid) ?? 0) + 1)
    }
  }
  const byId = new Map<number, number>()
  for (const root of tree) {
    let rootSum = directCounts.get(root.id) ?? 0
    for (const child of root.children) {
      const childCount = directCounts.get(child.id) ?? 0
      byId.set(child.id, childCount)
      rootSum += childCount
    }
    byId.set(root.id, rootSum)
  }
  return { total: items.length, uncategorized, byId }
}

export function isGoodsSoldOut(item: ResponsePointGoodsModel): boolean {
  if (item.subItems?.length) {
    return item.subItems.every((s) => s.count === 0)
  }
  return item.count === 0
}

export function isGoodsVirtualKeyLowStock(item: ResponsePointGoodsModel): boolean {
  return (
    item.type === GoodsTypes.Virtual &&
    item.keySelectionMode !== undefined &&
    item.keySelectionMode !== VirtualKeySelectionMode.None &&
    item.status !== GoodsStatus.Discontinued &&
    (item.virtualKeys?.length ?? 0) < 5
  )
}

export function getGoodsStockText(item: ResponsePointGoodsModel): string {
  if (isGoodsSoldOut(item)) return '售罄'
  if (item.subItems?.length) {
    const avail = item.subItems.filter((s) => s.count == null || s.count > 0).length
    return `${avail}/${item.subItems.length} 款可兑`
  }
  return item.count == null ? '不限' : `余 ${item.count}`
}

export function getGoodsTypeText(type: GoodsTypes): string {
  switch (type) {
    case GoodsTypes.Physical:
      return '实物'
    case GoodsTypes.Service:
      return '服务'
    default:
      return '虚拟'
  }
}

export function formatGoodsPriceText(goods: ResponsePointGoodsModel): string {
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

export function guardLevelName(level: GuardLevel): string {
  if (level === GuardLevel.Zongdu) return '总督'
  if (level === GuardLevel.Tidu) return '提督'
  if (level === GuardLevel.Jianzhang) return '舰长'
  return '未知'
}

export function normalizeTs(value?: number | string | null): number | undefined {
  if (value == null || value === '') return undefined
  const n = typeof value === 'number' ? value : Date.parse(value)
  if (!Number.isFinite(n) || n <= 0) return undefined
  return n < 10_000_000_000 ? n * 1000 : n
}

export function formatDateTime(ts?: number | string | null): string {
  const ms = normalizeTs(ts)
  if (!ms) return '-'
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatShortTime(ts?: number | null): string {
  const ms = normalizeTs(ts)
  if (!ms) return ''
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatRelativeTime(ts?: number | null): string {
  const ms = normalizeTs(ts)
  if (!ms) return '-'
  const diff = Date.now() - ms
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 86_400_000 * 30) return `${Math.floor(diff / 86_400_000)} 天前`
  return formatDateTime(ms)
}

export function toDatetimeLocalValue(ts?: number | null): string {
  const ms = normalizeTs(ts)
  if (!ms) return ''
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromDatetimeLocalValue(val: string): number | undefined {
  if (!val) return undefined
  const ms = new Date(val).getTime()
  return Number.isFinite(ms) ? ms : undefined
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function downloadCsv(rows: Array<Record<string, unknown>>, filename: string): void {
  const firstRow = rows[0]
  if (!firstRow) return
  const headers = Object.keys(firstRow)
  const escape = (val: unknown) => {
    const str = val == null ? '' : String(val)
    return `"${str.replaceAll('"', '""')}"`
  }
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => headers.map((key) => escape(row[key])).join(',')),
  ]
  const csv = `\uFEFF${lines.join('\r\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function parseExpressLineCells(line: string): string[] {
  if (line.includes('\t')) {
    return line.split('\t').map((s) => s.trim().replace(/^"|"$/g, ''))
  }
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

export function parseExpressCsvRows(
  rawInput: string,
  orderMap: Map<number, ResponsePointOrder2OwnerModel>,
  defaultExpressCompany?: string,
): ParsedExpressRow[] {
  const lines = rawInput
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const firstLine = lines[0]
  if (!firstLine) return []

  const firstCells = parseExpressLineCells(firstLine).map((c) => c.toLowerCase())
  let orderCol = 0
  let companyCol = 1
  let trackingCol = 2
  let startIndex = 0

  const isOrderHeader = (c: string) => c.includes('订单') || c === 'orderid' || c === 'id'
  const isCompanyHeader = (c: string) =>
    c.includes('快递公司') ||
    c.includes('物流公司') ||
    c.includes('公司') ||
    c === 'company' ||
    c === 'express'
  const isTrackingHeader = (c: string) =>
    (c.includes('单号') && !c.includes('订单')) || c.includes('tracking') || c.includes('运单')

  const hasHeader =
    firstCells.some(isOrderHeader) ||
    firstCells.some((c) => isTrackingHeader(c) || c.includes('快递'))

  if (hasHeader) {
    startIndex = 1
    const foundOrder = firstCells.findIndex(isOrderHeader)
    orderCol = foundOrder >= 0 ? foundOrder : 0
    trackingCol = firstCells.findIndex((c, idx) => idx !== orderCol && isTrackingHeader(c))
    companyCol = firstCells.findIndex(
      (c, idx) => idx !== orderCol && idx !== trackingCol && isCompanyHeader(c),
    )
    if (trackingCol < 0) {
      const remaining = firstCells
        .map((_, idx) => idx)
        .filter((idx) => idx !== orderCol && idx !== trackingCol && idx !== companyCol)
      if (companyCol < 0 && remaining.length >= 2) {
        companyCol = remaining[0] ?? -1
        trackingCol = remaining[remaining.length - 1] ?? -1
      } else if (remaining.length >= 1) {
        trackingCol = remaining[remaining.length - 1] ?? -1
      }
    }
  }

  const fallbackCompany = defaultExpressCompany?.trim() || '顺丰'
  const rows: ParsedExpressRow[] = []

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue
    const cells = parseExpressLineCells(line)
    const rawId = (cells[orderCol] ?? '').replace(/^#/, '').trim()
    const orderId = /^\d+$/.test(rawId) ? Number(rawId) : null
    let expressCompany = ''
    let trackingNumber = ''

    if (!hasHeader && cells.length === 2) {
      expressCompany = fallbackCompany
      trackingNumber = cells[1] ?? ''
    } else {
      expressCompany = (companyCol >= 0 ? (cells[companyCol] ?? '') : '') || fallbackCompany
      trackingNumber = trackingCol >= 0 ? (cells[trackingCol] ?? '') : ''
    }

    const matchedOrder = orderId != null ? orderMap.get(orderId) : undefined
    let error: string | undefined
    if (orderId == null) error = '订单号格式无效'
    else if (!matchedOrder) error = '未找到此订单'
    else if (matchedOrder.type === GoodsTypes.Service) error = '服务订单不支持快递单号'
    else if (!trackingNumber) error = '缺少快递单号'

    rows.push({
      lineNo: i + 1,
      orderId,
      expressCompany: expressCompany.slice(0, 20),
      trackingNumber: trackingNumber.slice(0, 100),
      matchedOrder,
      error,
    })
  }

  return rows
}
