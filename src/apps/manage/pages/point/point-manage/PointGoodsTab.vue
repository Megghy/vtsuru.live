<script setup lang="ts">
import {
  Copy,
  Folder,
  FolderTree,
  KeyRound,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Table as Table24Regular,
  Trash2,
} from 'lucide-vue-next'

import { GoodsStatus, GoodsTypes } from '@/api/generated/model'
import { CATEGORY_FILTER_ALL, CATEGORY_FILTER_UNCATEGORIZED } from '@/api/point-categories'
import PointGoodsItem from '@/domains/points/PointGoodsItem.vue'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { Empty } from '@/shared/ui/empty'
import { SmartImage } from '@/shared/ui/image'
import { Input } from '@/shared/ui/input'
import { Popconfirm } from '@/shared/ui/popconfirm'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { TabsContent } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import { formatGoodsPriceText } from '../goods-dialog/goodsFormHelpers'
import type { usePointGoods } from './usePointGoods'
const { inventory } = defineProps<{ inventory: ReturnType<typeof usePointGoods> }>()
const {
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
  shelfSections,
  toggleGoodsSelect,
  isAllFilteredSelected,
  toggleSelectAllFiltered,
  confirmDeleteGoods,
  onModalOpen,
  onUpdateClick,
  onDuplicateClick,
  toggleGoodsPin,
  batchSetGoodsStatus,
  onDeleteClick,
  handleBatchApplyCategory,
  batchDeleteGoods,
} = inventory
type GoodsStatusFilter = (typeof goodsStatusFilter)['value']
type GoodsViewMode = (typeof goodsViewMode)['value']
</script>

<template>
  <TabsContent
    value="goods"
    class="pt-4 space-y-3.5"
  >
    <!-- 礼物工具栏 -->
    <div class="p-3 rounded-lg border border-border/80 bg-card flex-between flex-wrap gap-2.5 text-xs">
      <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
        <div class="relative w-44 max-w-full">
          <Search class="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
          <Input
            v-model="goodsSearch"
            placeholder="搜索礼物名称 / 标签"
            class="pl-8"
          />
        </div>

        <ToggleGroup
          type="single"
          :model-value="goodsStatusFilter"
          @update:model-value="(val) => val && (goodsStatusFilter = val as GoodsStatusFilter)"
        >
          <ToggleGroupItem value="all">全部</ToggleGroupItem>
          <ToggleGroupItem value="onShelf">在售</ToggleGroupItem>
          <ToggleGroupItem value="offShelf">已下架</ToggleGroupItem>
          <ToggleGroupItem value="soldOut">已售罄</ToggleGroupItem>
          <ToggleGroupItem
            v-if="lowKeyWarningCount > 0 || goodsStatusFilter === 'lowKey'"
            value="lowKey"
            class="gap-1"
          >
            <span>卡密预警</span>
            <Badge
              v-if="lowKeyWarningCount > 0"
              variant="destructive"
              size="xs"
              class="font-mono"
            >
              {{ lowKeyWarningCount }}
            </Badge>
          </ToggleGroupItem>
        </ToggleGroup>

        <Select
          v-if="categories.length > 0"
          v-model="goodsCategoryFilter"
        >
          <SelectTrigger class="w-32">
            <SelectValue placeholder="全部分类">
              {{
                goodsCategoryFilter === CATEGORY_FILTER_ALL
                  ? '全部分类'
                  : goodsCategoryFilter === CATEGORY_FILTER_UNCATEGORIZED
                    ? '未分类'
                    : getGoodsCategoryLabel(Number(goodsCategoryFilter)) || '全部分类'
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem :value="CATEGORY_FILTER_ALL">全部分类</SelectItem>
            <SelectItem :value="CATEGORY_FILTER_UNCATEGORIZED">未分类</SelectItem>
            <SelectItem
              v-for="opt in categorySelectOptions"
              :key="opt.value"
              :value="opt.value"
              :class="opt.isChild ? 'pl-6 text-muted-foreground' : 'font-medium'"
            >
              {{ opt.isChild ? `└ ${opt.displayLabel}` : opt.displayLabel }}
            </SelectItem>
          </SelectContent>
        </Select>

        <Select v-model="goodsTypeFilter">
          <SelectTrigger class="w-28">
            <SelectValue placeholder="类型" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部类型</SelectItem>
            <SelectItem :value="String(GoodsTypes.Virtual)">虚拟</SelectItem>
            <SelectItem :value="String(GoodsTypes.Physical)">实物</SelectItem>
            <SelectItem :value="String(GoodsTypes.Service)">服务</SelectItem>
          </SelectContent>
        </Select>

        <Select
          v-if="existTags.length > 0"
          v-model="goodsTagFilter"
        >
          <SelectTrigger class="w-28">
            <SelectValue placeholder="标签" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部标签</SelectItem>
            <SelectItem
              v-for="tag in existTags"
              :key="tag"
              :value="tag"
            >
              {{ tag }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <ToggleGroup
          type="single"
          :model-value="goodsViewMode"
          @update:model-value="(val) => val && (goodsViewMode = val as GoodsViewMode)"
        >
          <SimpleTooltip content="卡片视图">
            <ToggleGroupItem
              value="grid"
              aria-label="卡片视图"
            >
              <LayoutGrid class="size-3.5" />
            </ToggleGroupItem>
          </SimpleTooltip>
          <SimpleTooltip content="表格视图">
            <ToggleGroupItem
              value="table"
              aria-label="表格视图"
            >
              <Table24Regular class="size-3.5" />
            </ToggleGroupItem>
          </SimpleTooltip>
        </ToggleGroup>

        <Button
          variant="outline"
          class="gap-1.5"
          @click="showCategoryManageSheet = true"
        >
          <FolderTree class="size-3.5" />
          <span>分类管理</span>
          <Badge
            v-if="categories.length > 0"
            variant="secondary"
            size="xs"
            class="font-mono tabular-nums"
          >
            {{ categories.length }}
          </Badge>
        </Button>

        <Button
          variant="outline"
          :loading="isLoadingGoods"
          @click="refreshGoods"
        >
          <RefreshCw class="size-3.5 mr-1" />
          刷新
        </Button>

        <Button
          class="gap-1.5"
          @click="onModalOpen"
        >
          <Plus class="size-4" />
          添加礼物
        </Button>
      </div>
    </div>

    <!-- 批量操作栏 -->
    <div
      v-if="selectedGoodsIds.length > 0"
      class="flex-between flex-wrap gap-2 px-3.5 py-2 rounded-lg border border-primary/30 bg-primary/5 text-xs"
    >
      <div class="flex items-center gap-2.5">
        <Checkbox
          :checked="isAllFilteredSelected"
          @update:checked="(v) => toggleSelectAllFiltered(Boolean(v))"
        />
        <span class="font-medium text-foreground">已选择 {{ selectedGoodsIds.length }} 件礼物</span>
        <Button
          variant="ghost"
          size="xs"
          @click="selectedGoodsIds = []"
        >
          取消选择
        </Button>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <div class="flex items-center gap-1.5">
          <Select v-model="batchCategoryTarget">
            <SelectTrigger class="w-36">
              <SelectValue placeholder="移至分类">
                {{
                  batchCategoryTarget === '__none__'
                    ? '未分类'
                    : getGoodsCategoryLabel(Number(batchCategoryTarget)) || '未分类'
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">未分类</SelectItem>
              <SelectItem
                v-for="opt in categorySelectOptions"
                :key="opt.value"
                :value="opt.value"
                :class="opt.isChild ? 'pl-6 text-muted-foreground' : 'font-medium'"
              >
                {{ opt.isChild ? `└ ${opt.displayLabel}` : opt.displayLabel }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="xs"
            :loading="isBatchGoodsLoading"
            @click="handleBatchApplyCategory"
          >
            批量改分类
          </Button>
        </div>
        <Separator
          orientation="vertical"
          class="h-4 hidden sm:block"
        />
        <Button
          variant="outline"
          size="xs"
          :loading="isBatchGoodsLoading"
          @click="batchSetGoodsStatus(selectedGoodsIds, GoodsStatus.Normal)"
        >
          批量上架
        </Button>
        <Button
          variant="outline"
          size="xs"
          :loading="isBatchGoodsLoading"
          @click="batchSetGoodsStatus(selectedGoodsIds, GoodsStatus.Discontinued)"
        >
          批量下架
        </Button>
        <Popconfirm
          positive-text="确认删除"
          negative-text="取消"
          @positive-click="batchDeleteGoods"
        >
          <template #trigger>
            <Button
              variant="destructive"
              size="xs"
              :loading="isBatchGoodsLoading"
            >
              批量删除
            </Button>
          </template>
          确定要永久删除选中的 {{ selectedGoodsIds.length }} 件礼物吗？
        </Popconfirm>
      </div>
    </div>

    <MotionContentSwap
      :swap-key="isLoadingGoods && goods.length === 0 ? 'loading' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="isLoadingGoods && goods.length === 0"
        :variant="goodsViewMode === 'table' ? 'table' : 'goods'"
        :columns="4"
      />

      <!-- 表格视图 -->
      <div
        v-else-if="goodsViewMode === 'table'"
        class="rounded-lg border border-border/80 bg-card overflow-hidden text-xs"
      >
        <Empty
          v-if="filteredGoods.length === 0"
          description="暂无匹配礼物"
          class="py-12"
        />
        <Table v-else>
          <TableHeader>
            <TableRow>
              <TableHead class="w-10 px-3">
                <Checkbox
                  :checked="isAllFilteredSelected"
                  @update:checked="(v) => toggleSelectAllFiltered(Boolean(v))"
                />
              </TableHead>
              <TableHead>礼物</TableHead>
              <TableHead class="w-32">分类</TableHead>
              <TableHead class="w-20">类型</TableHead>
              <TableHead class="w-28">所需积分</TableHead>
              <TableHead class="w-28">库存</TableHead>
              <TableHead class="w-24">状态</TableHead>
              <TableHead class="w-44 text-right pr-3">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="item in filteredGoods"
              :key="item.id"
              v-reveal="'row'"
              :class="item.status === GoodsStatus.Discontinued ? 'opacity-70' : ''"
            >
              <TableCell class="px-3">
                <Checkbox
                  :checked="selectedGoodsIds.includes(item.id)"
                  @update:checked="(v) => toggleGoodsSelect(item.id, Boolean(v))"
                />
              </TableCell>
              <TableCell>
                <div class="flex items-center gap-2.5 min-w-0">
                  <SmartImage
                    v-if="item.cover?.path"
                    :src="item.cover.path"
                    :file-id="item.cover.id"
                    :is-public="true"
                    :preview="true"
                    :alt="item.name"
                    class="size-9 rounded object-cover shrink-0 border border-border/60"
                  />
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <Pin
                        v-if="item.isPinned"
                        class="size-3.5 fill-current text-primary shrink-0"
                      />
                      <span class="font-medium text-foreground truncate">{{ item.name }}</span>
                      <Badge
                        v-if="item.grantOnly || item.setting?.grantOnly"
                        variant="secondary"
                        size="xs"
                      >
                        {{ item.showGrantOnlyInShop || item.setting?.showGrantOnlyInShop ? '仅限发放 · 公开展示' : '仅限发放' }}
                      </Badge>
                      <Badge
                        v-else-if="item.isOnDiscount"
                        variant="destructive"
                        size="xs"
                      >
                        特惠
                      </Badge>
                      <Badge
                        v-if="isGoodsVirtualKeyLowStock(item)"
                        variant="destructive"
                        size="xs"
                        class="gap-0.5 font-mono"
                      >
                        <KeyRound class="size-2.5" />
                        卡密余 {{ item.virtualKeys?.length ?? 0 }}
                      </Badge>
                    </div>
                    <div
                      v-if="item.tags?.length"
                      class="flex items-center gap-1 mt-0.5 flex-wrap"
                    >
                      <Badge
                        v-for="tag in item.tags"
                        :key="tag"
                        variant="outline"
                        size="xs"
                      >
                        {{ tag }}
                      </Badge>
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge
                  v-if="getGoodsCategoryLabel(item.categoryId)"
                  variant="secondary"
                  size="xs"
                  class="gap-1 bg-primary/10 text-primary border-0 max-w-28"
                >
                  <Folder class="size-2.5 shrink-0" />
                  <span class="truncate">{{ getGoodsCategoryLabel(item.categoryId) }}</span>
                </Badge>
                <span
                  v-else
                  class="text-muted-foreground/60"
                >
                  未分类
                </span>
              </TableCell>
              <TableCell>
                <Badge
                  variant="secondary"
                  size="xs"
                >
                  {{ getGoodsTypeText(item.type) }}
                </Badge>
              </TableCell>
              <TableCell class="font-mono font-semibold text-primary">
                {{ item.grantOnly || item.setting?.grantOnly ? '仅限发放' : formatGoodsPriceText(item) }}
              </TableCell>
              <TableCell class="font-mono text-muted-foreground">
                {{ getGoodsStockText(item) }}
              </TableCell>
              <TableCell>
                <Badge
                  :variant="
                    item.status === GoodsStatus.Discontinued
                      ? 'secondary'
                      : isGoodsSoldOut(item)
                        ? 'destructive'
                        : 'success'
                  "
                  size="xs"
                >
                  {{ item.status === GoodsStatus.Discontinued ? '已下架' : isGoodsSoldOut(item) ? '售罄' : '在售' }}
                </Badge>
              </TableCell>
              <TableCell class="text-right pr-3">
                <div class="inline-flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="xs"
                    @click="onUpdateClick(item)"
                  >
                    修改
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    :title="item.isPinned ? '取消置顶' : '置顶'"
                    @click="toggleGoodsPin(item)"
                  >
                    {{ item.isPinned ? '取消置顶' : '置顶' }}
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    @click="onDuplicateClick(item)"
                  >
                    复制
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    :class="item.status === GoodsStatus.Discontinued ? 'text-emerald-600' : 'text-amber-600'"
                    @click="
                      batchSetGoodsStatus(
                        [item.id],
                        item.status === GoodsStatus.Discontinued ? GoodsStatus.Normal : GoodsStatus.Discontinued,
                      )
                    "
                  >
                    {{ item.status === GoodsStatus.Discontinued ? '上架' : '下架' }}
                  </Button>
                  <Popconfirm
                    positive-text="确认删除"
                    negative-text="取消"
                    @positive-click="onDeleteClick(item)"
                  >
                    <template #trigger>
                      <Button
                        variant="ghost"
                        size="xs"
                        class="text-destructive hover:bg-destructive/10"
                      >
                        删除
                      </Button>
                    </template>
                    确定要删除「{{ item.name }}」吗？
                  </Popconfirm>
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <!-- 卡片视图 -->
      <div
        v-else
        class="space-y-4"
      >
        <div
          v-for="section in shelfSections"
          :key="section.key"
          :class="section.isOffShelf ? 'pt-2' : ''"
        >
          <div
            v-if="section.isOffShelf"
            class="flex items-center gap-2 mb-3"
          >
            <span class="text-xs font-semibold text-muted-foreground uppercase tracking-wider">已下架礼物</span>
            <Separator class="flex-1" />
          </div>

          <Empty
            v-if="section.items.length === 0"
            :description="section.emptyText"
            :class="section.emptyClass"
          />
          <div
            v-else
            class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          >
            <PointGoodsItem
              v-for="item in section.items"
              :key="item.id"
              v-reveal="'card'"
              :goods="item"
              :is-manage="true"
              :category-label="getGoodsCategoryLabel(item.categoryId)"
              :class="section.cardClass"
            >
              <template #footer>
                <div class="w-full min-w-0 space-y-2.5 pt-2.5 border-t border-border/60 mt-auto">
                  <div class="flex-between gap-2 text-xs text-muted-foreground">
                    <label class="flex items-center gap-1.5 cursor-pointer select-none">
                      <Checkbox
                        :checked="selectedGoodsIds.includes(item.id)"
                        @update:checked="(v) => toggleGoodsSelect(item.id, Boolean(v))"
                      />
                      <span>批量选中</span>
                    </label>
                    <span class="font-mono text-[11px]">已兑 {{ item.soldCount || 0 }}</span>
                  </div>
                  <div class="flex items-center gap-1.5 min-w-0">
                    <Button
                      variant="outline"
                      size="xs"
                      class="flex-1 gap-1"
                      @click="onUpdateClick(item)"
                    >
                      <Pencil class="size-3 shrink-0" />
                      <span>修改礼物</span>
                    </Button>
                    <SimpleTooltip :content="item.isPinned ? '取消置顶' : '置顶显示'">
                      <Button
                        :variant="item.isPinned ? 'default' : 'outline'"
                        size="icon-xs"
                        :aria-label="item.isPinned ? '取消置顶' : '置顶显示'"
                        @click="toggleGoodsPin(item)"
                      >
                        <Pin
                          class="size-3.5"
                          :class="{ 'fill-current': item.isPinned }"
                        />
                      </Button>
                    </SimpleTooltip>
                    <DropdownMenu>
                      <DropdownMenuTrigger as-child>
                        <span class="inline-flex">
                          <SimpleTooltip content="更多操作">
                            <Button
                              variant="outline"
                              size="icon-xs"
                              aria-label="更多操作"
                            >
                              <MoreHorizontal class="size-3.5" />
                            </Button>
                          </SimpleTooltip>
                        </span>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        class="w-36"
                      >
                        <DropdownMenuItem @click="onDuplicateClick(item)">
                          <Copy class="size-3.5 mr-2" />
                          <span>复制为新礼物</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem @click="batchSetGoodsStatus([item.id], section.nextStatus)">
                          <RefreshCw class="size-3.5 mr-2" />
                          <span>{{ section.shelfActionLabel }}礼物</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          class="text-destructive focus:text-destructive"
                          @click="confirmDeleteGoods = item"
                        >
                          <Trash2 class="size-3.5 mr-2" />
                          <span>删除礼物</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </template>
            </PointGoodsItem>
          </div>
        </div>
      </div>
    </MotionContentSwap>
  </TabsContent>
</template>
