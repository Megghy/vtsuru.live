<script setup lang="ts">
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { Pane, Splitpanes } from 'splitpanes'
import { computed, defineAsyncComponent, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isLoadingAccount, isLoggedIn, useAccount } from '@/api/account'
import emitter from '@/app/mitt'
import { isTauri } from '@/shared/config'

import 'splitpanes/dist/splitpanes.css'
import { AlertTriangle, ArrowRight } from 'lucide-vue-next'
import { Button } from '@/shared/ui/button'
import { Spin } from '@/shared/ui/spin'
import { useLiveEmoji } from '@/domains/danmaku/useLiveEmoji'
import { useWebAutoRecorder } from '@/domains/danmaku/useWebAutoRecorder'

import DashboardPanelSlot from '../components/layout/DashboardPanelSlot.vue'
import DashboardToolbar from '../components/layout/DashboardToolbar.vue'
import ExportModal from '../components/dialogs/ExportModal.vue'
import FanAlertStrip from '../components/events/FanAlertStrip.vue'
import FanTodayReminderDialog from '../components/events/FanTodayReminderDialog.vue'
import FloatingPanelFrame from '../components/layout/FloatingPanelFrame.vue'
import ItemContextMenu from '../components/danmaku/ItemContextMenu.vue'
import SaveImageModal from '../components/dialogs/SaveImageModal.vue'
import SettingsDrawer from '../components/dialogs/SettingsDrawer.vue'
import ShortcutsModal from '../components/dialogs/ShortcutsModal.vue'
import UserMenu from '../components/danmaku/UserMenu.vue'
import type { PanelId } from '../core/types'
import { PANEL_IDS } from '../core/types'
import {
  DEFAULT_LAYOUT,
  distributePanelsIntoColumns,
  dockAllFloatingPanels,
  getDefaultColumnWidths,
  getFloatingPanels,
  getTiledPanels,
  hideLayoutPanel,
  movePanelToColumn,
} from '../store/settings'
import { useDashboardUi } from '../store/ui'
import { useLiveDashboard } from '../store/useLiveDashboard'

const ClientStreamDeckBar = defineAsyncComponent(() => import('../components/control/ClientStreamDeckBar.vue'))

const inTauri = isTauri()

const route = useRoute()
const router = useRouter()
const account = useAccount()
const dashboard = useLiveDashboard()
const ui = useDashboardUi()
const liveEmoji = useLiveEmoji()
const autoRecorder = useWebAutoRecorder()
const layout = computed(() => dashboard.settings.layout)

let pendingOpenPanel: PanelId | null = null

function unhidePanel(id: PanelId) {
  if (layout.value.hidden.includes(id)) {
    layout.value.hidden = layout.value.hidden.filter((h) => h !== id)
  }
}

watch(
  () => route.query.panel,
  (raw) => {
    const id = (Array.isArray(raw) ? raw[0] : raw) as PanelId | undefined
    if (!id || !PANEL_IDS.includes(id)) return
    pendingOpenPanel = id
    unhidePanel(id)
    const rest = { ...route.query }
    delete rest.panel
    void router.replace({ query: rest })
  },
  { immediate: true },
)

// Tauri 桌面端配置异步水合完成后替换 layout 对象，补一次展开确保不回弹
watch(
  () => dashboard.settings.layout,
  () => {
    if (!pendingOpenPanel) return
    unhidePanel(pendingOpenPanel)
    pendingOpenPanel = null
  },
)

/** 专注模式下隐藏面板原地虚化，否则直接移除；网页端过滤仅客户端面板 */
const tiledPanels = computed(() => getTiledPanels(layout.value, inTauri))
const tiledPanelIds = computed(() => tiledPanels.value.map((p) => p.id))
const floatingPanelIds = computed(() => getFloatingPanels(layout.value, inTauri))
const blurredSet = computed(() => new Set(tiledPanels.value.filter((p) => p.blurred).map((p) => p.id)))

const canvasRef = ref<HTMLElement | null>(null)
useResizeObserver(canvasRef, (entries) => {
  const rect = entries[0]?.contentRect
  if (!rect) return
  if (rect.width > 0 && rect.height > 0) {
    ui.workspaceBounds = {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    }
  }
})

const columnGroups = computed(() =>
  distributePanelsIntoColumns(tiledPanelIds.value, layout.value.columns, layout.value.panelColumns),
)

const colLayoutKey = computed(() => `${layout.value.columns}:${columnGroups.value.length}`)
const splitKey = computed(() => `${colLayoutKey.value}:${columnGroups.value.map((col) => col.join(',')).join('|')}`)

const columnWidths = computed(() => {
  const count = columnGroups.value.length
  const saved = layout.value.colSizes?.[colLayoutKey.value]
  if (saved && saved.length === count) return saved
  return getDefaultColumnWidths(count)
})

function onColResized({ panes: sizes }: { panes: { size: number }[] }) {
  if (!sizes.length) return
  layout.value.colSizes = {
    ...layout.value.colSizes,
    [colLayoutKey.value]: sizes.map((s) => Math.round(s.size * 10) / 10),
  }
}

function getRowSizes(colPanels: PanelId[]) {
  const weights = colPanels.map((id) => Math.max(12, layout.value.sizes[id] || 25))
  const total = weights.reduce((sum, w) => sum + w, 0) || 100
  return weights.map((w) => Math.round((w / total) * 1000) / 10)
}

function onRowResized(colPanels: PanelId[], { panes: sizes }: { panes: { size: number }[] }) {
  const totalWeight = colPanels.reduce((sum, id) => sum + Math.max(12, layout.value.sizes[id] || 25), 0) || 100
  colPanels.forEach((id, index) => {
    if (sizes[index]) {
      layout.value.sizes[id] = Math.round((sizes[index].size / 100) * totalWeight * 10) / 10
    }
  })
}

function resetSizes() {
  layout.value.sizes = { ...DEFAULT_LAYOUT.sizes }
  layout.value.colSizes = {}
}

const dragOverColumn = ref<number | null>(null)

function onColumnDragOver(colIdx: number, e: DragEvent) {
  if (!ui.draggingPanelId) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dragOverColumn.value = colIdx
}

function onColumnDrop(colIdx: number, e: DragEvent) {
  if (!ui.draggingPanelId) return
  e.preventDefault()
  movePanelToColumn(layout.value, ui.draggingPanelId, colIdx, tiledPanelIds.value)
  ui.draggingPanelId = null
  ui.dragOverPanelId = null
  dragOverColumn.value = null
}

watch(
  () => ui.draggingPanelId,
  (id) => {
    if (!id) dragOverColumn.value = null
  },
)

function togglePanel(id: PanelId) {
  if (layout.value.hidden.includes(id)) {
    layout.value.hidden = layout.value.hidden.filter((h) => h !== id)
  } else {
    hideLayoutPanel(layout.value, id)
  }
}

const PANEL_KEYS = Object.fromEntries(
  PANEL_IDS.slice(0, 9).map((id, index) => [`Digit${index + 1}`, id]),
) as Record<string, PanelId>

// 客户端内页面被 KeepAlive 缓存，离开时停用快捷键与后台轮询
let active = true
onActivated(() => {
  active = true
  dashboard.resumePolling()
})
onDeactivated(() => {
  active = false
  dashboard.pausePolling()
})

useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (!active) return
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') {
    e.preventDefault()
    ui.searchFocusTick++
    return
  }
  if (document.activeElement?.closest('input, textarea, [contenteditable="true"]')) return
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    const settings = dashboard.settings
    const actions: Record<string, () => void> = {
      KeyC: () => (settings.cardMode = !settings.cardMode),
      KeyR: () => (settings.hideRead = !settings.hideRead),
      KeyD: () => ui.toggleTheme(),
      KeyM: () => void dashboard.addMarker('高光时刻', 'shortcut'),
    }
    const action = PANEL_KEYS[e.code] ? () => togglePanel(PANEL_KEYS[e.code]) : actions[e.code]
    if (!action) return
    e.preventDefault()
    action()
  } else if (e.key === '?') ui.shortcutsOpen = !ui.shortcutsOpen
})

const isDashboardActive = ref(false)

onMounted(() => {
  isDashboardActive.value = true
  if (!inTauri) {
    autoRecorder.acquireConsumer('live-dashboard')
  }
  void liveEmoji.ensureFresh()
})

onActivated(() => {
  isDashboardActive.value = true
  if (!inTauri) {
    autoRecorder.acquireConsumer('live-dashboard')
  }
})

onDeactivated(() => {
  isDashboardActive.value = false
  if (!inTauri) {
    autoRecorder.releaseConsumer('live-dashboard')
  }
})

watch(
  () => inTauri && isDashboardActive.value && dashboard.settings.autoCollapseClientSidebar,
  (active) => {
    if (inTauri) {
      emitter.emit('client:sidebar-auto-collapse', { active })
    }
  },
  { immediate: true },
)

watch(
  () => account.value?.biliRoomId,
  (roomId) => {
    if (roomId && roomId > 0) {
      void liveEmoji.ensureRoomEmojis(roomId)
    }
  },
  { immediate: true },
)

watch(
  () => (!isLoadingAccount.value && isLoggedIn.value ? account.value.id : 0),
  (nextAccountId) => {
    if (nextAccountId > 0) void dashboard.start()
    else void dashboard.stop()
  },
  { immediate: true },
)

onUnmounted(() => {
  isDashboardActive.value = false
  if (inTauri) {
    emitter.emit('client:sidebar-auto-collapse', { active: false })
  } else {
    autoRecorder.releaseConsumer('live-dashboard')
  }
  void dashboard.stop()
})
</script>

<template>
  <div
    class="flex flex-col h-full min-h-0 overflow-hidden bg-background text-foreground"
    :style="{ fontSize: `${dashboard.settings.fontSize}px` }"
  >
    <Spin
      v-if="isLoadingAccount"
      class="m-auto"
    />
    <div
      v-else-if="!isLoggedIn"
      class="m-auto flex-col-center p-6 text-center"
    >
      <h2 class="text-xl font-semibold mb-2">请先登录</h2>
      <p class="text-sm text-muted-foreground mb-4">中控台需要登录并绑定直播间后使用</p>
      <Button
        as="a"
        href="/manage"
      >
        前往登录
      </Button>
    </div>
    <template v-else>
      <DashboardToolbar />
      <div
        v-if="account.id > 0 && !account.isBiliVerified"
        class="flex-between gap-3 flex-wrap px-3 py-2 border-b border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
      >
        <div class="flex items-center gap-2 min-w-0">
          <AlertTriangle class="size-4 shrink-0" />
          <span>尚未绑定 B 站主播身份码，实时直播间弹幕与互动事件暂不会推送至此中控台。</span>
        </div>
        <Button
          size="xs"
          variant="outline"
          class="shrink-0 gap-1 border-amber-500/40"
          @click="router.push({ name: 'manage-index', query: { tab: 'info', action: 'bind-bili' } })"
        >
          立即绑定身份码
          <ArrowRight class="size-3" />
        </Button>
      </div>
      <ClientStreamDeckBar v-if="inTauri && dashboard.settings.streamDeckOpen" />
      <FanAlertStrip />
      <div class="flex-1 min-h-0 flex p-2.5 bg-inset/70 overflow-hidden">
        <div
          ref="canvasRef"
          class="relative flex-1 min-h-0 flex"
        >
          <Splitpanes
            v-if="columnGroups.length > 0"
            :key="splitKey"
            class="flex-1 min-h-0 dash-workspace-split"
            :horizontal="layout.columns === 1"
            :maximize-panes="false"
            @resized="layout.columns === 1 ? onRowResized(columnGroups[0] ?? [], $event) : onColResized($event)"
            @splitter-dblclick="resetSizes"
          >
            <template v-if="layout.columns === 1">
              <Pane
                v-for="(id, idx) in columnGroups[0] ?? []"
                :key="id"
                :size="getRowSizes(columnGroups[0] ?? [])[idx]"
                :min-size="12"
              >
                <DashboardPanelSlot
                  :panel-id="id"
                  :blurred="blurredSet.has(id)"
                />
              </Pane>
            </template>
            <template v-else>
              <Pane
                v-for="(colPanels, colIdx) in columnGroups"
                :key="`col-${colIdx}`"
                :size="columnWidths[colIdx]"
                :min-size="14"
              >
                <div class="relative h-full min-h-0 flex flex-col">
                  <DashboardPanelSlot
                    v-if="colPanels.length === 1"
                    :panel-id="colPanels[0]"
                    :blurred="blurredSet.has(colPanels[0])"
                  />
                  <Splitpanes
                    v-else
                    :key="`col-${colIdx}:${colPanels.join(',')}`"
                    horizontal
                    class="flex-1 min-h-0 dash-workspace-split"
                    :maximize-panes="false"
                    @resized="onRowResized(colPanels, $event)"
                    @splitter-dblclick="resetSizes"
                  >
                    <Pane
                      v-for="(panelId, rowIdx) in colPanels"
                      :key="panelId"
                      :size="getRowSizes(colPanels)[rowIdx]"
                      :min-size="14"
                    >
                      <DashboardPanelSlot
                        :panel-id="panelId"
                        :blurred="blurredSet.has(panelId)"
                      />
                    </Pane>
                  </Splitpanes>

                  <div
                    v-if="
                      ui.draggingPanelId &&
                      !(colPanels.length === 1 && colPanels[0] === ui.draggingPanelId)
                    "
                    class="absolute bottom-2 inset-x-2 z-20 rounded-md border border-dashed px-2 py-1.5 text-center text-[11px] font-medium backdrop-blur-sm transition-colors"
                    :class="
                      dragOverColumn === colIdx
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border bg-card/90 text-muted-foreground'
                    "
                    @dragover="onColumnDragOver(colIdx, $event)"
                    @dragleave="dragOverColumn === colIdx && (dragOverColumn = null)"
                    @drop="onColumnDrop(colIdx, $event)"
                  >
                    拖放到此处移入第 {{ colIdx + 1 }} 列
                  </div>
                </div>
              </Pane>
            </template>
          </Splitpanes>

          <div
            v-else
            class="m-auto flex-col-center gap-2 rounded-lg border border-dashed border-border bg-card/50 px-5 py-4 text-center text-xs text-muted-foreground"
          >
            <span>当前开启的模块均已浮出为自由窗口</span>
            <Button
              size="xs"
              variant="outline"
              @click="dockAllFloatingPanels(layout)"
            >
              全部停靠回分栏
            </Button>
          </div>

          <div
            v-if="ui.draggingPanelId && layout.columns > 1 && columnGroups.length < layout.columns"
            class="absolute right-2 top-1/2 -translate-y-1/2 z-20 rounded-md border border-dashed px-2.5 py-4 text-center text-[11px] font-medium backdrop-blur-sm transition-colors"
            :class="
              dragOverColumn === columnGroups.length
                ? 'border-primary bg-primary/15 text-primary'
                : 'border-border bg-card/90 text-muted-foreground'
            "
            @dragover="onColumnDragOver(columnGroups.length, $event)"
            @dragleave="dragOverColumn === columnGroups.length && (dragOverColumn = null)"
            @drop="onColumnDrop(columnGroups.length, $event)"
          >
            拆分为第 {{ columnGroups.length + 1 }} 列
          </div>

          <FloatingPanelFrame
            v-for="(panelId, idx) in floatingPanelIds"
            :key="panelId"
            :panel-id="panelId"
            :z-index="30 + idx"
            :bounds="ui.workspaceBounds"
          />
        </div>
      </div>
      <UserMenu />
      <ItemContextMenu />
      <SaveImageModal />
      <ExportModal />
      <SettingsDrawer />
      <ShortcutsModal />
      <FanTodayReminderDialog />
    </template>
  </div>
</template>

<style>
/* splitpanes 分隔条：细线 + 悬停高亮，替代默认主题 */
.dash-split > .splitpanes__splitter {
  position: relative;
  flex-shrink: 0;
  background: var(--border);
  transition: background 0.15s ease;
}

.dash-split.splitpanes--vertical > .splitpanes__splitter {
  width: 1px;
  cursor: col-resize;
}

.dash-split.splitpanes--horizontal > .splitpanes__splitter {
  height: 1px;
  cursor: row-resize;
}

.dash-split > .splitpanes__splitter::after {
  content: '';
  position: absolute;
  inset: -4px;
  z-index: 1;
}

.dash-split > .splitpanes__splitter:hover {
  background: var(--primary);
}

.dash-split > .splitpanes__pane {
  overflow: hidden;
}

/* 工作区卡片间隔槽：平时靠透明留白区分模块，悬停/拖动时亮起居中细线 */
.dash-workspace-split > .splitpanes__splitter {
  position: relative;
  flex-shrink: 0;
  border: none;
  background: transparent;
}

.dash-workspace-split.splitpanes--vertical > .splitpanes__splitter {
  width: 8px;
  cursor: col-resize;
}

.dash-workspace-split.splitpanes--horizontal > .splitpanes__splitter {
  height: 8px;
  cursor: row-resize;
}

.dash-workspace-split > .splitpanes__splitter::after {
  content: '';
  position: absolute;
  border-radius: 9999px;
  background: transparent;
  transition: background-color 0.15s ease;
}

.dash-workspace-split.splitpanes--vertical > .splitpanes__splitter::after {
  top: 6px;
  bottom: 6px;
  left: 3px;
  width: 2px;
}

.dash-workspace-split.splitpanes--horizontal > .splitpanes__splitter::after {
  left: 6px;
  right: 6px;
  top: 3px;
  height: 2px;
}

.dash-workspace-split > .splitpanes__splitter:hover::after,
.dash-workspace-split > .splitpanes__splitter:active::after {
  background: var(--primary);
}

.dash-workspace-split > .splitpanes__pane {
  overflow: hidden;
}
</style>
