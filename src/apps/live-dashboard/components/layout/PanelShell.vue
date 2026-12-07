<script setup lang="ts">
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Dock,
  GripVertical,
  PictureInPicture2,
  X,
} from 'lucide-vue-next'
import { computed } from 'vue'

import { isTauri } from '@/shared/config'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import type { PanelId } from '../../core/types'
import {
  dockPanel,
  floatPanel,
  getTiledPanels,
  hideLayoutPanel,
  movePanelStep,
  swapOrMovePanels,
} from '../../store/settings'
import { useDashboardUi } from '../../store/ui'
import { useLiveDashboard } from '../../store/useLiveDashboard'
import IconAction from './IconAction.vue'

const props = defineProps<{
  title: string
  panelId?: PanelId
  count?: number
  unread?: number
  blurred?: boolean
}>()
defineSlots<{ actions?: () => unknown; default: () => unknown }>()

const inTauri = isTauri()
const dashboard = useLiveDashboard()
const ui = useDashboardUi()

const tiledPanelIds = computed(() =>
  getTiledPanels(dashboard.settings.layout, inTauri).map((item) => item.id),
)

const isFloating = computed(() =>
  Boolean(props.panelId && dashboard.settings.layout.floatingOrder.includes(props.panelId)),
)

const isCollapsed = computed(() =>
  Boolean(
    isFloating.value &&
      props.panelId &&
      dashboard.settings.layout.floatingRects[props.panelId]?.collapsed,
  ),
)

const panelIndex = computed(() =>
  props.panelId ? tiledPanelIds.value.indexOf(props.panelId) : -1,
)

const canMoveUp = computed(() => !isFloating.value && panelIndex.value > 0)
const canMoveDown = computed(
  () => !isFloating.value && panelIndex.value >= 0 && panelIndex.value < tiledPanelIds.value.length - 1,
)

const canHide = computed(() => {
  if (!props.panelId) return false
  const layout = dashboard.settings.layout
  const visibleCount = layout.order.filter((id) => !layout.hidden.includes(id)).length
  return visibleCount > 1 && !layout.hidden.includes(props.panelId)
})

const isDragging = computed(() => Boolean(props.panelId && ui.draggingPanelId === props.panelId))
const isDragTarget = computed(() =>
  Boolean(
    !isFloating.value &&
      props.panelId &&
      ui.draggingPanelId &&
      ui.draggingPanelId !== props.panelId &&
      ui.dragOverPanelId === props.panelId,
  ),
)

function hideSelf() {
  if (!props.panelId || !canHide.value) return
  hideLayoutPanel(dashboard.settings.layout, props.panelId)
}

function toggleFloat() {
  if (!props.panelId || props.blurred) return
  if (isFloating.value) {
    dockPanel(dashboard.settings.layout, props.panelId)
  } else {
    floatPanel(dashboard.settings.layout, props.panelId, ui.workspaceBounds)
  }
}

function toggleCollapsed() {
  if (!props.panelId || !isFloating.value) return
  const rect = dashboard.settings.layout.floatingRects[props.panelId]
  if (!rect) return
  rect.collapsed = !rect.collapsed
}

function onHeaderDblClick(e: MouseEvent) {
  if (!isFloating.value) return
  const target = e.target as HTMLElement | null
  if (target?.closest('button, input, textarea, select, a, [role="button"]')) return
  toggleCollapsed()
}

function moveStep(delta: -1 | 1) {
  if (!props.panelId || isFloating.value) return
  movePanelStep(dashboard.settings.layout, props.panelId, delta, tiledPanelIds.value)
}

function onDragStart(e: DragEvent) {
  if (!props.panelId || props.blurred || isFloating.value) {
    e.preventDefault()
    return
  }
  const target = e.target as HTMLElement | null
  if (target?.closest('button, input, textarea, select, a, [role="button"]')) {
    e.preventDefault()
    return
  }
  ui.draggingPanelId = props.panelId
  ui.dragOverPanelId = null
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', props.panelId)
  }
}

function onDragOver(e: DragEvent) {
  if (isFloating.value || !props.panelId || !ui.draggingPanelId || ui.draggingPanelId === props.panelId) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  ui.dragOverPanelId = props.panelId
}

function onDragLeave(e: DragEvent) {
  if (isFloating.value || !props.panelId || ui.dragOverPanelId !== props.panelId) return
  const current = e.currentTarget as HTMLElement | null
  const related = e.relatedTarget as Node | null
  if (current && related && current.contains(related)) return
  ui.dragOverPanelId = null
}

function onDrop(e: DragEvent) {
  if (isFloating.value || !props.panelId || !ui.draggingPanelId || ui.draggingPanelId === props.panelId) return
  e.preventDefault()
  swapOrMovePanels(
    dashboard.settings.layout,
    ui.draggingPanelId,
    props.panelId,
    tiledPanelIds.value,
  )
  ui.draggingPanelId = null
  ui.dragOverPanelId = null
}

function onDragEnd() {
  ui.draggingPanelId = null
  ui.dragOverPanelId = null
}
</script>

<template>
  <section
    class="group/panel relative flex flex-col h-full min-w-0 min-h-0 rounded-lg border border-border bg-card overflow-hidden transition-[opacity,box-shadow,border-color] duration-150"
    :class="{
      'shadow-xl ring-1 ring-border/70': isFloating,
      'shadow-sm': !isFloating,
      'blur-[6px] grayscale-[0.6] opacity-50 pointer-events-none': blurred,
      'opacity-55': isDragging,
      'ring-2 ring-inset ring-primary/60 bg-primary/[0.04]': isDragTarget,
    }"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <header
      data-panel-drag-handle
      :draggable="Boolean(panelId) && !blurred && !isFloating"
      class="flex items-center gap-1.5 h-[32px] px-2.5 shrink-0 text-xs text-muted-foreground bg-muted/45 select-none"
      :class="[
        !isCollapsed ? 'border-b border-border/80' : '',
        panelId && !blurred ? 'cursor-grab active:cursor-grabbing' : '',
      ]"
      @dragstart="onDragStart"
      @dragend="onDragEnd"
      @dblclick="onHeaderDblClick"
    >
      <SimpleTooltip
        v-if="panelId && !blurred"
        :content="isFloating ? '拖动标题栏自由移动，双击折叠' : '拖动标题栏可与其他模块交换位置'"
      >
        <span class="inline-flex shrink-0 items-center text-muted-foreground/80">
          <GripVertical class="size-3.5" />
        </span>
      </SimpleTooltip>
      <span class="font-semibold text-foreground truncate">{{ title }}</span>
      <span
        v-if="count !== undefined"
        class="tabular-nums shrink-0"
        >{{ count }}</span
      >
      <SimpleTooltip
        v-if="unread"
        content="未读"
      >
        <span class="px-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] tabular-nums shrink-0">{{
          unread
        }}</span>
      </SimpleTooltip>
      <div class="ml-auto flex items-center gap-0.5 shrink-0">
        <slot
          v-if="!isCollapsed"
          name="actions"
        />
        <template v-if="panelId && isFloating">
          <IconAction
            :icon="isCollapsed ? ChevronDown : ChevronUp"
            :tip="isCollapsed ? '展开模块' : '折叠为标题栏'"
            @click="toggleCollapsed"
          />
          <IconAction
            :icon="Dock"
            tip="停靠回分栏"
            active
            @click="toggleFloat"
          />
          <IconAction
            v-if="canHide"
            :icon="X"
            tip="隐藏此栏位"
            @click="hideSelf"
          />
        </template>
        <span
          v-else-if="panelId"
          class="inline-flex items-center gap-0.5 opacity-0 group-hover/panel:opacity-100 focus-within:opacity-100 transition-opacity"
        >
          <IconAction
            :icon="ArrowUp"
            tip="前移模块"
            :disabled="!canMoveUp"
            @click="moveStep(-1)"
          />
          <IconAction
            :icon="ArrowDown"
            tip="后移模块"
            :disabled="!canMoveDown"
            @click="moveStep(1)"
          />
          <IconAction
            :icon="PictureInPicture2"
            tip="浮出为页内自由窗口"
            @click="toggleFloat"
          />
          <IconAction
            v-if="canHide"
            :icon="X"
            tip="隐藏此栏位"
            @click="hideSelf"
          />
        </span>
      </div>
    </header>
    <div
      v-show="!isCollapsed"
      class="flex-1 min-h-0"
    >
      <slot />
    </div>
  </section>
</template>
