<script setup lang="ts">
import { Columns2, GripVertical, Layers, Minus, Plus, Ungroup } from 'lucide-vue-next'
import { computed, inject } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'
import { Button } from '@/shared/ui/button'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import type { BiliProfileStatus } from '../types'
import { BLOCK_COMPONENTS } from './blockComponents'
import { BlockCanvasInteractionKey, type CanvasDropIntent } from './canvasInteraction'
import { parseBlockCustomClasses } from './customHtmlContract'
import { resolveBlockSlot } from './pageLayout'
import { getBlockLabel } from './registry'
import type { BlockNode, BlockVisibilityContext } from './schema'
import { isBlockVisible } from './visibility'

const props = defineProps<{
  block: BlockNode
  userInfo: ResponseUserInfo | undefined
  biliInfo: any | undefined
  biliStatus?: BiliProfileStatus
  highlightBlockId?: string | null
  selectedBlockIds?: string[]
  editorMode?: 'select' | 'interact'
  visibilityContext: BlockVisibilityContext
  isGridItem?: boolean
  gridColumns?: number
  isHorizontalContainer?: boolean
  isTopLevel?: boolean
}>()

const emit = defineEmits<{
  (event: 'select-block', blockId: string): void
  (event: 'hover-block', blockId: string | null): void
}>()

const blockComponents = BLOCK_COMPONENTS
const canvasCtx = inject(BlockCanvasInteractionKey, null)

const isSelectMode = computed(() => props.editorMode === 'select')
const isSelected = computed(() => (props.selectedBlockIds ?? []).includes(props.block.id))
const isHighlighted = computed(() => !!props.highlightBlockId && props.highlightBlockId === props.block.id)
const isUnavailable = computed(
  () => !!props.editorMode && !props.block.hidden && !isBlockVisible(props.block, props.visibilityContext),
)

const blockDisplayName = computed(() => props.block.name?.trim() || getBlockLabel(props.block.type))
const customClasses = computed(() => parseBlockCustomClasses(props.block.customClass))

const gridItemStyle = computed(() => {
  if (!props.isGridItem) return undefined
  const maxCols = Math.max(1, props.gridColumns ?? 1)
  const colSpan =
    typeof props.block.colSpan === 'number' && Number.isInteger(props.block.colSpan) && props.block.colSpan > 1
      ? Math.min(props.block.colSpan, maxCols)
      : undefined
  const rowSpan =
    typeof props.block.rowSpan === 'number' && Number.isInteger(props.block.rowSpan) && props.block.rowSpan > 1
      ? Math.min(props.block.rowSpan, 6)
      : undefined
  if (!colSpan && !rowSpan) return undefined
  return {
    '--bento-col-span': colSpan ? String(colSpan) : undefined,
    '--bento-row-span': rowSpan ? String(rowSpan) : undefined,
  } as Record<string, string | undefined>
})

const activeDrop = computed(() => {
  const target = canvasCtx?.dropTarget.value
  return target && target.targetId === props.block.id ? target : null
})

const isDraggingSelf = computed(() => canvasCtx?.draggingId.value === props.block.id)

const isGridLayoutBlock = computed(() => {
  if (props.block.type !== 'layout') return false
  const p = props.block.props as Record<string, unknown> | undefined
  return p?.layout === 'grid'
})

const layoutRatioKey = computed(() => {
  if (!isGridLayoutBlock.value) return ''
  const p = props.block.props as Record<string, unknown>
  if (typeof p.columnTemplate === 'string' && p.columnTemplate !== 'equal') return p.columnTemplate
  return p.columns === 3 ? 'cols-3' : p.columns === 2 ? '1:1' : ''
})

const currentColSpan = computed(() => {
  const maxCols = Math.max(1, props.gridColumns ?? 1)
  const raw = props.block.colSpan
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 ? Math.min(raw, maxCols) : 1
})

const pageLayoutMode = computed(() => canvasCtx?.pageLayoutMode.value ?? 'stack')
const hasSidebarLayout = computed(
  () =>
    pageLayoutMode.value === 'sidebar-left' ||
    pageLayoutMode.value === 'sidebar-right' ||
    pageLayoutMode.value === 'banner-sidebar-left' ||
    pageLayoutMode.value === 'banner-sidebar-right',
)
const hasBannerLayout = computed(
  () => pageLayoutMode.value === 'banner-sidebar-left' || pageLayoutMode.value === 'banner-sidebar-right',
)
const currentSlot = computed(() => resolveBlockSlot(props.block, pageLayoutMode.value))

const showQuickToolbar = computed(
  () =>
    isSelectMode.value &&
    isSelected.value &&
    !!canvasCtx &&
    !canvasCtx.draggingId.value &&
    (isGridLayoutBlock.value ||
      (props.isGridItem && (props.gridColumns ?? 1) > 1) ||
      (props.isTopLevel && hasSidebarLayout.value)),
)

function handleClick(event: MouseEvent) {
  if (!isSelectMode.value) return
  event.preventDefault()
  event.stopPropagation()
  emit('select-block', props.block.id)
}

function handleDragStart(event: DragEvent) {
  if (!isSelectMode.value || !canvasCtx) return
  event.stopPropagation()
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', props.block.id)
  }
  canvasCtx.startDrag(props.block.id)
}

function computeDropIntent(event: DragEvent, el: HTMLElement): CanvasDropIntent {
  const rect = el.getBoundingClientRect()
  const rx = (event.clientX - rect.left) / Math.max(rect.width, 1)
  const ry = (event.clientY - rect.top) / Math.max(rect.height, 1)
  const horizontal = Boolean(props.isHorizontalContainer)

  if (horizontal) {
    if (props.block.type === 'layout' && rx >= 0.25 && rx <= 0.75 && ry >= 0.2 && ry <= 0.8) return 'inside'
    if (rx < 0.28) return 'before'
    if (rx > 0.72) return 'after'
    return ry < 0.5 ? 'before' : 'after'
  }

  if (rx < 0.22) return 'place-left'
  if (rx > 0.78) return 'place-right'
  if (props.block.type === 'layout' && ry >= 0.24 && ry <= 0.76) return 'inside'
  return ry < 0.5 ? 'before' : 'after'
}

function handleDragOver(event: DragEvent) {
  if (!isSelectMode.value || !canvasCtx) return
  const draggedId = canvasCtx.draggingId.value
  if (!draggedId || draggedId === props.block.id || canvasCtx.isDescendant(draggedId, props.block.id)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  const intent = computeDropIntent(event, event.currentTarget as HTMLElement)
  canvasCtx.setDropTarget(props.block.id, intent, Boolean(props.isHorizontalContainer))
}

function handleDragLeave(event: DragEvent) {
  if (!isSelectMode.value || !canvasCtx) return
  const current = event.currentTarget as HTMLElement
  const related = event.relatedTarget as Node | null
  if (related && current.contains(related)) return
  canvasCtx.clearDropTarget(props.block.id)
}

function handleDrop(event: DragEvent) {
  if (!isSelectMode.value || !canvasCtx) return
  const draggedId = canvasCtx.draggingId.value
  if (!draggedId || draggedId === props.block.id || canvasCtx.isDescendant(draggedId, props.block.id)) return
  event.preventDefault()
  event.stopPropagation()
  const intent = computeDropIntent(event, event.currentTarget as HTMLElement)
  canvasCtx.commitDrop(props.block.id, intent)
}

function handleDragEnd(event: DragEvent) {
  if (!isSelectMode.value || !canvasCtx) return
  event.stopPropagation()
  canvasCtx.endDrag()
}
</script>

<template>
  <div
    v-reveal="{ preset: 'section', disabled: Boolean(props.editorMode) || !props.isTopLevel }"
    class="block-shell relative min-w-0 transition-opacity duration-150"
    :class="[
      customClasses,
      {
        'bento-grid-item': props.isGridItem,
        'self-stretch flex [&>*]:flex-1 [&>*]:min-w-0':
          !props.isGridItem && props.isHorizontalContainer,
        highlight: isHighlighted,
        selected: isSelected,
        hidden: block.hidden,
        unavailable: isUnavailable,
        'min-h-11 opacity-40': block.hidden || isUnavailable,
        'opacity-45 scale-[0.99]': isDraggingSelf,
        'cursor-grab active:cursor-grabbing': isSelectMode,
        '[&_iframe]:pointer-events-none': isSelectMode,
      },
    ]"
    :draggable="isSelectMode"
    :data-block-overlay="block.hidden ? '已隐藏' : '当前预览条件下不显示'"
    :data-block-id="block.id"
    :data-block-type="block.type"
    :style="gridItemStyle"
    @click="handleClick"
    @mouseenter="props.editorMode && emit('hover-block', block.id)"
    @mouseleave="props.editorMode && emit('hover-block', null)"
    @dragstart="handleDragStart"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
    @dragend="handleDragEnd"
  >
    <component
      :is="blockComponents[block.type]"
      :block-props="block.props"
      :user-info="userInfo"
      :bili-info="biliInfo"
      :bili-status="biliStatus"
      :block-id="block.type === 'heading' ? block.id : undefined"
      v-bind="
        block.type === 'layout'
          ? {
              highlightBlockId: props.highlightBlockId,
              selectedBlockIds: props.selectedBlockIds,
              editorMode: props.editorMode,
              visibilityContext: props.visibilityContext,
              onSelectBlock: (id: string) => emit('select-block', id),
              onHoverBlock: (id: string | null) => emit('hover-block', id),
            }
          : {}
      "
    />

    <!-- 画布拖拽落点指示器 -->
    <template v-if="activeDrop">
      <div
        v-if="activeDrop.intent === 'place-left'"
        class="pointer-events-none absolute inset-y-0 left-0 w-1/2 z-20 rounded-l-[var(--radius)] border-l-4 border-primary bg-primary/12 flex items-center pl-2"
      >
        <span class="rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground shadow-sm">
          {{ activeDrop.label }}
        </span>
      </div>
      <div
        v-else-if="activeDrop.intent === 'place-right'"
        class="pointer-events-none absolute inset-y-0 right-0 w-1/2 z-20 rounded-r-[var(--radius)] border-r-4 border-primary bg-primary/12 flex items-center justify-end pr-2"
      >
        <span class="rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground shadow-sm">
          {{ activeDrop.label }}
        </span>
      </div>
      <div
        v-else-if="activeDrop.intent === 'inside'"
        class="pointer-events-none absolute inset-0 z-20 rounded-[var(--radius)] border-2 border-dashed border-primary bg-primary/10 flex-center"
      >
        <span class="rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground shadow-sm">
          {{ activeDrop.label }}
        </span>
      </div>
      <div
        v-else-if="activeDrop.intent === 'before' && !activeDrop.horizontal"
        class="pointer-events-none absolute inset-x-0 -top-1 z-20 flex items-center justify-center"
      >
        <div class="h-0.5 w-full rounded-full bg-primary shadow-[0_0_0_1px_var(--primary)]" />
        <span class="absolute rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground shadow-sm">
          {{ activeDrop.label }}
        </span>
      </div>
      <div
        v-else-if="activeDrop.intent === 'after' && !activeDrop.horizontal"
        class="pointer-events-none absolute inset-x-0 -bottom-1 z-20 flex items-center justify-center"
      >
        <div class="h-0.5 w-full rounded-full bg-primary shadow-[0_0_0_1px_var(--primary)]" />
        <span class="absolute rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground shadow-sm">
          {{ activeDrop.label }}
        </span>
      </div>
      <div
        v-else-if="activeDrop.intent === 'before' && activeDrop.horizontal"
        class="pointer-events-none absolute inset-y-0 -left-1 z-20 flex items-center"
      >
        <div class="w-0.5 h-full rounded-full bg-primary shadow-[0_0_0_1px_var(--primary)]" />
        <span class="ml-1 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground shadow-sm">
          {{ activeDrop.label }}
        </span>
      </div>
      <div
        v-else-if="activeDrop.intent === 'after' && activeDrop.horizontal"
        class="pointer-events-none absolute inset-y-0 -right-1 z-20 flex items-center justify-end"
      >
        <div class="w-0.5 h-full rounded-full bg-primary shadow-[0_0_0_1px_var(--primary)]" />
        <span class="mr-1 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground shadow-sm">
          {{ activeDrop.label }}
        </span>
      </div>
    </template>

    <!-- 选中区块的快捷排版条 -->
    <div
      v-if="showQuickToolbar"
      class="pointer-events-auto absolute top-1.5 right-1.5 z-30 flex items-center gap-0.5 rounded-md border border-border bg-popover/95 px-1 py-0.5 text-popover-foreground shadow-md backdrop-blur-sm"
      @click.stop
      @mousedown.stop
    >
      <span class="inline-flex items-center gap-1 px-1 text-[10px] font-medium text-muted-foreground max-w-[110px] truncate">
        <GripVertical class="size-3 shrink-0" />
        <span class="truncate">{{ blockDisplayName }}</span>
      </span>

      <template v-if="isGridLayoutBlock">
        <span class="h-3 w-px bg-border mx-0.5" />
        <SimpleTooltip content="等分双栏 (1:1)">
          <Button
            size="none"
            :variant="layoutRatioKey === '1:1' ? 'default' : 'ghost'"
            class="h-5 px-1.5 text-[10px] rounded-sm"
            @click="canvasCtx!.emitQuickAction(block.id, 'ratio-1:1')"
          >
            1:1
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="左窄右宽 (1:2)">
          <Button
            size="none"
            :variant="layoutRatioKey === '1:2' ? 'default' : 'ghost'"
            class="h-5 px-1.5 text-[10px] rounded-sm"
            @click="canvasCtx!.emitQuickAction(block.id, 'ratio-1:2')"
          >
            1:2
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="左宽右窄 (2:1)">
          <Button
            size="none"
            :variant="layoutRatioKey === '2:1' ? 'default' : 'ghost'"
            class="h-5 px-1.5 text-[10px] rounded-sm"
            @click="canvasCtx!.emitQuickAction(block.id, 'ratio-2:1')"
          >
            2:1
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="等分三栏">
          <Button
            size="none"
            :variant="layoutRatioKey === 'cols-3' ? 'default' : 'ghost'"
            class="h-5 px-1.5 text-[10px] rounded-sm"
            @click="canvasCtx!.emitQuickAction(block.id, 'cols-3')"
          >
            3列
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="解散布局容器，还原为独立区块">
          <Button
            size="none"
            variant="ghost"
            class="h-5 w-5 rounded-sm"
            aria-label="解散分组"
            @click="canvasCtx!.emitQuickAction(block.id, 'ungroup')"
          >
            <Ungroup class="size-3" />
          </Button>
        </SimpleTooltip>
      </template>

      <template v-if="props.isGridItem && (props.gridColumns ?? 1) > 1">
        <span class="h-3 w-px bg-border mx-0.5" />
        <SimpleTooltip content="减少跨列">
          <Button
            size="none"
            variant="ghost"
            class="h-5 w-5 rounded-sm"
            :disabled="currentColSpan <= 1"
            aria-label="减少跨列"
            @click="canvasCtx!.emitQuickAction(block.id, 'col-dec')"
          >
            <Minus class="size-3" />
          </Button>
        </SimpleTooltip>
        <span class="px-1 text-[10px] tabular-nums text-foreground">
          {{ currentColSpan }}/{{ props.gridColumns }}列
        </span>
        <SimpleTooltip content="增加跨列">
          <Button
            size="none"
            variant="ghost"
            class="h-5 w-5 rounded-sm"
            :disabled="currentColSpan >= (props.gridColumns ?? 1)"
            aria-label="增加跨列"
            @click="canvasCtx!.emitQuickAction(block.id, 'col-inc')"
          >
            <Plus class="size-3" />
          </Button>
        </SimpleTooltip>
      </template>

      <template v-if="props.isTopLevel && hasSidebarLayout">
        <span class="h-3 w-px bg-border mx-0.5" />
        <SimpleTooltip
          v-if="hasBannerLayout && currentSlot !== 'banner'"
          content="移至顶部全宽通栏"
        >
          <Button
            size="none"
            variant="ghost"
            class="h-5 px-1.5 text-[10px] rounded-sm gap-0.5"
            @click="canvasCtx!.emitQuickAction(block.id, 'slot-banner')"
          >
            <Layers class="size-2.5" />
            通栏
          </Button>
        </SimpleTooltip>
        <SimpleTooltip
          v-if="currentSlot !== 'aside'"
          content="移至侧边栏"
        >
          <Button
            size="none"
            variant="ghost"
            class="h-5 px-1.5 text-[10px] rounded-sm gap-0.5"
            @click="canvasCtx!.emitQuickAction(block.id, 'slot-aside')"
          >
            <Columns2 class="size-2.5" />
            侧栏
          </Button>
        </SimpleTooltip>
        <SimpleTooltip
          v-if="currentSlot !== 'main'"
          content="移至主内容区"
        >
          <Button
            size="none"
            variant="ghost"
            class="h-5 px-1.5 text-[10px] rounded-sm"
            @click="canvasCtx!.emitQuickAction(block.id, 'slot-main')"
          >
            主区
          </Button>
        </SimpleTooltip>
      </template>
    </div>
  </div>
</template>

<style scoped>
.bento-grid-item {
  grid-column: span var(--bento-col-span, 1) / span var(--bento-col-span, 1);
  grid-row: span var(--bento-row-span, 1) / span var(--bento-row-span, 1);
}
.block-shell.selected {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
  border-radius: var(--radius);
}
.block-shell.highlight:not(.selected)::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: calc(var(--radius) + 2px);
  border: 1px solid var(--primary);
  opacity: 0.55;
  pointer-events: none;
}
.block-shell.highlight:not(.selected)::after {
  content: attr(data-block-type);
  position: absolute;
  top: 4px;
  left: 8px;
  z-index: 15;
  padding: 1px 7px;
  font-size: 11px;
  line-height: 16px;
  border-radius: 999px;
  background: var(--popover);
  border: 1px solid var(--primary);
  color: var(--foreground);
  pointer-events: none;
  user-select: none;
}
.block-shell.hidden::before,
.block-shell.unavailable::before {
  content: attr(data-block-overlay);
  position: absolute;
  inset: 0;
  z-index: 4;
  display: grid;
  place-items: center;
  border: 1px dashed var(--primary);
  border-radius: var(--radius);
  color: var(--foreground);
  background: color-mix(in srgb, var(--background) 72%, transparent);
  pointer-events: none;
}
</style>
