<script setup lang="ts">
import { computed, onUnmounted } from 'vue'

import type { PanelId } from '../../core/types'
import {
  bringFloatingPanelToFront,
  clampFloatingRect,
  createDefaultFloatingRect,
  FLOATING_MIN_HEIGHT,
  FLOATING_MIN_WIDTH,
  type FloatingPanelRect,
  type WorkspaceBounds,
} from '../../store/settings'
import { useLiveDashboard } from '../../store/useLiveDashboard'
import DashboardPanelSlot from './DashboardPanelSlot.vue'

type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

const props = defineProps<{
  panelId: PanelId
  zIndex: number
  bounds: WorkspaceBounds
}>()

const dashboard = useLiveDashboard()
const layout = computed(() => dashboard.settings.layout)

const rect = computed<FloatingPanelRect>(() => {
  const stored = layout.value.floatingRects[props.panelId]
  const base = stored ?? createDefaultFloatingRect(props.bounds, 0)
  return clampFloatingRect(base, props.bounds)
})

const RESIZE_HANDLES: { edge: ResizeEdge; className: string }[] = [
  { edge: 'n', className: 'top-0 inset-x-2 h-1 cursor-ns-resize' },
  { edge: 's', className: 'bottom-0 inset-x-2 h-1 cursor-ns-resize' },
  { edge: 'e', className: 'right-0 inset-y-2 w-1 cursor-ew-resize' },
  { edge: 'w', className: 'left-0 inset-y-2 w-1 cursor-ew-resize' },
  { edge: 'nw', className: 'top-0 left-0 size-2.5 cursor-nwse-resize' },
  { edge: 'ne', className: 'top-0 right-0 size-2.5 cursor-nesw-resize' },
  { edge: 'sw', className: 'bottom-0 left-0 size-2.5 cursor-nesw-resize' },
  { edge: 'se', className: 'bottom-0 right-0 size-3 cursor-nwse-resize' },
]

let stopPointerSession: (() => void) | null = null

function startPointerSession(onMove: (dx: number, dy: number) => void, startEvent: PointerEvent) {
  stopPointerSession?.()
  const startX = startEvent.clientX
  const startY = startEvent.clientY

  const handleMove = (e: PointerEvent) => {
    onMove(e.clientX - startX, e.clientY - startY)
  }
  const cleanup = () => {
    window.removeEventListener('pointermove', handleMove)
    window.removeEventListener('pointerup', cleanup)
    window.removeEventListener('pointercancel', cleanup)
    document.body.style.userSelect = ''
    stopPointerSession = null
  }

  document.body.style.userSelect = 'none'
  window.addEventListener('pointermove', handleMove)
  window.addEventListener('pointerup', cleanup)
  window.addEventListener('pointercancel', cleanup)
  stopPointerSession = cleanup
}

function onFramePointerDownCapture() {
  bringFloatingPanelToFront(layout.value, props.panelId)
}

function onFramePointerDown(e: PointerEvent) {
  if (e.button !== 0) return
  const target = e.target as HTMLElement | null
  if (!target?.closest('[data-panel-drag-handle]')) return
  if (target.closest('button, input, textarea, select, a, [role="button"], [data-no-drag]')) return

  e.preventDefault()
  const origin = { ...rect.value }
  startPointerSession((dx, dy) => {
    layout.value.floatingRects = {
      ...layout.value.floatingRects,
      [props.panelId]: clampFloatingRect(
        {
          ...origin,
          x: origin.x + dx,
          y: origin.y + dy,
        },
        props.bounds,
      ),
    }
  }, e)
}

function startResize(edge: ResizeEdge, e: PointerEvent) {
  if (e.button !== 0 || rect.value.collapsed) return
  e.preventDefault()
  e.stopPropagation()
  bringFloatingPanelToFront(layout.value, props.panelId)

  const origin = { ...rect.value }
  const maxW = Math.max(FLOATING_MIN_WIDTH, Math.floor(props.bounds.width))
  const maxH = Math.max(FLOATING_MIN_HEIGHT, Math.floor(props.bounds.height))

  startPointerSession((dx, dy) => {
    let { x, y, width, height } = origin

    if (edge.includes('e')) {
      width = Math.min(maxW - origin.x, Math.max(FLOATING_MIN_WIDTH, origin.width + dx))
    }
    if (edge.includes('s')) {
      height = Math.min(maxH - origin.y, Math.max(FLOATING_MIN_HEIGHT, origin.height + dy))
    }
    if (edge.includes('w')) {
      const right = origin.x + origin.width
      const nextX = Math.max(0, Math.min(right - FLOATING_MIN_WIDTH, origin.x + dx))
      x = nextX
      width = right - nextX
    }
    if (edge.includes('n')) {
      const bottom = origin.y + origin.height
      const nextY = Math.max(0, Math.min(bottom - FLOATING_MIN_HEIGHT, origin.y + dy))
      y = nextY
      height = bottom - nextY
    }

    layout.value.floatingRects = {
      ...layout.value.floatingRects,
      [props.panelId]: clampFloatingRect(
        {
          ...origin,
          x,
          y,
          width,
          height,
        },
        props.bounds,
      ),
    }
  }, e)
}

onUnmounted(() => {
  stopPointerSession?.()
})
</script>

<template>
  <div
    class="absolute"
    :style="{
      left: `${rect.x}px`,
      top: `${rect.y}px`,
      width: `${rect.width}px`,
      height: rect.collapsed ? 'auto' : `${rect.height}px`,
      zIndex,
    }"
    @pointerdown.capture="onFramePointerDownCapture"
    @pointerdown="onFramePointerDown"
  >
    <DashboardPanelSlot :panel-id="panelId" />

    <template v-if="!rect.collapsed">
      <div
        v-for="handle in RESIZE_HANDLES"
        :key="handle.edge"
        class="absolute z-10"
        :class="handle.className"
        @pointerdown="startResize(handle.edge, $event)"
      />
      <span
        aria-hidden="true"
        class="pointer-events-none absolute right-1 bottom-1 z-10 size-2 border-r-2 border-b-2 border-muted-foreground/40 rounded-br-[2px]"
      />
    </template>
  </div>
</template>
