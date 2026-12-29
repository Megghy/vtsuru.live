<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import { snapdom } from '@zumer/snapdom'
import { addDays, endOfDay, format, startOfDay, startOfMonth, subMonths } from 'date-fns'
import { saveAs } from 'file-saver'
import {
  Check,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import { AVATAR_URL } from '@/shared/config'
import { getUserErrorMessage } from '@/shared/utils/userError'
import {
  fetchThankYouSummary,
  waitForProxiedImagesIdle,
  type ThankYouBlindBoxMode,
  type ThankYouSortBy,
  type ThankYouSummaryResponse,
} from '@/api/thank-you'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { DateRangePicker } from '@/shared/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Skeleton } from '@/shared/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { toast } from '@/shared/utils'

import { ensureThankYouTemplateFonts, waitForThankYouFonts } from './fonts'
import { formatPeriodParts } from './helpers'
import ThankYouPosterCanvas from './ThankYouPosterCanvas.vue'
import {
  getThankYouTemplateMeta,
  THANK_YOU_TEMPLATES,
  type ThankYouPosterSettings,
  type ThankYouRenderModel,
  type ThankYouTemplateId,
} from './types'

const props = withDefaults(
  defineProps<{
    mode: 'live' | 'range'
    liveId?: string
    liveTitle?: string
    initialRange?: [number, number] | null
  }>(),
  {
    liveId: undefined,
    liveTitle: undefined,
    initialRange: null,
  },
)

const open = defineModel<boolean>('open', { default: false })
const account = useAccount()

const defaultMeta = THANK_YOU_TEMPLATES[0]
const settings = useLocalStorage<ThankYouPosterSettings>('vtsuru:thank-you-poster:v1', {
  templateId: defaultMeta.id,
  title: defaultMeta.defaultTitle,
  subtitle: defaultMeta.defaultSubtitle,
  closing: defaultMeta.defaultClosing,
  stampText: defaultMeta.defaultStamp,
  showAvatar: true,
  showRankNumber: true,
  showFooterSerial: true,
  showStreamerBadge: true,
  limit: 20,
  sortBy: 'value',
  includeFreeGifts: true,
  includeGuard: true,
  includeSc: true,
  blindBoxMode: 'opened',
})

const limitOptions = [
  { label: '前 10 位', value: '10' },
  { label: '前 20 位', value: '20' },
  { label: '前 30 位', value: '30' },
  { label: '前 50 位', value: '50' },
  { label: '全部（上限 200 位）', value: '0' },
]

// 周期模式时间范围
const rangeStartInput = ref('')
const rangeEndInput = ref('')
const rangeTimestamps = ref<[number, number]>([
  startOfDay(addDays(new Date(), -29)).getTime(),
  endOfDay(new Date()).getTime(),
])

function syncRangeFromInitial() {
  const now = new Date()
  if (props.initialRange && props.initialRange[0] && props.initialRange[1]) {
    const start = props.initialRange[0]
    const end = props.initialRange[1]
    rangeTimestamps.value = [start, end]
    rangeStartInput.value = format(start, 'yyyy-MM-dd')
    rangeEndInput.value = format(end, 'yyyy-MM-dd')
    return
  }
  const start = startOfDay(addDays(now, -29)).getTime()
  const end = endOfDay(now).getTime()
  rangeTimestamps.value = [start, end]
  rangeStartInput.value = format(start, 'yyyy-MM-dd')
  rangeEndInput.value = format(end, 'yyyy-MM-dd')
}

function applyRangePreset(preset: '7d' | '30d' | 'thisMonth' | 'lastMonth') {
  const now = new Date()
  let start: Date
  let end: Date = endOfDay(now)

  if (preset === '7d') {
    start = startOfDay(addDays(now, -6))
  } else if (preset === '30d') {
    start = startOfDay(addDays(now, -29))
  } else if (preset === 'thisMonth') {
    start = startOfMonth(now)
  } else {
    const prev = subMonths(now, 1)
    start = startOfMonth(prev)
    end = endOfDay(addDays(startOfMonth(now), -1))
  }

  rangeTimestamps.value = [start.getTime(), end.getTime()]
  rangeStartInput.value = format(start, 'yyyy-MM-dd')
  rangeEndInput.value = format(end, 'yyyy-MM-dd')
  void loadSummary()
}

function handleRangeInputChange() {
  if (!rangeStartInput.value || !rangeEndInput.value) return
  const start = startOfDay(new Date(rangeStartInput.value)).getTime()
  const end = endOfDay(new Date(rangeEndInput.value)).getTime()
  if (Number.isNaN(start) || Number.isNaN(end)) return
  rangeTimestamps.value = start <= end ? [start, end] : [end, start]
  void loadSummary()
}

// 模板切换时，若当前文案仍是旧模板默认值，则跟随切换为新模板专属文案
function selectTemplate(nextId: ThankYouTemplateId) {
  const prevMeta = getThankYouTemplateMeta(settings.value.templateId)
  const nextMeta = getThankYouTemplateMeta(nextId)
  if (settings.value.title === prevMeta.defaultTitle) settings.value.title = nextMeta.defaultTitle
  if (settings.value.subtitle === prevMeta.defaultSubtitle) settings.value.subtitle = nextMeta.defaultSubtitle
  if (settings.value.closing === prevMeta.defaultClosing) settings.value.closing = nextMeta.defaultClosing
  if (settings.value.stampText === prevMeta.defaultStamp) settings.value.stampText = nextMeta.defaultStamp
  settings.value.templateId = nextId
  void ensureThankYouTemplateFonts(nextMeta.fonts)
}

function resetCopyToTemplateDefault() {
  const meta = getThankYouTemplateMeta(settings.value.templateId)
  settings.value.title = meta.defaultTitle
  settings.value.subtitle = meta.defaultSubtitle
  settings.value.closing = meta.defaultClosing
  settings.value.stampText = meta.defaultStamp
}

// 数据加载
const loading = ref(false)
const loadError = ref<string | null>(null)
const summary = ref<ThankYouSummaryResponse | null>(null)
let fetchSeq = 0

async function loadSummary() {
  if (!open.value) return
  if (props.mode === 'live' && !props.liveId) return

  const seq = ++fetchSeq
  loading.value = true
  loadError.value = null
  try {
    const data = await fetchThankYouSummary({
      liveId: props.mode === 'live' ? props.liveId : undefined,
      start: props.mode === 'range' ? rangeTimestamps.value[0] : undefined,
      end: props.mode === 'range' ? rangeTimestamps.value[1] : undefined,
      includeFreeGifts: settings.value.includeFreeGifts,
      includeGuard: settings.value.includeGuard,
      includeSc: settings.value.includeSc,
      blindBoxMode: settings.value.blindBoxMode,
      sortBy: settings.value.sortBy,
      limit: settings.value.limit,
    })
    if (seq !== fetchSeq || !open.value) return
    summary.value = data
  } catch (err) {
    if (seq !== fetchSeq || !open.value) return
    loadError.value = getUserErrorMessage(err, '加载感谢单数据失败')
  } finally {
    if (seq === fetchSeq) {
      loading.value = false
    }
  }
}

watch(
  open,
  (isOpen) => {
    if (!isOpen) {
      fetchSeq++
      loading.value = false
      loadError.value = null
      return
    }
    if (props.mode === 'range') {
      syncRangeFromInitial()
    }
    void ensureThankYouTemplateFonts(getThankYouTemplateMeta(settings.value.templateId).fonts)
    void loadSummary()
  },
  { immediate: false },
)

watch(
  () => [props.mode, props.liveId] as const,
  () => {
    fetchSeq++
    summary.value = null
    loadError.value = null
    if (open.value) {
      if (props.mode === 'range') {
        syncRangeFromInitial()
      }
      void loadSummary()
    }
  },
)

watch(
  () => [
    settings.value.limit,
    settings.value.sortBy,
    settings.value.includeFreeGifts,
    settings.value.includeGuard,
    settings.value.includeSc,
    settings.value.blindBoxMode,
  ],
  () => {
    if (open.value) {
      void loadSummary()
    }
  },
)

const renderModel = computed<ThankYouRenderModel | null>(() => {
  if (!summary.value) return null
  const data = summary.value
  const period = formatPeriodParts(data.startAt, data.endAt)
  const audienceLabel =
    settings.value.limit > 0 && data.totalUserCount > data.users.length
      ? `前 ${data.users.length} 位`
      : `共 ${data.users.length} 位`

  const streamerName = account.value.biliUserAuthInfo?.name || account.value.name || ''
  const streamerAvatar =
    account.value.faceUrl ||
    (account.value.biliId ? `${AVATAR_URL}${account.value.biliId}` : '')

  return {
    summary: data,
    users: data.users,
    settings: settings.value,
    streamerName,
    streamerAvatar,
    periodShort: period.periodShort,
    periodFull: period.periodFull,
    generatedDateText: period.generatedDateText,
    serialNumber: period.serialNumber,
    audienceLabel,
    totalShownItems: data.totalItemCount,
  }
})

// 预览缩放
const previewScale = ref(0.88)
function adjustZoom(delta: number) {
  previewScale.value = Math.min(1.15, Math.max(0.55, Number((previewScale.value + delta).toFixed(2))))
}

// 导出 PNG / 复制图片
const posterCanvasRef = ref<InstanceType<typeof ThankYouPosterCanvas> | null>(null)
const exporting = ref<'download' | 'copy' | null>(null)
const capturing = ref(false)

async function waitForImagesReady(root: HTMLElement) {
  const imgs = Array.from(root.querySelectorAll('img'))
  if (imgs.length === 0) return
  const waitOne = (img: HTMLImageElement) => {
    if (img.complete) return Promise.resolve()
    return new Promise<void>((resolve) => {
      const done = () => resolve()
      img.addEventListener('load', done, { once: true })
      img.addEventListener('error', done, { once: true })
    })
  }
  await Promise.race([
    Promise.all(imgs.map(waitOne)),
    new Promise<void>((resolve) => window.setTimeout(resolve, 4_000)),
  ])
}

async function capturePosterBlob(): Promise<Blob> {
  const target = posterCanvasRef.value?.getCaptureElement()
  if (!target) {
    throw new Error('预览画布尚未就绪')
  }
  capturing.value = true
  try {
    await ensureThankYouTemplateFonts(getThankYouTemplateMeta(settings.value.templateId).fonts)
    await waitForThankYouFonts()
    await waitForProxiedImagesIdle()
    await nextTick()
    await waitForImagesReady(target)
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

    return await snapdom.toBlob(target, {
      backgroundColor: null,
      type: 'png',
      scale: 2,
      embedFonts: false,
    })
  } finally {
    capturing.value = false
  }
}

function buildExportFileName(): string {
  const period = renderModel.value?.periodShort.replace(/\s+/g, '').replace(/\//g, '') || format(new Date(), 'yyyyMMdd')
  const tpl = settings.value.templateId
  return `心意感谢单-${period}-${tpl}.png`
}

async function handleDownloadPng() {
  if (exporting.value || !renderModel.value || renderModel.value.users.length === 0) return
  exporting.value = 'download'
  try {
    const blob = await capturePosterBlob()
    saveAs(blob, buildExportFileName())
    toast.success('已导出高清感谢单 PNG')
  } catch (err) {
    console.error('[thank-you] export failed', err)
    toast.error('导出图片失败，请稍后重试')
  } finally {
    exporting.value = null
  }
}

async function handleCopyPng() {
  if (exporting.value || !renderModel.value || renderModel.value.users.length === 0) return
  exporting.value = 'copy'
  try {
    const blob = await capturePosterBlob()
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success('已复制感谢单图片到剪贴板')
    } else {
      saveAs(blob, buildExportFileName())
      toast.info('当前浏览器不支持直接复制图片，已改为下载 PNG')
    }
  } catch (err) {
    console.error('[thank-you] copy failed', err)
    toast.error('复制图片失败，可改用导出 PNG')
  } finally {
    exporting.value = null
  }
}

const sourceBadgeText = computed(() => {
  if (props.mode === 'live') {
    return props.liveTitle || summary.value?.liveTitle || '单场直播'
  }
  const sessions = summary.value?.sessionCount
  const span = renderModel.value?.periodShort || ''
  return sessions !== undefined ? `${span} · 覆盖 ${sessions} 场` : '按周期聚合'
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="max-w-[1160px] w-[calc(100vw-2rem)] h-[88dvh] p-0 gap-0 overflow-hidden flex flex-col"
    >
      <!-- 顶部栏 -->
      <DialogHeader class="px-5 py-3.5 pr-14 border-b border-border shrink-0 flex flex-row items-center justify-between gap-3 space-y-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <Sparkles class="size-4 text-brand shrink-0" />
          <DialogTitle class="text-sm font-semibold truncate">
            生成心意感谢单
          </DialogTitle>
          <Badge
            variant="secondary"
            size="xs"
            class="max-w-[260px] truncate"
          >
            {{ sourceBadgeText }}
          </Badge>
          <DialogDescription class="sr-only">
            按单场或周期汇总礼物、大航海与醒目留言，选择风格模板并导出高清感谢长图。
          </DialogDescription>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <div class="hidden sm:flex items-center gap-1 rounded-md border border-border bg-muted/30 px-1 py-0.5">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="缩小预览"
              @click="adjustZoom(-0.1)"
            >
              <ZoomOut class="size-3.5" />
            </Button>
            <span class="text-[11px] font-mono tabular-nums text-muted-foreground w-10 text-center">
              {{ Math.round(previewScale * 100) }}%
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="放大预览"
              @click="adjustZoom(0.1)"
            >
              <ZoomIn class="size-3.5" />
            </Button>
          </div>

          <Button
            variant="outline"
            :disabled="loading || !!exporting || !renderModel || renderModel.users.length === 0"
            @click="handleCopyPng"
          >
            <Loader2
              v-if="exporting === 'copy'"
              class="size-3.5 mr-1.5 animate-spin"
            />
            <Copy
              v-else
              class="size-3.5 mr-1.5"
            />
            复制图片
          </Button>

          <Button
            :disabled="loading || !!exporting || !renderModel || renderModel.users.length === 0"
            @click="handleDownloadPng"
          >
            <Loader2
              v-if="exporting === 'download'"
              class="size-3.5 mr-1.5 animate-spin"
            />
            <Download
              v-else
              class="size-3.5 mr-1.5"
            />
            导出 PNG
          </Button>
        </div>
      </DialogHeader>

      <!-- 主体双栏 -->
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <!-- 左侧配置栏 -->
        <aside class="w-full lg:w-[336px] shrink-0 border-b lg:border-b-0 lg:border-r border-border bg-card/50 flex flex-col max-h-[38dvh] lg:max-h-none">
          <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
            <div class="p-4 space-y-4">
              <!-- 周期范围（仅 range 模式） -->
              <section
                v-if="mode === 'range'"
                class="space-y-2.5"
              >
                <div class="flex-between">
                  <span class="text-xs font-semibold text-foreground">统计周期</span>
                  <div class="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="xs"
                      @click="applyRangePreset('7d')"
                    >
                      近7天
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      @click="applyRangePreset('30d')"
                    >
                      近30天
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      @click="applyRangePreset('thisMonth')"
                    >
                      本月
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      @click="applyRangePreset('lastMonth')"
                    >
                      上月
                    </Button>
                  </div>
                </div>
                <DateRangePicker
                  v-model:start="rangeStartInput"
                  v-model:end="rangeEndInput"
                  class="w-full justify-between"
                  @update:start="handleRangeInputChange"
                  @update:end="handleRangeInputChange"
                />
              </section>

              <Separator v-if="mode === 'range'" />

              <!-- 艺术模板选择 -->
              <section class="space-y-2.5">
                <div class="flex-between">
                  <span class="text-xs font-semibold text-foreground">版式风格</span>
                  <span class="text-[11px] text-muted-foreground tabular-nums">
                    {{ THANK_YOU_TEMPLATES.length }} 套
                  </span>
                </div>

                <div class="grid grid-cols-1 gap-2">
                  <button
                    v-for="tpl in THANK_YOU_TEMPLATES"
                    :key="tpl.id"
                    type="button"
                    class="w-full text-left rounded-lg border px-3 py-2.5 transition-colors flex items-center gap-3 cursor-pointer"
                    :class="
                      settings.templateId === tpl.id
                        ? 'border-brand bg-brand/8 text-foreground'
                        : 'border-border/80 bg-background/60 hover:bg-muted/40 text-foreground'
                    "
                    @click="selectTemplate(tpl.id)"
                  >
                    <span class="flex items-center -space-x-1 shrink-0">
                      <span
                        v-for="(hex, idx) in tpl.swatches"
                        :key="idx"
                        class="size-4 rounded-full border border-black/15"
                        :style="{ backgroundColor: hex }"
                      />
                    </span>
                    <span class="flex-1 min-w-0">
                      <span class="block text-xs font-semibold truncate">{{ tpl.name }}</span>
                      <span class="block text-[11px] text-muted-foreground truncate mt-0.5">
                        {{ tpl.tagline }}
                      </span>
                    </span>
                    <Check
                      v-if="settings.templateId === tpl.id"
                      class="size-3.5 text-brand shrink-0"
                    />
                  </button>
                </div>
              </section>

              <Separator />

              <!-- 统计口径 -->
              <section class="space-y-3">
                <span class="text-xs font-semibold text-foreground block">统计口径</span>

                <FormField label="展示人数">
                  <Select
                    :model-value="String(settings.limit)"
                    @update:model-value="settings.limit = Number($event)"
                  >
                    <SelectTrigger class="w-full">
                      <SelectValue placeholder="选择人数上限" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="opt in limitOptions"
                        :key="opt.value"
                        :value="opt.value"
                      >
                        {{ opt.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="排序方式">
                  <ToggleGroup
                    :model-value="settings.sortBy"
                    type="single"
                    class="w-full grid grid-cols-2"
                    @update:model-value="$event && (settings.sortBy = $event as ThankYouSortBy)"
                  >
                    <ToggleGroupItem value="value">按支持价值</ToggleGroupItem>
                    <ToggleGroupItem value="count">按礼物份数</ToggleGroupItem>
                  </ToggleGroup>
                </FormField>

                <FormField label="盲盒归类">
                  <ToggleGroup
                    :model-value="settings.blindBoxMode"
                    type="single"
                    class="w-full grid grid-cols-2"
                    @update:model-value="$event && (settings.blindBoxMode = $event as ThankYouBlindBoxMode)"
                  >
                    <ToggleGroupItem value="opened">按开出礼物</ToggleGroupItem>
                    <ToggleGroupItem value="box">按盲盒本身</ToggleGroupItem>
                  </ToggleGroup>
                </FormField>

                <div class="space-y-1.5">
                  <SettingRow
                    v-model="settings.includeFreeGifts"
                    title="包含免费礼物"
                    type="switch"
                    variant="compact"
                  />
                  <SettingRow
                    v-model="settings.includeGuard"
                    title="包含大航海"
                    type="switch"
                    variant="compact"
                  />
                  <SettingRow
                    v-model="settings.includeSc"
                    title="包含醒目留言 (SC)"
                    type="switch"
                    variant="compact"
                  />
                </div>
              </section>

              <Separator />

              <!-- 文案与元素 -->
              <section class="space-y-3">
                <div class="flex-between">
                  <span class="text-xs font-semibold text-foreground">文案与元素</span>
                  <Button
                    variant="ghost"
                    size="xs"
                    @click="resetCopyToTemplateDefault"
                  >
                    <RotateCcw class="size-3.5 mr-1" />
                    默认文案
                  </Button>
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <FormField
                    v-model="settings.title"
                    label="主标题"
                    class="min-w-0"
                    :maxlength="24"
                  />
                  <FormField
                    v-model="settings.subtitle"
                    label="副标题"
                    class="min-w-0"
                    :maxlength="16"
                  />
                </div>

                <FormField
                  v-model="settings.closing"
                  label="底部寄语"
                  type="textarea"
                  :rows="2"
                  :maxlength="120"
                />

                <FormField
                  v-model="settings.stampText"
                  label="印章字样"
                  type="textarea"
                  :rows="2"
                  placeholder="支持两行，留空隐藏印章"
                  :maxlength="12"
                />

                <div class="space-y-1.5">
                  <SettingRow
                    v-model="settings.showAvatar"
                    title="显示观众头像"
                    type="switch"
                    variant="compact"
                  />
                  <SettingRow
                    v-model="settings.showRankNumber"
                    title="显示序号编号"
                    type="switch"
                    variant="compact"
                  />
                  <SettingRow
                    v-model="settings.showStreamerBadge"
                    title="显示主播署名"
                    type="switch"
                    variant="compact"
                  />
                  <SettingRow
                    v-model="settings.showFooterSerial"
                    title="显示日期与编号"
                    type="switch"
                    variant="compact"
                  />
                </div>
              </section>
            </div>
          </ScrollArea>
        </aside>

        <!-- 右侧纸台实时预览 -->
        <main class="flex-1 min-w-0 min-h-0 bg-muted/40 overflow-auto relative">
          <div
            v-if="loading"
            class="min-h-full flex-center p-8"
          >
            <div class="w-[480px] space-y-4">
              <Skeleton class="h-32 w-full rounded-xl" />
              <Skeleton class="h-14 w-full rounded-lg" />
              <Skeleton class="h-72 w-full rounded-xl" />
            </div>
          </div>

          <div
            v-else-if="loadError"
            class="min-h-full flex-center p-8"
          >
            <div class="text-center space-y-3 max-w-sm">
              <p class="text-sm font-medium text-foreground">{{ loadError }}</p>
              <Button
                variant="outline"
                @click="loadSummary"
              >
                <RefreshCw class="size-3.5 mr-1.5" />
                重新加载
              </Button>
            </div>
          </div>

          <div
            v-else-if="!renderModel || renderModel.users.length === 0"
            class="min-h-full flex-center p-8"
          >
            <Empty description="当前范围与口径下暂无可展示的礼物、大航海或 SC 记录" />
          </div>

          <div
            v-else
            class="min-h-full flex justify-center items-start p-6 sm:p-8"
          >
            <!-- 导出期间临时复位 1:1 避免 zoom 干扰 snapdom 边界计算 -->
            <div
              class="shadow-xl origin-top"
              :style="{ zoom: capturing ? 1 : previewScale }"
            >
              <ThankYouPosterCanvas
                ref="posterCanvasRef"
                :model="renderModel"
              />
            </div>
          </div>
        </main>
      </div>
    </DialogContent>
  </Dialog>
</template>
