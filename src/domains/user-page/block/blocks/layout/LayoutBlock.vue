<script setup lang="ts">
import { computed, inject } from 'vue'

import type { ResponseUserInfo } from '@/api/generated/model'

import type { BiliProfileStatus } from '../../../types'
import BlockCard from '../../BlockCard.vue'
import BlockNodeShell from '../../BlockNodeShell.vue'
import { BlockCanvasInteractionKey } from '../../canvasInteraction'
import { isBlockEmptyInPublicView } from '../../emptyBlock'
import { getLayoutColumnTemplateMeta, resolveLayoutGridColumnsCss } from '../../pageLayout'
import type { BlockNode, BlockVisibilityContext } from '../../schema'
import { isBlockVisible } from '../../visibility'

const props = defineProps<{
  blockId?: string
  blockProps: unknown
  userInfo: ResponseUserInfo | undefined
  biliInfo: any | undefined
  biliStatus?: BiliProfileStatus
  highlightBlockId?: string | null
  selectedBlockIds?: string[]
  editorMode?: 'select' | 'interact'
  visibilityContext: BlockVisibilityContext
}>()

const emit = defineEmits<{
  (event: 'select-block', blockId: string): void
  (event: 'hover-block', blockId: string | null): void
}>()

const canvasCtx = inject(BlockCanvasInteractionKey, null)

function asObject(v: unknown): Record<string, any> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  return v as Record<string, any>
}

function asBlocks(v: unknown): BlockNode[] {
  if (!Array.isArray(v)) return []
  return v.filter((it): it is BlockNode => {
    const o = asObject(it)
    return !!o && typeof o.id === 'string' && typeof o.type === 'string'
  }) as BlockNode[]
}

const propsObj = computed(() => asObject(props.blockProps) ?? {})
const layout = computed<'row' | 'column' | 'grid'>(() => {
  const v = propsObj.value.layout
  if (v === 'grid' || v === 'column' || v === 'row') return v
  return 'row'
})
const columnTemplateMeta = computed(() => getLayoutColumnTemplateMeta(propsObj.value.columnTemplate))
const columns = computed(() => {
  if (columnTemplateMeta.value?.columns) return columnTemplateMeta.value.columns
  const v = Number(propsObj.value.columns)
  if (!Number.isFinite(v) || !Number.isInteger(v)) return 2
  if (v < 1) return 1
  if (v > 12) return 12
  return v
})
const gridTemplateCss = computed(() => {
  if (layout.value !== 'grid') return undefined
  return resolveLayoutGridColumnsCss(columns.value, propsObj.value.columnTemplate)
})
const gap = computed(() => {
  const v = Number(propsObj.value.gap)
  if (!Number.isFinite(v)) return null
  if (v < 0) return 0
  if (v > 80) return 80
  return v
})
const wrap = computed(() => (typeof propsObj.value.wrap === 'boolean' ? propsObj.value.wrap : true))
const maxWidth = computed(() => {
  const v = propsObj.value.maxWidth
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!s) return null
  if (!/^\d+(?:\.\d+)?(?:px|%)$/.test(s)) return null
  return s
})

function mapJustify(v: unknown) {
  switch (String(v)) {
    case 'center':
      return { flex: 'center', grid: 'center' }
    case 'end':
      return { flex: 'flex-end', grid: 'end' }
    case 'between':
      return { flex: 'space-between', grid: 'space-between' }
    case 'around':
      return { flex: 'space-around', grid: 'space-around' }
    case 'evenly':
      return { flex: 'space-evenly', grid: 'space-evenly' }
    default:
      return { flex: 'flex-start', grid: 'start' }
  }
}

function mapAlign(v: unknown) {
  switch (String(v)) {
    case 'start':
      return { flex: 'flex-start', grid: 'start' }
    case 'center':
      return { flex: 'center', grid: 'center' }
    case 'end':
      return { flex: 'flex-end', grid: 'end' }
    default:
      return { flex: 'stretch', grid: 'stretch' }
  }
}

const justify = computed(() => mapJustify(propsObj.value.justify))
const align = computed(() => mapAlign(propsObj.value.align))
const gridJustifyItems = computed<'center' | 'end' | 'stretch'>(() => {
  switch (String(propsObj.value.justify)) {
    case 'center':
      return 'center'
    case 'end':
      return 'end'
    default:
      return 'stretch'
  }
})

const children = computed(() => asBlocks(propsObj.value.children))
const renderedChildren = computed(() =>
  props.editorMode
    ? children.value
    : children.value.filter(
        (child) =>
          !child.hidden &&
          isBlockVisible(child, props.visibilityContext) &&
          !isBlockEmptyInPublicView(child, props.visibilityContext),
      ),
)
const framed = computed(() => (typeof propsObj.value.framed === 'boolean' ? propsObj.value.framed : false))
const backgrounded = computed(() =>
  typeof propsObj.value.backgrounded === 'boolean' ? propsObj.value.backgrounded : false,
)
const containerStyle = computed(() => ({
  maxWidth: maxWidth.value ?? undefined,
  margin: maxWidth.value ? '0 auto' : undefined,
}))
const layoutStyle = computed(() => ({
  '--vtsuru-layout-gap': gap.value === null ? 'var(--vtsuru-page-spacing)' : `${gap.value}px`,
  '--vtsuru-layout-grid-template': gridTemplateCss.value,
  justifyContent: layout.value === 'grid' ? justify.value.grid : justify.value.flex,
  alignItems: layout.value === 'grid' ? align.value.grid : align.value.flex,
  alignContent:
    layout.value === 'grid' ? align.value.grid : wrap.value && layout.value === 'row' ? align.value.flex : undefined,
  justifyItems: layout.value === 'grid' ? gridJustifyItems.value : undefined,
}))

const isEmptyDropActive = computed(
  () =>
    !!props.blockId &&
    canvasCtx?.dropTarget.value?.targetId === props.blockId &&
    canvasCtx?.dropTarget.value?.intent === 'inside',
)

function handleEmptyDragOver(event: DragEvent) {
  if (props.editorMode !== 'select' || !canvasCtx || !props.blockId) return
  const draggedId = canvasCtx.draggingId.value
  if (!draggedId || draggedId === props.blockId || canvasCtx.isDescendant(draggedId, props.blockId)) return
  event.preventDefault()
  event.stopPropagation()
  canvasCtx.setDropTarget(props.blockId, 'inside', layout.value !== 'column')
}

function handleEmptyDrop(event: DragEvent) {
  if (props.editorMode !== 'select' || !canvasCtx || !props.blockId) return
  const draggedId = canvasCtx.draggingId.value
  if (!draggedId || draggedId === props.blockId || canvasCtx.isDescendant(draggedId, props.blockId)) return
  event.preventDefault()
  event.stopPropagation()
  canvasCtx.commitDrop(props.blockId, 'inside')
}
</script>

<template>
  <BlockCard
    :framed="framed"
    :backgrounded="backgrounded"
    :content-style="{ padding: 0 }"
  >
    <div
      class="@container w-full min-w-0"
      :style="containerStyle"
    >
      <div
        v-if="renderedChildren.length === 0 && props.editorMode"
        class="min-h-16 rounded-[var(--radius)] border border-dashed px-3 py-4 flex-center text-xs transition-colors"
        :class="
          isEmptyDropActive
            ? 'border-primary bg-primary/10 text-primary font-medium'
            : 'border-border/80 bg-muted/30 text-muted-foreground'
        "
        @dragover="handleEmptyDragOver"
        @drop="handleEmptyDrop"
      >
        {{ isEmptyDropActive ? '松开加入该布局容器' : '空布局容器（可将区块拖入此处）' }}
      </div>

      <div
        v-else
        class="w-full gap-[var(--vtsuru-layout-gap)]"
        :class="{
          'layout-grid-container grid grid-cols-[var(--vtsuru-layout-grid-template)]': layout === 'grid',
          flex: layout !== 'grid',
          'layout-row-container': layout === 'row',
          'flex-wrap': wrap && layout === 'row',
          'flex-col': layout === 'column',
        }"
        :style="layoutStyle"
      >
        <BlockNodeShell
          v-for="child in renderedChildren"
          :key="child.id"
          :block="child"
          :user-info="userInfo"
          :bili-info="biliInfo"
          :bili-status="biliStatus"
          :highlight-block-id="highlightBlockId"
          :selected-block-ids="selectedBlockIds"
          :editor-mode="editorMode"
          :visibility-context="visibilityContext"
          :is-grid-item="layout === 'grid'"
          :grid-columns="columns"
          :is-horizontal-container="layout !== 'column'"
          :class="{
            'flex-[0_1_240px]': layout === 'row',
            'flex-none': layout === 'column',
          }"
          @select-block="(id) => emit('select-block', id)"
          @hover-block="(id) => emit('hover-block', id)"
        />
      </div>
    </div>
  </BlockCard>
</template>

<style scoped>
@container (max-width: 520px) {
  /* 窄屏下与 grid 同样强制换行，避免桌面为保单行关闭 wrap 的按钮行被挤成圆形溢出 */
  .layout-row-container {
    flex-wrap: wrap !important;
  }
  .layout-row-container > :deep(.block-shell) {
    flex: 1 1 min(140px, 100%) !important;
  }
  .layout-grid-container {
    grid-template-columns: minmax(0, 1fr) !important;
    justify-items: stretch !important;
  }
  .layout-grid-container > :deep(.bento-grid-item) {
    grid-column: span 1 / span 1 !important;
    grid-row: span 1 / span 1 !important;
  }
}
</style>
