<script setup lang="ts">
import { useIntervalFn, useMediaQuery, useNow } from '@vueuse/core'
import { computed, provide, ref } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'
import { getUserPageThemeCssVars } from '@/domains/user-page/background'
import { provideThemeScope } from '@/shared/config/theme/scope'

import type { BiliProfileStatus } from '../types'
import BlockNodeShell from './BlockNodeShell.vue'
import {
  BlockCanvasInteractionKey,
  blockNodeContainsId,
  type CanvasDropIntent,
  type CanvasDropPayload,
  type CanvasDropSlotPayload,
  type CanvasDropTargetState,
  findBlockNodeInList,
  getDropIntentLabel,
  type QuickLayoutAction,
  type QuickLayoutActionPayload,
} from './canvasInteraction'
import { isBlockEmptyInPublicView } from './emptyBlock'
import { resolveBlockSlot, resolvePageLayout } from './pageLayout'
import type { BlockLayoutSlot, BlockPageProject, BlockVisibilityContext } from './schema'
import { collectPageSections, PageSectionsKey } from './sectionNavigation'
import { isBlockVisible } from './visibility'

const props = defineProps<{
  project: BlockPageProject
  userInfo: ResponseUserInfo | undefined
  biliInfo: any | undefined
  biliStatus?: BiliProfileStatus
  isDark: boolean
  canvasColor?: string
  hasPageBackground?: boolean
  highlightBlockId?: string | null
  selectedBlockIds?: string[]
  editorMode?: 'select' | 'interact'
  visibilityContext?: BlockVisibilityContext
}>()

const emit = defineEmits<{
  (event: 'select-block', blockId: string): void
  (event: 'hover-block', blockId: string | null): void
  (event: 'canvas-drop', payload: CanvasDropPayload): void
  (event: 'canvas-drop-slot', payload: CanvasDropSlotPayload): void
  (event: 'quick-layout-action', payload: QuickLayoutActionPayload): void
}>()

const userThemeVars = computed(() =>
  getUserPageThemeCssVars(props.project.theme, props.isDark, props.canvasColor, {
    hasPageBackground: props.hasPageBackground,
  }),
)
provideThemeScope(userThemeVars)

const isMobile = useMediaQuery('(max-width: 767px)')
const now = useNow({ scheduler: (cb) => useIntervalFn(cb, 30_000) })
const activeVisibilityContext = computed<BlockVisibilityContext>(
  () =>
    props.visibilityContext ?? {
      isLive: props.userInfo?.streamerInfo?.isStreaming ?? false,
      device: isMobile.value ? 'mobile' : 'desktop',
      now: Math.floor(now.value.getTime() / 1000),
    },
)

const resolvedLayout = computed(() => resolvePageLayout(props.project.layout))
const pageLayoutMode = computed(() => resolvedLayout.value.mode)

const renderedBlocks = computed(() =>
  props.editorMode
    ? props.project.blocks
    : props.project.blocks.filter(
        (block) =>
          !block.hidden &&
          isBlockVisible(block, activeVisibilityContext.value) &&
          !isBlockEmptyInPublicView(block, activeVisibilityContext.value),
      ),
)

const bannerBlocks = computed(() => {
  if (!resolvedLayout.value.hasBanner) return []
  return renderedBlocks.value.filter((block) => resolveBlockSlot(block, pageLayoutMode.value) === 'banner')
})

const asideBlocks = computed(() => {
  if (!resolvedLayout.value.hasSidebar) return []
  return renderedBlocks.value.filter((block) => resolveBlockSlot(block, pageLayoutMode.value) === 'aside')
})

const mainBlocks = computed(() => {
  if (!resolvedLayout.value.hasSidebar) return renderedBlocks.value
  return renderedBlocks.value.filter((block) => resolveBlockSlot(block, pageLayoutMode.value) === 'main')
})

const showBannerZone = computed(
  () => resolvedLayout.value.hasBanner && (!!props.editorMode || bannerBlocks.value.length > 0),
)
const showAsideColumn = computed(
  () => resolvedLayout.value.hasSidebar && (!!props.editorMode || asideBlocks.value.length > 0),
)
const showMainColumn = computed(
  () => !resolvedLayout.value.hasSidebar || !!props.editorMode || mainBlocks.value.length > 0,
)
const hasBothSidebarColumns = computed(() => showAsideColumn.value && showMainColumn.value)

const pageSections = computed(() => collectPageSections(props.project.blocks, activeVisibilityContext.value))
provide(PageSectionsKey, pageSections)

const pageGapCss = computed(() =>
  resolvedLayout.value.gap !== null ? `${resolvedLayout.value.gap}px` : 'var(--vtsuru-page-spacing, 16px)',
)

const pageContainerStyle = computed(() => ({
  ...userThemeVars.value,
  '--vtsuru-page-layout-gap': pageGapCss.value,
  '--vtsuru-sidebar-width': `${resolvedLayout.value.sidebarWidth}px`,
  '--vtsuru-bento-columns': String(resolvedLayout.value.columns),
}))

const sidebarGridStyle = computed(() => {
  if (!hasBothSidebarColumns.value) return undefined
  const asideTrack = `minmax(0, var(--vtsuru-sidebar-width, 300px))`
  const mainTrack = `minmax(0, 1fr)`
  return {
    '--vtsuru-sidebar-grid-template':
      resolvedLayout.value.sidebarSide === 'left' ? `${asideTrack} ${mainTrack}` : `${mainTrack} ${asideTrack}`,
  }
})

const asideOrderClass = computed(() => {
  const base = resolvedLayout.value.sidebarSide === 'left' ? '@min-[720px]:order-1' : '@min-[720px]:order-2'
  if (resolvedLayout.value.mobileOrder === 'aside-first') return `@max-[719px]:order-first ${base}`
  if (resolvedLayout.value.mobileOrder === 'main-first') return `@max-[719px]:order-last ${base}`
  return base
})

const mainOrderClass = computed(() => {
  const base = resolvedLayout.value.sidebarSide === 'left' ? '@min-[720px]:order-2' : '@min-[720px]:order-1'
  if (resolvedLayout.value.mobileOrder === 'main-first') return `@max-[719px]:order-first ${base}`
  if (resolvedLayout.value.mobileOrder === 'aside-first') return `@max-[719px]:order-last ${base}`
  return base
})

// 画布拖拽交互上下文
const draggingId = ref<string | null>(null)
const dropTarget = ref<CanvasDropTargetState | null>(null)
const slotDropTarget = ref<BlockLayoutSlot | null>(null)

provide(BlockCanvasInteractionKey, {
  draggingId,
  dropTarget,
  slotDropTarget,
  pageLayoutMode,
  isDescendant(ancestorId: string, targetId: string) {
    const ancestor = findBlockNodeInList(props.project.blocks, ancestorId)
    return ancestor ? blockNodeContainsId(ancestor, targetId) : false
  },
  startDrag(blockId: string) {
    draggingId.value = blockId
    dropTarget.value = null
    slotDropTarget.value = null
  },
  endDrag() {
    draggingId.value = null
    dropTarget.value = null
    slotDropTarget.value = null
  },
  setDropTarget(targetId: string, intent: CanvasDropIntent, horizontal: boolean) {
    slotDropTarget.value = null
    dropTarget.value = {
      targetId,
      intent,
      horizontal,
      label: getDropIntentLabel(intent, horizontal),
    }
  },
  clearDropTarget(targetId?: string) {
    if (!targetId || dropTarget.value?.targetId === targetId) {
      dropTarget.value = null
    }
  },
  setSlotDropTarget(slot: BlockLayoutSlot | null) {
    if (slot) dropTarget.value = null
    slotDropTarget.value = slot
  },
  commitDrop(targetId: string, intent: CanvasDropIntent) {
    const draggedId = draggingId.value
    draggingId.value = null
    dropTarget.value = null
    slotDropTarget.value = null
    if (!draggedId || draggedId === targetId) return
    emit('canvas-drop', { draggedId, targetId, intent })
  },
  commitSlotDrop(slot: BlockLayoutSlot) {
    const draggedId = draggingId.value
    draggingId.value = null
    dropTarget.value = null
    slotDropTarget.value = null
    if (!draggedId) return
    emit('canvas-drop-slot', { draggedId, slot })
  },
  emitQuickAction(blockId: string, action: QuickLayoutAction) {
    emit('quick-layout-action', { blockId, action })
  },
})

function handleSlotDragOver(event: DragEvent, slot: BlockLayoutSlot) {
  if (props.editorMode !== 'select' || !draggingId.value) return
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dropTarget.value = null
  slotDropTarget.value = slot
}

function handleSlotDragLeave(event: DragEvent, slot: BlockLayoutSlot) {
  const current = event.currentTarget as HTMLElement
  const related = event.relatedTarget as Node | null
  if (related && current.contains(related)) return
  if (slotDropTarget.value === slot) slotDropTarget.value = null
}

function handleSlotDrop(event: DragEvent, slot: BlockLayoutSlot) {
  if (props.editorMode !== 'select' || !draggingId.value) return
  event.preventDefault()
  event.stopPropagation()
  const draggedId = draggingId.value
  draggingId.value = null
  dropTarget.value = null
  slotDropTarget.value = null
  emit('canvas-drop-slot', { draggedId, slot })
}

const slotLabels: Record<BlockLayoutSlot, string> = {
  banner: '顶部通栏区域（拖拽区块到此处全宽展示）',
  aside: '侧边栏区域（拖拽区块到此处固定分栏）',
  main: '主内容区域（拖拽区块到此处）',
}
</script>

<template>
  <div
    class="page @container w-full mx-auto flex flex-col bg-transparent py-[var(--vtsuru-page-spacing)] gap-[var(--vtsuru-page-layout-gap)] text-foreground font-[family-name:var(--vtsuru-page-font-family,inherit)]"
    :class="
      resolvedLayout.isMultiColumn
        ? 'max-w-[var(--vtsuru-page-max-width,1140px)]'
        : 'max-w-[var(--vtsuru-page-max-width,820px)]'
    "
    :style="pageContainerStyle"
    :data-motion-disabled="editorMode ? '' : undefined"
  >
    <!-- 整页 Bento 网格模式 -->
    <div
      v-if="resolvedLayout.isBento"
      class="page-bento-grid w-full min-w-0 grid grid-cols-[repeat(var(--vtsuru-bento-columns,3),minmax(0,1fr))] gap-[var(--vtsuru-page-layout-gap)] items-stretch"
    >
      <BlockNodeShell
        v-for="block in renderedBlocks"
        :key="block.id"
        :block="block"
        :user-info="userInfo"
        :bili-info="biliInfo"
        :bili-status="biliStatus"
        :highlight-block-id="highlightBlockId"
        :selected-block-ids="selectedBlockIds"
        :editor-mode="editorMode"
        :visibility-context="activeVisibilityContext"
        is-grid-item
        :grid-columns="resolvedLayout.columns"
        is-horizontal-container
        is-top-level
        @select-block="(id) => emit('select-block', id)"
        @hover-block="(id) => emit('hover-block', id)"
      />
    </div>

    <!-- 双栏 / 横幅+双栏版式 -->
    <template v-else-if="resolvedLayout.hasSidebar">
      <!-- 顶部全宽通栏区域 -->
      <div
        v-if="showBannerZone"
        class="w-full min-w-0 flex flex-col gap-[var(--vtsuru-page-layout-gap)]"
        :class="{
          'rounded-[var(--radius)] border border-dashed p-2.5 transition-colors':
            props.editorMode && (bannerBlocks.length === 0 || slotDropTarget === 'banner'),
          'border-primary bg-primary/8': props.editorMode && slotDropTarget === 'banner',
          'border-border/70 bg-muted/20': props.editorMode && bannerBlocks.length === 0 && slotDropTarget !== 'banner',
        }"
        @dragover="(e) => handleSlotDragOver(e, 'banner')"
        @dragleave="(e) => handleSlotDragLeave(e, 'banner')"
        @drop="(e) => handleSlotDrop(e, 'banner')"
      >
        <div
          v-if="bannerBlocks.length === 0 && props.editorMode"
          class="min-h-14 flex-center text-xs text-muted-foreground select-none"
        >
          {{ slotDropTarget === 'banner' ? '松开设为顶部通栏' : slotLabels.banner }}
        </div>
        <BlockNodeShell
          v-for="block in bannerBlocks"
          :key="block.id"
          :block="block"
          :user-info="userInfo"
          :bili-info="biliInfo"
          :bili-status="biliStatus"
          :highlight-block-id="highlightBlockId"
          :selected-block-ids="selectedBlockIds"
          :editor-mode="editorMode"
          :visibility-context="activeVisibilityContext"
          is-top-level
          @select-block="(id) => emit('select-block', id)"
          @hover-block="(id) => emit('hover-block', id)"
        />
      </div>

      <!-- 下方双栏区 -->
      <div
        class="w-full min-w-0 grid gap-[var(--vtsuru-page-layout-gap)] items-start"
        :class="
          hasBothSidebarColumns
            ? 'page-sidebar-grid grid-cols-[var(--vtsuru-sidebar-grid-template)]'
            : 'grid-cols-1'
        "
        :style="sidebarGridStyle"
      >
        <!-- 侧边栏 -->
        <aside
          v-if="showAsideColumn"
          class="min-w-0 w-full flex flex-col gap-[var(--vtsuru-page-layout-gap)]"
          :class="[
            asideOrderClass,
            resolvedLayout.sidebarSticky ? '@min-[720px]:sticky @min-[720px]:top-4 @min-[720px]:self-start' : '',
            props.editorMode && (asideBlocks.length === 0 || slotDropTarget === 'aside')
              ? 'rounded-[var(--radius)] border border-dashed p-2.5 transition-colors'
              : '',
            props.editorMode && slotDropTarget === 'aside'
              ? 'border-primary bg-primary/8'
              : props.editorMode && asideBlocks.length === 0
                ? 'border-border/70 bg-muted/20'
                : '',
          ]"
          @dragover="(e) => handleSlotDragOver(e, 'aside')"
          @dragleave="(e) => handleSlotDragLeave(e, 'aside')"
          @drop="(e) => handleSlotDrop(e, 'aside')"
        >
          <div
            v-if="asideBlocks.length === 0 && props.editorMode"
            class="min-h-24 flex-center text-center text-xs text-muted-foreground px-2 select-none"
          >
            {{ slotDropTarget === 'aside' ? '松开放入侧边栏' : slotLabels.aside }}
          </div>
          <BlockNodeShell
            v-for="block in asideBlocks"
            :key="block.id"
            :block="block"
            :user-info="userInfo"
            :bili-info="biliInfo"
            :bili-status="biliStatus"
            :highlight-block-id="highlightBlockId"
            :selected-block-ids="selectedBlockIds"
            :editor-mode="editorMode"
            :visibility-context="activeVisibilityContext"
            is-top-level
            @select-block="(id) => emit('select-block', id)"
            @hover-block="(id) => emit('hover-block', id)"
          />
        </aside>

        <!-- 主内容区 -->
        <div
          v-if="showMainColumn"
          class="min-w-0 w-full flex flex-col gap-[var(--vtsuru-page-layout-gap)]"
          :class="[
            mainOrderClass,
            props.editorMode && (mainBlocks.length === 0 || slotDropTarget === 'main')
              ? 'rounded-[var(--radius)] border border-dashed p-2.5 transition-colors'
              : '',
            props.editorMode && slotDropTarget === 'main'
              ? 'border-primary bg-primary/8'
              : props.editorMode && mainBlocks.length === 0
                ? 'border-border/70 bg-muted/20'
                : '',
          ]"
          @dragover="(e) => handleSlotDragOver(e, 'main')"
          @dragleave="(e) => handleSlotDragLeave(e, 'main')"
          @drop="(e) => handleSlotDrop(e, 'main')"
        >
          <div
            v-if="mainBlocks.length === 0 && props.editorMode"
            class="min-h-24 flex-center text-center text-xs text-muted-foreground px-2 select-none"
          >
            {{ slotDropTarget === 'main' ? '松开放入主内容区' : slotLabels.main }}
          </div>
          <BlockNodeShell
            v-for="block in mainBlocks"
            :key="block.id"
            :block="block"
            :user-info="userInfo"
            :bili-info="biliInfo"
            :bili-status="biliStatus"
            :highlight-block-id="highlightBlockId"
            :selected-block-ids="selectedBlockIds"
            :editor-mode="editorMode"
            :visibility-context="activeVisibilityContext"
            is-top-level
            @select-block="(id) => emit('select-block', id)"
            @hover-block="(id) => emit('hover-block', id)"
          />
        </div>
      </div>
    </template>

    <!-- 标准单栏模式 -->
    <template v-else>
      <BlockNodeShell
        v-for="block in renderedBlocks"
        :key="block.id"
        :block="block"
        :user-info="userInfo"
        :bili-info="biliInfo"
        :bili-status="biliStatus"
        :highlight-block-id="highlightBlockId"
        :selected-block-ids="selectedBlockIds"
        :editor-mode="editorMode"
        :visibility-context="activeVisibilityContext"
        is-top-level
        @select-block="(id) => emit('select-block', id)"
        @hover-block="(id) => emit('hover-block', id)"
      />
    </template>
  </div>
</template>

<style scoped>
@container (max-width: 560px) {
  .page-bento-grid {
    grid-template-columns: minmax(0, 1fr) !important;
  }
  .page-bento-grid > :deep(.bento-grid-item) {
    grid-column: span 1 / span 1 !important;
    grid-row: span 1 / span 1 !important;
  }
}

@container (max-width: 719px) {
  .page-sidebar-grid {
    grid-template-columns: minmax(0, 1fr) !important;
  }
}
</style>
