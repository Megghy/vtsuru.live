import type { CSSProperties, Ref } from 'vue'
import { computed, ref, toValue, watch, watchEffect } from 'vue'

import { usePersistedStorage } from '@/shared/storage/persist'

import {
  USER_PAGE_BUILDER_COLUMNS_ORDER_KEY,
  USER_PAGE_BUILDER_COLUMNS_WIDTHS_KEY,
  USER_PAGE_BUILDER_PAGES_COLLAPSED_KEY,
} from './constants'

export type BuilderColumnId = 'pages' | 'blocks' | 'preview' | 'props'
export type BuilderLayoutPreset = 'content' | 'preview' | 'compact'
export type BuilderWorkspaceMode = 'wide' | 'medium' | 'compact'

export const DEFAULT_COLUMNS_ORDER: BuilderColumnId[] = ['pages', 'blocks', 'preview', 'props']
export const COLUMN_META: Record<BuilderColumnId, { label: string; minPx: number; maxPx: number }> = {
  pages: { label: '页面', minPx: 150, maxPx: 360 },
  blocks: { label: '区块', minPx: 210, maxPx: 520 },
  preview: { label: '预览', minPx: 320, maxPx: 1200 },
  props: { label: '编辑', minPx: 280, maxPx: 720 },
}

const DEFAULT_WIDTHS: Record<BuilderColumnId, number> = {
  pages: 220,
  blocks: 240,
  preview: 640,
  props: 320,
}
const GRID_GAP_PX = 6
const PAGES_COLLAPSED_WIDTH_PX = 56

function normalizeColumnsOrder(value: unknown) {
  const requested = Array.isArray(value) ? value : []
  const result = requested.filter(
    (id, index): id is BuilderColumnId =>
      typeof id === 'string' && id in COLUMN_META && requested.indexOf(id) === index,
  )
  DEFAULT_COLUMNS_ORDER.forEach((id) => {
    if (!result.includes(id)) result.push(id)
  })
  return result
}

function clampWidth(id: BuilderColumnId, value: unknown) {
  const width = Number(value)
  const meta = COLUMN_META[id]
  return Number.isFinite(width) ? Math.min(meta.maxPx, Math.max(meta.minPx, width)) : DEFAULT_WIDTHS[id]
}

export function useBuilderLayout(isBlockModeRef?: Ref<boolean> | (() => boolean)) {
  const bodyElement = ref<HTMLElement | null>(null)
  const bodyWidth = ref(0)
  const isBlockMode = computed(() => (isBlockModeRef != null ? Boolean(toValue(isBlockModeRef)) : true))

  const columnsOrder = usePersistedStorage<BuilderColumnId[]>(USER_PAGE_BUILDER_COLUMNS_ORDER_KEY, [
    ...DEFAULT_COLUMNS_ORDER,
  ])
  const columnWidths = usePersistedStorage<Record<BuilderColumnId, number>>(USER_PAGE_BUILDER_COLUMNS_WIDTHS_KEY, {
    ...DEFAULT_WIDTHS,
  })
  const isPagesCollapsed = usePersistedStorage(USER_PAGE_BUILDER_PAGES_COLLAPSED_KEY, false)
  const focusPreview = ref(false)
  const mediumPane = ref<'pages' | 'blocks'>('blocks')
  const compactPane = ref<BuilderColumnId>('preview')

  watchEffect(() => {
    const normalized = normalizeColumnsOrder(columnsOrder.value)
    if (normalized.join('|') !== columnsOrder.value.join('|')) columnsOrder.value = normalized
    for (const id of DEFAULT_COLUMNS_ORDER) columnWidths.value[id] = clampWidth(id, columnWidths.value[id])
  })

  const mode = computed<BuilderWorkspaceMode>(() => {
    if (bodyWidth.value < 770) return 'compact'
    if (bodyWidth.value < 1320) return 'medium'
    return 'wide'
  })

  // 处于专注预览时只保留预览列；处于非 block 模式时自动剔除 blocks 列
  const activeColumnsOrder = computed<BuilderColumnId[]>(() => {
    if (focusPreview.value) return ['preview']
    if (isBlockMode.value) return columnsOrder.value
    return columnsOrder.value.filter((id) => id !== 'blocks')
  })

  const layoutColumnsModel = computed<BuilderColumnId[]>({
    get: () => [...columnsOrder.value],
    set: (value) => {
      columnsOrder.value = normalizeColumnsOrder(value)
    },
  })

  const wideGridColumns = computed(() => {
    if (focusPreview.value) return 'minmax(320px, 1fr)'
    const ids = activeColumnsOrder.value
    const fixedTracks = ids
      .filter((id) => id !== 'preview')
      .map((id) => ({
        id,
        min: id === 'pages' && isPagesCollapsed.value ? PAGES_COLLAPSED_WIDTH_PX : COLUMN_META[id].minPx,
        width: id === 'pages' && isPagesCollapsed.value ? PAGES_COLLAPSED_WIDTH_PX : columnWidths.value[id],
      }))
    const availableWidth = bodyWidth.value - COLUMN_META.preview.minPx - GRID_GAP_PX * Math.max(1, ids.length - 1)
    const desiredTotal = fixedTracks.reduce((sum, track) => sum + track.width, 0)
    const minTotal = fixedTracks.reduce((sum, track) => sum + track.min, 0)
    const overflow = Math.max(0, desiredTotal - availableWidth)
    const shrinkable = desiredTotal - minTotal
    const widths = Object.fromEntries(
      fixedTracks.map((track) => [
        track.id,
        overflow > 0 && shrinkable > 0
          ? Math.max(track.min, track.width - (overflow * (track.width - track.min)) / shrinkable)
          : track.width,
      ]),
    ) as Partial<Record<BuilderColumnId, number>>

    return ids
      .map((id) => (id === 'preview' ? `minmax(${COLUMN_META.preview.minPx}px, 1fr)` : `${widths[id]}px`))
      .join(' ')
  })

  const mediumGridColumns = computed(() => {
    if (focusPreview.value) return 'minmax(280px, 1fr)'
    const primaryId = isBlockMode.value ? mediumPane.value : 'pages'
    const primaryMin =
      primaryId === 'pages' && isPagesCollapsed.value ? PAGES_COLLAPSED_WIDTH_PX : COLUMN_META[primaryId].minPx
    const primaryWidth =
      primaryId === 'pages' && isPagesCollapsed.value ? PAGES_COLLAPSED_WIDTH_PX : columnWidths.value[primaryId]
    const available = bodyWidth.value - 320 - 2 * GRID_GAP_PX
    const left = Math.max(primaryMin, Math.min(primaryWidth, available - 240))
    const right = Math.max(240, Math.min(columnWidths.value.props, available - left))
    return left + 'px minmax(0, 1fr) ' + right + 'px'
  })

  const legacyGridColumns = computed(() => `minmax(320px, 1fr) minmax(280px, ${columnWidths.value.props}px)`)

  function paneStyle(id: BuilderColumnId): CSSProperties {
    return { order: activeColumnsOrder.value.indexOf(id) }
  }

  function setColumnWidth(id: BuilderColumnId, value: number | null) {
    columnWidths.value[id] = clampWidth(id, value)
  }

  function togglePagesCollapse() {
    isPagesCollapsed.value = !isPagesCollapsed.value
  }

  function toggleFocusPreview() {
    focusPreview.value = !focusPreview.value
  }

  function applyPreset(preset: BuilderLayoutPreset) {
    focusPreview.value = false
    if (preset === 'preview') {
      columnsOrder.value = ['pages', 'preview', 'blocks', 'props']
    } else if (preset === 'compact') {
      columnsOrder.value = [...DEFAULT_COLUMNS_ORDER]
      columnWidths.value = { pages: 160, blocks: 240, preview: 380, props: 300 }
    } else {
      columnsOrder.value = [...DEFAULT_COLUMNS_ORDER]
    }
  }

  function resetLayout() {
    focusPreview.value = false
    columnsOrder.value = [...DEFAULT_COLUMNS_ORDER]
    columnWidths.value = { ...DEFAULT_WIDTHS }
    isPagesCollapsed.value = false
  }

  let observer: ResizeObserver | null = null
  let stopObservingBody: (() => void) | null = null
  function mount() {
    observer = new ResizeObserver(([entry]) => {
      bodyWidth.value = Math.floor(entry.contentRect.width)
    })
    stopObservingBody = watch(
      bodyElement,
      (element, previous) => {
        if (previous) observer?.unobserve(previous)
        if (element) observer?.observe(element)
      },
      { immediate: true },
    )
  }

  function destroy() {
    stopObservingBody?.()
    stopObservingBody = null
    observer?.disconnect()
    observer = null
  }

  return {
    bodyElement,
    bodyWidth,
    mode,
    columnsOrder,
    columnWidths,
    isPagesCollapsed,
    focusPreview,
    activeColumnsOrder,
    layoutColumnsModel,
    wideGridColumns,
    mediumGridColumns,
    legacyGridColumns,
    mediumPane,
    compactPane,
    paneStyle,
    setColumnWidth,
    togglePagesCollapse,
    toggleFocusPreview,
    applyPreset,
    resetLayout,
    mount,
    destroy,
  }
}
