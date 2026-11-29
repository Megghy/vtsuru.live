import type { APIRoot } from '@/api/client-types'
import { vtsuruMutator } from '@/api/orval-mutator'
import { unwrapOk } from '@/api/query'

export interface GoodsCategoryModel {
  id: number
  name: string
  parentId?: number | null
  sort: number
}

export interface GoodsCategoryTreeNode extends GoodsCategoryModel {
  children: GoodsCategoryModel[]
}

export interface SaveGoodsCategoryPayload {
  id?: number
  name: string
  parentId?: number | null
  sort?: number
}

export interface ReorderGoodsCategoryItem {
  id: number
  parentId?: number | null
  sort: number
}

export interface DeleteGoodsCategoryResult {
  deletedCategoryIds: number[]
  affectedGoodsCount: number
  fallbackCategoryId?: number | null
}

export const CATEGORY_FILTER_ALL = 'all'
export const CATEGORY_FILTER_UNCATEGORIZED = 'uncategorized'

export async function fetchGoodsCategories(id?: string | number): Promise<GoodsCategoryModel[]> {
  const suffix = id != null && String(id).trim() ? `?id=${encodeURIComponent(String(id))}` : ''
  return unwrapOk(
    await vtsuruMutator<APIRoot<GoodsCategoryModel[]>>(`/api/point/categories${suffix}`),
    '获取礼物分类失败',
  )
}

export async function saveGoodsCategory(payload: SaveGoodsCategoryPayload): Promise<GoodsCategoryModel> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<GoodsCategoryModel>>('/api/point/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    '保存礼物分类失败',
  )
}

export async function reorderGoodsCategories(items: ReorderGoodsCategoryItem[]): Promise<GoodsCategoryModel[]> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<GoodsCategoryModel[]>>('/api/point/categories/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    }),
    '调整分类排序失败',
  )
}

export async function deleteGoodsCategory(id: number): Promise<DeleteGoodsCategoryResult> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<DeleteGoodsCategoryResult>>('/api/point/categories/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),
    '删除礼物分类失败',
  )
}

export async function batchUpdateGoodsCategory(ids: number[], categoryId: number | null): Promise<number> {
  return unwrapOk(
    await vtsuruMutator<APIRoot<number>>('/api/point/batch-update-goods-category', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, categoryId }),
    }),
    '批量修改礼物分类失败',
  )
}

function compareCategoryOrder(a: GoodsCategoryModel, b: GoodsCategoryModel): number {
  return a.sort - b.sort || a.id - b.id
}

export function buildGoodsCategoryTree(categories: GoodsCategoryModel[]): GoodsCategoryTreeNode[] {
  const sorted = categories.toSorted(compareCategoryOrder)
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
        const orphanNode: GoodsCategoryTreeNode = { ...cat, parentId: null, children: [] }
        roots.push(orphanNode)
        rootMap.set(cat.id, orphanNode)
      }
    }
  }

  for (const root of roots) {
    root.children = root.children.toSorted(compareCategoryOrder)
  }

  return roots
}

export function buildGoodsCategoryMap(categories: GoodsCategoryModel[]): Map<number, GoodsCategoryModel> {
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

export interface CategorySelectOption {
  value: string
  label: string
  displayLabel: string
  isChild: boolean
  parentId: number | null
}

export function flattenCategorySelectOptions(tree: GoodsCategoryTreeNode[]): CategorySelectOption[] {
  const options: CategorySelectOption[] = []
  for (const root of tree) {
    options.push({
      value: String(root.id),
      label: root.name,
      displayLabel: root.name,
      isChild: false,
      parentId: null,
    })
    for (const child of root.children) {
      options.push({
        value: String(child.id),
        label: `${root.name} / ${child.name}`,
        displayLabel: child.name,
        isChild: true,
        parentId: root.id,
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
  if (matchedRoot) {
    return matchedRoot.children.some((child) => child.id === itemCategoryId)
  }
  return false
}

export interface GoodsCategoryCounts {
  total: number
  uncategorized: number
  byId: Map<number, number>
}

export function computeCategoryCounts(
  items: ReadonlyArray<{ categoryId?: number | null }>,
  tree: GoodsCategoryTreeNode[],
): GoodsCategoryCounts {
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
      uncategorized++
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

  return {
    total: items.length,
    uncategorized,
    byId,
  }
}
