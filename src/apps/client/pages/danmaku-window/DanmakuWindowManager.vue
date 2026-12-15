<script setup lang="ts">
import { Eye, EyeOff, Filter, Monitor, Palette, RotateCcw, Send, ShieldCheck, ThumbsUp, Trash2, Users, Wallet } from 'lucide-vue-next'
import { ref } from 'vue'
import { toast } from 'vue-sonner'

import ClientPageHeader from '@/apps/client/components/ClientPageHeader.vue'
import { useDanmakuWindow } from '@/apps/client/store/useDanmakuWindow'
import { DEFAULT_OVERLAY_POSITION } from '@/apps/client/utils/overlayWindow'
import GoogleFontPicker from '@/shared/components/GoogleFontPicker.vue'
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
import { useLiveEmoji } from '@/domains/danmaku/useLiveEmoji'

const danmakuWindow = useDanmakuWindow()
const liveEmoji = useLiveEmoji()
const emojiLoading = ref(false)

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
          <Monitor class="size-3.5" />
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

        <!-- 顶部实时数据状态栏 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3 border-b flex flex-row items-center justify-between">
            <CardTitle>顶部实时数据状态栏</CardTitle>
            <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showStatusBar" />
          </CardHeader>
          <CardContent class="p-3">
            <template v-if="danmakuWindow.danmakuWindowSetting.showStatusBar !== false">
              <div class="flex flex-col gap-2.5">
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
                  description="在线观众人数（未获取时为活跃互动人数）"
                  class="py-1"
                >
                  <template #title>
                    <Users class="size-4 text-muted-foreground shrink-0" />
                    <span class="font-medium text-foreground truncate">显示在线人数</span>
                  </template>
                  <Switch v-model:checked="danmakuWindow.danmakuWindowSetting.showOnlineCount" />
                </SettingRow>

                <div class="flex-between gap-3 pt-2 mt-1 border-t border-dashed text-xs">
                  <span class="text-muted-foreground">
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
              <span class="text-xs text-muted-foreground">
                开启后将在弹幕窗口顶部展示观看人数、点赞数、收益和在线人数状态栏（支持一键隐藏金额）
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
