import type {
  PostApiPointDeleteGoodsParams,
  RequestBatchUpdateGoodsCategoryModel,
  RequestToggleGoodsPinModel,
  RequestUpdateGoodsStatusModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Checkbox,
  confirm,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Empty,
  Input,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SimpleTooltip,
  Spin,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToggleGroup,
  ToggleGroupItem,
  ZoomableImage,
  toast,
} from '@vtsuru/ui'
import {
  Copy,
  Edit3,
  Folder,
  FolderTree,
  KeyRound,
  LayoutGrid,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'

import { studioPost } from '../../../auth/account'
import { GoodsCard } from './GoodsCard'
import {
  buildGoodsCategoryMap,
  buildGoodsCategoryTree,
  CATEGORY_FILTER_ALL,
  CATEGORY_FILTER_UNCATEGORIZED,
  flattenCategorySelectOptions,
  formatGoodsPriceText,
  getCategoryPathLabel,
  getGoodsStockText,
  getGoodsTypeText,
  GoodsStatus,
  GoodsTypes,
  isGoodsSoldOut,
  isGoodsVirtualKeyLowStock,
  matchesGoodsCategoryFilter,
  resolveFileUrl,
  type GoodsCategoryModel,
  type ResponsePointGoodsModel,
} from './types'

type GoodsStatusFilter = 'all' | 'onShelf' | 'offShelf' | 'soldOut' | 'lowKey'
type GoodsViewMode = 'grid' | 'table'

interface PointGoodsTabProps {
  goods: ResponsePointGoodsModel[]
  categories: GoodsCategoryModel[]
  isLoading: boolean
  isDemoMode: boolean
  onRefresh: () => void
  onGoodsChange: (updater: (prev: ResponsePointGoodsModel[]) => ResponsePointGoodsModel[]) => void
  onOpenCreate: () => void
  onOpenEdit: (item: ResponsePointGoodsModel) => void
  onOpenDuplicate: (item: ResponsePointGoodsModel) => void
  onOpenCategoryManager: () => void
}

export function PointGoodsTab({
  goods,
  categories,
  isLoading,
  isDemoMode,
  onRefresh,
  onGoodsChange,
  onOpenCreate,
  onOpenEdit,
  onOpenDuplicate,
  onOpenCategoryManager,
}: PointGoodsTabProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<GoodsStatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>(CATEGORY_FILTER_ALL)
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [tagFilter, setTagFilter] = useState<string>('all')
  const [viewMode, setViewMode] = useState<GoodsViewMode>('grid')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [batchCategoryTarget, setBatchCategoryTarget] = useState<string>('__none__')
  const [isBatchLoading, setIsBatchLoading] = useState(false)

  const categoryTree = useMemo(() => buildGoodsCategoryTree(categories), [categories])
  const categoryMap = useMemo(() => buildGoodsCategoryMap(categories), [categories])
  const categoryOptions = useMemo(() => flattenCategorySelectOptions(categoryTree), [categoryTree])
  const getCategoryLabel = useCallback(
    (id: number | null | undefined) => getCategoryPathLabel(id, categoryMap),
    [categoryMap],
  )

  const existTags = useMemo(() => {
    const tags = new Set<string>()
    for (const item of goods) {
      for (const tag of item.tags ?? []) {
        if (tag) tags.add(tag)
      }
    }
    return Array.from(tags)
  }, [goods])

  const lowKeyWarningCount = useMemo(() => goods.filter(isGoodsVirtualKeyLowStock).length, [goods])

  const filteredGoods = useMemo(() => {
    const kw = search.trim().toLowerCase()
    return goods
      .filter((item) => {
        if (statusFilter === 'onShelf' && item.status === GoodsStatus.Discontinued) return false
        if (statusFilter === 'offShelf' && item.status !== GoodsStatus.Discontinued) return false
        if (statusFilter === 'soldOut' && !isGoodsSoldOut(item)) return false
        if (statusFilter === 'lowKey' && !isGoodsVirtualKeyLowStock(item)) return false
        if (typeFilter !== 'all' && String(item.type) !== typeFilter) return false
        if (!matchesGoodsCategoryFilter(item.categoryId, categoryFilter, categoryTree)) return false
        if (tagFilter !== 'all' && !(item.tags ?? []).includes(tagFilter)) return false
        if (kw) {
          const hit =
            item.name?.toLowerCase().includes(kw) ||
            item.description?.toLowerCase().includes(kw) ||
            (item.tags ?? []).some((t) => t.toLowerCase().includes(kw)) ||
            getCategoryLabel(item.categoryId).toLowerCase().includes(kw)
          if (!hit) return false
        }
        return true
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
        return b.id - a.id
      })
  }, [
    goods,
    search,
    statusFilter,
    typeFilter,
    categoryFilter,
    categoryTree,
    tagFilter,
    getCategoryLabel,
  ])

  const onShelfGoods = useMemo(
    () => filteredGoods.filter((g) => g.status !== GoodsStatus.Discontinued),
    [filteredGoods],
  )
  const offShelfGoods = useMemo(
    () => filteredGoods.filter((g) => g.status === GoodsStatus.Discontinued),
    [filteredGoods],
  )

  const isAllFilteredSelected =
    filteredGoods.length > 0 && filteredGoods.every((g) => selectedIds.includes(g.id))

  const toggleSelect = (id: number, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id),
    )
  }

  const toggleSelectAllFiltered = (checked: boolean) => {
    const ids = filteredGoods.map((g) => g.id)
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])))
    } else {
      const idSet = new Set(ids)
      setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)))
    }
  }

  const handleTogglePin = async (item: ResponsePointGoodsModel) => {
    const nextPinned = !item.isPinned
    try {
      if (!isDemoMode) {
        await studioPost<boolean>('/api/point/toggle-goods-pin', {
          id: item.id,
          isPinned: nextPinned,
        } satisfies RequestToggleGoodsPinModel)
      }
      onGoodsChange((prev) =>
        prev.map((g) => (g.id === item.id ? { ...g, isPinned: nextPinned } : g)),
      )
      toast.success(nextPinned ? `已置顶「${item.name}」` : `已取消置顶「${item.name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '置顶操作失败')
    }
  }

  const handleBatchStatus = async (ids: number[], status: GoodsStatus) => {
    if (!ids.length) return
    setIsBatchLoading(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/point/update-goods-status', {
          ids,
          status,
        } satisfies RequestUpdateGoodsStatusModel)
      }
      const idSet = new Set(ids)
      onGoodsChange((prev) => prev.map((g) => (idSet.has(g.id) ? { ...g, status } : g)))
      setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)))
      toast.success(
        status === GoodsStatus.Normal
          ? `已上架 ${ids.length} 件礼物`
          : `已下架 ${ids.length} 件礼物`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '状态更新失败')
    } finally {
      setIsBatchLoading(false)
    }
  }

  const handleBatchCategory = async () => {
    if (!selectedIds.length) return
    const targetCategoryId = batchCategoryTarget === '__none__' ? null : Number(batchCategoryTarget)
    setIsBatchLoading(true)
    try {
      if (!isDemoMode) {
        await studioPost<number>('/api/point/batch-update-goods-category', {
          ids: selectedIds,
          categoryId: targetCategoryId,
        } satisfies RequestBatchUpdateGoodsCategoryModel)
      }
      const idSet = new Set(selectedIds)
      onGoodsChange((prev) =>
        prev.map((g) => (idSet.has(g.id) ? { ...g, categoryId: targetCategoryId } : g)),
      )
      const label = targetCategoryId ? getCategoryLabel(targetCategoryId) : '未分类'
      toast.success(`已将 ${selectedIds.length} 件礼物移至「${label}」`)
      setSelectedIds([])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '批量修改分类失败')
    } finally {
      setIsBatchLoading(false)
    }
  }

  const handleDeleteOne = async (item: ResponsePointGoodsModel) => {
    try {
      if (!isDemoMode) {
        await studioPost('/api/point/delete-goods', undefined, {
          params: { id: item.id } satisfies PostApiPointDeleteGoodsParams,
        })
      }
      onGoodsChange((prev) => prev.filter((g) => g.id !== item.id))
      setSelectedIds((prev) => prev.filter((id) => id !== item.id))
      toast.success(`已删除「${item.name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleConfirmDeleteOne = async (item: ResponsePointGoodsModel) => {
    const ok = await confirm({
      title: `删除「${item.name}」？`,
      description: '若有历史兑换订单，礼物将被安全移入回收状态。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (ok) await handleDeleteOne(item)
  }

  const handleBatchDelete = async () => {
    if (!selectedIds.length) return
    const targets = [...selectedIds]
    setIsBatchLoading(true)
    try {
      if (isDemoMode) {
        const delSet = new Set(targets)
        onGoodsChange((prev) => prev.filter((g) => !delSet.has(g.id)))
        setSelectedIds([])
        toast.success(`已删除 ${targets.length} 件礼物`)
        return
      }
      const results = await Promise.allSettled(
        targets.map((id) =>
          studioPost('/api/point/delete-goods', undefined, {
            params: { id } satisfies PostApiPointDeleteGoodsParams,
          }),
        ),
      )
      const deletedIds = new Set<number>()
      results.forEach((r, idx) => {
        const targetId = targets[idx]
        if (r.status === 'fulfilled' && targetId !== undefined) deletedIds.add(targetId)
      })
      onGoodsChange((prev) => prev.filter((g) => !deletedIds.has(g.id)))
      setSelectedIds((prev) => prev.filter((id) => !deletedIds.has(id)))
      const failedCount = targets.length - deletedIds.size
      if (deletedIds.size === 0) {
        toast.error(`批量删除失败（${failedCount} 件未删除）`)
      } else if (failedCount > 0) {
        toast.warning(`已删除 ${deletedIds.size} 件礼物，${failedCount} 件删除失败`)
      } else {
        toast.success(`已删除 ${deletedIds.size} 件礼物`)
      }
    } finally {
      setIsBatchLoading(false)
    }
  }

  const shelfSections = useMemo(() => {
    const sections: Array<{
      key: string
      items: ResponsePointGoodsModel[]
      isOffShelf: boolean
      emptyText: string
      nextStatus: GoodsStatus
      shelfActionLabel: string
    }> = []
    if (statusFilter !== 'offShelf') {
      sections.push({
        key: 'onShelf',
        items: onShelfGoods,
        isOffShelf: false,
        emptyText:
          search ||
          typeFilter !== 'all' ||
          categoryFilter !== CATEGORY_FILTER_ALL ||
          tagFilter !== 'all'
            ? '没有匹配的礼物'
            : '暂无在售礼物',
        nextStatus: GoodsStatus.Discontinued,
        shelfActionLabel: '下架',
      })
    }
    if (statusFilter !== 'onShelf') {
      sections.push({
        key: 'offShelf',
        items: offShelfGoods,
        isOffShelf: true,
        emptyText: '暂无已下架礼物',
        nextStatus: GoodsStatus.Normal,
        shelfActionLabel: '上架',
      })
    }
    return sections
  }, [statusFilter, onShelfGoods, offShelfGoods, search, typeFilter, categoryFilter, tagFilter])

  return (
    <div className="space-y-3.5">
      <div className="p-3 rounded-lg border border-border/80 bg-card flex-between flex-wrap gap-2.5 text-xs">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <div className="relative w-44 max-w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索礼物名称 / 标签"
              className="pl-8"
            />
          </div>

          <ToggleGroup
            value={[statusFilter]}
            onValueChange={(vals) => {
              const next = vals[vals.length - 1] as GoodsStatusFilter | undefined
              if (next) setStatusFilter(next)
            }}
          >
            <ToggleGroupItem value="all">全部</ToggleGroupItem>
            <ToggleGroupItem value="onShelf">在售</ToggleGroupItem>
            <ToggleGroupItem value="offShelf">已下架</ToggleGroupItem>
            <ToggleGroupItem value="soldOut">已售罄</ToggleGroupItem>
            {(lowKeyWarningCount > 0 || statusFilter === 'lowKey') && (
              <ToggleGroupItem
                value="lowKey"
                className="gap-1"
              >
                <span>卡密预警</span>
                {lowKeyWarningCount > 0 && (
                  <Badge
                    variant="destructive"
                    size="xs"
                    className="font-mono"
                  >
                    {lowKeyWarningCount}
                  </Badge>
                )}
              </ToggleGroupItem>
            )}
          </ToggleGroup>

          {categories.length > 0 && (
            <Select
              value={categoryFilter}
              onValueChange={(v) => v && setCategoryFilter(v)}
            >
              <SelectTrigger className="w-32">
                <SelectValue placeholder="全部分类" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={CATEGORY_FILTER_ALL}>全部分类</SelectItem>
                <SelectItem value={CATEGORY_FILTER_UNCATEGORIZED}>未分类</SelectItem>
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
          )}

          <Select
            value={typeFilter}
            onValueChange={(v) => v && setTypeFilter(v)}
          >
            <SelectTrigger className="w-28">
              <SelectValue placeholder="类型" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem value={String(GoodsTypes.Virtual)}>虚拟</SelectItem>
              <SelectItem value={String(GoodsTypes.Physical)}>实物</SelectItem>
              <SelectItem value={String(GoodsTypes.Service)}>服务</SelectItem>
            </SelectContent>
          </Select>

          {existTags.length > 0 && (
            <Select
              value={tagFilter}
              onValueChange={(v) => v && setTagFilter(v)}
            >
              <SelectTrigger className="w-28">
                <SelectValue placeholder="标签" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部标签</SelectItem>
                {existTags.map((tag) => (
                  <SelectItem
                    key={tag}
                    value={tag}
                  >
                    {tag}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <ToggleGroup
            value={[viewMode]}
            onValueChange={(vals) => {
              const next = vals[vals.length - 1] as GoodsViewMode | undefined
              if (next) setViewMode(next)
            }}
          >
            <SimpleTooltip content="卡片视图">
              <ToggleGroupItem
                value="grid"
                aria-label="卡片视图"
              >
                <LayoutGrid className="size-3.5" />
              </ToggleGroupItem>
            </SimpleTooltip>
            <SimpleTooltip content="表格视图">
              <ToggleGroupItem
                value="table"
                aria-label="表格视图"
              >
                <Table2 className="size-3.5" />
              </ToggleGroupItem>
            </SimpleTooltip>
          </ToggleGroup>

          <Button
            variant="outline"
            onClick={onOpenCategoryManager}
          >
            <FolderTree className="size-3.5" />
            <span>分类管理</span>
            {categories.length > 0 && (
              <Badge
                variant="secondary"
                size="xs"
                className="font-mono tabular-nums"
              >
                {categories.length}
              </Badge>
            )}
          </Button>

          <Button
            variant="outline"
            disabled={isLoading}
            onClick={onRefresh}
          >
            <RefreshCw className={isLoading ? 'size-3.5 animate-spin' : 'size-3.5'} />
            刷新
          </Button>

          <Button
            variant="brand"
            onClick={onOpenCreate}
          >
            <Plus className="size-3.5" />
            添加礼物
          </Button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex-between flex-wrap gap-2 px-3.5 py-2 rounded-lg border border-primary/30 bg-primary/5 text-xs">
          <div className="flex items-center gap-2.5">
            <Checkbox
              checked={isAllFilteredSelected}
              onCheckedChange={(v) => toggleSelectAllFiltered(Boolean(v))}
            />
            <span className="font-medium text-foreground">已选择 {selectedIds.length} 件礼物</span>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setSelectedIds([])}
            >
              取消选择
            </Button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <Select
                value={batchCategoryTarget}
                onValueChange={(v) => v && setBatchCategoryTarget(v)}
              >
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="移至分类" />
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
                variant="outline"
                size="xs"
                disabled={isBatchLoading}
                onClick={() => void handleBatchCategory()}
              >
                批量改分类
              </Button>
            </div>
            <Separator
              orientation="vertical"
              className="h-4 hidden sm:block"
            />
            <Button
              variant="outline"
              size="xs"
              disabled={isBatchLoading}
              onClick={() => void handleBatchStatus(selectedIds, GoodsStatus.Normal)}
            >
              批量上架
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={isBatchLoading}
              onClick={() => void handleBatchStatus(selectedIds, GoodsStatus.Discontinued)}
            >
              批量下架
            </Button>
            <Popconfirm
              title="批量删除礼物"
              description={`确定要永久删除选中的 ${selectedIds.length} 件礼物吗？`}
              confirmText="确认删除"
              destructive
              onConfirm={handleBatchDelete}
            >
              <Button
                variant="destructive"
                size="xs"
                disabled={isBatchLoading}
              >
                批量删除
              </Button>
            </Popconfirm>
          </div>
        </div>
      )}

      {isLoading && goods.length === 0 ? (
        <div className="py-16 flex-center">
          <Spin />
        </div>
      ) : viewMode === 'table' ? (
        <div className="rounded-lg border border-border/80 bg-card overflow-hidden text-xs">
          {filteredGoods.length === 0 ? (
            <Empty
              description="暂无匹配礼物"
              className="py-12"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10 px-3">
                    <Checkbox
                      checked={isAllFilteredSelected}
                      onCheckedChange={(v) => toggleSelectAllFiltered(Boolean(v))}
                    />
                  </TableHead>
                  <TableHead>礼物</TableHead>
                  <TableHead className="w-32">分类</TableHead>
                  <TableHead className="w-20">类型</TableHead>
                  <TableHead className="w-28">所需积分</TableHead>
                  <TableHead className="w-28">库存</TableHead>
                  <TableHead className="w-24">状态</TableHead>
                  <TableHead className="w-52 text-right pr-3">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredGoods.map((item) => {
                  const catLabel = getCategoryLabel(item.categoryId)
                  const coverUrl = resolveFileUrl(item.cover?.path)
                  const lowKey = isGoodsVirtualKeyLowStock(item)
                  const soldOut = isGoodsSoldOut(item)
                  return (
                    <TableRow
                      key={item.id}
                      className={
                        item.status === GoodsStatus.Discontinued ? 'opacity-70' : undefined
                      }
                    >
                      <TableCell className="px-3">
                        <Checkbox
                          checked={selectedIds.includes(item.id)}
                          onCheckedChange={(v) => toggleSelect(item.id, Boolean(v))}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5 min-w-0">
                          {coverUrl && (
                            <ZoomableImage
                              src={coverUrl}
                              alt={item.name}
                              className="size-9 rounded object-cover shrink-0 border border-border/60"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {item.isPinned && <Pin className="size-3.5 text-primary shrink-0" />}
                              <span className="font-medium text-foreground truncate">
                                {item.name}
                              </span>
                              {item.isOnDiscount && (
                                <Badge
                                  variant="destructive"
                                  size="xs"
                                >
                                  特惠
                                </Badge>
                              )}
                              {lowKey && (
                                <Badge
                                  variant="destructive"
                                  size="xs"
                                  className="font-mono"
                                >
                                  <KeyRound className="size-2.5" />
                                  卡密余 {item.virtualKeys?.length ?? 0}
                                </Badge>
                              )}
                            </div>
                            {(item.tags?.length ?? 0) > 0 && (
                              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                {item.tags.map((tag) => (
                                  <Badge
                                    key={tag}
                                    variant="outline"
                                    size="xs"
                                  >
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {catLabel ? (
                          <Badge
                            variant="brand"
                            size="xs"
                            className="max-w-28"
                          >
                            <Folder className="size-2.5 shrink-0" />
                            <span className="truncate">{catLabel}</span>
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground/60">未分类</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          size="xs"
                        >
                          {getGoodsTypeText(item.type)}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-primary">
                        {formatGoodsPriceText(item)}
                      </TableCell>
                      <TableCell className="font-mono text-muted-foreground">
                        {getGoodsStockText(item)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          tone={
                            item.status === GoodsStatus.Discontinued
                              ? 'neutral'
                              : soldOut
                                ? 'danger'
                                : 'success'
                          }
                        >
                          {item.status === GoodsStatus.Discontinued
                            ? '已下架'
                            : soldOut
                              ? '售罄'
                              : '在售'}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="text-right pr-3">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => onOpenEdit(item)}
                          >
                            修改
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => void handleTogglePin(item)}
                          >
                            {item.isPinned ? '取消置顶' : '置顶'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => onOpenDuplicate(item)}
                          >
                            复制
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            className={
                              item.status === GoodsStatus.Discontinued
                                ? 'text-emerald-600'
                                : 'text-amber-600'
                            }
                            onClick={() =>
                              void handleBatchStatus(
                                [item.id],
                                item.status === GoodsStatus.Discontinued
                                  ? GoodsStatus.Normal
                                  : GoodsStatus.Discontinued,
                              )
                            }
                          >
                            {item.status === GoodsStatus.Discontinued ? '上架' : '下架'}
                          </Button>
                          <Popconfirm
                            title={`确定删除「${item.name}」吗？`}
                            confirmText="确认删除"
                            destructive
                            onConfirm={() => handleDeleteOne(item)}
                          >
                            <Button
                              variant="ghost"
                              size="xs"
                              className="text-destructive hover:bg-destructive/10"
                            >
                              删除
                            </Button>
                          </Popconfirm>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {shelfSections.map((section) => (
            <div
              key={section.key}
              className={section.isOffShelf ? 'pt-2' : undefined}
            >
              {section.isOffShelf && (
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    已下架礼物
                  </span>
                  <Separator className="flex-1" />
                </div>
              )}

              {section.items.length === 0 ? (
                <Empty
                  description={section.emptyText}
                  className={section.isOffShelf ? 'py-6' : 'py-10'}
                  action={
                    !section.isOffShelf ? (
                      <Button
                        variant="brand"
                        onClick={onOpenCreate}
                      >
                        添加礼物
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {section.items.map((item) => (
                    <GoodsCard
                      key={item.id}
                      goods={item}
                      categoryLabel={getCategoryLabel(item.categoryId)}
                      className={
                        section.isOffShelf
                          ? 'opacity-75 hover:opacity-100 transition-opacity'
                          : undefined
                      }
                      footer={
                        <div className="w-full min-w-0 space-y-2.5 pt-2.5 border-t border-border/60 mt-auto">
                          <div className="flex-between gap-2 text-xs text-muted-foreground">
                            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                              <Checkbox
                                checked={selectedIds.includes(item.id)}
                                onCheckedChange={(v) => toggleSelect(item.id, Boolean(v))}
                              />
                              <span>批量选中</span>
                            </label>
                            <span className="font-mono text-[11px]">
                              已兑 {item.soldCount || 0}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Button
                              variant="outline"
                              size="xs"
                              className="flex-1"
                              onClick={() => onOpenEdit(item)}
                            >
                              <Edit3 className="size-3" />
                              <span>修改礼物</span>
                            </Button>
                            <SimpleTooltip content={item.isPinned ? '取消置顶' : '置顶显示'}>
                              <Button
                                variant={item.isPinned ? 'default' : 'outline'}
                                size="icon-xs"
                                aria-label={item.isPinned ? '取消置顶' : '置顶显示'}
                                onClick={() => void handleTogglePin(item)}
                              >
                                {item.isPinned ? (
                                  <PinOff className="size-3.5" />
                                ) : (
                                  <Pin className="size-3.5" />
                                )}
                              </Button>
                            </SimpleTooltip>
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    variant="outline"
                                    size="icon-xs"
                                    aria-label="更多操作"
                                  />
                                }
                              >
                                <MoreHorizontal className="size-3.5" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="w-36"
                              >
                                <DropdownMenuItem onClick={() => onOpenDuplicate(item)}>
                                  <Copy className="size-3.5" />
                                  <span>复制为新礼物</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() =>
                                    void handleBatchStatus([item.id], section.nextStatus)
                                  }
                                >
                                  <RefreshCw className="size-3.5" />
                                  <span>{section.shelfActionLabel}礼物</span>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  variant="destructive"
                                  onClick={() => void handleConfirmDeleteOne(item)}
                                >
                                  <Trash2 className="size-3.5" />
                                  <span>删除礼物</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
