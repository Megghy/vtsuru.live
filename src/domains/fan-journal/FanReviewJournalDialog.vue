<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'
import { snapdom } from '@zumer/snapdom'
import { endOfDay, format, startOfDay } from 'date-fns'
import { saveAs } from 'file-saver'
import {
  BookOpenText,
  Check,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  Moon,
  Pipette,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'

import {
  getFanReviewJournal,
  getViewerReviewJournal,
  type FanJournalQuoteItem,
  type FanReviewJournalResponse,
} from '@/api/fanJournal'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { ColorPicker } from '@/shared/ui/color-picker'
import { DateRangePicker } from '@/shared/ui/date-picker'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { getUserErrorMessage } from '@/shared/utils/userError'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { NumberField } from '@/shared/ui/number-field'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Separator } from '@/shared/ui/separator'
import { SettingRow } from '@/shared/ui/setting-row'
import { Skeleton } from '@/shared/ui/skeleton'
import { Slider } from '@/shared/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Textarea } from '@/shared/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { toast } from '@/shared/utils'

import { extractPaletteFromImage } from './colorExtract'
import FanReviewJournalPoster from './FanReviewJournalPoster.vue'
import {
  FAN_JOURNAL_PALETTES,
  getJournalPalette,
  type FanJournalCustomQuote,
  type FanJournalMode,
  type FanJournalPaletteId,
  type FanJournalRangePreset,
  type FanJournalSettings,
  type FanJournalStatBasis,
  type FanJournalThemeMode,
} from './types'
import {
  computeRangeForPreset,
  formatJournalDate,
  parseLocalYmd,
  readFileAsDataUrl,
  sanitizeFileName,
  waitForJournalExportReady,
} from './utils'

const props = withDefaults(
  defineProps<{
    mode: FanJournalMode
    ouid?: string
    uid?: number
    streamerId?: number
    initialTitleName?: string
  }>(),
  {
    ouid: undefined,
    uid: undefined,
    streamerId: undefined,
    initialTitleName: undefined,
  },
)

const open = defineModel<boolean>('open', { default: false })

function createDefaultSettings(): FanJournalSettings {
  const first = FAN_JOURNAL_PALETTES[0]
  return {
    themeMode: 'paper',
    paletteId: first.id,
    useCustomColors: false,
    customPrimary: first.primary,
    customSecondary: first.secondary,
    statBasis: 'period',
    title: '',
    subtitle: 'FAN REVIEW JOURNAL',
    customFirstSeenText: '',
    hideVisitDays: false,
    overrideVisitDays: '',
    minMajorGiftYuan: 30,
    maxMajorGifts: 4,
    includeGuard: true,
    includeSc: true,
    showGiftAmount: true,
    showSmallGiftWall: true,
    portraitZoom: 100,
    portraitOffsetX: 50,
    portraitOffsetY: 30,
    stickerScale: 100,
    sections: {
      photos: true,
      firstTicket: true,
      stats: true,
      calendar: true,
      gifts: true,
      quotes: true,
      guards: true,
      letter: true,
    },
  }
}

const settings = useLocalStorage<FanJournalSettings>(
  'vtsuru:fan-review-journal:v1',
  createDefaultSettings(),
)

const activeSidebarTab = ref<'layout' | 'content' | 'theme'>('layout')
const rangePreset = ref<FanJournalRangePreset>('30d')
const initialRange = computeRangeForPreset('30d')
const rangeTimestamps = ref<[number, number]>(initialRange)
const rangeStartInput = ref(format(initialRange[0], 'yyyy-MM-dd'))
const rangeEndInput = ref(format(initialRange[1], 'yyyy-MM-dd'))

// 本地素材与文案（不落 localStorage，避免大图占满配额或跨观众串用）
const streamerPortraitUrl = ref('')
const stickerUrl = ref('')
const viewerAvatarOverrideUrl = ref('')
const selectedSampleKeys = ref<string[]>([])
const customQuotes = ref<FanJournalCustomQuote[]>([])
const newQuoteInput = ref('')
const letterBody = ref('')
const letterSignature = ref('')

const loading = ref(false)
const loadError = ref<string | null>(null)
const data = ref<FanReviewJournalResponse | null>(null)
let fetchSeq = 0
let portraitUploadSeq = 0
let lastMode: FanJournalMode = props.mode
let lastStreamerId: number | undefined = props.streamerId

function clearStreamerPortrait() {
  portraitUploadSeq++
  streamerPortraitUrl.value = ''
}

function syncPortraitScope() {
  const modeChanged = props.mode !== lastMode
  const streamerChanged = props.mode === 'viewer' && props.streamerId !== lastStreamerId
  if (modeChanged || streamerChanged) {
    clearStreamerPortrait()
  }
  lastMode = props.mode
  lastStreamerId = props.streamerId
}

function quoteKey(q: FanJournalQuoteItem): string {
  return `${q.time}|${q.message}`
}

function resetPerOpenState() {
  fetchSeq++
  loading.value = false
  data.value = null
  loadError.value = null
  viewerAvatarOverrideUrl.value = ''
  selectedSampleKeys.value = []
  customQuotes.value = []
  newQuoteInput.value = ''
  letterBody.value = ''
  letterSignature.value = ''
  settings.value.overrideVisitDays = ''
  settings.value.customFirstSeenText = ''
  settings.value.title = ''
}

function applyPreset(preset: Exclude<FanJournalRangePreset, 'custom'>) {
  rangePreset.value = preset
  const [start, end] = computeRangeForPreset(preset)
  rangeTimestamps.value = [start, end]
  rangeStartInput.value = format(start, 'yyyy-MM-dd')
  rangeEndInput.value = format(end, 'yyyy-MM-dd')
  void loadJournal()
}

function handleCustomDateChange() {
  if (!rangeStartInput.value || !rangeEndInput.value) return
  const startDate = parseLocalYmd(rangeStartInput.value)
  const endDate = parseLocalYmd(rangeEndInput.value)
  if (!startDate || !endDate) return
  const [first, second] = startDate.getTime() <= endDate.getTime() ? [startDate, endDate] : [endDate, startDate]
  rangePreset.value = 'custom'
  rangeTimestamps.value = [startOfDay(first).getTime(), endOfDay(second).getTime()]
  rangeStartInput.value = format(first, 'yyyy-MM-dd')
  rangeEndInput.value = format(second, 'yyyy-MM-dd')
  void loadJournal()
}

async function loadJournal() {
  if (!open.value) return
  if (props.mode === 'streamer' && !props.ouid && !props.uid) return
  if (props.mode === 'viewer' && !props.streamerId) return

  const seq = ++fetchSeq
  loading.value = true
  loadError.value = null
  try {
    const res =
      props.mode === 'streamer'
        ? await getFanReviewJournal({
            ouid: props.ouid || undefined,
            uid: props.uid || undefined,
            start: rangeTimestamps.value[0],
            end: rangeTimestamps.value[1],
            includeGuard: settings.value.includeGuard,
            includeSc: settings.value.includeSc,
            minMajorGiftYuan: settings.value.minMajorGiftYuan,
          })
        : await getViewerReviewJournal({
            streamerId: props.streamerId!,
            start: rangeTimestamps.value[0],
            end: rangeTimestamps.value[1],
            includeGuard: settings.value.includeGuard,
            includeSc: settings.value.includeSc,
            minMajorGiftYuan: settings.value.minMajorGiftYuan,
          })

    if (seq !== fetchSeq || !open.value) return
    if (!res) {
      data.value = null
      loadError.value = '未能获取到回顾手账数据'
      return
    }
    data.value = res
    const validKeys = new Set(res.sampleDanmakus.map(quoteKey))
    const pruned = selectedSampleKeys.value.filter((k) => validKeys.has(k))
    if (pruned.length === 0 && customQuotes.value.length === 0 && res.sampleDanmakus.length > 0) {
      selectedSampleKeys.value = res.sampleDanmakus.slice(0, 4).map(quoteKey)
    } else {
      selectedSampleKeys.value = pruned
    }
    if (!letterSignature.value) {
      letterSignature.value = res.streamerName
    }
  } catch (err) {
    if (seq !== fetchSeq || !open.value) return
    data.value = null
    loadError.value = getUserErrorMessage(err, '加载回顾手账失败')
  } finally {
    if (seq === fetchSeq) loading.value = false
  }
}

watch(open, (isOpen) => {
  if (!isOpen) {
    fetchSeq++
    loading.value = false
    data.value = null
    loadError.value = null
    return
  }
  syncPortraitScope()
  resetPerOpenState()
  const preset = rangePreset.value === 'custom' ? '30d' : rangePreset.value
  applyPreset(preset)
})

watch(
  () => [props.mode, props.ouid, props.uid, props.streamerId] as const,
  () => {
    syncPortraitScope()
    if (!open.value) return
    resetPerOpenState()
    void loadJournal()
  },
)

watch(
  () => [settings.value.includeGuard, settings.value.includeSc, settings.value.minMajorGiftYuan],
  () => {
    if (open.value) {
      void loadJournal()
    }
  },
)

const selectedQuotes = computed<FanJournalQuoteItem[]>(() => {
  const result: FanJournalQuoteItem[] = []
  const sampleSet = new Set(selectedSampleKeys.value)
  for (const q of data.value?.sampleDanmakus ?? []) {
    if (sampleSet.has(quoteKey(q))) result.push(q)
  }
  for (const cq of customQuotes.value) {
    result.push({ time: 0, message: cq.message, liveTitle: cq.timeLabel || null })
  }
  return result.slice(0, 6)
})

function toggleSampleQuote(item: FanJournalQuoteItem) {
  const key = quoteKey(item)
  const idx = selectedSampleKeys.value.indexOf(key)
  if (idx >= 0) {
    selectedSampleKeys.value.splice(idx, 1)
    return
  }
  if (selectedSampleKeys.value.length + customQuotes.value.length >= 6) {
    toast.info('最多可摘录 6 条弹幕')
    return
  }
  selectedSampleKeys.value.push(key)
}

function addCustomQuote() {
  const text = newQuoteInput.value.trim()
  if (!text) return
  if (selectedSampleKeys.value.length + customQuotes.value.length >= 6) {
    toast.info('最多可摘录 6 条弹幕')
    return
  }
  customQuotes.value.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    message: text.slice(0, 140),
    timeLabel: '',
  })
  newQuoteInput.value = ''
}

function removeCustomQuote(id: string) {
  customQuotes.value = customQuotes.value.filter((q) => q.id !== id)
}

function appendMemeToLetter(meme: string) {
  const next = letterBody.value.trim()
    ? `${letterBody.value.trim()}\n还记得我们一起说过的「${meme}」。`
    : `还记得我们一起说过的「${meme}」，谢谢一直都在。`
  letterBody.value = next.slice(0, 600)
}

const portraitInputRef = ref<HTMLInputElement | null>(null)
const stickerInputRef = ref<HTMLInputElement | null>(null)
const viewerAvatarInputRef = ref<HTMLInputElement | null>(null)
const extractingColor = ref(false)

async function handleImagePicked(
  evt: Event,
  target: 'portrait' | 'sticker' | 'viewerAvatar',
) {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) {
    toast.error('请选择图片文件')
    return
  }
  const myPortraitSeq = target === 'portrait' ? ++portraitUploadSeq : portraitUploadSeq
  try {
    const dataUrl = await readFileAsDataUrl(file)
    if (target === 'portrait') {
      if (myPortraitSeq !== portraitUploadSeq) return
      streamerPortraitUrl.value = dataUrl
      void extractColorFromPortrait(dataUrl, true, myPortraitSeq)
    } else if (target === 'sticker') {
      stickerUrl.value = dataUrl
    } else {
      viewerAvatarOverrideUrl.value = dataUrl
    }
  } catch (err) {
    if (target !== 'portrait' || myPortraitSeq === portraitUploadSeq) {
      toast.error(getUserErrorMessage(err, '读取图片失败'))
    }
  }
}

async function extractColorFromPortrait(source?: string, silent = false, expectedPortraitSeq?: number) {
  const targetUrl = source || streamerPortraitUrl.value
  if (!targetUrl) {
    if (!silent) toast.info('请先上传本地主播立绘再自动取色')
    return
  }
  const seq = expectedPortraitSeq ?? portraitUploadSeq
  extractingColor.value = true
  try {
    const extracted = await extractPaletteFromImage(targetUrl)
    if (seq !== portraitUploadSeq) return
    if (!extracted) {
      if (!silent) toast.error('未能从该图片提取主色调')
      return
    }
    settings.value.customPrimary = extracted.primary
    settings.value.customSecondary = extracted.secondary
    settings.value.useCustomColors = true
    toast.success('已提取立绘主色调并自动校正对比度')
  } finally {
    if (seq === portraitUploadSeq) extractingColor.value = false
  }
}

function selectPalette(id: FanJournalPaletteId) {
  const p = getJournalPalette(id)
  settings.value.paletteId = id
  settings.value.useCustomColors = false
  settings.value.customPrimary = p.primary
  settings.value.customSecondary = p.secondary
}

// 预览缩放与导出（800px 基准 × scale 3 = 2400px）
const posterRef = ref<InstanceType<typeof FanReviewJournalPoster> | null>(null)
const previewScale = ref(0.72)
const capturing = ref(false)
const exporting = ref<'download' | 'copy' | null>(null)

function adjustZoom(delta: number) {
  previewScale.value = Math.min(1.0, Math.max(0.42, Number((previewScale.value + delta).toFixed(2))))
}

async function capturePosterBlob(): Promise<Blob> {
  const el = posterRef.value?.getCaptureElement()
  if (!el) throw new Error('手账画布尚未就绪')
  capturing.value = true
  try {
    await nextTick()
    await waitForJournalExportReady(el)
    return await snapdom.toBlob(el, {
      type: 'png',
      scale: 3,
      backgroundColor: null,
      embedFonts: false,
    })
  } finally {
    capturing.value = false
  }
}

function buildExportName(): string {
  const name = sanitizeFileName(data.value?.displayName || props.initialTitleName || 'fan')
  const start = formatJournalDate(data.value?.periodStart, 'yyyyMMdd') || format(new Date(), 'yyyyMMdd')
  return `回顾手账_${name}_${start}.png`
}

async function handleDownloadPng() {
  if (!data.value || exporting.value) return
  exporting.value = 'download'
  try {
    const blob = await capturePosterBlob()
    saveAs(blob, buildExportName())
    toast.success('已导出 2400px 高清回顾手账')
  } catch (err) {
    console.error('[fan-journal] export failed', err)
    toast.error('导出长图失败，请稍后重试')
  } finally {
    exporting.value = null
  }
}

async function handleCopyPng() {
  if (!data.value || exporting.value) return
  exporting.value = 'copy'
  try {
    const blob = await capturePosterBlob()
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success('已复制手账图片到剪贴板')
    } else {
      saveAs(blob, buildExportName())
      toast.info('当前浏览器不支持直接复制图片，已改为下载 PNG')
    }
  } catch (err) {
    console.error('[fan-journal] copy failed', err)
    toast.error('复制图片失败，可改用导出 PNG')
  } finally {
    exporting.value = null
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-w-[1280px] w-[calc(100vw-2rem)] h-[90dvh] p-0 gap-0 overflow-hidden flex flex-col">
      <!-- 顶部栏 -->
      <DialogHeader class="px-5 py-3 pr-14 border-b border-border shrink-0 flex flex-row items-center justify-between gap-3 space-y-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <BookOpenText class="size-4 text-primary shrink-0" />
          <DialogTitle class="text-sm font-semibold truncate">
            {{ mode === 'streamer' ? '单观众回顾手账' : '我的回顾手账' }}
          </DialogTitle>
          <Badge
            v-if="data"
            variant="secondary"
            size="xs"
            class="max-w-[220px] truncate"
          >
            {{ mode === 'streamer' ? data.displayName : data.streamerName }}
          </Badge>
          <DialogDescription class="sr-only">
            定制并导出 2400px 宽单观众回顾手账长图。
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
            :disabled="loading || !data || !!exporting"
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
            :disabled="loading || !data || !!exporting"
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
            导出 2400px PNG
          </Button>
        </div>
      </DialogHeader>

      <!-- 双栏主体 -->
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <!-- 左侧配置面板 -->
        <aside class="w-full lg:w-[364px] shrink-0 border-b lg:border-b-0 lg:border-r border-border bg-card/60 flex flex-col max-h-[42dvh] lg:max-h-none">
          <Tabs
            v-model="activeSidebarTab"
            class="flex-1 min-h-0 flex flex-col"
          >
            <div class="px-3.5 pt-3 pb-2 border-b border-border shrink-0">
              <TabsList class="w-full grid grid-cols-3">
                <TabsTrigger value="layout">版面</TabsTrigger>
                <TabsTrigger value="content">素材与文字</TabsTrigger>
                <TabsTrigger value="theme">主题配色</TabsTrigger>
              </TabsList>
            </div>

            <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
              <!-- Tab 1: 版面与口径 -->
              <TabsContent
                value="layout"
                class="mt-0 p-4 space-y-4"
              >
                <section class="space-y-2.5">
                  <span class="text-xs font-semibold text-foreground block">回顾时段</span>
                  <div class="grid grid-cols-4 gap-1">
                    <Button
                      :variant="rangePreset === '30d' ? 'default' : 'outline'"
                      size="xs"
                      @click="applyPreset('30d')"
                    >
                      近30天
                    </Button>
                    <Button
                      :variant="rangePreset === 'thisMonth' ? 'default' : 'outline'"
                      size="xs"
                      @click="applyPreset('thisMonth')"
                    >
                      本月
                    </Button>
                    <Button
                      :variant="rangePreset === 'lastMonth' ? 'default' : 'outline'"
                      size="xs"
                      @click="applyPreset('lastMonth')"
                    >
                      上月
                    </Button>
                    <Button
                      :variant="rangePreset === 'year' ? 'default' : 'outline'"
                      size="xs"
                      @click="applyPreset('year')"
                    >
                      近一年
                    </Button>
                  </div>
                  <DateRangePicker
                    v-model:start="rangeStartInput"
                    v-model:end="rangeEndInput"
                    class="w-full justify-between"
                    @update:start="handleCustomDateChange"
                    @update:end="handleCustomDateChange"
                  />
                </section>

                <Separator />

                <section class="space-y-3">
                  <FormField label="统计口径">
                    <ToggleGroup
                      :model-value="settings.statBasis"
                      type="single"
                      class="w-full grid grid-cols-2"
                      @update:model-value="$event && (settings.statBasis = $event as FanJournalStatBasis)"
                    >
                      <ToggleGroupItem value="period">所选时段</ToggleGroupItem>
                      <ToggleGroupItem value="total">累计总计</ToggleGroupItem>
                    </ToggleGroup>
                  </FormField>

                  <div class="grid grid-cols-2 gap-2">
                    <FormField
                      v-model="settings.customFirstSeenText"
                      label="自定义初遇日期"
                      placeholder="留空用系统记录"
                      class="min-w-0"
                    />
                    <FormField
                      v-model="settings.overrideVisitDays"
                      label="覆盖来访天数"
                      placeholder="留空自动统计"
                      class="min-w-0"
                    />
                  </div>

                  <SettingRow
                    v-model="settings.hideVisitDays"
                    title="隐藏来访天数卡片"
                    type="switch"
                    variant="compact"
                  />
                </section>

                <Separator />

                <section class="space-y-2">
                  <span class="text-xs font-semibold text-foreground block">显示模块</span>
                  <div class="space-y-1.5">
                    <SettingRow v-model="settings.sections.photos" title="我和你的照片" type="switch" variant="compact" />
                    <SettingRow v-model="settings.sections.firstTicket" title="相遇/本月票根" type="switch" variant="compact" />
                    <SettingRow v-model="settings.sections.stats" title="来过几天（统计）" type="switch" variant="compact" />
                    <SettingRow v-model="settings.sections.calendar" title="来过的日子（日历）" type="switch" variant="compact" />
                    <SettingRow v-model="settings.sections.gifts" title="收到的礼物" type="switch" variant="compact" />
                    <SettingRow v-model="settings.sections.quotes" title="说过的话（弹幕摘录）" type="switch" variant="compact" />
                    <SettingRow v-model="settings.sections.guards" title="上舰记录" type="switch" variant="compact" />
                    <SettingRow
                      v-if="mode === 'streamer'"
                      v-model="settings.sections.letter"
                      title="主播留言信笺"
                      type="switch"
                      variant="compact"
                    />
                  </div>
                </section>

                <Separator />

                <section class="space-y-3">
                  <span class="text-xs font-semibold text-foreground block">礼物筛选与金额</span>
                  <div class="grid grid-cols-2 gap-2">
                    <FormField label="大额门槛（元）" class="min-w-0">
                      <NumberField
                        :model-value="settings.minMajorGiftYuan"
                        :min="0"
                        :max="10000"
                        :step="10"
                        @update:model-value="settings.minMajorGiftYuan = Number($event) || 0"
                      />
                    </FormField>
                    <FormField label="大额展示条数" class="min-w-0">
                      <ToggleGroup
                        :model-value="String(settings.maxMajorGifts)"
                        type="single"
                        class="w-full grid grid-cols-3"
                        @update:model-value="$event && (settings.maxMajorGifts = Number($event) as 3 | 4 | 5)"
                      >
                        <ToggleGroupItem value="3">3</ToggleGroupItem>
                        <ToggleGroupItem value="4">4</ToggleGroupItem>
                        <ToggleGroupItem value="5">5</ToggleGroupItem>
                      </ToggleGroup>
                    </FormField>
                  </div>

                  <div class="space-y-1.5">
                    <SettingRow v-model="settings.includeGuard" title="计入大航海" type="switch" variant="compact" />
                    <SettingRow v-model="settings.includeSc" title="计入醒目留言 (SC)" type="switch" variant="compact" />
                    <SettingRow v-model="settings.showGiftAmount" title="显示礼物金额" type="switch" variant="compact" />
                    <SettingRow v-model="settings.showSmallGiftWall" title="展示常送小礼物墙" type="switch" variant="compact" />
                  </div>
                </section>
              </TabsContent>

              <!-- Tab 2: 素材与文字 -->
              <TabsContent
                value="content"
                class="mt-0 p-4 space-y-4"
              >
                <section class="space-y-2.5">
                  <span class="text-xs font-semibold text-foreground block">标题文案</span>
                  <FormField
                    v-model="settings.title"
                    label="主标题"
                    placeholder="留空自动生成：主播与观众的相遇手账"
                    :maxlength="36"
                  />
                  <FormField
                    v-model="settings.subtitle"
                    label="刊头角标"
                    :maxlength="28"
                  />
                </section>

                <Separator />

                <!-- 拍立得本地图片 -->
                <section class="space-y-3">
                  <span class="text-xs font-semibold text-foreground block">双人相框素材（本地处理）</span>

                  <input
                    ref="portraitInputRef"
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="handleImagePicked($event, 'portrait')"
                  />
                  <input
                    ref="stickerInputRef"
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="handleImagePicked($event, 'sticker')"
                  />
                  <input
                    ref="viewerAvatarInputRef"
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="handleImagePicked($event, 'viewerAvatar')"
                  />

                  <div class="grid grid-cols-1 gap-2">
                    <div class="flex items-center gap-2">
                      <Button
                        variant="outline"
                        class="flex-1 justify-start"
                        @click="portraitInputRef?.click()"
                      >
                        <ImagePlus class="size-3.5 mr-1.5" />
                        {{ streamerPortraitUrl ? '更换主播立绘' : '上传主播立绘' }}
                      </Button>
                      <Button
                        v-if="streamerPortraitUrl"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="移除立绘"
                        @click="streamerPortraitUrl = ''"
                      >
                        <X class="size-3.5" />
                      </Button>
                    </div>

                    <div class="flex items-center gap-2">
                      <Button
                        variant="outline"
                        class="flex-1 justify-start"
                        @click="stickerInputRef?.click()"
                      >
                        <ImagePlus class="size-3.5 mr-1.5" />
                        {{ stickerUrl ? '更换透明 Q 版贴纸' : '添加 Q 版贴纸（可选）' }}
                      </Button>
                      <Button
                        v-if="stickerUrl"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="移除贴纸"
                        @click="stickerUrl = ''"
                      >
                        <X class="size-3.5" />
                      </Button>
                    </div>

                    <div class="flex items-center gap-2">
                      <Button
                        variant="outline"
                        class="flex-1 justify-start"
                        @click="viewerAvatarInputRef?.click()"
                      >
                        <ImagePlus class="size-3.5 mr-1.5" />
                        {{ viewerAvatarOverrideUrl ? '恢复观众云端头像' : '手动替换观众头像' }}
                      </Button>
                      <Button
                        v-if="viewerAvatarOverrideUrl"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="恢复云端头像"
                        @click="viewerAvatarOverrideUrl = ''"
                      >
                        <X class="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div class="space-y-2.5 pt-1">
                    <div class="space-y-1">
                      <div class="flex-between text-[11px]">
                        <span class="text-muted-foreground">立绘缩放</span>
                        <span class="tabular-nums font-mono">{{ settings.portraitZoom }}%</span>
                      </div>
                      <Slider
                        :model-value="[settings.portraitZoom]"
                        :min="100"
                        :max="400"
                        :step="5"
                        @update:model-value="($event && (settings.portraitZoom = $event[0]))"
                      />
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                      <div class="space-y-1 min-w-0">
                        <div class="flex-between text-[11px]">
                          <span class="text-muted-foreground">横向焦距</span>
                          <span class="tabular-nums font-mono">{{ settings.portraitOffsetX }}%</span>
                        </div>
                        <Slider
                          :model-value="[settings.portraitOffsetX]"
                          :min="0"
                          :max="100"
                          :step="1"
                          @update:model-value="($event && (settings.portraitOffsetX = $event[0]))"
                        />
                      </div>
                      <div class="space-y-1 min-w-0">
                        <div class="flex-between text-[11px]">
                          <span class="text-muted-foreground">纵向焦距</span>
                          <span class="tabular-nums font-mono">{{ settings.portraitOffsetY }}%</span>
                        </div>
                        <Slider
                          :model-value="[settings.portraitOffsetY]"
                          :min="0"
                          :max="100"
                          :step="1"
                          @update:model-value="($event && (settings.portraitOffsetY = $event[0]))"
                        />
                      </div>
                    </div>
                    <div
                      v-if="stickerUrl"
                      class="space-y-1"
                    >
                      <div class="flex-between text-[11px]">
                        <span class="text-muted-foreground">贴纸尺寸</span>
                        <span class="tabular-nums font-mono">{{ settings.stickerScale }}%</span>
                      </div>
                      <Slider
                        :model-value="[settings.stickerScale]"
                        :min="55"
                        :max="180"
                        :step="5"
                        @update:model-value="($event && (settings.stickerScale = $event[0]))"
                      />
                    </div>
                  </div>
                </section>

                <Separator />

                <!-- 弹幕摘录选择 -->
                <section class="space-y-2.5">
                  <div class="flex-between">
                    <span class="text-xs font-semibold text-foreground">说过的话</span>
                    <span class="text-[11px] text-muted-foreground tabular-nums">
                      已选 {{ selectedQuotes.length }}/6
                    </span>
                  </div>

                  <div class="flex items-center gap-1.5">
                    <Input
                      v-model="newQuoteInput"
                      placeholder="手动补充一句弹幕…"
                      class="flex-1 min-w-0"
                      :maxlength="140"
                      @keyup.enter.prevent="addCustomQuote"
                    />
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label="添加弹幕摘录"
                      :disabled="!newQuoteInput.trim()"
                      @click="addCustomQuote"
                    >
                      <Plus class="size-3.5" />
                    </Button>
                  </div>

                  <div
                    v-if="customQuotes.length > 0"
                    class="space-y-1"
                  >
                    <div
                      v-for="cq in customQuotes"
                      :key="cq.id"
                      class="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-1.5 text-xs"
                    >
                      <span class="flex-1 min-w-0 truncate">{{ cq.message }}</span>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="删除自定义摘录"
                        @click="removeCustomQuote(cq.id)"
                      >
                        <Trash2 class="size-3 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>

                  <div
                    v-if="data?.sampleDanmakus?.length"
                    class="space-y-1.5 max-h-[180px] overflow-y-auto scrollbar-thin pr-1"
                  >
                    <label
                      v-for="q in data.sampleDanmakus"
                      :key="quoteKey(q)"
                      class="flex items-start gap-2 rounded-md border border-border px-2.5 py-2 text-xs cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <Checkbox
                        class="mt-0.5"
                        :model-value="selectedSampleKeys.includes(quoteKey(q))"
                        @update:model-value="toggleSampleQuote(q)"
                      />
                      <span class="flex-1 min-w-0">
                        <span class="block leading-relaxed wrap-anywhere">{{ q.message }}</span>
                        <span class="block text-[10.5px] text-muted-foreground tabular-nums mt-0.5">
                          {{ formatJournalDate(q.time, 'MM.dd HH:mm') }}
                        </span>
                      </span>
                    </label>
                  </div>
                </section>

                <!-- 主播私密留言（仅主播模式） -->
                <template v-if="mode === 'streamer'">
                  <Separator />
                  <section class="space-y-2.5">
                    <div class="flex-between">
                      <span class="text-xs font-semibold text-foreground">主播留言</span>
                      <span class="text-[11px] text-muted-foreground tabular-nums">
                        {{ letterBody.length }}/600
                      </span>
                    </div>

                    <div
                      v-if="data?.aiSharedMemes?.length"
                      class="space-y-1.5"
                    >
                      <span class="text-[11px] text-muted-foreground block">共同梗灵感（点击追加）</span>
                      <div class="flex flex-wrap gap-1">
                        <button
                          v-for="meme in data.aiSharedMemes"
                          :key="meme"
                          type="button"
                          class="rounded-full border border-border bg-muted/40 hover:bg-accent px-2 py-0.5 text-[11px] text-foreground transition-colors cursor-pointer"
                          @click="appendMemeToLetter(meme)"
                        >
                          + {{ meme }}
                        </button>
                      </div>
                    </div>

                    <Textarea
                      v-model="letterBody"
                      :rows="5"
                      :maxlength="600"
                      placeholder="留空则自动隐藏留言区块，最多 600 字 / 8 段"
                    />
                    <FormField
                      v-model="letterSignature"
                      label="署名"
                      placeholder="默认使用主播昵称"
                      :maxlength="24"
                    />
                  </section>
                </template>
              </TabsContent>

              <!-- Tab 3: 主题配色 -->
              <TabsContent
                value="theme"
                class="mt-0 p-4 space-y-4"
              >
                <FormField label="纸面明暗">
                  <ToggleGroup
                    :model-value="settings.themeMode"
                    type="single"
                    class="w-full grid grid-cols-2"
                    @update:model-value="$event && (settings.themeMode = $event as FanJournalThemeMode)"
                  >
                    <ToggleGroupItem value="paper">
                      <Sun class="size-3.5 mr-1.5" />
                      浅色纸感
                    </ToggleGroupItem>
                    <ToggleGroupItem value="night">
                      <Moon class="size-3.5 mr-1.5" />
                      深色星夜
                    </ToggleGroupItem>
                  </ToggleGroup>
                </FormField>

                <Separator />

                <section class="space-y-2.5">
                  <div class="flex-between">
                    <span class="text-xs font-semibold text-foreground">精选色盘</span>
                    <span class="text-[11px] text-muted-foreground tabular-nums">7 套</span>
                  </div>
                  <div class="grid grid-cols-1 gap-1.5">
                    <button
                      v-for="p in FAN_JOURNAL_PALETTES"
                      :key="p.id"
                      type="button"
                      class="w-full flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer"
                      :class="
                        !settings.useCustomColors && settings.paletteId === p.id
                          ? 'border-primary bg-primary/8 text-foreground'
                          : 'border-border hover:bg-muted/40 text-foreground'
                      "
                      @click="selectPalette(p.id)"
                    >
                      <span class="flex items-center -space-x-1 shrink-0">
                        <span
                          class="size-4 rounded-full border border-black/15"
                          :style="{ backgroundColor: p.primary }"
                        />
                        <span
                          class="size-4 rounded-full border border-black/15"
                          :style="{ backgroundColor: p.secondary }"
                        />
                      </span>
                      <span class="flex-1 text-xs font-medium">{{ p.name }}</span>
                      <Check
                        v-if="!settings.useCustomColors && settings.paletteId === p.id"
                        class="size-3.5 text-primary shrink-0"
                      />
                    </button>
                  </div>
                </section>

                <Separator />

                <section class="space-y-3">
                  <div class="flex-between">
                    <span class="text-xs font-semibold text-foreground">自定义色彩</span>
                    <Button
                      variant="outline"
                      size="xs"
                      :disabled="extractingColor || !streamerPortraitUrl"
                      @click="extractColorFromPortrait()"
                    >
                      <Loader2
                        v-if="extractingColor"
                        class="size-3 mr-1 animate-spin"
                      />
                      <Pipette
                        v-else
                        class="size-3 mr-1"
                      />
                      立绘取色
                    </Button>
                  </div>

                  <SettingRow
                    v-model="settings.useCustomColors"
                    title="启用自定义主/辅色"
                    type="switch"
                    variant="compact"
                  />

                  <div class="grid grid-cols-2 gap-2">
                    <FormField label="主色调" class="min-w-0">
                      <ColorPicker
                        v-model="settings.customPrimary"
                        :show-alpha="false"
                        @update:model-value="settings.useCustomColors = true"
                      />
                    </FormField>
                    <FormField label="辅助色" class="min-w-0">
                      <ColorPicker
                        v-model="settings.customSecondary"
                        :show-alpha="false"
                        @update:model-value="settings.useCustomColors = true"
                      />
                    </FormField>
                  </div>
                </section>
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </aside>

        <!-- 右侧实时画布预览 -->
        <main class="flex-1 min-w-0 min-h-0 bg-muted/40 overflow-auto relative">
          <div
            v-if="loading && !data"
            class="min-h-full flex-center p-8"
          >
            <div class="w-[520px] space-y-4">
              <Skeleton class="h-28 w-full rounded-xl" />
              <Skeleton class="h-56 w-full rounded-xl" />
              <Skeleton class="h-44 w-full rounded-xl" />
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
                @click="loadJournal"
              >
                <RefreshCw class="size-3.5 mr-1.5" />
                重新加载
              </Button>
            </div>
          </div>

          <div
            v-else-if="!data"
            class="min-h-full flex-center p-8"
          >
            <Empty description="暂无可生成的回顾手账数据" />
          </div>

          <div
            v-else
            class="min-h-full flex justify-center items-start p-6 sm:p-8"
          >
            <div
              class="shadow-xl origin-top"
              :style="{ zoom: capturing ? 1 : previewScale }"
            >
              <FanReviewJournalPoster
                ref="posterRef"
                :data="data"
                :settings="settings"
                :mode="mode"
                :streamer-portrait-url="streamerPortraitUrl"
                :sticker-url="stickerUrl"
                :viewer-avatar-override-url="viewerAvatarOverrideUrl"
                :selected-quotes="selectedQuotes"
                :letter-body="letterBody"
                :letter-signature="letterSignature"
              />
            </div>
          </div>
        </main>
      </div>
    </DialogContent>
  </Dialog>
</template>
