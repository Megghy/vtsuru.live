<script setup lang="ts">
import {
  Columns3,
  Eye,
  EyeOff,
  Flame,
  Gift,
  Layers,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Music2,
  Pause,
  Play,
  Rows3,
  Sparkles,
  ThumbsUp,
  Trash2,
  Unlock,
  Users,
  Wallet,
} from 'lucide-vue-next'
import { nanoid } from 'nanoid'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'

import type { EventModel } from '@/api/client-types'
import { EventDataTypes, GuardLevel } from '@/api/generated/model'
import ClientDanmakuItem from '@/apps/client/components/danmaku/ClientDanmakuItem.vue'
import type { DanmakuWindowBCData, DanmakuWindowSettings, LiveStatsData } from '@/apps/client/store/useDanmakuWindow'
import { DANMAKU_WINDOW_BROADCAST_CHANNEL } from '@/apps/client/store/useDanmakuWindow'
import type { OverlayLogicalRect } from '@/apps/client/utils/overlayWindow'
import { resolveFontFamilyCss, useGoogleFont } from '@/shared/fonts/googleFonts'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Spin } from '@/shared/ui/spin'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { postBroadcastMessage } from '@/shared/utils/broadcastChannel'
import { getDanmakuWindowFilterType, removeDeletedSuperChats } from '@/shared/utils/danmakuWindowEvents'

import {
  computeRecentActivityStats,
  type DanmakuChannelKey,
  type DanmakuViewMode,
  formatCompactCount,
  formatCompactIncome,
  isHighlightEvent,
  isRequestOrQuestionEvent,
  useDanmakuWindowLayout,
} from './danmakuWindowLayout'

type TempDanmakuType = EventModel & {
  randomId: string
  disappearAt?: number
  timestamp: number
}

interface ChannelMeta {
  key: DanmakuChannelKey
  label: string
  shortLabel: string
  emptyText: string
}

const CHANNEL_META: Record<DanmakuChannelKey, ChannelMeta> = {
  all: {
    key: 'all',
    label: '全部互动',
    shortLabel: '全部',
    emptyText: '等待弹幕进入',
  },
  highlight: {
    key: 'highlight',
    label: '重点礼遇',
    shortLabel: '礼遇',
    emptyText: '暂无礼物、SC 或上舰',
  },
  request: {
    key: 'request',
    label: '点播与提问',
    shortLabel: '点播',
    emptyText: '等待点歌、排队或提问',
  },
}

const VIEW_MODE_BUTTONS: ReadonlyArray<{ value: DanmakuViewMode; label: string }> = [
  { value: 'single', label: '单栏经典' },
  { value: 'tabs', label: '多标签页' },
  { value: 'split', label: '副屏三栏' },
]

let bc: BroadcastChannel | undefined
let checkInterval: ReturnType<typeof setInterval> | undefined
let statusBarObserver: ResizeObserver | undefined
let lastReportedHotzoneKey = ''

const statusBarRef = ref<HTMLElement | null>(null)
const headerControlsRef = ref<HTMLElement | null>(null)
const setting = ref<DanmakuWindowSettings>()
const { layout } = useDanmakuWindowLayout('window')

const allList = ref<TempDanmakuType[]>([])
const highlightList = ref<TempDanmakuType[]>([])
const requestList = ref<TempDanmakuType[]>([])
const pendingBatch = ref<TempDanmakuType[]>([])
const isUpdateScheduled = ref(false)
const activityTick = ref(Date.now())

const activeTab = ref<DanmakuChannelKey>('all')
const unreadTabs = reactive<Record<DanmakuChannelKey, number>>({
  all: 0,
  highlight: 0,
  request: 0,
})
const pausedChannels = reactive<Record<DanmakuChannelKey, boolean>>({
  all: false,
  highlight: false,
  request: false,
})
const pendingChannels = reactive<Record<DanmakuChannelKey, TempDanmakuType[]>>({
  all: [],
  highlight: [],
  request: [],
})

const maxItems = computed(() => Math.max(10, setting.value?.maxDanmakuCount || 50))
const maxSecondaryItems = computed(() => Math.max(20, maxItems.value))

const liveStats = ref<LiveStatsData>({
  watchedCount: 0,
  likeCount: 0,
  totalIncome: 0,
  onlineCount: 0,
  popularity: null,
})

const showDanmakuStream = computed(() => layout.value.showDanmakuStream !== false)
const showHighlightZone = computed(() => layout.value.showHighlightZone !== false)
const showOnlineBar = computed(() => layout.value.showOnlineBar !== false)
const isCompactHeader = computed(() => layout.value.compactHeader)
const currentViewMode = computed<DanmakuViewMode>(() => layout.value.viewMode || 'single')
const currentSkin = computed(() => layout.value.windowSkin || 'capsule')

const recentActivity = computed(() => computeRecentActivityStats(allList.value, activityTick.value))

const streamOnlyList = computed(() => allList.value.filter((item) => !isHighlightEvent(item)))
const recentHighlightStrip = computed(() => highlightList.value.slice(0, 4))

const hasVisibleStats = computed(() => {
  if (!setting.value || !showOnlineBar.value) return false
  const s = setting.value
  return (
    s.showWatchedCount !== false ||
    s.showLikeCount !== false ||
    s.showIncome !== false ||
    s.showOnlineCount !== false
  )
})

const showStatsRow = computed(() => {
  if (!setting.value) return false
  return setting.value.showStatusBar !== false && hasVisibleStats.value
})

const availableChannels = computed<DanmakuChannelKey[]>(() => {
  const keys: DanmakuChannelKey[] = []
  if (showDanmakuStream.value) keys.push('all')
  if (showHighlightZone.value) keys.push('highlight')
  if (showDanmakuStream.value) keys.push('request')
  return keys
})

const singleModeItems = computed(() => {
  if (showDanmakuStream.value && showHighlightZone.value) return allList.value
  if (showHighlightZone.value) return highlightList.value
  if (showDanmakuStream.value) return streamOnlyList.value
  return []
})

const hasAnyItems = computed(
  () => allList.value.length > 0 || highlightList.value.length > 0 || requestList.value.length > 0,
)

const isBothZonesHidden = computed(() => !showDanmakuStream.value && !showHighlightZone.value)

const shouldStayVisible = computed(
  () =>
    hasAnyItems.value ||
    showStatsRow.value ||
    currentViewMode.value !== 'single' ||
    isBothZonesHidden.value ||
    setting.value?.interactive === true,
)

const splitGridStyle = computed(() => {
  const count = availableChannels.value.length
  if (count === 3) return { gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1fr)' }
  if (count === 2) return { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }
  return { gridTemplateColumns: 'minmax(0, 1fr)' }
})

const onlineDisplayText = computed(() => {
  if (liveStats.value.onlineCount > 0) {
    return isCompactHeader.value
      ? formatCompactCount(liveStats.value.onlineCount)
      : `${formatCompactCount(liveStats.value.onlineCount)} 在线`
  }
  const active = recentActivity.value.activeAudienceCount
  return isCompactHeader.value ? formatCompactCount(active) : `${formatCompactCount(active)} 活跃`
})

const onlineTooltipText = computed(() => {
  if (liveStats.value.onlineCount > 0) {
    const pop = liveStats.value.popularity ? ` · 人气 ${formatCompactCount(liveStats.value.popularity)}` : ''
    return `在线高能观众：${liveStats.value.onlineCount}${pop}`
  }
  return `暂未获取官方在线数，近 10 分钟活跃 ${recentActivity.value.activeAudienceCount} 人 · 互动 ${recentActivity.value.interactionCount} 次`
})

watch(
  availableChannels,
  (channels) => {
    if (channels.length > 0 && !channels.includes(activeTab.value)) {
      activeTab.value = channels[0]
      unreadTabs[activeTab.value] = 0
    }
  },
  { immediate: true },
)

watch(activeTab, (nextTab) => {
  unreadTabs[nextTab] = 0
})

watch(
  () => [layout.value.compactHeader, layout.value.viewMode, layout.value.showOnlineBar, layout.value.windowSkin],
  () => {
    scheduleHotzoneReport(true)
  },
)

function getChannelItems(key: DanmakuChannelKey): TempDanmakuType[] {
  if (key === 'highlight') return highlightList.value
  if (key === 'request') return requestList.value
  return allList.value
}

function getChannelRef(key: DanmakuChannelKey) {
  if (key === 'highlight') return highlightList
  if (key === 'request') return requestList
  return allList
}

function getChannelLimit(key: DanmakuChannelKey): number {
  return key === 'all' ? maxItems.value : maxSecondaryItems.value
}

function toggleInteractive() {
  if (!bc) return
  postBroadcastMessage(bc, {
    type: 'toggle-interactive',
  })
}

function setViewMode(mode: DanmakuViewMode) {
  layout.value.viewMode = mode
  if (mode === 'tabs') {
    unreadTabs[activeTab.value] = 0
  }
}

function toggleCompactHeader() {
  layout.value.compactHeader = !layout.value.compactHeader
}

function selectTab(tab: DanmakuChannelKey) {
  activeTab.value = tab
  unreadTabs[tab] = 0
}

function toggleChannelPause(key: DanmakuChannelKey) {
  const nextPaused = !pausedChannels[key]
  pausedChannels[key] = nextPaused
  if (!nextPaused && pendingChannels[key].length > 0) {
    const targetRef = getChannelRef(key)
    const queued = pendingChannels[key].splice(0)
    const now = Date.now()
    const valid = queued.filter((item) => !item.disappearAt || item.disappearAt > now)
    if (valid.length > 0) {
      targetRef.value.unshift(...valid)
      const limit = getChannelLimit(key)
      if (targetRef.value.length > limit) {
        targetRef.value.splice(limit)
      }
    }
  }
}

function clearChannel(key: DanmakuChannelKey) {
  const targetRef = getChannelRef(key)
  targetRef.value = []
  pendingChannels[key] = []
  unreadTabs[key] = 0
}

function clearAllStreams() {
  allList.value = []
  highlightList.value = []
  requestList.value = []
  pendingBatch.value = []
  pendingChannels.all = []
  pendingChannels.highlight = []
  pendingChannels.request = []
  unreadTabs.all = 0
  unreadTabs.highlight = 0
  unreadTabs.request = 0
}

function formatHighlightBadge(item: TempDanmakuType): string {
  if (item.type === EventDataTypes.SC) {
    return `SC ¥${formatCompactIncome(item.price || 0)}`
  }
  if (item.type === EventDataTypes.Guard) {
    const label =
      item.guard_level === GuardLevel.Zongdu
        ? '总督'
        : item.guard_level === GuardLevel.Tidu
          ? '提督'
          : '舰长'
    return item.num && item.num > 1 ? `${label} x${item.num}` : label
  }
  const priceText = item.price && item.price > 0 ? ` ¥${formatCompactIncome(item.price)}` : ''
  return `${item.msg || '礼物'}${item.num && item.num > 1 ? ` x${item.num}` : ''}${priceText}`
}

function formatUnreadCount(count: number): string {
  return count > 99 ? '99+' : String(count)
}

const HOTZONE_PADDING_PX = 4

function reportInteractiveHotzone(force = false) {
  if (!bc) return
  const el = headerControlsRef.value
  let rects: OverlayLogicalRect[] = []
  if (el) {
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      const x = Math.max(0, Math.floor(rect.left - HOTZONE_PADDING_PX))
      const y = Math.max(0, Math.floor(rect.top - HOTZONE_PADDING_PX))
      const width = Math.ceil(rect.width + HOTZONE_PADDING_PX * 2)
      const height = Math.ceil(rect.height + HOTZONE_PADDING_PX * 2)
      rects = [{ x, y, width, height }]
    }
  }
  const key = rects.map((r) => `${r.x},${r.y},${r.width},${r.height}`).join('|')
  if (!force && key === lastReportedHotzoneKey) return
  lastReportedHotzoneKey = key
  postBroadcastMessage(bc, {
    type: 'interactive-rects',
    data: rects,
  } satisfies DanmakuWindowBCData)
}

function scheduleHotzoneReport(force = false) {
  void nextTick(() => {
    requestAnimationFrame(() => reportInteractiveHotzone(force))
  })
}

useGoogleFont(computed(() => setting.value?.fontFamily || undefined))

function updateCssVariables() {
  if (!setting.value) return

  const root = document.documentElement
  root.style.setProperty('--dw-direction', setting.value.reverseOrder ? 'column-reverse' : 'column')
  root.style.setProperty('--dw-enter-offset-y', setting.value.reverseOrder ? '8px' : '-8px')
  root.style.setProperty('--dw-leave-offset-y', setting.value.reverseOrder ? '-8px' : '8px')
  root.style.setProperty('--dw-enter-offset-x', '18px')
  root.style.setProperty('--dw-leave-offset-x', '14px')

  root.style.setProperty('--dw-bg-color', setting.value.backgroundColor || 'rgba(0,0,0,0.6)')
  root.style.setProperty('--dw-window-bg-color', setting.value.windowBackgroundColor || 'transparent')
  root.style.setProperty('--dw-text-color', setting.value.textColor || '#ffffff')

  root.style.setProperty('--dw-border-radius', `${setting.value.borderRadius ?? 8}px`)
  root.style.setProperty('--dw-opacity', `${setting.value.opacity ?? 1}`)
  root.style.setProperty('--dw-font-size', `${setting.value.fontSize || 14}px`)
  root.style.setProperty(
    '--dw-font-family',
    setting.value.fontFamily ? resolveFontFamilyCss(setting.value.fontFamily) : 'inherit',
  )
  root.style.setProperty('--dw-avatar-size', `${(setting.value.fontSize || 14) + 6}px`)
  root.style.setProperty('--dw-emoji-size', `${(setting.value.fontSize || 14) + 10}px`)
  root.style.setProperty('--dw-item-spacing', `${setting.value.itemSpacing ?? 5}px`)

  root.style.setProperty('--dw-animation-duration', `${setting.value.animationDuration || 300}ms`)
  root.style.setProperty('--dw-shadow', setting.value.enableShadow ? `0 0 10px ${setting.value.shadowColor}` : 'none')

  if (setting.value.enableAnimation === false) {
    root.setAttribute('data-animation-disabled', 'true')
  } else {
    root.removeAttribute('data-animation-disabled')
  }
}

function appendToChannel(key: DanmakuChannelKey, items: TempDanmakuType[]) {
  if (items.length === 0) return
  if (pausedChannels[key]) {
    pendingChannels[key].unshift(...items)
    const cap = getChannelLimit(key) * 2
    if (pendingChannels[key].length > cap) {
      pendingChannels[key].splice(cap)
    }
  } else {
    const targetRef = getChannelRef(key)
    targetRef.value.unshift(...items)
    const limit = getChannelLimit(key)
    if (targetRef.value.length > limit) {
      targetRef.value.splice(limit)
    }
  }
  if (currentViewMode.value === 'tabs' && activeTab.value !== key) {
    unreadTabs[key] += items.length
  }
}

function processBatchUpdate() {
  if (pendingBatch.value.length === 0) {
    isUpdateScheduled.value = false
    return
  }

  const batch = pendingBatch.value.toReversed()
  pendingBatch.value = []

  const highlights = batch.filter((item) => isHighlightEvent(item))
  const requests = batch.filter((item) => isRequestOrQuestionEvent(item))

  appendToChannel('all', batch)
  if (highlights.length > 0) appendToChannel('highlight', highlights)
  if (requests.length > 0) appendToChannel('request', requests)

  activityTick.value = Date.now()
  isUpdateScheduled.value = false
}

function scheduleBatchUpdate() {
  if (!isUpdateScheduled.value) {
    isUpdateScheduled.value = true
    requestAnimationFrame(processBatchUpdate)
  }
}

function addDanmaku(data: EventModel) {
  if (!setting.value) return

  if (data.type === EventDataTypes.SCDel) {
    allList.value = removeDeletedSuperChats(allList.value, data)
    highlightList.value = removeDeletedSuperChats(highlightList.value, data)
    requestList.value = removeDeletedSuperChats(requestList.value, data)
    pendingBatch.value = removeDeletedSuperChats(pendingBatch.value, data)
    pendingChannels.all = removeDeletedSuperChats(pendingChannels.all, data)
    pendingChannels.highlight = removeDeletedSuperChats(pendingChannels.highlight, data)
    pendingChannels.request = removeDeletedSuperChats(pendingChannels.request, data)
    return
  }

  const typeStr = getDanmakuWindowFilterType(data.type)
  if (!typeStr || !setting.value.filterTypes.includes(typeStr)) {
    return
  }

  const now = Date.now()
  const disappearAt = setting.value.autoDisappearTime > 0 ? now + setting.value.autoDisappearTime * 1000 : undefined

  pendingBatch.value.push({
    ...data,
    randomId: nanoid(),
    disappearAt,
    timestamp: now,
  })
  scheduleBatchUpdate()
}

function checkAndRemoveExpiredDanmaku() {
  activityTick.value = Date.now()
  if (!setting.value || setting.value.autoDisappearTime <= 0) return

  const now = activityTick.value
  const keep = (item: TempDanmakuType) => !item.disappearAt || item.disappearAt > now
  if (allList.value.length > 0) allList.value = allList.value.filter(keep)
  if (highlightList.value.length > 0) highlightList.value = highlightList.value.filter(keep)
  if (requestList.value.length > 0) requestList.value = requestList.value.filter(keep)
}

onMounted(() => {
  bc = new BroadcastChannel(DANMAKU_WINDOW_BROADCAST_CHANNEL)
  postBroadcastMessage(bc, {
    type: 'window-ready',
  })
  bc.onmessage = (event) => {
    const data = event.data as DanmakuWindowBCData
    switch (data.type) {
      case 'danmaku':
      case 'test-danmaku':
        addDanmaku(data.data)
        break
      case 'update-setting':
        setting.value = data.data
        updateCssVariables()
        scheduleHotzoneReport()
        break
      case 'live-stats':
        liveStats.value = { ...data.data }
        scheduleHotzoneReport()
        break
      case 'clear-danmaku':
        clearAllStreams()
        break
      case 'request-hotzone':
        scheduleHotzoneReport(true)
        break
    }
  }

  updateCssVariables()
  window.addEventListener('resize', onWindowResize)
  checkInterval = setInterval(checkAndRemoveExpiredDanmaku, 1000)
})

function onWindowResize() {
  scheduleHotzoneReport()
}

watch([statusBarRef, headerControlsRef], ([statusEl]) => {
  statusBarObserver?.disconnect()
  statusBarObserver = undefined
  if (statusEl && typeof ResizeObserver !== 'undefined') {
    statusBarObserver = new ResizeObserver(() => scheduleHotzoneReport())
    statusBarObserver.observe(statusEl)
  }
  scheduleHotzoneReport(true)
})

onUnmounted(() => {
  window.removeEventListener('resize', onWindowResize)
  statusBarObserver?.disconnect()
  statusBarObserver = undefined
  if (bc) {
    postBroadcastMessage(bc, { type: 'interactive-rects', data: [] } satisfies DanmakuWindowBCData)
    bc.close()
    bc = undefined
  }
  if (checkInterval) {
    clearInterval(checkInterval)
    checkInterval = undefined
  }
})

watch(
  () => setting.value,
  () => {
    updateCssVariables()
  },
  { deep: true },
)
</script>

<template>
  <div
    v-if="!setting"
    class="flex-center w-full h-full"
  >
    <Spin size="medium" />
  </div>

  <div
    v-else
    class="danmaku-window"
    :class="{
      'is-visible': shouldStayVisible,
      'is-compact-header': isCompactHeader,
      'has-status-bar': showStatsRow,
      'is-split-mode': currentViewMode === 'split',
    }"
    :data-skin="currentSkin"
  >
    <div class="danmaku-window-bg" />

    <!-- 顶部实时数据状态栏 + 快捷控制 -->
    <div
      v-if="showStatsRow"
      ref="statusBarRef"
      class="danmaku-status-bar"
      :class="{ 'is-compact': isCompactHeader }"
    >
      <div class="danmaku-status-items">
        <SimpleTooltip
          v-if="setting.showWatchedCount !== false"
          content="累计观看人次"
          side="bottom"
        >
          <div class="status-pill">
            <Eye class="status-icon size-3.5" />
            <span class="status-value tabular-nums">{{
              liveStats.watchedText || formatCompactCount(liveStats.watchedCount)
            }}</span>
          </div>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="setting.showLikeCount !== false"
          content="本场累计点赞数"
          side="bottom"
        >
          <div class="status-pill">
            <ThumbsUp class="status-icon size-3.5" />
            <span class="status-value tabular-nums">{{ formatCompactCount(liveStats.likeCount) }}</span>
          </div>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="setting.showIncome !== false"
          :content="
            setting.hideIncomeAmount ? '本场收益（已脱敏隐藏）' : `本场收益：¥${liveStats.totalIncome.toFixed(1)}`
          "
          side="bottom"
        >
          <div class="status-pill">
            <Wallet class="status-icon size-3.5" />
            <span class="status-value tabular-nums"
              >¥{{ setting.hideIncomeAmount ? '***' : formatCompactIncome(liveStats.totalIncome) }}</span
            >
          </div>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="setting.showOnlineCount !== false"
          :content="onlineTooltipText"
          side="bottom"
        >
          <div class="status-pill">
            <Users class="status-icon size-3.5" />
            <span class="status-value tabular-nums">{{ onlineDisplayText }}</span>
          </div>
        </SimpleTooltip>

        <SimpleTooltip
          v-if="!isCompactHeader && liveStats.popularity && liveStats.popularity > 0"
          :content="`直播间热度：${liveStats.popularity.toLocaleString()}`"
          side="bottom"
        >
          <div class="status-pill">
            <Flame class="status-icon size-3.5" />
            <span class="status-value tabular-nums">{{ formatCompactCount(liveStats.popularity) }}</span>
          </div>
        </SimpleTooltip>
      </div>

      <!-- 快捷视图切换 / 紧凑头部 / 穿透锁控制区（整体上报热区） -->
      <div
        ref="headerControlsRef"
        class="header-controls"
      >
        <div class="mode-switch-group">
          <SimpleTooltip
            v-for="mode in VIEW_MODE_BUTTONS"
            :key="mode.value"
            :content="mode.label"
            side="bottom"
          >
            <Button
              variant="ghost"
              size="icon-xs"
              class="status-mini-btn"
              :class="{ 'is-active': currentViewMode === mode.value }"
              :aria-label="`切换到${mode.label}`"
              @click="setViewMode(mode.value)"
            >
              <Rows3
                v-if="mode.value === 'single'"
                class="size-3"
              />
              <Layers
                v-else-if="mode.value === 'tabs'"
                class="size-3"
              />
              <Columns3
                v-else
                class="size-3"
              />
            </Button>
          </SimpleTooltip>
        </div>

        <SimpleTooltip
          :content="isCompactHeader ? '展开头部状态栏' : '切换紧凑头部'"
          side="bottom"
        >
          <Button
            variant="ghost"
            size="icon-xs"
            class="status-mini-btn"
            :class="{ 'is-active': isCompactHeader }"
            :aria-label="isCompactHeader ? '展开头部状态栏' : '切换紧凑头部'"
            @click="toggleCompactHeader"
          >
            <Maximize2
              v-if="isCompactHeader"
              class="size-3"
            />
            <Minimize2
              v-else
              class="size-3"
            />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip
          :content="setting.interactive ? '鼠标穿透已开启（点击解锁）' : '点击开启鼠标穿透（锁定浮窗）'"
          side="bottom"
          align="end"
        >
          <Button
            variant="ghost"
            size="icon-xs"
            class="status-mini-btn"
            :class="{ 'is-locked': setting.interactive }"
            :aria-label="setting.interactive ? '鼠标穿透：已开启（点击关闭穿透）' : '鼠标穿透：已关闭（点击开启穿透）'"
            @click="toggleInteractive"
          >
            <Lock
              v-if="setting.interactive"
              class="size-3"
            />
            <Unlock
              v-else
              class="size-3"
            />
          </Button>
        </SimpleTooltip>
      </div>
    </div>

    <!-- 隐藏状态条时保留角落极简控制胶囊 -->
    <div
      v-else
      class="floating-corner-bar"
      :class="{ 'is-visible': setting.interactive || currentViewMode !== 'single' }"
    >
      <div
        ref="headerControlsRef"
        class="header-controls corner-pill"
      >
        <SimpleTooltip
          v-for="mode in VIEW_MODE_BUTTONS"
          :key="mode.value"
          :content="mode.label"
          side="bottom"
        >
          <Button
            variant="ghost"
            size="icon-xs"
            class="status-mini-btn"
            :class="{ 'is-active': currentViewMode === mode.value }"
            :aria-label="`切换到${mode.label}`"
            @click="setViewMode(mode.value)"
          >
            <Rows3
              v-if="mode.value === 'single'"
              class="size-3"
            />
            <Layers
              v-else-if="mode.value === 'tabs'"
              class="size-3"
            />
            <Columns3
              v-else
              class="size-3"
            />
          </Button>
        </SimpleTooltip>

        <SimpleTooltip
          :content="setting.interactive ? '鼠标穿透已开启（点击解锁）' : '点击开启鼠标穿透（锁定浮窗）'"
          side="bottom"
          align="end"
        >
          <Button
            variant="ghost"
            size="icon-xs"
            class="status-mini-btn"
            :class="{ 'is-locked': setting.interactive }"
            :aria-label="setting.interactive ? '鼠标穿透：已开启（点击关闭穿透）' : '鼠标穿透：已关闭（点击开启穿透）'"
            @click="toggleInteractive"
          >
            <Lock
              v-if="setting.interactive"
              class="size-3"
            />
            <Unlock
              v-else
              class="size-3"
            />
          </Button>
        </SimpleTooltip>
      </div>
    </div>

    <!-- 两个主内容区均关闭时的提示 -->
    <div
      v-if="isBothZonesHidden"
      class="empty-zone-state"
    >
      <EyeOff class="size-4 opacity-70" />
      <span>已隐藏弹幕流与重点礼遇区</span>
    </div>

    <!-- 模式一：单栏经典 -->
    <template v-else-if="currentViewMode === 'single'">
      <div
        v-if="showHighlightZone && showDanmakuStream && recentHighlightStrip.length > 0"
        class="highlight-strip no-scrollbar"
      >
        <div class="highlight-strip-label">
          <Sparkles class="size-3 shrink-0" />
          <span>礼遇</span>
        </div>
        <div class="highlight-strip-items">
          <div
            v-for="item in recentHighlightStrip"
            :key="item.randomId"
            class="highlight-chip"
            :data-highlight-type="item.type"
          >
            <span class="highlight-chip-name">{{ item.uname }}</span>
            <span class="highlight-chip-detail tabular-nums">{{ formatHighlightBadge(item) }}</span>
          </div>
        </div>
      </div>

      <div class="danmaku-list scrollbar-thin">
        <TransitionGroup
          name="danmaku-list"
          appear
          tag="div"
          class="danmaku-list-container"
        >
          <div
            v-for="item in singleModeItems"
            :key="item.randomId"
            class="danmaku-item"
            :data-type="item.type"
          >
            <ClientDanmakuItem
              :item="item"
              :setting="setting"
            />
          </div>
        </TransitionGroup>
      </div>
    </template>

    <!-- 模式二：多标签页（全部互动 / 重点礼遇 / 点播与提问，带未读角标） -->
    <template v-else-if="currentViewMode === 'tabs'">
      <div class="tabs-bar">
        <div class="tabs-bar-list">
          <button
            v-for="key in availableChannels"
            :key="key"
            type="button"
            class="dw-tab-btn"
            :class="{ 'is-active': activeTab === key }"
            @click="selectTab(key)"
          >
            <MessageSquare
              v-if="key === 'all'"
              class="size-3 shrink-0"
            />
            <Gift
              v-else-if="key === 'highlight'"
              class="size-3 shrink-0"
            />
            <Music2
              v-else
              class="size-3 shrink-0"
            />
            <span>{{ isCompactHeader ? CHANNEL_META[key].shortLabel : CHANNEL_META[key].label }}</span>
            <Badge
              v-if="unreadTabs[key] > 0 && activeTab !== key"
              variant="default"
              size="xs"
              class="tabular-nums px-1.5"
            >
              {{ formatUnreadCount(unreadTabs[key]) }}
            </Badge>
          </button>
        </div>

        <div class="tabs-bar-actions">
          <SimpleTooltip
            :content="pausedChannels[activeTab] ? '恢复滚动并同步暂存消息' : '暂停滚动'"
            side="bottom"
          >
            <Button
              variant="ghost"
              size="icon-xs"
              class="status-mini-btn"
              :class="{ 'is-paused': pausedChannels[activeTab] }"
              :aria-label="pausedChannels[activeTab] ? '恢复滚动' : '暂停滚动'"
              @click="toggleChannelPause(activeTab)"
            >
              <Play
                v-if="pausedChannels[activeTab]"
                class="size-3"
              />
              <Pause
                v-else
                class="size-3"
              />
            </Button>
          </SimpleTooltip>
          <span
            v-if="pausedChannels[activeTab] && pendingChannels[activeTab].length > 0"
            class="pending-pill tabular-nums"
          >
            +{{ pendingChannels[activeTab].length }}
          </span>
          <SimpleTooltip
            content="清空当前标签页"
            side="bottom"
          >
            <Button
              variant="ghost"
              size="icon-xs"
              class="status-mini-btn"
              aria-label="清空当前标签页"
              @click="clearChannel(activeTab)"
            >
              <Trash2 class="size-3" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div class="danmaku-list is-scrollable scrollbar-thin">
        <div
          v-if="getChannelItems(activeTab).length === 0"
          class="empty-column-state"
        >
          <MessageSquare
            v-if="activeTab === 'all'"
            class="size-4 opacity-60"
          />
          <Gift
            v-else-if="activeTab === 'highlight'"
            class="size-4 opacity-60"
          />
          <Music2
            v-else
            class="size-4 opacity-60"
          />
          <span>{{ CHANNEL_META[activeTab].emptyText }}</span>
        </div>
        <TransitionGroup
          v-else
          name="danmaku-list"
          appear
          tag="div"
          class="danmaku-list-container"
        >
          <div
            v-for="item in getChannelItems(activeTab)"
            :key="item.randomId"
            class="danmaku-item"
            :data-type="item.type"
          >
            <ClientDanmakuItem
              :item="item"
              :setting="setting"
            />
          </div>
        </TransitionGroup>
      </div>
    </template>

    <!-- 模式三：副屏三栏并排 -->
    <div
      v-else
      class="split-board"
      :style="splitGridStyle"
    >
      <section
        v-for="key in availableChannels"
        :key="key"
        class="split-column"
      >
        <header class="split-column-header">
          <div class="split-column-title">
            <MessageSquare
              v-if="key === 'all'"
              class="size-3.5 shrink-0 opacity-85"
            />
            <Gift
              v-else-if="key === 'highlight'"
              class="size-3.5 shrink-0 opacity-85"
            />
            <Music2
              v-else
              class="size-3.5 shrink-0 opacity-85"
            />
            <span class="truncate">{{ CHANNEL_META[key].label }}</span>
            <span class="split-column-count tabular-nums">{{ getChannelItems(key).length }}</span>
          </div>

          <div class="split-column-actions">
            <span
              v-if="pausedChannels[key] && pendingChannels[key].length > 0"
              class="pending-pill tabular-nums"
            >
              +{{ pendingChannels[key].length }}
            </span>
            <SimpleTooltip
              :content="pausedChannels[key] ? '恢复此栏滚动' : '暂停此栏滚动'"
              side="bottom"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                class="status-mini-btn"
                :class="{ 'is-paused': pausedChannels[key] }"
                :aria-label="pausedChannels[key] ? `恢复${CHANNEL_META[key].label}滚动` : `暂停${CHANNEL_META[key].label}滚动`"
                @click="toggleChannelPause(key)"
              >
                <Play
                  v-if="pausedChannels[key]"
                  class="size-3"
                />
                <Pause
                  v-else
                  class="size-3"
                />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip
              :content="`清空${CHANNEL_META[key].label}`"
              side="bottom"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                class="status-mini-btn"
                :aria-label="`清空${CHANNEL_META[key].label}`"
                @click="clearChannel(key)"
              >
                <Trash2 class="size-3" />
              </Button>
            </SimpleTooltip>
          </div>
        </header>

        <div class="split-column-body scrollbar-thin">
          <div
            v-if="getChannelItems(key).length === 0"
            class="empty-column-state"
          >
            <span>{{ CHANNEL_META[key].emptyText }}</span>
          </div>
          <TransitionGroup
            v-else
            name="danmaku-list"
            appear
            tag="div"
            class="danmaku-list-container"
          >
            <div
              v-for="item in getChannelItems(key)"
              :key="item.randomId"
              class="danmaku-item"
              :data-type="item.type"
            >
              <ClientDanmakuItem
                :item="item"
                :setting="setting"
              />
            </div>
          </TransitionGroup>
        </div>
      </section>
    </div>
  </div>
</template>

<style>
html,
body {
  height: 100%;
  overflow: hidden;
}

:root {
  --dw-bg-color: rgba(0, 0, 0, 0.6);
  --dw-window-bg-color: transparent;
  --dw-text-color: #ffffff;
  --dw-border-radius: 8px;
  --dw-opacity: 1;
  --dw-item-bg: color-mix(in srgb, var(--dw-bg-color) calc(var(--dw-opacity) * 100%), transparent);
  --dw-font-size: 14px;
  --dw-avatar-size: 20px;
  --dw-emoji-size: 24px;
  --dw-item-spacing: 5px;
  --dw-animation-duration: 300ms;
  --dw-enter-offset-x: 18px;
  --dw-enter-offset-y: -8px;
  --dw-leave-offset-x: 14px;
  --dw-leave-offset-y: 8px;
  --dw-shadow: none;
}

.danmaku-window {
  position: relative;
  display: flex;
  flex-direction: column;
  -webkit-app-region: drag;
  overflow: hidden;
  width: 100%;
  height: 100%;
  border-radius: var(--dw-border-radius, 8px);
  color: var(--dw-text-color);
  font-size: var(--dw-font-size);
  font-family: var(--dw-font-family, inherit);
  box-shadow: var(--dw-shadow);
  box-sizing: border-box;
  transition: opacity 0.2s ease;
}

.danmaku-window:not(.is-visible) {
  opacity: 0;
}

.danmaku-window-bg {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-color: var(--dw-window-bg-color, transparent);
  pointer-events: none;
}

/* 窗口外观皮肤 */
.danmaku-window[data-skin='capsule'] {
  border-radius: max(14px, var(--dw-border-radius, 8px));
}

.danmaku-window[data-skin='capsule'] .danmaku-status-bar,
.danmaku-window[data-skin='capsule'] .tabs-bar {
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.danmaku-window[data-skin='capsule'] .danmaku-status-bar.is-compact {
  border-radius: 999px;
}

.danmaku-window[data-skin='capsule'] .split-column,
.danmaku-window[data-skin='capsule'] .highlight-strip {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.danmaku-window[data-skin='sharp'] {
  border-radius: 3px;
}

.danmaku-window[data-skin='sharp'] .danmaku-status-bar,
.danmaku-window[data-skin='sharp'] .highlight-strip,
.danmaku-window[data-skin='sharp'] .tabs-bar,
.danmaku-window[data-skin='sharp'] .split-column {
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: none;
}

.danmaku-window[data-skin='minimal'] {
  border-radius: 0;
  box-shadow: none;
}

.danmaku-window[data-skin='minimal'] .danmaku-status-bar,
.danmaku-window[data-skin='minimal'] .tabs-bar,
.danmaku-window[data-skin='minimal'] .split-column,
.danmaku-window[data-skin='minimal'] .highlight-strip {
  background: rgba(0, 0, 0, 0.22);
  border: none;
  box-shadow: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.danmaku-window[data-skin='minimal'] .split-column + .split-column {
  border-left: 1px solid rgba(255, 255, 255, 0.12);
}

.danmaku-status-bar {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  margin: 6px 8px 2px 8px;
  background: var(--dw-item-bg, rgba(0, 0, 0, 0.6));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-radius: calc(var(--dw-border-radius, 8px) * 0.75 + 2px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  font-size: calc(var(--dw-font-size, 14px) * 0.85);
  line-height: 1.2;
  color: var(--dw-text-color, #ffffff);
  user-select: none;
  -webkit-app-region: drag;
  box-sizing: border-box;
  flex-shrink: 0;
}

.danmaku-status-bar.is-compact {
  padding: 3px 8px;
  margin: 4px 6px 2px 6px;
  gap: 6px;
  font-size: calc(var(--dw-font-size, 14px) * 0.78);
}

.danmaku-status-items {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  min-width: 0;
}

.danmaku-status-bar.is-compact .danmaku-status-items {
  gap: 8px;
  flex-wrap: nowrap;
  overflow: hidden;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  opacity: 0.92;
  white-space: nowrap;
  -webkit-app-region: no-drag;
}

.status-icon {
  opacity: 0.85;
  flex-shrink: 0;
}

.status-value {
  font-weight: 500;
  letter-spacing: 0.2px;
}

.header-controls {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

.mode-switch-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.08);
}

.floating-corner-bar {
  position: relative;
  z-index: 3;
  display: flex;
  justify-content: flex-end;
  padding: 4px 6px 0 6px;
  flex-shrink: 0;
  opacity: 0.45;
  transition: opacity 0.2s ease;
}

.floating-corner-bar:hover,
.floating-corner-bar.is-visible {
  opacity: 1;
}

.corner-pill {
  padding: 2px 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(6px);
}

.status-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 5px;
  border: none;
  background: rgba(255, 255, 255, 0.1);
  color: inherit;
  cursor: pointer;
  opacity: 0.78;
  transition: opacity 0.15s ease, background-color 0.15s ease, color 0.15s ease;
  -webkit-app-region: no-drag;
}

.status-mini-btn:hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.22);
}

.status-mini-btn.is-active {
  background: rgba(255, 255, 255, 0.26);
  opacity: 1;
}

.status-mini-btn.is-locked {
  background: rgba(96, 165, 250, 0.28);
  color: #60a5fa;
  opacity: 1;
}

.status-mini-btn.is-paused {
  background: rgba(245, 158, 11, 0.28);
  color: #fbbf24;
  opacity: 1;
}

.pending-pill {
  display: inline-flex;
  align-items: center;
  padding: 0 5px;
  height: 18px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.25);
  color: #fbbf24;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

/* 重点礼遇条 */
.highlight-strip {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 8px 0 8px;
  padding: 4px 8px;
  background: var(--dw-item-bg, rgba(0, 0, 0, 0.52));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  font-size: calc(var(--dw-font-size, 14px) * 0.8);
  overflow-x: auto;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

.highlight-strip-label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-weight: 600;
  color: #fbbf24;
  flex-shrink: 0;
}

.highlight-strip-items {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.highlight-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  white-space: nowrap;
  flex-shrink: 0;
}

.highlight-chip[data-highlight-type='1'] {
  background: rgba(245, 158, 11, 0.24);
}

.highlight-chip[data-highlight-type='0'] {
  background: rgba(168, 85, 247, 0.26);
}

.highlight-chip-name {
  font-weight: 600;
  max-width: 84px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.highlight-chip-detail {
  opacity: 0.9;
}

/* 多标签页 */
.tabs-bar {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin: 4px 8px 0 8px;
  padding: 3px 6px;
  background: var(--dw-item-bg, rgba(0, 0, 0, 0.52));
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

.tabs-bar-list {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow-x: auto;
}

.tabs-bar-actions {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.dw-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: inherit;
  font-size: calc(var(--dw-font-size, 14px) * 0.82);
  font-weight: 500;
  line-height: 1.3;
  white-space: nowrap;
  cursor: pointer;
  opacity: 0.72;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}

.dw-tab-btn:hover {
  opacity: 0.95;
  background: rgba(255, 255, 255, 0.1);
}

.dw-tab-btn.is-active {
  opacity: 1;
  background: rgba(255, 255, 255, 0.22);
}

/* 副屏三栏并排 */
.split-board {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 8px;
  padding: 6px 8px 8px 8px;
  flex: 1;
  min-height: 0;
  box-sizing: border-box;
}

.split-column {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-radius: var(--dw-border-radius, 8px);
}

.split-column-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  font-size: calc(var(--dw-font-size, 14px) * 0.84);
  font-weight: 600;
  flex-shrink: 0;
  -webkit-app-region: no-drag;
}

.split-column-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.split-column-count {
  font-size: 0.85em;
  font-weight: 500;
  opacity: 0.65;
}

.split-column-actions {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.split-column-body {
  flex: 1;
  min-height: 0;
  padding: 6px;
  overflow-y: auto;
  display: flex;
  flex-direction: var(--dw-direction);
  box-sizing: border-box;
  -webkit-app-region: no-drag;
}

/* 弹幕列表 */
.danmaku-list {
  position: relative;
  z-index: 1;
  padding: 8px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: var(--dw-direction);
  box-sizing: border-box;
}

.danmaku-list.is-scrollable {
  overflow-y: auto;
  -webkit-app-region: no-drag;
}

.danmaku-list-container {
  width: 100%;
  display: flex;
  flex-direction: inherit;
  gap: var(--dw-item-spacing);
  position: relative;
  padding-bottom: 8px;
}

.empty-zone-state,
.empty-column-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px;
  font-size: calc(var(--dw-font-size, 14px) * 0.85);
  opacity: 0.7;
  text-align: center;
}

.danmaku-list-move {
  transition: transform var(--dw-animation-duration) cubic-bezier(0.2, 0, 0, 1);
}

.danmaku-list-enter-active {
  transition:
    transform var(--dw-animation-duration) cubic-bezier(0.2, 0, 0, 1),
    opacity calc(var(--dw-animation-duration) * 0.8) cubic-bezier(0.2, 0, 0, 1);
  transition-delay: var(--transition-delay, 0s);
}

.danmaku-list-leave-active {
  transition:
    transform var(--dw-animation-duration) cubic-bezier(0.2, 0, 0, 1),
    opacity calc(var(--dw-animation-duration) * 0.8) cubic-bezier(0.2, 0, 0, 1);
  position: absolute;
  width: 100%;
}

:root[data-animation-disabled='true'] .danmaku-list-move,
:root[data-animation-disabled='true'] .danmaku-list-enter-active,
:root[data-animation-disabled='true'] .danmaku-list-leave-active {
  transition: none !important;
  animation: none !important;
}

.danmaku-list-enter-from,
.danmaku-list-leave-to {
  opacity: 0;
  transform: translate3d(var(--dw-enter-offset-x), var(--dw-enter-offset-y), 0) scale(0.98);
}

.danmaku-list-leave-to {
  transform: translate3d(var(--dw-leave-offset-x), var(--dw-leave-offset-y), 0) scale(0.98);
}

[data-type='3'] {
  --transition-delay: 0ms;
}

[data-type='2'] {
  --transition-delay: 15ms;
}

[data-type='1'] {
  --transition-delay: 25ms;
}

.danmaku-item {
  width: 100%;
  flex-shrink: 0;
  will-change: transform, opacity;
}

@media (prefers-reduced-motion: reduce) {
  .danmaku-list-move,
  .danmaku-list-enter-active,
  .danmaku-list-leave-active {
    transition: none !important;
  }
}
</style>
