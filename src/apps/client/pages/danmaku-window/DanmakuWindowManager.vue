<script setup lang="ts">
import { availableMonitors, currentMonitor, type Monitor } from '@tauri-apps/api/window'
import {
  Columns3,
  Eye,
  EyeOff,
  Filter,
  Gift,
  Layers,
  LayoutGrid,
  MessageSquare,
  Minimize2,
  Monitor as MonitorIcon,
  Palette,
  RefreshCw,
  RotateCcw,
  Rows3,
  Send,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  Users,
  Wallet,
} from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'

import { getClientErrorMessage } from '@/apps/client/utils/clientError'

import ClientPageHeader from '@/apps/client/components/ClientPageHeader.vue'
import { useDanmakuWindow } from '@/apps/client/store/useDanmakuWindow'
import { DEFAULT_OVERLAY_POSITION } from '@/apps/client/utils/overlayWindow'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
import { isTauri } from '@/shared/config'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { useLiveEmoji } from '@/domains/danmaku/useLiveEmoji'

import {
  computeDockPosition,
  DOCK_ANCHOR_OPTIONS,
  type DanmakuDockAnchor,
  type DanmakuViewMode,
  type DanmakuWindowSkin,
  SKIN_OPTIONS,
  useDanmakuWindowLayout,
  VIEW_MODE_OPTIONS,
} from './danmakuWindowLayout'

const danmakuWindow = useDanmakuWindow()
const { layout } = useDanmakuWindowLayout('manager')
const liveEmoji = useLiveEmoji()
const emojiLoading = ref(false)
const isDesktopTauri = isTauri()
const monitors = ref<Monitor[]>([])
const isLoadingMonitors = ref(false)

function getMonitorKey(monitor: Monitor, index: number): string {
  return monitor.name || `monitor-${index}`
}

function getMonitorLabel(monitor: Monitor, index: number): string {
  const name = monitor.name || `显示器 ${index + 1}`
  return `${name} (${monitor.workArea.size.width}×${monitor.workArea.size.height})`
}

const monitorOptions = computed(() =>
  monitors.value.map((monitor, index) => ({
    key: getMonitorKey(monitor, index),
    label: getMonitorLabel(monitor, index),
    monitor,
  })),
)

const activeMonitorOption = computed(() => {
  if (monitorOptions.value.length === 0) return undefined
  if (layout.value.dockMonitorName) {
    const matched = monitorOptions.value.find((item) => item.key === layout.value.dockMonitorName)
    if (matched) return matched
  }
  return monitorOptions.value[0]
})

const selectedMonitorKey = computed({
  get: () => activeMonitorOption.value?.key ?? '',
  set: (value: string) => {
    layout.value.dockMonitorName = value || null
  },
})

const currentViewModeDescription = computed(
  () => VIEW_MODE_OPTIONS.find((item) => item.value === layout.value.viewMode)?.description ?? '',
)

async function refreshMonitors() {
  if (!isDesktopTauri) return
  isLoadingMonitors.value = true
  try {
    const list = await availableMonitors()
    monitors.value = list
    if (list.length > 0 && !layout.value.dockMonitorName) {
      const current = await currentMonitor().catch(() => null)
      const currentIndex = current
        ? list.findIndex(
            (m) =>
              m.name === current.name &&
              m.position.x === current.position.x &&
              m.position.y === current.position.y,
          )
        : 0
      const resolvedIndex = currentIndex >= 0 ? currentIndex : 0
      layout.value.dockMonitorName = getMonitorKey(list[resolvedIndex], resolvedIndex)
    }
  } catch (err) {
    toast.error('获取显示器信息失败', { description: getClientErrorMessage(err, '请稍后重试') })
  } finally {
    isLoadingMonitors.value = false
  }
}

async function applyDockAnchor(anchor: DanmakuDockAnchor) {
  layout.value.dockAnchor = anchor
  const anchorOption = DOCK_ANCHOR_OPTIONS.find((item) => item.value === anchor)
  const label = anchorOption?.label ?? anchor
  const winW = danmakuWindow.danmakuWindowSetting.width || 400
  const winH = danmakuWindow.danmakuWindowSetting.height || 600
  const marginLogical = layout.value.dockMargin ?? 16

  if (isDesktopTauri) {
    if (monitors.value.length === 0) {
      await refreshMonitors()
    }
    const chosen = activeMonitorOption.value?.monitor ?? (await currentMonitor().catch(() => null))
    if (!chosen) {
      toast.warning('未检测到可用显示器，已记录停靠锚点')
      return
    }
    const marginPhysical = Math.round(marginLogical * (chosen.scaleFactor || 1))
    const pos = computeDockPosition(
      {
        x: chosen.workArea.position.x,
        y: chosen.workArea.position.y,
        width: chosen.workArea.size.width,
        height: chosen.workArea.size.height,
      },
      winW,
      winH,
      anchor,
      marginPhysical,
    )
    danmakuWindow.setDanmakuWindowPosition(pos.x, pos.y)
    toast.success(`已停靠至${label} (${pos.x}, ${pos.y})`)
    return
  }

  const availW = typeof window !== 'undefined' ? window.screen?.availWidth || 1920 : 1920
  const availH = typeof window !== 'undefined' ? window.screen?.availHeight || 1080 : 1080
  const pos = computeDockPosition({ x: 0, y: 0, width: availW, height: availH }, winW, winH, anchor, marginLogical)
  danmakuWindow.setDanmakuWindowPosition(pos.x, pos.y)
  toast.success(`已记录${label}锚点（网页预览模式）`)
}

function applyWidthPreset(width: number, mode?: DanmakuViewMode) {
  danmakuWindow.setDanmakuWindowSize(width, danmakuWindow.danmakuWindowSetting.height)
  if (mode) {
    layout.value.viewMode = mode
  }
  toast.success(`窗口宽度已调整为 ${width}px`)
}

function setWindowSkin(skin: string) {
  if (skin === 'capsule' || skin === 'sharp' || skin === 'minimal') {
    layout.value.windowSkin = skin as DanmakuWindowSkin
  }
}

function setViewMode(mode: string) {
  if (mode === 'single' || mode === 'tabs' || mode === 'split') {
    layout.value.viewMode = mode as DanmakuViewMode
  }
}

onMounted(() => {
  void refreshMonitors()
})

async function reloadEmoji() {
  emojiLoading.value = true
  try {
    await liveEmoji.refresh()
    toast.success('表情数据已重新加载')
  } finally {
    emojiLoading.value = false
  }
}

const filterTypeOptions = [
  { label: '弹幕消息', value: 'Message' },
  { label: '礼物通知', value: 'Gift' },
  { label: '醒目留言 (SC)', value: 'SC' },
  { label: '大航海 (舰长)', value: 'Guard' },
  { label: '进场欢迎', value: 'Enter' },
  { label: '点赞互动', value: 'Like' },
]

const displayStyleOptions = [
  { label: '卡片风格', value: 'card' },
  { label: '纯文本风格', value: 'text' },
]

const separatorOptions = [
  { label: ': (冒号+空格)', value: ': ' },
  { label: '：(中文冒号)', value: '：' },
  { label: '> ', value: '> ' },
  { label: '| ', value: '| ' },
  { label: '- ', value: '- ' },
  { label: '→ ', value: '→ ' },
]

const presets = {
  dark: {
    backgroundColor: 'rgba(0,0,0,0.8)',
    windowBackgroundColor: 'rgba(0,0,0,0)',
    textColor: '#ffffff',
    shadowColor: 'rgba(0,0,0,0.7)',
    enableShadow: true,
    borderRadius: 8,
    opacity: 0.95,
  },
  light: {
    backgroundColor: 'rgba(255,255,255,0.8)',
    windowBackgroundColor: 'rgba(0,0,0,0)',
    textColor: '#333333',
    shadowColor: 'rgba(0,0,0,0.2)',
    enableShadow: true,
    borderRadius: 8,
    opacity: 0.95,
  },
  transparent: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    windowBackgroundColor: 'rgba(0,0,0,0)',
    textColor: '#ffffff',
    shadowColor: 'rgba(0,0,0,0.0)',
    enableShadow: false,
    borderRadius: 8,
    opacity: 0.9,
  },
}

function applyPreset(preset: keyof typeof presets) {
  const data = presets[preset]
  Object.assign(danmakuWindow.danmakuWindowSetting, data)
  const names = { dark: '暗黑', light: '明亮', transparent: '透明' } as const
  toast.success(`已应用${names[preset]}主题预设`)
}

function resetWindowPosition() {
  danmakuWindow.setDanmakuWindowPosition(DEFAULT_OVERLAY_POSITION.x, DEFAULT_OVERLAY_POSITION.y)
  toast.success('窗口位置已重置至默认坐标')
}

function toggleFilterType(val: string, checked: boolean) {
  const current = danmakuWindow.danmakuWindowSetting.filterTypes || []
  if (checked) {
    if (!current.includes(val)) current.push(val)
  } else {
    const idx = current.indexOf(val)
    if (idx !== -1) current.splice(idx, 1)
  }
}
</script>

<template>
  <div class="w-full flex flex-col gap-3.5">
    <!-- 标准管理页标头 -->
    <ClientPageHeader
      title="弹幕机浮窗管理"
      description="桌面半透明置顶弹幕机，支持高自由度外观、穿透、卡片/纯文本样式与智能过滤"
    >
      <template #actions>
        <Badge
          :variant="danmakuWindow.isDanmakuWindowOpen ? 'success' : 'secondary'"
          size="xs"
          class="gap-1.5 px-2"
        >
          <span
            class="size-1.5 rounded-full"
            :class="danmakuWindow.isDanmakuWindowOpen ? 'bg-emerald-500' : 'bg-muted-foreground/50'"
          />
          {{ danmakuWindow.isDanmakuWindowOpen ? '浮窗运行中' : '浮窗已关闭' }}
        </Badge>

        <Button
          variant="secondary"
          :class="
            danmakuWindow.isDanmakuWindowOpen
              ? 'text-destructive hover:text-destructive'
              : 'text-primary hover:text-primary'
          "
          @click="danmakuWindow.isDanmakuWindowOpen ? danmakuWindow.closeWindow() : danmakuWindow.openWindow()"
        >
          {{ danmakuWindow.isDanmakuWindowOpen ? '关闭浮窗' : '打开浮窗' }}
        </Button>

        <div class="inline-flex rounded-md shadow-sm">
          <Button
            variant="secondary"
            class="gap-1 rounded-r-none border-r border-border"
            :disabled="!danmakuWindow.isDanmakuWindowOpen"
            @click="danmakuWindow.sendTestDanmaku()"
          >
            <Send class="size-3.5 text-sky-500" />
            测试弹幕
          </Button>
          <Button
            variant="secondary"
            class="gap-1 rounded-l-none"
            :disabled="!danmakuWindow.isDanmakuWindowOpen"
            @click="danmakuWindow.clearAllDanmaku()"
          >
            <Trash2 class="size-3.5 text-amber-500" />
            清空
          </Button>
        </div>
      </template>
    </ClientPageHeader>

    <!-- 统一 Segmented Tabs 导航 -->
    <Tabs
      default-value="appearance"
      class="w-full"
    >
      <TabsList class="grid w-full max-w-sm grid-cols-3">
        <TabsTrigger
          value="appearance"
          class="gap-1.5"
        >
          <Palette class="size-3.5" />
          外观与预设
        </TabsTrigger>
        <TabsTrigger
          value="window"
          class="gap-1.5"
        >
          <MonitorIcon class="size-3.5" />
          窗口与行为
        </TabsTrigger>
        <TabsTrigger
          value="filter"
          class="gap-1.5"
        >
          <Filter class="size-3.5" />
          过滤与元素
        </TabsTrigger>
      </TabsList>

      <!-- 外观与预设 -->
      <TabsContent
        value="appearance"
        class="pt-3 space-y-3 client-readable"
      >
        <!-- 快速主题预设 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>主题预设</CardTitle>
          </CardHeader>
          <CardContent class="p-3">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div
                v-reveal="'card'"
                class="p-3.5 rounded-md cursor-pointer border border-border flex flex-col gap-1 h-full box-border transition-[transform,border-color,box-shadow] duration-150 hover:border-primary hover:-translate-y-0.5 hover:shadow-sm bg-[#18181b] text-[#fafafa]"
                @click="applyPreset('dark')"
              >
                <div class="text-xs font-semibold">暗黑</div>
                <div class="text-[11px] opacity-75 leading-relaxed">高对比暗色气泡，适合各类游戏背景</div>
              </div>
              <div
                v-reveal="'card'"
                class="p-3.5 rounded-md cursor-pointer border border-border flex flex-col gap-1 h-full box-border transition-[transform,border-color,box-shadow] duration-150 hover:border-primary hover:-translate-y-0.5 hover:shadow-sm bg-white text-[#18181b]"
                @click="applyPreset('light')"
              >
                <div class="text-xs font-semibold">明亮</div>
                <div class="text-[11px] opacity-75 leading-relaxed">温润浅底灰字，高清晰度可读性</div>
              </div>
              <div
                v-reveal="'card'"
                class="p-3.5 rounded-md cursor-pointer border border-border flex flex-col gap-1 h-full box-border transition-[transform,border-color,box-shadow] duration-150 hover:border-primary hover:-translate-y-0.5 hover:shadow-sm bg-gradient-to-br from-white/8 to-white/2 backdrop-blur-sm text-foreground"
                @click="applyPreset('transparent')"
              >
                <div class="text-xs font-semibold">透明</div>
                <div class="text-[11px] opacity-75 leading-relaxed">超低透明背景，零视觉遮挡</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- 窗口外观皮肤 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>窗口外观皮肤</CardTitle>
          </CardHeader>
          <CardContent class="p-3">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                v-for="skin in SKIN_OPTIONS"
                :key="skin.value"
                type="button"
                class="p-3 rounded-md text-left cursor-pointer border flex flex-col gap-2 transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :class="
                  layout.windowSkin === skin.value
                    ? 'border-primary bg-primary/5 shadow-sm'
                    : 'border-border hover:border-primary/50'
                "
                @click="setWindowSkin(skin.value)"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-foreground">{{ skin.label }}</span>
                  <Badge
                    v-if="layout.windowSkin === skin.value"
                    variant="default"
                    size="xs"
                  >
                    当前
                  </Badge>
                </div>
                <div
                  class="h-9 w-full flex items-center gap-1.5 px-2.5 bg-zinc-900/85 text-white/90"
                  :class="
                    skin.value === 'capsule'
                      ? 'rounded-full border border-white/15'
                      : skin.value === 'sharp'
                        ? 'rounded-[3px] border border-white/20'
                        : 'rounded-none border border-dashed border-white/25 bg-zinc-900/40'
                  "
                >
                  <span class="size-2 rounded-full bg-sky-400 shrink-0" />
                  <span class="h-1.5 w-12 rounded-full bg-white/75" />
                  <span class="h-1.5 w-8 rounded-full bg-white/40" />
                </div>
                <span class="text-[11px] text-muted-foreground leading-snug">{{ skin.description }}</span>
              </button>
            </div>
          </CardContent>
        </Card>

        <!-- 视图分流模式 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>视图分流模式</CardTitle>
          </CardHeader>
          <CardContent class="p-3 space-y-2.5">
            <ToggleGroup
              type="single"
              class="w-full grid grid-cols-3"
              :model-value="layout.viewMode"
              @update:model-value="(val) => { if (val) setViewMode(String(val)) }"
            >
              <ToggleGroupItem
                value="single"
                class="gap-1.5"
              >
                <Rows3 class="size-3.5" />
                单栏经典
              </ToggleGroupItem>
              <ToggleGroupItem
                value="tabs"
                class="gap-1.5"
              >
                <Layers class="size-3.5" />
                多标签页
              </ToggleGroupItem>
              <ToggleGroupItem
                value="split"
                class="gap-1.5"
              >
                <Columns3 class="size-3.5" />
                副屏三栏
              </ToggleGroupItem>
            </ToggleGroup>
            <div class="text-[11px] text-muted-foreground">
              {{ currentViewModeDescription }}（悬浮窗右上角也可一键切换）
            </div>
          </CardContent>
        </Card>

        <!-- 呈现风格 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>呈现模式</CardTitle>
          </CardHeader>
          <CardContent class="p-3 space-y-3">
            <ToggleGroup
              type="single"
              :model-value="danmakuWindow.danmakuWindowSetting.displayStyle"
              @update:model-value="
                (val) => {
                  if (val) danmakuWindow.danmakuWindowSetting.displayStyle = val as any
                }
              "
            >
              <ToggleGroupItem
                v-for="opt in displayStyleOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </ToggleGroupItem>
            </ToggleGroup>

            <template v-if="danmakuWindow.danmakuWindowSetting.displayStyle === 'text'">
              <div class="flex flex-col gap-2 pt-2 border-t">
                <SettingRow
                  variant="none"
                  title="紧凑文本排版"
                  class="py-1"
                >
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.textStyleCompact" />
                </SettingRow>
                <SettingRow
                  variant="none"
                  title="显示消息类型角标"
                  class="py-1"
                >
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.textStyleShowType" />
                </SettingRow>
                <SettingRow
                  variant="none"
                  title="用户名分隔符"
                  class="py-1"
                >
                  <div class="w-44">
                    <Select v-model="danmakuWindow.danmakuWindowSetting.textStyleNameSeparator">
                      <SelectTrigger class="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem
                          v-for="opt in separatorOptions"
                          :key="opt.value"
                          :value="opt.value"
                        >
                          {{ opt.label }}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </SettingRow>
              </div>
            </template>
          </CardContent>
        </Card>

        <!-- 三区独立控制与顶部实时数据状态栏 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b flex flex-row items-center justify-between">
            <CardTitle>三区独立控制与状态栏</CardTitle>
            <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showStatusBar" />
          </CardHeader>
          <CardContent class="p-3 space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <SettingRow
                variant="compact"
                class="px-2.5 py-2"
              >
                <template #title>
                  <MessageSquare class="size-3.5 text-muted-foreground shrink-0" />
                  <span class="font-medium text-foreground truncate">弹幕流区</span>
                </template>
                <Switch v-model:checked="layout.showDanmakuStream" />
              </SettingRow>

              <SettingRow
                variant="compact"
                class="px-2.5 py-2"
              >
                <template #title>
                  <Gift class="size-3.5 text-muted-foreground shrink-0" />
                  <span class="font-medium text-foreground truncate">重点礼物 / SC / 上舰区</span>
                </template>
                <Switch v-model:checked="layout.showHighlightZone" />
              </SettingRow>

              <SettingRow
                variant="compact"
                class="px-2.5 py-2"
              >
                <template #title>
                  <Users class="size-3.5 text-muted-foreground shrink-0" />
                  <span class="font-medium text-foreground truncate">在线 / 活跃状态条</span>
                </template>
                <Switch v-model:checked="layout.showOnlineBar" />
              </SettingRow>

              <SettingRow
                variant="compact"
                class="px-2.5 py-2"
              >
                <template #title>
                  <Minimize2 class="size-3.5 text-muted-foreground shrink-0" />
                  <span class="font-medium text-foreground truncate">紧凑头部模式</span>
                </template>
                <Switch v-model:checked="layout.compactHeader" />
              </SettingRow>
            </div>

            <template v-if="danmakuWindow.danmakuWindowSetting.showStatusBar !== false && layout.showOnlineBar">
              <div class="flex flex-col gap-2.5 pt-2 border-t border-dashed">
                <SettingRow
                  variant="none"
                  description="直播间累计观看人次"
                  class="py-1"
                >
                  <template #title>
                    <Eye class="size-4 text-muted-foreground shrink-0" />
                    <span class="font-medium text-foreground truncate">显示观看人数</span>
                  </template>
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showWatchedCount" />
                </SettingRow>

                <SettingRow
                  variant="none"
                  description="本场直播累计点赞次数"
                  class="py-1"
                >
                  <template #title>
                    <ThumbsUp class="size-4 text-muted-foreground shrink-0" />
                    <span class="font-medium text-foreground truncate">显示点赞互动数</span>
                  </template>
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showLikeCount" />
                </SettingRow>

                <SettingRow
                  variant="none"
                  description="付费礼物、SC 与大航海汇总金额"
                  class="py-1"
                >
                  <template #title>
                    <Wallet class="size-4 text-muted-foreground shrink-0" />
                    <span class="font-medium text-foreground truncate">显示本场收益金额</span>
                  </template>
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showIncome" />
                </SettingRow>

                <SettingRow
                  v-if="danmakuWindow.danmakuWindowSetting.showIncome !== false"
                  variant="none"
                  description="金额显示为 ¥ ***，防止直播投屏或录屏时泄露收益"
                  class="py-1"
                >
                  <template #title>
                    <EyeOff class="size-4 text-muted-foreground shrink-0" />
                    <span class="font-medium text-foreground truncate">脱敏隐藏金额</span>
                  </template>
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.hideIncomeAmount" />
                </SettingRow>

                <SettingRow
                  variant="none"
                  description="在线观众人数（未获取时自动回退为活跃人数与互动计数）"
                  class="py-1"
                >
                  <template #title>
                    <Users class="size-4 text-muted-foreground shrink-0" />
                    <span class="font-medium text-foreground truncate">显示在线人数</span>
                  </template>
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showOnlineCount" />
                </SettingRow>

                <div class="flex-between gap-3 pt-2 mt-1 border-t border-dashed text-xs">
                  <span class="text-muted-foreground tabular-nums">
                    当前统计：观看 {{ danmakuWindow.liveStats.watchedText || danmakuWindow.liveStats.watchedCount }} ｜
                    点赞 {{ danmakuWindow.liveStats.likeCount }} ｜ 收益 ¥{{ danmakuWindow.liveStats.totalIncome }} ｜
                    在线 {{ danmakuWindow.liveStats.onlineCount }} 人
                  </span>
                  <Button
                    size="xs"
                    variant="secondary"
                    class="gap-1 shrink-0"
                    @click="(danmakuWindow.resetLiveStats(), toast.success('实时统计数据已重置'))"
                  >
                    <RotateCcw class="size-3" />
                    重置统计
                  </Button>
                </div>
              </div>
            </template>
            <template v-else>
              <span class="text-xs text-muted-foreground block">
                开启状态栏与在线状态条后，将在弹幕窗口顶部展示观看、点赞、收益及在线/活跃人数（支持一键脱敏与紧凑折叠）
              </span>
            </template>
          </CardContent>
        </Card>

        <!-- 色彩调节 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>色彩与透明度</CardTitle>
          </CardHeader>
          <CardContent class="p-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SettingRow
                variant="none"
                title="气泡背景色"
              >
                <ColorPicker
                  v-model:value="danmakuWindow.danmakuWindowSetting.backgroundColor"
                  :show-alpha="true"
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="窗口底色"
              >
                <ColorPicker
                  v-model:value="danmakuWindow.danmakuWindowSetting.windowBackgroundColor"
                  :show-alpha="true"
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="弹幕文字色"
              >
                <ColorPicker
                  v-model:value="danmakuWindow.danmakuWindowSetting.textColor"
                  :show-alpha="true"
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="文字阴影色"
              >
                <ColorPicker
                  v-model:value="danmakuWindow.danmakuWindowSetting.shadowColor"
                  :show-alpha="true"
                  :disabled="!danmakuWindow.danmakuWindowSetting.enableShadow"
                />
              </SettingRow>
            </div>
          </CardContent>
        </Card>

        <!-- 字体与排版细项 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>排版细项</CardTitle>
          </CardHeader>
          <CardContent class="p-3 space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="整体不透明度"
                :extra="`${Math.round(danmakuWindow.danmakuWindowSetting.opacity * 100)}%`"
                class="min-w-0"
              >
                <Slider
                  :model-value="[danmakuWindow.danmakuWindowSetting.opacity]"
                  :min="0.1"
                  :max="1"
                  :step="0.05"
                  @update:model-value="danmakuWindow.danmakuWindowSetting.opacity = $event?.[0] ?? 1"
                />
              </FormField>

              <FormField
                label="字体大小 (px)"
                :extra="danmakuWindow.danmakuWindowSetting.fontSize"
                class="min-w-0"
              >
                <Slider
                  :model-value="[danmakuWindow.danmakuWindowSetting.fontSize]"
                  :min="10"
                  :max="24"
                  :step="1"
                  @update:model-value="danmakuWindow.danmakuWindowSetting.fontSize = $event?.[0] ?? 14"
                />
              </FormField>

              <FormField
                label="显示字体"
                class="min-w-0 sm:col-span-2"
              >
                <GoogleFontPicker
                  :model-value="danmakuWindow.danmakuWindowSetting.fontFamily || null"
                  placeholder="跟随系统默认字体"
                  @update:model-value="danmakuWindow.danmakuWindowSetting.fontFamily = $event || ''"
                />
              </FormField>

              <FormField
                label="气泡圆角 (px)"
                :extra="danmakuWindow.danmakuWindowSetting.borderRadius"
                class="min-w-0"
              >
                <Slider
                  :model-value="[danmakuWindow.danmakuWindowSetting.borderRadius]"
                  :min="0"
                  :max="20"
                  :step="1"
                  @update:model-value="danmakuWindow.danmakuWindowSetting.borderRadius = $event?.[0] ?? 8"
                />
              </FormField>

              <FormField
                label="条目间距 (px)"
                :extra="danmakuWindow.danmakuWindowSetting.itemSpacing"
                class="min-w-0"
              >
                <Slider
                  :model-value="[danmakuWindow.danmakuWindowSetting.itemSpacing]"
                  :min="0"
                  :max="24"
                  :step="1"
                  @update:model-value="danmakuWindow.danmakuWindowSetting.itemSpacing = $event?.[0] ?? 6"
                />
              </FormField>
            </div>

            <div class="pt-1">
              <SettingRow
                variant="none"
                title="启用文字阴影"
                class="py-1"
              >
                <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.enableShadow" />
              </SettingRow>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <!-- 窗口与行为 -->
      <TabsContent
        value="window"
        class="pt-3 space-y-3 client-readable"
      >
        <!-- 单屏游戏模式：3×3 九宫格快捷停靠 + 外观精调 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b flex flex-row items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <LayoutGrid class="size-4 text-muted-foreground shrink-0" />
              <CardTitle>快捷停靠与单屏精调</CardTitle>
            </div>
            <Badge
              v-if="!isDesktopTauri"
              variant="secondary"
              size="xs"
            >
              网页预览：仅记录锚点
            </Badge>
          </CardHeader>
          <CardContent class="p-3">
            <div class="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4 items-start">
              <!-- 3×3 九宫格快捷定位器 -->
              <div class="space-y-2.5">
                <div class="p-2 rounded-lg border bg-muted/40">
                  <div class="grid grid-cols-3 gap-1.5">
                    <SimpleTooltip
                      v-for="anchor in DOCK_ANCHOR_OPTIONS"
                      :key="anchor.value"
                      :content="anchor.label"
                    >
                      <button
                        type="button"
                        class="h-10 rounded-md border flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition-[border-color,background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        :class="
                          layout.dockAnchor === anchor.value
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background/80 text-muted-foreground hover:border-primary/60 hover:text-foreground'
                        "
                        :aria-label="anchor.label"
                        @click="applyDockAnchor(anchor.value)"
                      >
                        <span
                          class="size-1.5 rounded-full"
                          :class="
                            layout.dockAnchor === anchor.value ? 'bg-primary-foreground' : 'bg-muted-foreground/45'
                          "
                        />
                        <span>{{ anchor.shortLabel }}</span>
                      </button>
                    </SimpleTooltip>
                  </div>
                </div>

                <div
                  v-if="isDesktopTauri"
                  class="flex items-center gap-1.5"
                >
                  <Select v-model="selectedMonitorKey">
                    <SelectTrigger class="w-full min-w-0">
                      <SelectValue placeholder="选择目标显示器" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="opt in monitorOptions"
                        :key="opt.key"
                        :value="opt.key"
                      >
                        {{ opt.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <SimpleTooltip content="刷新显示器列表">
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      :disabled="isLoadingMonitors"
                      aria-label="刷新显示器列表"
                      @click="refreshMonitors"
                    >
                      <RefreshCw
                        class="size-3.5"
                        :class="{ 'animate-spin': isLoadingMonitors }"
                      />
                    </Button>
                  </SimpleTooltip>
                </div>

                <FormField
                  label="停靠边距 (px)"
                  class="min-w-0"
                >
                  <NumberField
                    v-model="layout.dockMargin"
                    :min="0"
                    :max="120"
                    :step="4"
                    class="w-full"
                  />
                </FormField>
              </div>

              <!-- 宽度 / 透明度 / 皮肤 快捷精调 -->
              <div class="space-y-4 min-w-0">
                <FormField
                  label="窗口宽度"
                  :extra="`${danmakuWindow.danmakuWindowSetting.width}px`"
                  class="min-w-0"
                >
                  <div class="space-y-2">
                    <Slider
                      :model-value="[danmakuWindow.danmakuWindowSetting.width]"
                      :min="220"
                      :max="1920"
                      :step="10"
                      @update:model-value="
                        danmakuWindow.setDanmakuWindowSize(
                          $event?.[0] ?? 400,
                          danmakuWindow.danmakuWindowSetting.height,
                        )
                      "
                    />
                    <div class="flex flex-wrap gap-1.5">
                      <Button
                        size="xs"
                        variant="secondary"
                        @click="applyWidthPreset(360, 'single')"
                      >
                        游戏窄栏 360px
                      </Button>
                      <Button
                        size="xs"
                        variant="secondary"
                        @click="applyWidthPreset(460)"
                      >
                        标准 460px
                      </Button>
                      <Button
                        size="xs"
                        variant="secondary"
                        @click="applyWidthPreset(960, 'split')"
                      >
                        副屏三栏 960px
                      </Button>
                    </div>
                  </div>
                </FormField>

                <FormField
                  label="整体透明度"
                  :extra="`${Math.round(danmakuWindow.danmakuWindowSetting.opacity * 100)}%`"
                  class="min-w-0"
                >
                  <Slider
                    :model-value="[danmakuWindow.danmakuWindowSetting.opacity]"
                    :min="0.1"
                    :max="1"
                    :step="0.05"
                    @update:model-value="danmakuWindow.danmakuWindowSetting.opacity = $event?.[0] ?? 1"
                  />
                </FormField>

                <FormField
                  label="窗口外观皮肤"
                  class="min-w-0"
                >
                  <ToggleGroup
                    type="single"
                    class="w-full grid grid-cols-3"
                    :model-value="layout.windowSkin"
                    @update:model-value="(val) => { if (val) setWindowSkin(String(val)) }"
                  >
                    <ToggleGroupItem
                      v-for="skin in SKIN_OPTIONS"
                      :key="skin.value"
                      :value="skin.value"
                    >
                      {{ skin.label }}
                    </ToggleGroupItem>
                  </ToggleGroup>
                </FormField>
              </div>
            </div>
          </CardContent>
        </Card>

        <!-- 尺寸与坐标 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>尺寸与屏幕坐标</CardTitle>
          </CardHeader>
          <CardContent class="p-3 space-y-3">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormField
                label="宽度 (px)"
                class="min-w-0"
              >
                <NumberField
                  :model-value="danmakuWindow.danmakuWindowSetting.width"
                  :min="200"
                  :max="3840"
                  class="w-full"
                  @update:model-value="
                    danmakuWindow.setDanmakuWindowSize($event || 300, danmakuWindow.danmakuWindowSetting.height)
                  "
                />
              </FormField>
              <FormField
                label="高度 (px)"
                class="min-w-0"
              >
                <NumberField
                  :model-value="danmakuWindow.danmakuWindowSetting.height"
                  :min="200"
                  :max="2160"
                  class="w-full"
                  @update:model-value="
                    danmakuWindow.setDanmakuWindowSize(danmakuWindow.danmakuWindowSetting.width, $event || 400)
                  "
                />
              </FormField>
              <FormField
                label="X 坐标"
                class="min-w-0"
              >
                <NumberField
                  :model-value="danmakuWindow.danmakuWindowSetting.x"
                  :min="0"
                  class="w-full"
                  @update:model-value="
                    ((danmakuWindow.danmakuWindowSetting.x = $event || 0), danmakuWindow.updateWindowPosition())
                  "
                />
              </FormField>
              <FormField
                label="Y 坐标"
                class="min-w-0"
              >
                <NumberField
                  :model-value="danmakuWindow.danmakuWindowSetting.y"
                  :min="0"
                  class="w-full"
                  @update:model-value="
                    ((danmakuWindow.danmakuWindowSetting.y = $event || 0), danmakuWindow.updateWindowPosition())
                  "
                />
              </FormField>
            </div>

            <div class="flex justify-end pt-1">
              <Button
                variant="secondary"
                class="gap-1.5"
                @click="resetWindowPosition"
              >
                <RotateCcw class="size-3.5" />
                重置至默认坐标
              </Button>
            </div>
          </CardContent>
        </Card>

        <!-- 窗口行为 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>浮窗行为属性</CardTitle>
          </CardHeader>
          <CardContent class="p-3 space-y-2.5">
            <SettingRow
              variant="none"
              title="总是置顶"
              description="让弹幕窗口始终悬浮在游戏和其他全屏窗口上方"
              class="py-1"
            >
              <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.alwaysOnTop" />
            </SettingRow>
            <SettingRow
              variant="none"
              title="鼠标穿透 (点击忽略)"
              description="开启后点击直接穿透到底层窗口；将鼠标移至浮窗右上角锁按钮可再次点击解锁，也可通过全局热键或系统托盘快速切换"
              class="py-1"
            >
              <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.interactive" />
            </SettingRow>
            <SettingRow
              variant="none"
              description="开启后 OBS 抓屏、全屏捕获与截屏工具将无法捕捉到此浮窗，防止遮挡游戏画面与隐私泄露"
              class="py-1"
            >
              <template #title>
                <ShieldCheck class="size-4 text-muted-foreground shrink-0" />
                <span class="font-medium text-foreground truncate">防 OBS / 屏幕共享捕捉 (防抓取)</span>
              </template>
              <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.contentProtected" />
            </SettingRow>
          </CardContent>
        </Card>

        <!-- 滚动与动画 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>滚动方向与动效</CardTitle>
          </CardHeader>
          <CardContent class="p-3 space-y-2.5">
            <SettingRow
              variant="none"
              title="滚动方向"
              description="控制弹幕流是由下往上涌现还是由上往下推进"
              class="py-1"
            >
              <div class="flex items-center gap-2 text-xs text-muted-foreground">
                <span>从上往下</span>
                <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.reverseOrder" />
                <span>从下往上</span>
              </div>
            </SettingRow>
            <SettingRow
              variant="none"
              title="入场淡入动画"
              class="py-1"
            >
              <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.enableAnimation" />
            </SettingRow>
            <SettingRow
              v-if="danmakuWindow.danmakuWindowSetting.enableAnimation"
              variant="none"
              title="动画持续时间 (ms)"
              class="py-1"
            >
              <NumberField
                :model-value="danmakuWindow.danmakuWindowSetting.animationDuration"
                :min="0"
                :max="1000"
                :step="50"
                class="w-32"
                @update:model-value="danmakuWindow.danmakuWindowSetting.animationDuration = $event || 300"
              />
            </SettingRow>
          </CardContent>
        </Card>

        <!-- 留存与清理 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>留存与自动清理</CardTitle>
          </CardHeader>
          <CardContent class="p-3 space-y-2.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SettingRow
                variant="none"
                title="最大保留弹幕数"
              >
                <NumberField
                  :model-value="danmakuWindow.danmakuWindowSetting.maxDanmakuCount"
                  :min="10"
                  :max="200"
                  class="w-32"
                  @update:model-value="danmakuWindow.danmakuWindowSetting.maxDanmakuCount = $event || 50"
                />
              </SettingRow>
              <SettingRow
                variant="none"
                title="自动消失时间 (秒)"
              >
                <NumberField
                  :model-value="danmakuWindow.danmakuWindowSetting.autoDisappearTime"
                  :min="0"
                  :max="600"
                  :step="5"
                  class="w-32"
                  @update:model-value="danmakuWindow.danmakuWindowSetting.autoDisappearTime = $event || 0"
                />
              </SettingRow>
            </div>
            <span class="text-[11px] text-muted-foreground block">
              {{
                danmakuWindow.danmakuWindowSetting.autoDisappearTime > 0
                  ? `弹幕将在 ${danmakuWindow.danmakuWindowSetting.autoDisappearTime} 秒后自动淡出消失`
                  : '设置为 0 则弹幕不会超时消失，直至达到最大数量后顶替'
              }}
            </span>
          </CardContent>
        </Card>
      </TabsContent>

      <!-- 过滤与高级 -->
      <TabsContent
        value="filter"
        class="pt-3 space-y-3 client-readable"
      >
        <!-- 事件类型过滤 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>事件类型接收过滤</CardTitle>
          </CardHeader>
          <CardContent class="p-3">
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label
                v-for="opt in filterTypeOptions"
                :key="opt.value"
                class="flex items-center gap-2 cursor-pointer text-xs"
              >
                <Checkbox
                  :checked="danmakuWindow.danmakuWindowSetting.filterTypes?.includes(opt.value)"
                  @update:checked="toggleFilterType(opt.value, $event)"
                />
                <span>{{ opt.label }}</span>
              </label>
            </div>
          </CardContent>
        </Card>

        <!-- 渲染元素显隐 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b">
            <CardTitle>展示元素显隐</CardTitle>
          </CardHeader>
          <CardContent class="p-3">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SettingRow
                variant="none"
                title="用户头像"
                class="py-1"
              >
                <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showAvatar" />
              </SettingRow>
              <SettingRow
                variant="none"
                title="用户昵称"
                class="py-1"
              >
                <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showUsername" />
              </SettingRow>
              <SettingRow
                variant="none"
                title="粉丝勋章"
                class="py-1"
              >
                <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showFansMedal" />
              </SettingRow>
              <SettingRow
                variant="none"
                title="大航海标"
                class="py-1"
              >
                <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showGuardIcon" />
              </SettingRow>
            </div>
          </CardContent>
        </Card>

        <!-- 表情与资源 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b flex flex-row items-center justify-between">
            <CardTitle>Bilibili 官方表情包数据</CardTitle>
            <Button
              variant="secondary"
              :disabled="emojiLoading"
              @click="reloadEmoji"
            >
              {{ emojiLoading ? '同步中...' : '重新同步表情' }}
            </Button>
          </CardHeader>
          <CardContent class="p-3">
            <div class="text-xs">
              <span class="font-medium text-foreground block">本地表情缓存状态</span>
              <span class="text-muted-foreground block mt-1">
                内联表情: {{ Object.keys(liveEmoji.emojiData.data.inline || {}).length }} 个 · 纯文本表情:
                {{ Object.keys(liveEmoji.emojiData.data.plain || {}).length }} 个
              </span>
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  </div>
</template>
