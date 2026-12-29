import { computed, ref } from 'vue'

import { useAccount } from '@/api/account'
import type { ResponsePointGoodModel } from '@/api/client-types'
import { GoodsStatus, GoodsTypes, VirtualKeySelectionMode } from '@/api/generated/model'
import {
  postApiPointDeleteGoods,
  postApiPointToggleGoodsPin,
  postApiPointUpdateGoodsStatus,
} from '@/api/generated/point/point'
import {
  batchUpdateGoodsCategory,
  buildGoodsCategoryMap,
  buildGoodsCategoryTree,
  CATEGORY_FILTER_ALL,
  CATEGORY_FILTER_UNCATEGORIZED,
  type DeleteGoodsCategoryResult,
  fetchGoodsCategories,
  flattenCategorySelectOptions,
  getCategoryPathLabel,
  type GoodsCategoryModel,
  matchesGoodsCategoryFilter,
} from '@/api/point-categories'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'
import { usePersistedStorage } from '@/shared/storage/persist'
import { formatUserError, getUserErrorMessage, useMessage } from '@/shared/utils'

export function usePointGoods(
  accountInfo: ReturnType<typeof useAccount>,
  message: ReturnType<typeof useMessage>,
  biliAuth: ReturnType<typeof useBiliAuth>,
) {
  type GoodsViewMode = 'grid' | 'table'
  type GoodsStatusFilter = 'all' | 'onShelf' | 'offShelf' | 'soldOut' | 'lowKey'
  const showAddGoodsModal = ref(false)
  const editingGoods = ref<ResponsePointGoodModel | undefined>(undefined)
  const duplicateFromGoods = ref<ResponsePointGoodModel | undefined>(undefined)
  const confirmDeleteGoods = ref<ResponsePointGoodModel | null>(null)
  const goods = ref<ResponsePointGoodModel[]>([])
  const categories = ref<GoodsCategoryModel[]>([])
  const showCategoryManageSheet = ref(false)
  const isLoadingGoods = ref(true)
  const goodsSearch = ref('')
  const goodsStatusFilter = ref<GoodsStatusFilter>('all')
  const goodsCategoryFilter = ref<string>(CATEGORY_FILTER_ALL)
  const goodsTypeFilter = ref<string>('all')
  const goodsTagFilter = ref<string>('all')
  const goodsViewMode = usePersistedStorage<GoodsViewMode>('Settings.Point.GoodsViewMode', 'grid')
  const selectedGoodsIds = ref<number[]>([])
  const isBatchGoodsLoading = ref(false)
  const batchCategoryTarget = ref<string>('__none__')

  const categoryTree = computed(() => buildGoodsCategoryTree(categories.value))
  const categoryMap = computed(() => buildGoodsCategoryMap(categories.value))
  const categorySelectOptions = computed(() => flattenCategorySelectOptions(categoryTree.value))

  function getGoodsCategoryLabel(categoryId: number | null | undefined) {
    return getCategoryPathLabel(categoryId, categoryMap.value)
  }

  async function refreshCategories() {
    try {
      categories.value = await fetchGoodsCategories(accountInfo.value?.id)
    } catch (err) {
      console.warn('[PointManage] 获取礼物分类失败', err)
    }
  }

  async function refreshGoods() {
    isLoadingGoods.value = true
    void refreshCategories()
    try {
      goods.value = await biliAuth.GetGoods(accountInfo.value?.id, message)
      const validIds = new Set(goods.value.map((g) => g.id))
      selectedGoodsIds.value = selectedGoodsIds.value.filter((id) => validIds.has(id))
    } finally {
      isLoadingGoods.value = false
    }
  }

  function isGoodsSoldOut(item: ResponsePointGoodModel) {
    if (item.subItems?.length) {
      return item.subItems.every((s) => s.count === 0)
    }
    return item.count === 0
  }

  function isGoodsVirtualKeyLowStock(item: ResponsePointGoodModel) {
    return (
      item.type === GoodsTypes.Virtual &&
      item.keySelectionMode !== undefined &&
      item.keySelectionMode !== VirtualKeySelectionMode.None &&
      item.status !== GoodsStatus.Discontinued &&
      (item.virtualKeys?.length ?? 0) < 5
    )
  }

  const lowKeyWarningCount = computed(() => goods.value.filter(isGoodsVirtualKeyLowStock).length)

  function getGoodsStockText(item: ResponsePointGoodModel) {
    if (isGoodsSoldOut(item)) return '售罄'
    if (item.subItems?.length) {
      const avail = item.subItems.filter((s) => s.count == null || s.count > 0).length
      return `${avail}/${item.subItems.length} 款可兑`
    }
    return item.count == null ? '不限' : `余 ${item.count}`
  }

  function getGoodsTypeText(type: GoodsTypes) {
    switch (type) {
      case GoodsTypes.Physical:
        return '实物'
      case GoodsTypes.Service:
        return '服务'
      default:
        return '虚拟'
    }
  }

  function sortGoods(a: ResponsePointGoodModel, b: ResponsePointGoodModel) {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
    return b.id - a.id
  }

  const existTags = computed(() => {
    const tags = new Set<string>()
    for (const item of goods.value) {
      for (const tag of item.tags ?? []) {
        if (tag) tags.add(tag)
      }
    }
    return Array.from(tags)
  })

  const filteredGoods = computed(() => {
    const kw = goodsSearch.value.trim().toLowerCase()
    return goods.value
      .filter((item) => {
        if (goodsStatusFilter.value === 'onShelf' && item.status === GoodsStatus.Discontinued) return false
        if (goodsStatusFilter.value === 'offShelf' && item.status !== GoodsStatus.Discontinued) return false
        if (goodsStatusFilter.value === 'soldOut' && !isGoodsSoldOut(item)) return false
        if (goodsStatusFilter.value === 'lowKey' && !isGoodsVirtualKeyLowStock(item)) return false
        if (goodsTypeFilter.value !== 'all' && String(item.type) !== goodsTypeFilter.value) return false
        if (!matchesGoodsCategoryFilter(item.categoryId, goodsCategoryFilter.value, categoryTree.value)) return false
        if (goodsTagFilter.value !== 'all' && !(item.tags ?? []).includes(goodsTagFilter.value)) return false
        if (kw) {
          const hitName = item.name?.toLowerCase().includes(kw)
          const hitDesc = item.description?.toLowerCase().includes(kw)
          const hitTag = (item.tags ?? []).some((t) => t.toLowerCase().includes(kw))
          const hitCategory = getGoodsCategoryLabel(item.categoryId).toLowerCase().includes(kw)
          if (!hitName && !hitDesc && !hitTag && !hitCategory) return false
        }
        return true
      })
      .toSorted(sortGoods)
  })

  const onShelfGoods = computed(() => filteredGoods.value.filter((g) => g.status !== GoodsStatus.Discontinued))
  const offShelfGoods = computed(() => filteredGoods.value.filter((g) => g.status === GoodsStatus.Discontinued))

  const totalOnShelfCount = computed(() => goods.value.filter((g) => g.status !== GoodsStatus.Discontinued).length)

  const shelfSections = computed(() => {
    const sections = []
    if (goodsStatusFilter.value !== 'offShelf') {
      sections.push({
        key: 'onShelf',
        items: onShelfGoods.value,
        isOffShelf: false,
        emptyText:
          goodsSearch.value ||
          goodsTypeFilter.value !== 'all' ||
          goodsCategoryFilter.value !== CATEGORY_FILTER_ALL ||
          goodsTagFilter.value !== 'all'
            ? '没有匹配的礼物'
            : '暂无在售礼物',
        emptyClass: 'py-10',
        nextStatus: GoodsStatus.Discontinued,
        shelfActionLabel: '下架',
        shelfConfirmPositive: '确认下架',
        shelfConfirmText: '确定要下架这个礼物吗？',
        shelfBtnClass: 'text-amber-500 hover:text-amber-600',
        cardClass: 'h-full flex flex-col',
      })
    }
    if (goodsStatusFilter.value !== 'onShelf') {
      sections.push({
        key: 'offShelf',
        items: offShelfGoods.value,
        isOffShelf: true,
        emptyText: '暂无已下架礼物',
        emptyClass: 'py-6',
        nextStatus: GoodsStatus.Normal,
        shelfActionLabel: '上架',
        shelfConfirmPositive: '重新上架',
        shelfConfirmText: '确定要重新上架这个礼物吗？',
        shelfBtnClass: 'text-emerald-500 hover:text-emerald-600',
        cardClass: 'h-full flex flex-col opacity-75 hover:opacity-100 transition-opacity',
      })
    }
    return sections
  })

  function toggleGoodsSelect(id: number, checked: boolean) {
    if (checked) {
      if (!selectedGoodsIds.value.includes(id)) selectedGoodsIds.value = [...selectedGoodsIds.value, id]
    } else {
      selectedGoodsIds.value = selectedGoodsIds.value.filter((item) => item !== id)
    }
  }

  const isAllFilteredSelected = computed(
    () => filteredGoods.value.length > 0 && filteredGoods.value.every((g) => selectedGoodsIds.value.includes(g.id)),
  )

  function toggleSelectAllFiltered(checked: boolean) {
    const filteredIds = filteredGoods.value.map((g) => g.id)
    if (checked) {
      const selectedSet = new Set(selectedGoodsIds.value)
      const added = filteredIds.filter((id) => !selectedSet.has(id))
      selectedGoodsIds.value = [...selectedGoodsIds.value, ...added]
    } else {
      const filteredSet = new Set(filteredIds)
      selectedGoodsIds.value = selectedGoodsIds.value.filter((id) => !filteredSet.has(id))
    }
  }

  function onModalOpen() {
    editingGoods.value = undefined
    duplicateFromGoods.value = undefined
    showAddGoodsModal.value = true
  }

  function onUpdateClick(item: ResponsePointGoodModel) {
    editingGoods.value = item
    duplicateFromGoods.value = undefined
    showAddGoodsModal.value = true
  }

  function onDuplicateClick(item: ResponsePointGoodModel) {
    editingGoods.value = undefined
    duplicateFromGoods.value = item
    showAddGoodsModal.value = true
  }

  async function toggleGoodsPin(item: ResponsePointGoodModel) {
    const targetPinned = !item.isPinned
    try {
      const res = await postApiPointToggleGoodsPin({ id: item.id, isPinned: targetPinned })
      if (res.code === 200) {
        item.isPinned = targetPinned
        message.success(targetPinned ? `已置顶「${item.name}」` : `已取消置顶「${item.name}」`)
      } else {
        message.error(getUserErrorMessage(res.message, '置顶操作失败'))
      }
    } catch (err) {
      message.error(formatUserError('置顶操作失败', err))
    }
  }

  function handleGoodsSaved(saved: ResponsePointGoodModel) {
    const index = goods.value.findIndex((g) => g.id === saved.id)
    if (index >= 0) {
      const existing = goods.value[index]
      goods.value[index] = {
        ...saved,
        soldCount: saved.soldCount || existing.soldCount,
        purchasedCount: saved.purchasedCount || existing.purchasedCount,
        hasPurchased: saved.hasPurchased || existing.hasPurchased,
      }
    } else {
      goods.value.push(saved)
    }
  }

  async function batchSetGoodsStatus(ids: number[], status: GoodsStatus) {
    if (!ids.length) return
    isBatchGoodsLoading.value = true
    try {
      const res = await postApiPointUpdateGoodsStatus({ ids, status })
      if (res.code === 200) {
        const idSet = new Set(ids)
        goods.value.forEach((g) => {
          if (idSet.has(g.id)) g.status = status
        })
        selectedGoodsIds.value = selectedGoodsIds.value.filter((id) => !idSet.has(id))
        message.success(status === GoodsStatus.Normal ? `已上架 ${ids.length} 件礼物` : `已下架 ${ids.length} 件礼物`)
      } else {
        message.error(getUserErrorMessage(res.message, '操作失败'))
      }
    } catch (err) {
      message.error(formatUserError('操作失败', err))
    } finally {
      isBatchGoodsLoading.value = false
    }
  }

  async function onDeleteClick(item: ResponsePointGoodModel) {
    try {
      const res = await postApiPointDeleteGoods({ id: item.id })
      if (res.code === 200) {
        message.success('删除成功')
        goods.value = goods.value.filter((g) => g.id !== item.id)
        selectedGoodsIds.value = selectedGoodsIds.value.filter((id) => id !== item.id)
      } else {
        message.error(formatUserError('删除失败', res.message))
      }
    } catch (err) {
      message.error(formatUserError('删除失败', err))
    }
  }

  function handleCategoryDeleted(result: DeleteGoodsCategoryResult) {
    const removedSet = new Set(result.deletedCategoryIds)
    const fallback = result.fallbackCategoryId ?? null
    for (const item of goods.value) {
      if (item.categoryId != null && removedSet.has(item.categoryId)) {
        item.categoryId = fallback
      }
    }
    if (
      goodsCategoryFilter.value !== CATEGORY_FILTER_ALL &&
      goodsCategoryFilter.value !== CATEGORY_FILTER_UNCATEGORIZED &&
      removedSet.has(Number(goodsCategoryFilter.value))
    ) {
      goodsCategoryFilter.value = CATEGORY_FILTER_ALL
    }
  }

  async function handleBatchApplyCategory() {
    if (!selectedGoodsIds.value.length) return
    const targetCategoryId = batchCategoryTarget.value === '__none__' ? null : Number(batchCategoryTarget.value)
    isBatchGoodsLoading.value = true
    try {
      await batchUpdateGoodsCategory(selectedGoodsIds.value, targetCategoryId)
      const idSet = new Set(selectedGoodsIds.value)
      for (const item of goods.value) {
        if (idSet.has(item.id)) {
          item.categoryId = targetCategoryId
        }
      }
      const label = targetCategoryId ? getGoodsCategoryLabel(targetCategoryId) : '未分类'
      message.success(`已将 ${selectedGoodsIds.value.length} 件礼物移至「${label}」`)
      selectedGoodsIds.value = []
    } catch (err) {
      message.error(getUserErrorMessage(err, '批量修改分类失败'))
    } finally {
      isBatchGoodsLoading.value = false
    }
  }

  async function batchDeleteGoods() {
    if (!selectedGoodsIds.value.length) return
    const targets = [...selectedGoodsIds.value]
    isBatchGoodsLoading.value = true
    try {
      const results = await Promise.allSettled(targets.map((id) => postApiPointDeleteGoods({ id })))
      const deletedIds = new Set<number>()
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled' && r.value.code === 200) {
          deletedIds.add(targets[idx])
        }
      })
      goods.value = goods.value.filter((g) => !deletedIds.has(g.id))
      selectedGoodsIds.value = selectedGoodsIds.value.filter((id) => !deletedIds.has(id))
      const failedCount = targets.length - deletedIds.size
      if (deletedIds.size === 0) {
        message.error(`批量删除失败（${failedCount} 件未删除）`)
      } else if (failedCount > 0) {
        message.warning(`已删除 ${deletedIds.size} 件礼物，${failedCount} 件删除失败`)
      } else {
        message.success(`已删除 ${deletedIds.size} 件礼物`)
      }
    } finally {
      isBatchGoodsLoading.value = false
    }
  }

  return {
    goods,
    categories,
    showCategoryManageSheet,
    isLoadingGoods,
    goodsSearch,
    goodsStatusFilter,
    goodsCategoryFilter,
    goodsTypeFilter,
    goodsTagFilter,
    goodsViewMode,
    selectedGoodsIds,
    isBatchGoodsLoading,
    batchCategoryTarget,
    categorySelectOptions,
    getGoodsCategoryLabel,
    refreshGoods,
    isGoodsSoldOut,
    isGoodsVirtualKeyLowStock,
    lowKeyWarningCount,
    getGoodsStockText,
    getGoodsTypeText,
    existTags,
    filteredGoods,
    totalOnShelfCount,
    shelfSections,
    toggleGoodsSelect,
    isAllFilteredSelected,
    toggleSelectAllFiltered,
    showAddGoodsModal,
    editingGoods,
    duplicateFromGoods,
    confirmDeleteGoods,
    onModalOpen,
    onUpdateClick,
    onDuplicateClick,
    toggleGoodsPin,
    batchSetGoodsStatus,
    onDeleteClick,
    handleGoodsSaved,
    handleCategoryDeleted,
    handleBatchApplyCategory,
    batchDeleteGoods,
  }
}
