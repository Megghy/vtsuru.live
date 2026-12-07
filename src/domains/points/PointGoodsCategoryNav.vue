<script setup lang="ts">
import { ChevronDown, ChevronRight, Folder, FolderOpen, LayoutGrid } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import {
  CATEGORY_FILTER_ALL,
  CATEGORY_FILTER_UNCATEGORIZED,
  type GoodsCategoryCounts,
  type GoodsCategoryTreeNode,
} from '@/api/point-categories'

const props = defineProps<{
  tree: GoodsCategoryTreeNode[]
  counts: GoodsCategoryCounts
  variant: 'sidebar' | 'tabs'
}>()

const modelValue = defineModel<string>({ required: true })

// 默认展开所有一级分类，支持用户按需折叠
const collapsedRootIds = ref<Set<number>>(new Set())

function isRootCollapsed(rootId: number): boolean {
  return collapsedRootIds.value.has(rootId)
}

function toggleRootCollapse(rootId: number) {
  const next = new Set(collapsedRootIds.value)
  if (next.has(rootId)) {
    next.delete(rootId)
  } else {
    next.add(rootId)
  }
  collapsedRootIds.value = next
}

// 当前选中项所属的一级分类（无论直接选一级还是选其下二级）
const activeRootNode = computed<GoodsCategoryTreeNode | null>(() => {
  if (modelValue.value === CATEGORY_FILTER_ALL || modelValue.value === CATEGORY_FILTER_UNCATEGORIZED) {
    return null
  }
  const targetId = Number(modelValue.value)
  if (!Number.isFinite(targetId)) return null
  for (const root of props.tree) {
    if (root.id === targetId || root.children.some((c) => c.id === targetId)) {
      return root
    }
  }
  return null
})

// 选中某个二级分类时自动展开对应一级分类
watch(activeRootNode, (root) => {
  if (root && collapsedRootIds.value.has(root.id)) {
    const next = new Set(collapsedRootIds.value)
    next.delete(root.id)
    collapsedRootIds.value = next
  }
})

function selectCategory(val: string) {
  modelValue.value = val
}

function getCount(id: number): number {
  return props.counts.byId.get(id) ?? 0
}
</script>

<template>
  <!-- PC 端左侧两级分类导航 -->
  <nav
    v-if="variant === 'sidebar'"
    aria-label="礼物分类导航"
    class="rounded-lg border border-border/80 bg-card/95 p-2.5 text-xs space-y-1 shadow-xs"
  >
    <div class="flex-between px-2 py-1.5 text-[11px] font-semibold text-muted-foreground">
      <span>礼物分类</span>
      <span class="font-mono tabular-nums">{{ counts.total }} 件</span>
    </div>

    <!-- 全部礼物 -->
    <button
      type="button"
      class="w-full flex-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors duration-150 cursor-pointer"
      :class="
        modelValue === CATEGORY_FILTER_ALL
          ? 'bg-primary text-primary-foreground font-medium shadow-2xs'
          : 'text-foreground hover:bg-muted/70'
      "
      @click="selectCategory(CATEGORY_FILTER_ALL)"
    >
      <span class="flex items-center gap-2 min-w-0">
        <LayoutGrid class="size-3.5 shrink-0" />
        <span class="truncate">全部礼物</span>
      </span>
      <span
        class="text-[11px] font-mono tabular-nums shrink-0"
        :class="modelValue === CATEGORY_FILTER_ALL ? 'text-primary-foreground/85' : 'text-muted-foreground'"
      >
        {{ counts.total }}
      </span>
    </button>

    <!-- 一级与二级分类树 -->
    <div class="space-y-0.5 pt-0.5">
      <div
        v-for="root in tree"
        :key="root.id"
        class="space-y-0.5"
      >
        <div class="flex items-center gap-0.5">
          <button
            v-if="root.children.length > 0"
            type="button"
            class="size-6 rounded-md flex-center text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors shrink-0 cursor-pointer"
            :aria-label="isRootCollapsed(root.id) ? `展开 ${root.name}` : `收起 ${root.name}`"
            @click="toggleRootCollapse(root.id)"
          >
            <ChevronRight
              v-if="isRootCollapsed(root.id)"
              class="size-3.5"
            />
            <ChevronDown
              v-else
              class="size-3.5"
            />
          </button>
          <span
            v-else
            class="size-6 shrink-0 flex-center text-muted-foreground/60"
          >
            <Folder class="size-3.5" />
          </span>

          <button
            type="button"
            class="flex-1 min-w-0 flex-between gap-2 px-2 py-1.5 rounded-md text-left transition-colors duration-150 cursor-pointer"
            :class="
              modelValue === String(root.id)
                ? 'bg-primary text-primary-foreground font-medium shadow-2xs'
                : activeRootNode?.id === root.id
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-foreground hover:bg-muted/70'
            "
            @click="selectCategory(String(root.id))"
          >
            <span class="flex items-center gap-1.5 min-w-0">
              <FolderOpen
                v-if="root.children.length > 0 && !isRootCollapsed(root.id)"
                class="size-3.5 shrink-0 opacity-80"
              />
              <span class="truncate">{{ root.name }}</span>
            </span>
            <span
              class="text-[11px] font-mono tabular-nums shrink-0"
              :class="modelValue === String(root.id) ? 'text-primary-foreground/85' : 'text-muted-foreground'"
            >
              {{ getCount(root.id) }}
            </span>
          </button>
        </div>

        <!-- 二级子分类列表 -->
        <div
          v-if="root.children.length > 0 && !isRootCollapsed(root.id)"
          class="ml-3 pl-3 border-l border-border/70 space-y-0.5 py-0.5"
        >
          <button
            v-for="child in root.children"
            :key="child.id"
            type="button"
            class="w-full flex-between gap-2 px-2 py-1.5 rounded-md text-left transition-colors duration-150 cursor-pointer"
            :class="
              modelValue === String(child.id)
                ? 'bg-primary text-primary-foreground font-medium shadow-2xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
            "
            @click="selectCategory(String(child.id))"
          >
            <span class="truncate">{{ child.name }}</span>
            <span
              class="text-[11px] font-mono tabular-nums shrink-0"
              :class="modelValue === String(child.id) ? 'text-primary-foreground/85' : 'text-muted-foreground/80'"
            >
              {{ getCount(child.id) }}
            </span>
          </button>
        </div>
      </div>

      <!-- 未分类（仅当存在未分类礼物时显示） -->
      <div
        v-if="counts.uncategorized > 0"
        class="pt-1 mt-1 border-t border-border/60"
      >
        <button
          type="button"
          class="w-full flex-between gap-2 px-2.5 py-1.5 rounded-md text-left transition-colors duration-150 cursor-pointer"
          :class="
            modelValue === CATEGORY_FILTER_UNCATEGORIZED
              ? 'bg-primary text-primary-foreground font-medium shadow-2xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
          "
          @click="selectCategory(CATEGORY_FILTER_UNCATEGORIZED)"
        >
          <span class="truncate">其他 / 未分类</span>
          <span
            class="text-[11px] font-mono tabular-nums shrink-0"
            :class="
              modelValue === CATEGORY_FILTER_UNCATEGORIZED ? 'text-primary-foreground/85' : 'text-muted-foreground/80'
            "
          >
            {{ counts.uncategorized }}
          </span>
        </button>
      </div>
    </div>
  </nav>

  <!-- 移动端 / 窄屏顶部横向两级分类 Tab -->
  <div
    v-else
    aria-label="礼物分类切换"
    class="space-y-2 min-w-0"
  >
    <!-- 一级分类横滑栏 -->
    <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
      <button
        type="button"
        class="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition-colors duration-150 cursor-pointer"
        :class="
          modelValue === CATEGORY_FILTER_ALL
            ? 'bg-primary text-primary-foreground border-primary font-medium'
            : 'bg-card/90 text-foreground border-border/80 hover:bg-muted/70'
        "
        @click="selectCategory(CATEGORY_FILTER_ALL)"
      >
        <span>全部</span>
        <span
          class="text-[11px] font-mono tabular-nums"
          :class="modelValue === CATEGORY_FILTER_ALL ? 'text-primary-foreground/80' : 'text-muted-foreground'"
        >
          {{ counts.total }}
        </span>
      </button>

      <button
        v-for="root in tree"
        :key="root.id"
        type="button"
        class="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition-colors duration-150 cursor-pointer"
        :class="
          activeRootNode?.id === root.id
            ? 'bg-primary text-primary-foreground border-primary font-medium'
            : 'bg-card/90 text-foreground border-border/80 hover:bg-muted/70'
        "
        @click="selectCategory(String(root.id))"
      >
        <span>{{ root.name }}</span>
        <span
          class="text-[11px] font-mono tabular-nums"
          :class="activeRootNode?.id === root.id ? 'text-primary-foreground/80' : 'text-muted-foreground'"
        >
          {{ getCount(root.id) }}
        </span>
      </button>

      <button
        v-if="counts.uncategorized > 0"
        type="button"
        class="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition-colors duration-150 cursor-pointer"
        :class="
          modelValue === CATEGORY_FILTER_UNCATEGORIZED
            ? 'bg-primary text-primary-foreground border-primary font-medium'
            : 'bg-card/90 text-muted-foreground border-border/80 hover:text-foreground hover:bg-muted/70'
        "
        @click="selectCategory(CATEGORY_FILTER_UNCATEGORIZED)"
      >
        <span>未分类</span>
        <span
          class="text-[11px] font-mono tabular-nums"
          :class="
            modelValue === CATEGORY_FILTER_UNCATEGORIZED ? 'text-primary-foreground/80' : 'text-muted-foreground/80'
          "
        >
          {{ counts.uncategorized }}
        </span>
      </button>
    </div>

    <!-- 二级分类横滑子栏（当前选中一级有子分类时出现） -->
    <div
      v-if="activeRootNode && activeRootNode.children.length > 0"
      class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pl-0.5 pb-0.5"
    >
      <button
        type="button"
        class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] transition-colors duration-150 cursor-pointer"
        :class="
          modelValue === String(activeRootNode.id)
            ? 'bg-primary/15 text-primary font-medium'
            : 'bg-muted/60 text-muted-foreground hover:text-foreground'
        "
        @click="selectCategory(String(activeRootNode.id))"
      >
        <span>全部{{ activeRootNode.name }}</span>
      </button>

      <button
        v-for="child in activeRootNode.children"
        :key="child.id"
        type="button"
        class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] transition-colors duration-150 cursor-pointer"
        :class="
          modelValue === String(child.id)
            ? 'bg-primary/15 text-primary font-medium'
            : 'bg-muted/60 text-muted-foreground hover:text-foreground'
        "
        @click="selectCategory(String(child.id))"
      >
        <span>{{ child.name }}</span>
        <span class="font-mono tabular-nums opacity-75">{{ getCount(child.id) }}</span>
      </button>
    </div>
  </div>
</template>
