import type {
  RequestDeleteGoodsCategoryModel,
  RequestReorderGoodsCategoriesModel,
  RequestSaveGoodsCategoryModel,
  ResponseDeleteGoodsCategoryResult,
  ResponseGoodsCategoryModel,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Empty,
  Input,
  Popconfirm,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  toast,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowUp,
  Check,
  CornerDownRight,
  Folder,
  FolderPlus,
  FolderTree,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { studioPost } from '../../../auth/account'
import {
  buildGoodsCategoryTree,
  computeCategoryCounts,
  type DeleteGoodsCategoryResult,
  type GoodsCategoryModel,
  type GoodsCategoryTreeNode,
  type ResponsePointGoodsModel,
} from './types'

interface PointGoodsCategorySheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: GoodsCategoryModel[]
  goods: ResponsePointGoodsModel[]
  isDemoMode: boolean
  onCategoriesChange: (next: GoodsCategoryModel[]) => void
  onDeleted: (result: DeleteGoodsCategoryResult) => void
}

export function PointGoodsCategorySheet({
  open,
  onOpenChange,
  categories,
  goods,
  isDemoMode,
  onCategoriesChange,
  onDeleted,
}: PointGoodsCategorySheetProps) {
  const [newRootName, setNewRootName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [addingChildParentId, setAddingChildParentId] = useState<number | null>(null)
  const [newChildName, setNewChildName] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')

  const tree = useMemo(() => buildGoodsCategoryTree(categories), [categories])
  const counts = useMemo(() => computeCategoryCounts(goods, tree), [goods, tree])

  const getCount = (id: number) => counts.byId.get(id) ?? 0

  const getRootDeleteMessage = (root: GoodsCategoryTreeNode) => {
    const childCount = root.children.length
    const goodsCount = getCount(root.id)
    const parts: string[] = []
    if (childCount > 0) parts.push(`同步删除其下 ${childCount} 个子分类`)
    if (goodsCount > 0) parts.push(`${goodsCount} 件关联礼物将变为「未分类」`)
    return parts.length
      ? `删除一级分类「${root.name}」后将${parts.join('，且')}，确定继续吗？`
      : `确定删除一级分类「${root.name}」吗？`
  }

  const getChildDeleteMessage = (child: GoodsCategoryModel, parentName: string) => {
    const goodsCount = getCount(child.id)
    return goodsCount > 0
      ? `删除子分类「${child.name}」后，${goodsCount} 件关联礼物将自动归入上级分类「${parentName}」，确定继续吗？`
      : `确定删除子分类「${child.name}」吗？`
  }

  const handleCreateRoot = async () => {
    const name = newRootName.trim()
    if (!name) return
    setIsSubmitting(true)
    try {
      const created: GoodsCategoryModel = isDemoMode
        ? { id: Date.now(), name, parentId: null, sort: tree.length }
        : await studioPost<ResponseGoodsCategoryModel>('/api/point/categories', {
            name,
            parentId: null,
          } satisfies RequestSaveGoodsCategoryModel)
      onCategoriesChange([...categories, created])
      setNewRootName('')
      toast.success(`已添加一级分类「${created.name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '新增分类失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  const startAddChild = (parentId: number) => {
    setEditingId(null)
    setAddingChildParentId(parentId)
    setNewChildName('')
  }

  const cancelAddChild = () => {
    setAddingChildParentId(null)
    setNewChildName('')
  }

  const handleCreateChild = async (parentId: number) => {
    const name = newChildName.trim()
    if (!name) return
    setIsSubmitting(true)
    try {
      const created: GoodsCategoryModel = isDemoMode
        ? {
            id: Date.now(),
            name,
            parentId,
            sort: categories.filter((c) => c.parentId === parentId).length,
          }
        : await studioPost<ResponseGoodsCategoryModel>('/api/point/categories', {
            name,
            parentId,
          } satisfies RequestSaveGoodsCategoryModel)
      onCategoriesChange([...categories, created])
      cancelAddChild()
      toast.success(`已添加子分类「${created.name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '新增子分类失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  const startEdit = (cat: GoodsCategoryModel) => {
    setAddingChildParentId(null)
    setEditingId(cat.id)
    setEditingName(cat.name)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditingName('')
  }

  const handleSaveEdit = async (cat: GoodsCategoryModel) => {
    const name = editingName.trim()
    if (!name) {
      toast.error('分类名称不能为空')
      return
    }
    if (name === cat.name) {
      cancelEdit()
      return
    }
    setIsSubmitting(true)
    try {
      const updated: GoodsCategoryModel = isDemoMode
        ? { ...cat, name }
        : await studioPost<ResponseGoodsCategoryModel>('/api/point/categories', {
            id: cat.id,
            name,
            parentId: cat.parentId ?? null,
            sort: cat.sort,
          } satisfies RequestSaveGoodsCategoryModel)
      onCategoriesChange(categories.map((c) => (c.id === updated.id ? updated : c)))
      cancelEdit()
      toast.success('分类名称已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重命名失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  const moveSibling = async (siblings: GoodsCategoryModel[], index: number, delta: -1 | 1) => {
    const targetIndex = index + delta
    if (targetIndex < 0 || targetIndex >= siblings.length) return
    const reordered = [...siblings]
    const [moved] = reordered.splice(index, 1)
    if (!moved) return
    reordered.splice(targetIndex, 0, moved)

    setIsSubmitting(true)
    try {
      if (isDemoMode) {
        const sortMap = new Map(reordered.map((item, idx) => [item.id, idx]))
        onCategoriesChange(
          categories.map((c) => (sortMap.has(c.id) ? { ...c, sort: sortMap.get(c.id)! } : c)),
        )
      } else {
        const latest = await studioPost<ResponseGoodsCategoryModel[]>(
          '/api/point/categories/reorder',
          {
            items: reordered.map((item, idx) => ({
              id: item.id,
              parentId: item.parentId ?? null,
              sort: idx,
            })),
          } satisfies RequestReorderGoodsCategoriesModel,
        )
        onCategoriesChange(latest)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '调整排序失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDelete = async (cat: GoodsCategoryModel) => {
    setIsSubmitting(true)
    try {
      let result: DeleteGoodsCategoryResult
      if (isDemoMode) {
        const childIds = categories.filter((c) => c.parentId === cat.id).map((c) => c.id)
        const deletedCategoryIds = [cat.id, ...childIds]
        const fallbackCategoryId = cat.parentId ?? null
        result = {
          deletedCategoryIds,
          affectedGoodsCount: goods.filter(
            (g) => g.categoryId != null && deletedCategoryIds.includes(g.categoryId),
          ).length,
          fallbackCategoryId,
        }
      } else {
        result = await studioPost<ResponseDeleteGoodsCategoryResult>(
          '/api/point/categories/delete',
          {
            id: cat.id,
          } satisfies RequestDeleteGoodsCategoryModel,
        )
      }
      const removedSet = new Set(result.deletedCategoryIds)
      onCategoriesChange(categories.filter((c) => !removedSet.has(c.id)))
      onDeleted(result)
      if (editingId && removedSet.has(editingId)) cancelEdit()
      if (addingChildParentId && removedSet.has(addingChildParentId)) cancelAddChild()
      toast.success(`已删除分类「${cat.name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除分类失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
    >
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg flex flex-col p-0 gap-0 overflow-hidden"
      >
        <SheetHeader className="px-5 py-4 border-b border-border/70 text-left space-y-1">
          <SheetTitle className="text-sm font-semibold flex items-center gap-2">
            <FolderTree className="size-4 text-primary" />
            <span>礼物分类管理</span>
            <Badge
              variant="secondary"
              size="xs"
              className="font-mono tabular-nums"
            >
              {categories.length}
            </Badge>
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            支持两级分类（一级大类 + 二级子类），调整顺序后将实时同步到公开兑换页左侧导航。
          </SheetDescription>
        </SheetHeader>

        <div className="px-5 py-3.5 border-b border-border/60 bg-muted/20">
          <div className="flex items-center gap-2">
            <Input
              value={newRootName}
              onChange={(e) => setNewRootName(e.target.value)}
              placeholder="输入一级分类名称（如：实物周边、虚拟特典）"
              maxLength={50}
              className="flex-1"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleCreateRoot()
                }
              }}
            />
            <Button
              disabled={!newRootName.trim() || isSubmitting}
              className="shrink-0"
              onClick={() => void handleCreateRoot()}
            >
              <Plus className="size-3.5" />
              添加一级分类
            </Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3 scrollbar-thin">
          {tree.length === 0 ? (
            <Empty
              title="暂无分类"
              description="在上方输入名称即可创建"
              className="py-12"
            />
          ) : (
            tree.map((root, rootIdx) => (
              <div
                key={root.id}
                className="rounded-lg border border-border/80 bg-card overflow-hidden"
              >
                <div className="flex items-center gap-2 px-3 py-2.5 bg-muted/25">
                  <Folder className="size-3.5 text-primary shrink-0" />
                  {editingId === root.id ? (
                    <>
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        maxLength={50}
                        className="flex-1 min-w-0"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            void handleSaveEdit(root)
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            cancelEdit()
                          }
                        }}
                      />
                      <SimpleTooltip content="保存名称">
                        <Button
                          size="icon-xs"
                          aria-label="保存名称"
                          disabled={isSubmitting}
                          onClick={() => void handleSaveEdit(root)}
                        >
                          <Check className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content="取消编辑">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="取消编辑"
                          onClick={cancelEdit}
                        >
                          <X className="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-semibold text-foreground truncate flex-1 min-w-0">
                        {root.name}
                      </span>
                      <Badge
                        variant="secondary"
                        size="xs"
                        className="font-mono tabular-nums shrink-0"
                      >
                        {getCount(root.id)} 件
                      </Badge>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <SimpleTooltip content="添加二级子分类">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="添加二级子分类"
                            disabled={isSubmitting}
                            onClick={() => startAddChild(root.id)}
                          >
                            <FolderPlus className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="上移">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="上移"
                            disabled={rootIdx === 0 || isSubmitting}
                            onClick={() => void moveSibling(tree, rootIdx, -1)}
                          >
                            <ArrowUp className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="下移">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="下移"
                            disabled={rootIdx === tree.length - 1 || isSubmitting}
                            onClick={() => void moveSibling(tree, rootIdx, 1)}
                          >
                            <ArrowDown className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <SimpleTooltip content="重命名">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="重命名"
                            disabled={isSubmitting}
                            onClick={() => startEdit(root)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                        <Popconfirm
                          title="删除分类"
                          description={getRootDeleteMessage(root)}
                          confirmText="确认删除"
                          destructive
                          onConfirm={() => handleDelete(root)}
                        >
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="删除分类"
                            className="text-destructive hover:bg-destructive/10"
                            disabled={isSubmitting}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </Popconfirm>
                      </div>
                    </>
                  )}
                </div>

                {(root.children.length > 0 || addingChildParentId === root.id) && (
                  <div className="divide-y divide-border/50 border-t border-border/60">
                    {root.children.map((child, childIdx) => (
                      <div
                        key={child.id}
                        className="flex items-center gap-2 pl-7 pr-3 py-2 hover:bg-muted/20 transition-colors"
                      >
                        <CornerDownRight className="size-3 text-muted-foreground shrink-0" />
                        {editingId === child.id ? (
                          <>
                            <Input
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              maxLength={50}
                              className="flex-1 min-w-0"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  void handleSaveEdit(child)
                                } else if (e.key === 'Escape') {
                                  e.preventDefault()
                                  cancelEdit()
                                }
                              }}
                            />
                            <SimpleTooltip content="保存名称">
                              <Button
                                size="icon-xs"
                                aria-label="保存名称"
                                disabled={isSubmitting}
                                onClick={() => void handleSaveEdit(child)}
                              >
                                <Check className="size-3.5" />
                              </Button>
                            </SimpleTooltip>
                            <SimpleTooltip content="取消编辑">
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                aria-label="取消编辑"
                                onClick={cancelEdit}
                              >
                                <X className="size-3.5" />
                              </Button>
                            </SimpleTooltip>
                          </>
                        ) : (
                          <>
                            <span className="text-xs text-foreground truncate flex-1 min-w-0">
                              {child.name}
                            </span>
                            <Badge
                              variant="outline"
                              size="xs"
                              className="font-mono tabular-nums shrink-0 text-muted-foreground"
                            >
                              {getCount(child.id)} 件
                            </Badge>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <SimpleTooltip content="上移">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="上移"
                                  disabled={childIdx === 0 || isSubmitting}
                                  onClick={() => void moveSibling(root.children, childIdx, -1)}
                                >
                                  <ArrowUp className="size-3.5" />
                                </Button>
                              </SimpleTooltip>
                              <SimpleTooltip content="下移">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="下移"
                                  disabled={childIdx === root.children.length - 1 || isSubmitting}
                                  onClick={() => void moveSibling(root.children, childIdx, 1)}
                                >
                                  <ArrowDown className="size-3.5" />
                                </Button>
                              </SimpleTooltip>
                              <SimpleTooltip content="重命名">
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="重命名"
                                  disabled={isSubmitting}
                                  onClick={() => startEdit(child)}
                                >
                                  <Pencil className="size-3.5" />
                                </Button>
                              </SimpleTooltip>
                              <Popconfirm
                                title="删除子分类"
                                description={getChildDeleteMessage(child, root.name)}
                                confirmText="确认删除"
                                destructive
                                onConfirm={() => handleDelete(child)}
                              >
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label="删除子分类"
                                  className="text-destructive hover:bg-destructive/10"
                                  disabled={isSubmitting}
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </Popconfirm>
                            </div>
                          </>
                        )}
                      </div>
                    ))}

                    {addingChildParentId === root.id && (
                      <div className="flex items-center gap-2 pl-7 pr-3 py-2 bg-primary/5">
                        <CornerDownRight className="size-3 text-primary shrink-0" />
                        <Input
                          value={newChildName}
                          onChange={(e) => setNewChildName(e.target.value)}
                          placeholder={`在「${root.name}」下新建子分类...`}
                          maxLength={50}
                          className="flex-1 min-w-0"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              void handleCreateChild(root.id)
                            } else if (e.key === 'Escape') {
                              e.preventDefault()
                              cancelAddChild()
                            }
                          }}
                        />
                        <Button
                          size="xs"
                          disabled={!newChildName.trim() || isSubmitting}
                          onClick={() => void handleCreateChild(root.id)}
                        >
                          添加
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={cancelAddChild}
                        >
                          取消
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3 border-t border-border/70 bg-muted/20 flex-between text-[11px] text-muted-foreground">
          <span>未分类礼物：{counts.uncategorized} 件</span>
          <Button
            variant="outline"
            size="xs"
            onClick={() => onOpenChange(false)}
          >
            完成
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
