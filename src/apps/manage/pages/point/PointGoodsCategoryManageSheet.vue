<script setup lang="ts">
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
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'

import type { ResponsePointGoodModel } from '@/api/client-types'
import {
  buildGoodsCategoryTree,
  computeCategoryCounts,
  deleteGoodsCategory,
  type DeleteGoodsCategoryResult,
  type GoodsCategoryModel,
  type GoodsCategoryTreeNode,
  reorderGoodsCategories,
  saveGoodsCategory,
} from '@/api/point-categories'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = defineProps<{
  categories: GoodsCategoryModel[]
  goods: ResponsePointGoodModel[]
}>()

const emit = defineEmits<{
  'update:categories': [categories: GoodsCategoryModel[]]
  deleted: [result: DeleteGoodsCategoryResult]
}>()

const open = defineModel<boolean>('open', { required: true })

const newRootName = ref('')
const isSubmitting = ref(false)

// 内联新增二级分类
const addingChildParentId = ref<number | null>(null)
const newChildName = ref('')

// 内联重命名
const editingId = ref<number | null>(null)
const editingName = ref('')

const tree = computed(() => buildGoodsCategoryTree(props.categories))
const counts = computed(() => computeCategoryCounts(props.goods, tree.value))

function getCount(id: number): number {
  return counts.value.byId.get(id) ?? 0
}

function getRootDeleteMessage(root: GoodsCategoryTreeNode): string {
  const childCount = root.children.length
  const goodsCount = getCount(root.id)
  const parts: string[] = []
  if (childCount > 0) parts.push(`同步删除其下 ${childCount} 个子分类`)
  if (goodsCount > 0) parts.push(`${goodsCount} 件关联礼物将变为「未分类」`)
  return parts.length
    ? `删除一级分类「${root.name}」后将${parts.join('，且')}，确定继续吗？`
    : `确定删除一级分类「${root.name}」吗？`
}

function getChildDeleteMessage(child: GoodsCategoryModel, parentName: string): string {
  const goodsCount = getCount(child.id)
  return goodsCount > 0
    ? `删除子分类「${child.name}」后，${goodsCount} 件关联礼物将自动归入上级分类「${parentName}」，确定继续吗？`
    : `确定删除子分类「${child.name}」吗？`
}

async function handleCreateRoot() {
  const name = newRootName.value.trim()
  if (!name) return
  isSubmitting.value = true
  try {
    const created = await saveGoodsCategory({ name, parentId: null })
    emit('update:categories', [...props.categories, created])
    newRootName.value = ''
    toast.success(`已添加一级分类「${created.name}」`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '新增分类失败')
  } finally {
    isSubmitting.value = false
  }
}

function startAddChild(parentId: number) {
  editingId.value = null
  addingChildParentId.value = parentId
  newChildName.value = ''
}

function cancelAddChild() {
  addingChildParentId.value = null
  newChildName.value = ''
}

async function handleCreateChild(parentId: number) {
  const name = newChildName.value.trim()
  if (!name) return
  isSubmitting.value = true
  try {
    const created = await saveGoodsCategory({ name, parentId })
    emit('update:categories', [...props.categories, created])
    cancelAddChild()
    toast.success(`已添加子分类「${created.name}」`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '新增子分类失败')
  } finally {
    isSubmitting.value = false
  }
}

function startEdit(cat: GoodsCategoryModel) {
  addingChildParentId.value = null
  editingId.value = cat.id
  editingName.value = cat.name
}

function cancelEdit() {
  editingId.value = null
  editingName.value = ''
}

async function handleSaveEdit(cat: GoodsCategoryModel) {
  const name = editingName.value.trim()
  if (!name) {
    toast.error('分类名称不能为空')
    return
  }
  if (name === cat.name) {
    cancelEdit()
    return
  }
  isSubmitting.value = true
  try {
    const updated = await saveGoodsCategory({
      id: cat.id,
      name,
      parentId: cat.parentId ?? null,
      sort: cat.sort,
    })
    emit(
      'update:categories',
      props.categories.map((c) => (c.id === updated.id ? updated : c)),
    )
    cancelEdit()
    toast.success('分类名称已更新')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '重命名失败')
  } finally {
    isSubmitting.value = false
  }
}

async function moveSibling(siblings: GoodsCategoryModel[], index: number, delta: -1 | 1) {
  const targetIndex = index + delta
  if (targetIndex < 0 || targetIndex >= siblings.length) return

  const reordered = [...siblings]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(targetIndex, 0, moved)

  isSubmitting.value = true
  try {
    const latest = await reorderGoodsCategories(
      reordered.map((item, idx) => ({
        id: item.id,
        parentId: item.parentId ?? null,
        sort: idx,
      })),
    )
    emit('update:categories', latest)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '调整排序失败')
  } finally {
    isSubmitting.value = false
  }
}

async function handleDelete(cat: GoodsCategoryModel) {
  isSubmitting.value = true
  try {
    const result = await deleteGoodsCategory(cat.id)
    const removedSet = new Set(result.deletedCategoryIds)
    emit(
      'update:categories',
      props.categories.filter((c) => !removedSet.has(c.id)),
    )
    emit('deleted', result)
    if (editingId.value && removedSet.has(editingId.value)) cancelEdit()
    if (addingChildParentId.value && removedSet.has(addingChildParentId.value)) cancelAddChild()
    toast.success(`已删除分类「${cat.name}」`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '删除分类失败')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      side="right"
      class="w-full sm:max-w-lg flex flex-col p-0 gap-0 overflow-hidden"
    >
      <SheetHeader class="px-5 py-4 border-b border-border/70 text-left space-y-1">
        <SheetTitle class="text-sm font-semibold flex items-center gap-2">
          <FolderTree class="size-4 text-primary" />
          <span>礼物分类管理</span>
          <Badge
            variant="secondary"
            size="xs"
            class="font-mono tabular-nums"
          >
            {{ categories.length }}
          </Badge>
        </SheetTitle>
        <SheetDescription class="text-xs text-muted-foreground">
          支持两级分类（一级大类 + 二级子类），调整顺序后将实时同步到公开兑换页左侧导航。
        </SheetDescription>
      </SheetHeader>

      <!-- 快速新增一级分类 -->
      <div class="px-5 py-3.5 border-b border-border/60 bg-muted/20">
        <div class="flex items-center gap-2">
          <Input
            v-model="newRootName"
            placeholder="输入一级分类名称（如：实物周边、虚拟特典）"
            :maxlength="50"
            class="flex-1"
            @keydown.enter.prevent="handleCreateRoot"
          />
          <Button
            :disabled="!newRootName.trim() || isSubmitting"
            class="gap-1 shrink-0"
            @click="handleCreateRoot"
          >
            <Plus class="size-3.5" />
            添加一级分类
          </Button>
        </div>
      </div>

      <!-- 分类树列表 -->
      <div class="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3 scrollbar-thin">
        <Empty
          v-if="tree.length === 0"
          description="暂无分类，在上方输入名称即可创建"
          class="py-12"
        />

        <div
          v-for="(root, rootIdx) in tree"
          :key="root.id"
          class="rounded-lg border border-border/80 bg-card overflow-hidden"
        >
          <!-- 一级分类行 -->
          <div class="flex items-center gap-2 px-3 py-2.5 bg-muted/25">
            <Folder class="size-3.5 text-primary shrink-0" />

            <template v-if="editingId === root.id">
              <Input
                v-model="editingName"
                :maxlength="50"
                class="flex-1 min-w-0"
                @keydown.enter.prevent="handleSaveEdit(root)"
                @keydown.esc.prevent="cancelEdit"
              />
              <SimpleTooltip content="保存名称">
                <Button
                  size="icon-xs"
                  aria-label="保存名称"
                  :disabled="isSubmitting"
                  @click="handleSaveEdit(root)"
                >
                  <Check class="size-3.5" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip content="取消编辑">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="取消编辑"
                  @click="cancelEdit"
                >
                  <X class="size-3.5" />
                </Button>
              </SimpleTooltip>
            </template>

            <template v-else>
              <span class="text-xs font-semibold text-foreground truncate flex-1 min-w-0">
                {{ root.name }}
              </span>
              <Badge
                variant="secondary"
                size="xs"
                class="font-mono tabular-nums shrink-0"
              >
                {{ getCount(root.id) }} 件
              </Badge>

              <div class="flex items-center gap-0.5 shrink-0">
                <SimpleTooltip content="添加二级子分类">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="添加二级子分类"
                    :disabled="isSubmitting"
                    @click="startAddChild(root.id)"
                  >
                    <FolderPlus class="size-3.5" />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content="上移">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="上移"
                    :disabled="rootIdx === 0 || isSubmitting"
                    @click="moveSibling(tree, rootIdx, -1)"
                  >
                    <ArrowUp class="size-3.5" />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content="下移">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="下移"
                    :disabled="rootIdx === tree.length - 1 || isSubmitting"
                    @click="moveSibling(tree, rootIdx, 1)"
                  >
                    <ArrowDown class="size-3.5" />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content="重命名">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="重命名"
                    :disabled="isSubmitting"
                    @click="startEdit(root)"
                  >
                    <Pencil class="size-3.5" />
                  </Button>
                </SimpleTooltip>
                <Popconfirm
                  positive-text="确认删除"
                  negative-text="取消"
                  @positive-click="handleDelete(root)"
                >
                  <template #trigger>
                    <span class="inline-flex">
                      <SimpleTooltip content="删除分类">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="删除分类"
                          class="text-destructive hover:bg-destructive/10"
                          :disabled="isSubmitting"
                        >
                          <Trash2 class="size-3.5" />
                        </Button>
                      </SimpleTooltip>
                    </span>
                  </template>
                  {{ getRootDeleteMessage(root) }}
                </Popconfirm>
              </div>
            </template>
          </div>

          <!-- 二级分类列表 -->
          <div
            v-if="root.children.length > 0 || addingChildParentId === root.id"
            class="divide-y divide-border/50 border-t border-border/60"
          >
            <div
              v-for="(child, childIdx) in root.children"
              :key="child.id"
              class="flex items-center gap-2 pl-7 pr-3 py-2 hover:bg-muted/20 transition-colors"
            >
              <CornerDownRight class="size-3 text-muted-foreground shrink-0" />

              <template v-if="editingId === child.id">
                <Input
                  v-model="editingName"
                  :maxlength="50"
                  class="flex-1 min-w-0"
                  @keydown.enter.prevent="handleSaveEdit(child)"
                  @keydown.esc.prevent="cancelEdit"
                />
                <SimpleTooltip content="保存名称">
                  <Button
                    size="icon-xs"
                    aria-label="保存名称"
                    :disabled="isSubmitting"
                    @click="handleSaveEdit(child)"
                  >
                    <Check class="size-3.5" />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content="取消编辑">
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="取消编辑"
                    @click="cancelEdit"
                  >
                    <X class="size-3.5" />
                  </Button>
                </SimpleTooltip>
              </template>

              <template v-else>
                <span class="text-xs text-foreground truncate flex-1 min-w-0">
                  {{ child.name }}
                </span>
                <Badge
                  variant="outline"
                  size="xs"
                  class="font-mono tabular-nums shrink-0 text-muted-foreground"
                >
                  {{ getCount(child.id) }} 件
                </Badge>

                <div class="flex items-center gap-0.5 shrink-0">
                  <SimpleTooltip content="上移">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="上移"
                      :disabled="childIdx === 0 || isSubmitting"
                      @click="moveSibling(root.children, childIdx, -1)"
                    >
                      <ArrowUp class="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                  <SimpleTooltip content="下移">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="下移"
                      :disabled="childIdx === root.children.length - 1 || isSubmitting"
                      @click="moveSibling(root.children, childIdx, 1)"
                    >
                      <ArrowDown class="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                  <SimpleTooltip content="重命名">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="重命名"
                      :disabled="isSubmitting"
                      @click="startEdit(child)"
                    >
                      <Pencil class="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                  <Popconfirm
                    positive-text="确认删除"
                    negative-text="取消"
                    @positive-click="handleDelete(child)"
                  >
                    <template #trigger>
                      <span class="inline-flex">
                        <SimpleTooltip content="删除子分类">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label="删除子分类"
                            class="text-destructive hover:bg-destructive/10"
                            :disabled="isSubmitting"
                          >
                            <Trash2 class="size-3.5" />
                          </Button>
                        </SimpleTooltip>
                      </span>
                    </template>
                    {{ getChildDeleteMessage(child, root.name) }}
                  </Popconfirm>
                </div>
              </template>
            </div>

            <!-- 内联新增二级子分类行 -->
            <div
              v-if="addingChildParentId === root.id"
              class="flex items-center gap-2 pl-7 pr-3 py-2 bg-primary/5"
            >
              <CornerDownRight class="size-3 text-primary shrink-0" />
              <Input
                v-model="newChildName"
                :placeholder="`在「${root.name}」下新建子分类...`"
                :maxlength="50"
                class="flex-1 min-w-0"
                @keydown.enter.prevent="handleCreateChild(root.id)"
                @keydown.esc.prevent="cancelAddChild"
              />
              <Button
                size="xs"
                :disabled="!newChildName.trim() || isSubmitting"
                @click="handleCreateChild(root.id)"
              >
                添加
              </Button>
              <Button
                variant="ghost"
                size="xs"
                @click="cancelAddChild"
              >
                取消
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div class="px-5 py-3 border-t border-border/70 bg-muted/20 flex-between text-[11px] text-muted-foreground">
        <span>未分类礼物：{{ counts.uncategorized }} 件</span>
        <Button
          variant="outline"
          size="xs"
          @click="open = false"
        >
          完成
        </Button>
      </div>
    </SheetContent>
  </Sheet>
</template>
