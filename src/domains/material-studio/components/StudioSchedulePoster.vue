<script setup lang="ts">
import { addWeeks, format, getISOWeek, getISOWeekYear } from 'date-fns'
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { useAccount } from '@/api/account'
import type { ResponseScheduleModel } from '@/api/generated/model'
import { getApiScheduleGet } from '@/api/generated/schedule/schedule'
import { normalizeWeek } from '@/apps/manage/pages/schedule-manage/scheduleWeekModel'
import { useBrandAssetBox } from '@/domains/material-studio/assetBoxStore'
import OverlayAssetControls from '@/domains/material-studio/components/OverlayAssetControls.vue'
import StudioStagePreview from '@/domains/material-studio/components/StudioStagePreview.vue'
import ThemePaletteControls from '@/domains/material-studio/components/ThemePaletteControls.vue'
import {
  copyElementPngToClipboard,
  createUid,
  exportElementAsPng,
  formatShortDate,
} from '@/domains/material-studio/exportUtils'
import { buildPatternCss, hexToRgba, resolveThemePalette } from '@/domains/material-studio/palette'
import { findThemeById, SCHEDULE_THEMES } from '@/domains/material-studio/themes'
import type {
  AssetCategory,
  BrandAsset,
  ScheduleDayDraft,
  ScheduleStudioDraft,
} from '@/domains/material-studio/types'
import {
  asBoolean,
  asFiniteNumber,
  asNullableString,
  asOneOf,
  asRecord,
  asString,
  sanitizeOverlay,
  useStudioDraft,
} from '@/domains/material-studio/useStudioDraft'
import { getISOWeekStart, SCHEDULE_DAYS } from '@/domains/schedule/templates/scheduleTemplateUtils'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ColorPicker } from '@/shared/ui/color-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SettingRow } from '@/shared/ui/setting-row'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, toast } from '@/shared/utils'

const emit = defineEmits<{
  openAssetBox: [category: AssetCategory]
}>()

const DRAFT_KEY = 'schedule-poster-v1'
const accountInfo = useAccount()
const { assets, findAsset } = useBrandAssetBox()

const stageRef = ref<InstanceType<typeof StudioStagePreview> | null>(null)
const panelTab = ref('style')
const syncing = ref(false)
const exporting = ref(false)
const copying = ref(false)
const isBusy = computed(() => exporting.value || copying.value)
const workspaceDate = ref(new Date())
const remoteSchedules = ref<ResponseScheduleModel[]>([])

function parseLocalYmd(ymd: string): Date | null {
  const m = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(y, mo - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null
  return dt
}

function createSampleDays(year: number, week: number): ScheduleDayDraft[] {
  const start = getISOWeekStart(year, week)
  const samples: Array<{ isRest: boolean; restText?: string; slots: Array<{ time: string; title: string; tag: string; tagColor: string }> }> = [
    { isRest: false, slots: [{ time: '20:00', title: '杂谈开场 · 周末见闻与回信', tag: '杂谈', tagColor: '#5b8def' }] },
    { isRest: true, restText: '充电休息日', slots: [] },
    { isRest: false, slots: [{ time: '20:30', title: '歌回专场 · 晚风温柔系', tag: '歌回', tagColor: '#e06c8e' }] },
    { isRest: false, slots: [{ time: '21:00', title: '双人联动 · 合作闯关', tag: '联动', tagColor: '#f0943e' }] },
    { isRest: false, slots: [{ time: '20:00', title: '舰长点歌 · 心愿夜话', tag: '舰长', tagColor: '#8d6bd6' }] },
    {
      isRest: false,
      slots: [
        { time: '14:00', title: '午后茶会 · 读评论', tag: '杂谈', tagColor: '#5b8def' },
        { time: '20:30', title: '周末歌回 · 华语经典', tag: '歌回', tagColor: '#e06c8e' },
      ],
    },
    { isRest: true, restText: '整理歌单 · 下周见', slots: [] },
  ]
  return SCHEDULE_DAYS.map((day, idx) => {
    const d = new Date(start)
    d.setDate(start.getDate() + idx)
    const sample = samples[idx]
    return {
      dayIndex: idx,
      label: day.label,
      english: day.english,
      dateText: formatShortDate(d),
      isRest: sample.isRest,
      restText: sample.restText ?? '休息日',
      slots: sample.slots.map((s) => ({ id: createUid('slot'), ...s })),
    }
  })
}

function buildDefaultDraft(): ScheduleStudioDraft {
  const now = new Date()
  const year = getISOWeekYear(now)
  const week = getISOWeek(now)
  return {
    aspect: '16:9',
    exportScale: '2x',
    themeId: 'washi',
    useAssetPalette: false,
    paletteSourceAssetId: null,
    title: '本周直播日程',
    subtitle: 'WEEKLY SCHEDULE',
    streamerName: accountInfo.value?.streamerInfo?.name || accountInfo.value?.name || '主播昵称',
    roomBadge: accountInfo.value?.biliRoomId ? `LIVE ${accountInfo.value.biliRoomId}` : 'BILIBILI LIVE',
    noticeText: '实际开播时间可能微调，请关注动态通知',
    footerText: 'Made with VTsuru Material Studio',
    showTags: true,
    showDates: true,
    showRestDays: true,
    overlay: {
      assetId: null,
      side: 'right',
      scale: 1.0,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
    },
    backdropAssetId: null,
    backdropOpacity: 0.16,
    weekAnchorYmd: format(now, 'yyyy-MM-dd'),
    days: createSampleDays(year, week),
  }
}

function sanitizeScheduleDraft(raw: unknown, defaults: ScheduleStudioDraft): ScheduleStudioDraft {
  const obj = asRecord(raw)
  if (!obj) return defaults
  const rawDays = Array.isArray(obj.days) ? obj.days : []
  const days =
    rawDays.length === 7
      ? rawDays.map((item, idx) => {
          const fallback = defaults.days[idx]
          const d = asRecord(item)
          if (!d) return fallback
          const rawSlots = Array.isArray(d.slots) ? d.slots : []
          const slots = rawSlots
            .map((s) => {
              const sr = asRecord(s)
              if (!sr) return null
              return {
                id: asString(sr.id, createUid('slot')),
                time: asString(sr.time, ''),
                title: asString(sr.title, ''),
                tag: asString(sr.tag, ''),
                tagColor: asString(sr.tagColor, '#5b8def'),
              }
            })
            .filter((s): s is NonNullable<typeof s> => s !== null)
          return {
            dayIndex: idx,
            label: asString(d.label, fallback.label),
            english: asString(d.english, fallback.english),
            dateText: asString(d.dateText, fallback.dateText),
            isRest: asBoolean(d.isRest, slots.length === 0),
            restText: asString(d.restText, fallback.restText),
            slots,
          }
        })
      : defaults.days
  const rawAnchor = asString(obj.weekAnchorYmd, defaults.weekAnchorYmd)
  return {
    aspect: asOneOf(obj.aspect, ['16:9', '3:4'] as const, defaults.aspect),
    exportScale: asOneOf(obj.exportScale, ['1x', '2x'] as const, defaults.exportScale),
    themeId: asString(obj.themeId, defaults.themeId),
    useAssetPalette: asBoolean(obj.useAssetPalette, defaults.useAssetPalette),
    paletteSourceAssetId: asNullableString(obj.paletteSourceAssetId, defaults.paletteSourceAssetId),
    title: asString(obj.title, defaults.title),
    subtitle: asString(obj.subtitle, defaults.subtitle),
    streamerName: asString(obj.streamerName, defaults.streamerName),
    roomBadge: asString(obj.roomBadge, defaults.roomBadge),
    noticeText: asString(obj.noticeText, defaults.noticeText),
    footerText: asString(obj.footerText, defaults.footerText),
    showTags: asBoolean(obj.showTags, defaults.showTags),
    showDates: asBoolean(obj.showDates, defaults.showDates),
    showRestDays: asBoolean(obj.showRestDays, defaults.showRestDays),
    overlay: sanitizeOverlay(obj.overlay, defaults.overlay),
    backdropAssetId: asNullableString(obj.backdropAssetId, defaults.backdropAssetId),
    backdropOpacity: asFiniteNumber(obj.backdropOpacity, defaults.backdropOpacity, 0, 1),
    weekAnchorYmd: parseLocalYmd(rawAnchor) ? rawAnchor : defaults.weekAnchorYmd,
    days,
  }
}

let syncSeq = 0

const { draft, storageKey, getDraftSession } = useStudioDraft<ScheduleStudioDraft>({
  studioId: DRAFT_KEY,
  createDefault: buildDefaultDraft,
  sanitize: sanitizeScheduleDraft,
  onLoaded: async ({ draft: loaded, hasSavedDraft, accountId, isCurrent }) => {
    if (!isCurrent()) return
    remoteSchedules.value = []
    const parsedAnchor = parseLocalYmd(loaded.weekAnchorYmd)
    if (parsedAnchor) {
      workspaceDate.value = parsedAnchor
    }
    if (!accountId) return
    const session = { key: storageKey.value, accountId, isCurrent }
    if (hasSavedDraft) {
      await fetchRemoteSchedules(session)
    } else {
      await syncFromStation(true, session)
    }
  },
})

watch(
  () => accountInfo.value?.id ?? null,
  () => {
    syncSeq++
    remoteSchedules.value = []
    syncing.value = false
  },
)

const workspaceYear = computed(() => getISOWeekYear(workspaceDate.value))
const workspaceWeek = computed(() => getISOWeek(workspaceDate.value))
const weekRangeText = computed(() => {
  const start = getISOWeekStart(workspaceYear.value, workspaceWeek.value)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  return `${formatShortDate(start)} — ${formatShortDate(end)}`
})

const canvasSize = computed(() =>
  draft.value.aspect === '16:9' ? { width: 1920, height: 1080 } : { width: 1440, height: 1920 },
)

const activeTheme = computed(() => findThemeById(SCHEDULE_THEMES, draft.value.themeId))
const paletteSourceAsset = computed<BrandAsset | undefined>(() => {
  if (draft.value.paletteSourceAssetId) return findAsset(draft.value.paletteSourceAssetId)
  return assets.value.find((a) => Boolean(a.palette))
})
const resolved = computed(() =>
  resolveThemePalette(activeTheme.value, paletteSourceAsset.value?.palette, draft.value.useAssetPalette),
)
const patternStyle = computed(() => buildPatternCss(resolved.value.pattern, resolved.value.isDark, resolved.value.border))
const overlayAsset = computed(() => findAsset(draft.value.overlay.assetId))
const backdropAsset = computed(() => findAsset(draft.value.backdropAssetId))
const backdropOptions = computed(() => assets.value.filter((a) => a.category === 'backdrop' || a.category === 'portrait'))

const hasOverlay = computed(() => Boolean(overlayAsset.value))

function applyRemoteWeek(year: number, week: number, quiet = false): boolean {
  const found = remoteSchedules.value.find((s) => s.year === year && s.week === week)
  const start = getISOWeekStart(year, week)
  if (!found) {
    if (!quiet) toast.info(`${year} 年第 ${week} 周暂无站内排班，保留当前编辑内容`)
    return false
  }
  const normalized = normalizeWeek(found)
  draft.value.days = SCHEDULE_DAYS.map((day, idx) => {
    const d = new Date(start)
    d.setDate(start.getDate() + idx)
    const entries = (normalized.days[idx] ?? []).filter((e) => e.title || e.time || e.tag)
    return {
      dayIndex: idx,
      label: day.label,
      english: day.english,
      dateText: formatShortDate(d),
      isRest: entries.length === 0,
      restText: '休息日',
      slots: entries.map((e) => ({
        id: createUid('slot'),
        time: e.time ?? '',
        title: e.title ?? '',
        tag: e.tag ?? '',
        tagColor: e.tagColor ?? resolved.value.primary,
      })),
    }
  })
  if (!quiet) toast.success(`已同步 ${year} 年第 ${week} 周日程`)
  return true
}

async function fetchRemoteSchedules(
  session?: { key: string; accountId: number | null; isCurrent: () => boolean },
): Promise<boolean> {
  const activeSession = session ?? getDraftSession()
  const targetAccountId = activeSession.accountId
  if (!targetAccountId || !activeSession.isCurrent()) return false
  const mySeq = ++syncSeq
  const isStillCurrent = () => mySeq === syncSeq && activeSession.isCurrent()
  try {
    const data = await getApiScheduleGet({ id: String(targetAccountId) })
    if (!isStillCurrent()) return false
    if (data.code !== 200) throw new Error(data.message || '加载失败')
    remoteSchedules.value = (data.data ?? []).map((w) => normalizeWeek(w))
    return true
  } catch (error) {
    if (isStillCurrent()) {
      console.warn('[material-studio] 预加载站内日程失败', error)
    }
    return false
  }
}

async function syncFromStation(
  quiet = false,
  session?: { key: string; accountId: number | null; isCurrent: () => boolean },
) {
  const activeSession = session ?? getDraftSession()
  const targetAccountId = activeSession.accountId
  if (!targetAccountId || !activeSession.isCurrent()) return
  const mySeq = ++syncSeq
  const isStillCurrent = () => mySeq === syncSeq && activeSession.isCurrent()
  syncing.value = true
  try {
    const data = await getApiScheduleGet({ id: String(targetAccountId) })
    if (!isStillCurrent()) return
    if (data.code !== 200) throw new Error(data.message || '加载失败')
    remoteSchedules.value = (data.data ?? []).map((w) => normalizeWeek(w))
    draft.value.streamerName =
      draft.value.streamerName || accountInfo.value?.streamerInfo?.name || accountInfo.value?.name || ''
    if (accountInfo.value?.biliRoomId) draft.value.roomBadge = `LIVE ${accountInfo.value.biliRoomId}`
    applyRemoteWeek(workspaceYear.value, workspaceWeek.value, quiet)
  } catch (error) {
    if (!quiet && isStillCurrent()) toast.error(formatUserError('同步站内日程失败', error))
  } finally {
    if (mySeq === syncSeq) syncing.value = false
  }
}

function shiftWeek(offset: number) {
  const start = getISOWeekStart(workspaceYear.value, workspaceWeek.value)
  const nextDate = addWeeks(start, offset)
  workspaceDate.value = nextDate
  draft.value.weekAnchorYmd = format(nextDate, 'yyyy-MM-dd')
  const applied = applyRemoteWeek(workspaceYear.value, workspaceWeek.value, true)
  if (!applied) {
    const nextStart = getISOWeekStart(workspaceYear.value, workspaceWeek.value)
    draft.value.days = draft.value.days.map((day, idx) => {
      const d = new Date(nextStart)
      d.setDate(nextStart.getDate() + idx)
      return { ...day, dateText: formatShortDate(d) }
    })
  }
}

function addSlot(dayIndex: number) {
  const day = draft.value.days[dayIndex]
  if (!day) return
  day.isRest = false
  day.slots.push({
    id: createUid('slot'),
    time: '20:00',
    title: '新直播节目',
    tag: '直播',
    tagColor: resolved.value.primary,
  })
}

function removeSlot(dayIndex: number, slotId: string) {
  const day = draft.value.days[dayIndex]
  if (!day) return
  day.slots = day.slots.filter((s) => s.id !== slotId)
  if (!day.slots.length) day.isRest = true
}

function resetSample() {
  draft.value.days = createSampleDays(workspaceYear.value, workspaceWeek.value)
  toast.info('已恢复示例日程')
}

async function handleExport() {
  const el = stageRef.value?.getCaptureElement()
  if (!el) return
  exporting.value = true
  try {
    const dpr = draft.value.exportScale === '2x' ? 2 : 1
    await exportElementAsPng(el, {
      fileName: `周表_${draft.value.streamerName}_${workspaceYear.value}W${workspaceWeek.value}`,
      dpr,
      backgroundColor: resolved.value.paper,
    })
    toast.success(draft.value.aspect === '16:9' && dpr === 2 ? '已导出 4K (3840×2160) PNG' : '已导出高清 PNG')
  } catch (error) {
    toast.error(formatUserError('导出失败', error))
  } finally {
    exporting.value = false
  }
}

async function handleCopy() {
  const el = stageRef.value?.getCaptureElement()
  if (!el) return
  copying.value = true
  try {
    await copyElementPngToClipboard(el, { dpr: 1, backgroundColor: resolved.value.paper })
    toast.success('已复制周表图片到剪贴板')
  } catch (error) {
    toast.error(formatUserError('复制失败', error))
  } finally {
    copying.value = false
  }
}

function applyPickedAsset(asset: BrandAsset) {
  if (asset.category === 'backdrop') {
    draft.value.backdropAssetId = asset.id
  } else {
    draft.value.overlay = { ...draft.value.overlay, assetId: asset.id }
  }
  if (asset.palette) {
    draft.value.paletteSourceAssetId = asset.id
  }
}

function applyAssetPalette(asset: BrandAsset) {
  if (!asset.palette) return
  draft.value.paletteSourceAssetId = asset.id
  draft.value.useAssetPalette = true
}

function setAspect(val: unknown) {
  if (val === '16:9' || val === '3:4') draft.value.aspect = val
}

function setExportScale(val: unknown) {
  if (val === '1x' || val === '2x') draft.value.exportScale = val
}

function setBackdrop(val: unknown) {
  const s = String(val ?? '__none__')
  draft.value.backdropAssetId = s === '__none__' ? null : s
}

function setBackdropOpacity(val: number[] | undefined) {
  if (val?.length) draft.value.backdropOpacity = val[0]
}

defineExpose({ applyPickedAsset, applyAssetPalette })
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
    <!-- 左侧控制栏 -->
    <div class="rounded-xl border border-border bg-card flex flex-col overflow-hidden lg:h-[calc(100vh-248px)] lg:max-h-[860px]">
      <div class="p-3 border-b border-border/60 flex items-center justify-between gap-2">
        <div class="flex items-center gap-1">
          <Button variant="outline" size="icon-xs" aria-label="上一周" @click="shiftWeek(-1)">
            <ChevronLeft class="size-3.5" />
          </Button>
          <span class="px-2 text-xs font-medium tabular-nums">{{ workspaceYear }} · W{{ workspaceWeek }}</span>
          <Button variant="outline" size="icon-xs" aria-label="下一周" @click="shiftWeek(1)">
            <ChevronRight class="size-3.5" />
          </Button>
        </div>
        <Button variant="outline" :disabled="syncing" @click="syncFromStation(false)">
          <RefreshCw class="size-3.5" :class="syncing ? 'animate-spin' : ''" />
          同步日程
        </Button>
      </div>

      <Tabs v-model="panelTab" class="flex-1 min-h-0 flex flex-col">
        <div class="px-3 pt-2.5">
          <TabsList class="w-full grid grid-cols-3">
            <TabsTrigger value="style">版式主题</TabsTrigger>
            <TabsTrigger value="days">排班内容</TabsTrigger>
            <TabsTrigger value="assets">立绘底图</TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea class="flex-1 min-w-0 [&_[data-reka-scroll-area-viewport]>div]:!block">
          <TabsContent value="style" class="p-3 space-y-4 mt-0">
            <div class="grid grid-cols-2 gap-2">
              <FormField label="画幅" class="min-w-0">
                <ToggleGroup
                  type="single"
                  :model-value="draft.aspect"
                  class="w-full grid grid-cols-2"
                  @update:model-value="setAspect"
                >
                  <ToggleGroupItem value="16:9">16:9</ToggleGroupItem>
                  <ToggleGroupItem value="3:4">3:4</ToggleGroupItem>
                </ToggleGroup>
              </FormField>
              <FormField label="导出精度" class="min-w-0">
                <ToggleGroup
                  type="single"
                  :model-value="draft.exportScale"
                  class="w-full grid grid-cols-2"
                  @update:model-value="setExportScale"
                >
                  <ToggleGroupItem value="1x">标准</ToggleGroupItem>
                  <ToggleGroupItem value="2x">4K/2x</ToggleGroupItem>
                </ToggleGroup>
              </FormField>
            </div>

            <div class="space-y-2">
              <div class="text-xs font-semibold text-foreground">主题皮肤</div>
              <ThemePaletteControls
                v-model:theme-id="draft.themeId"
                v-model:use-asset-palette="draft.useAssetPalette"
                v-model:palette-source-asset-id="draft.paletteSourceAssetId"
                :themes="SCHEDULE_THEMES"
                @open-assets="emit('openAssetBox', 'portrait')"
              />
            </div>

            <div class="space-y-3">
              <div class="text-xs font-semibold text-foreground">文案信息</div>
              <div class="grid grid-cols-2 gap-2">
                <FormField v-model="draft.title" label="主标题" class="min-w-0" />
                <FormField v-model="draft.subtitle" label="英文副题" class="min-w-0" />
              </div>
              <div class="grid grid-cols-2 gap-2">
                <FormField v-model="draft.streamerName" label="主播署名" class="min-w-0" />
                <FormField v-model="draft.roomBadge" label="角标徽章" class="min-w-0" />
              </div>
              <FormField v-model="draft.noticeText" label="提示备注" />
              <FormField v-model="draft.footerText" label="底部落款" />
            </div>

            <div class="space-y-2">
              <SettingRow v-model="draft.showDates" variant="compact" type="switch" title="显示日期" />
              <SettingRow v-model="draft.showTags" variant="compact" type="switch" title="显示分类标签" />
              <SettingRow v-model="draft.showRestDays" variant="compact" type="switch" title="突出休息日卡片" />
            </div>
          </TabsContent>

          <TabsContent value="days" class="p-3 space-y-3 mt-0">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] text-muted-foreground tabular-nums">{{ weekRangeText }}</span>
              <Button variant="ghost" size="xs" @click="resetSample">
                <RotateCcw class="size-3" />
                填充示例
              </Button>
            </div>

            <div
              v-for="day in draft.days"
              :key="day.dayIndex"
              class="rounded-lg border border-border/80 bg-muted/15 p-2.5 space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <Badge variant="outline" size="sm">{{ day.label }}</Badge>
                  <span class="text-[11px] text-muted-foreground tabular-nums">{{ day.dateText }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="text-[11px] text-muted-foreground">休息</span>
                  <Switch v-model="day.isRest" />
                </div>
              </div>

              <FormField v-if="day.isRest" v-model="day.restText" placeholder="例如：休息充电" />

              <template v-else>
                <div
                  v-for="slot in day.slots"
                  :key="slot.id"
                  class="rounded-md border border-border/60 bg-background p-2 space-y-1.5"
                >
                  <div class="flex items-center gap-1.5">
                    <Input v-model="slot.time" placeholder="20:00" class="w-24 shrink-0" />
                    <Input v-model="slot.tag" placeholder="标签" class="flex-1 min-w-0" />
                    <ColorPicker v-model="slot.tagColor" size="xs" :show-alpha="false" />
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="删除时段"
                      class="text-muted-foreground hover:text-destructive shrink-0"
                      @click="removeSlot(day.dayIndex, slot.id)"
                    >
                      <Trash2 class="size-3" />
                    </Button>
                  </div>
                  <Input v-model="slot.title" placeholder="直播标题内容" />
                </div>
                <Button variant="outline" class="w-full" @click="addSlot(day.dayIndex)">
                  <Plus class="size-3.5" />
                  添加时段
                </Button>
              </template>
            </div>
          </TabsContent>

          <TabsContent value="assets" class="p-3 space-y-4 mt-0">
            <OverlayAssetControls
              v-model:overlay="draft.overlay"
              label="主立绘叠加"
              @pick-portrait="emit('openAssetBox', 'portrait')"
            />

            <div class="border-t border-border/60 pt-3 space-y-3">
              <FormField label="背景铺底图">
                <Select :model-value="draft.backdropAssetId ?? '__none__'" @update:model-value="setBackdrop">
                  <SelectTrigger class="w-full">
                    <SelectValue placeholder="不使用底图" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">不使用底图</SelectItem>
                    <SelectItem v-for="asset in backdropOptions" :key="asset.id" :value="asset.id">
                      {{ asset.name }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField v-if="draft.backdropAssetId" label="底图透明度" :extra="`${Math.round(draft.backdropOpacity * 100)}%`">
                <Slider :model-value="[draft.backdropOpacity]" :min="0.04" :max="0.6" :step="0.02" @update:model-value="setBackdropOpacity" />
              </FormField>
            </div>
          </TabsContent>
        </ScrollArea>
      </Tabs>

      <div class="p-3 border-t border-border/60 flex items-center gap-2 bg-muted/20">
        <Button variant="outline" class="flex-1" :disabled="isBusy" @click="handleCopy">
          <Copy class="size-3.5" />
          {{ copying ? '复制中' : '复制图片' }}
        </Button>
        <Button variant="brand" class="flex-1" :disabled="isBusy" @click="handleExport">
          <Download class="size-3.5" />
          {{ exporting ? '导出中' : draft.aspect === '16:9' && draft.exportScale === '2x' ? '导出 4K' : '导出 PNG' }}
        </Button>
      </div>
    </div>

    <!-- 右侧实时画幅 -->
    <div class="min-w-0">
      <StudioStagePreview
        ref="stageRef"
        :width="canvasSize.width"
        :height="canvasSize.height"
        :label="`${activeTheme.name} · ${weekRangeText}`"
      >
        <div
          class="relative w-full h-full overflow-hidden flex flex-col justify-between"
          :style="{
            background: resolved.bgGradient || resolved.paper,
            color: resolved.ink,
            fontFamily: resolved.bodyFont,
            padding: draft.aspect === '16:9' ? '56px 64px 44px' : '72px 64px 56px',
          }"
        >
          <!-- 纹理底纹 -->
          <div class="absolute inset-0 pointer-events-none" :style="patternStyle" />

          <!-- 底图 -->
          <img
            v-if="backdropAsset"
            :src="backdropAsset.dataUrl"
            alt=""
            class="absolute inset-0 w-full h-full object-cover pointer-events-none"
            :style="{ opacity: draft.backdropOpacity }"
          />

          <!-- 立绘层 -->
          <div
            v-if="overlayAsset"
            class="absolute bottom-0 pointer-events-none flex items-end justify-center"
            :style="{
              [draft.overlay.side]: draft.aspect === '16:9' ? '-12px' : '-20px',
              width: draft.aspect === '16:9' ? '640px' : '620px',
              height: draft.aspect === '16:9' ? '1040px' : '900px',
              opacity: draft.overlay.opacity,
              transform: `translate(${draft.overlay.offsetX}px, ${draft.overlay.offsetY}px) scale(${draft.overlay.scale})`,
              transformOrigin: 'bottom center',
              zIndex: 1,
            }"
          >
            <img
              :src="overlayAsset.dataUrl"
              alt=""
              class="max-w-full max-h-full object-contain object-bottom drop-shadow-[0_18px_40px_rgba(0,0,0,0.18)]"
            />
          </div>

          <!-- 页眉 -->
          <header
            class="relative z-10 flex items-end justify-between gap-6"
            :style="{
              paddingLeft: hasOverlay && draft.aspect === '16:9' && draft.overlay.side === 'left' ? '540px' : '0px',
              paddingRight: hasOverlay && draft.aspect === '16:9' && draft.overlay.side === 'right' ? '540px' : '0px',
            }"
          >
            <div class="space-y-2">
              <div class="flex items-center gap-3">
                <span
                  class="inline-flex items-center gap-2 px-4 py-1.5 text-[18px] font-semibold tracking-[0.14em]"
                  :style="{
                    backgroundColor: resolved.primary,
                    color: resolved.isDark ? '#11121a' : '#ffffff',
                    borderRadius: `${Math.min(999, resolved.cardRadius + 4)}px`,
                  }"
                >
                  <Calendar class="size-4" />
                  {{ draft.roomBadge }}
                </span>
                <span class="text-[20px] font-medium tracking-[0.2em]" :style="{ color: resolved.muted }">
                  {{ draft.subtitle }}
                </span>
              </div>
              <h1
                class="m-0 font-bold tracking-tight leading-none"
                :style="{
                  fontFamily: resolved.headingFont,
                  fontSize: draft.aspect === '16:9' ? '74px' : '82px',
                  color: resolved.ink,
                }"
              >
                {{ draft.title }}
              </h1>
            </div>

            <div class="text-right space-y-1.5 shrink-0">
              <div class="text-[28px] font-bold tabular-nums" :style="{ color: resolved.primary }">
                {{ weekRangeText }}
              </div>
              <div class="text-[20px]" :style="{ color: resolved.muted }">
                {{ draft.streamerName }} · {{ workspaceYear }} W{{ workspaceWeek }}
              </div>
            </div>
          </header>

          <!-- 周程主体 -->
          <main
            class="relative z-10 flex-1 flex flex-col justify-center my-8"
            :style="{
              paddingLeft: hasOverlay && draft.aspect === '16:9' && draft.overlay.side === 'left' ? '540px' : '0px',
              paddingRight: hasOverlay && draft.aspect === '16:9' && draft.overlay.side === 'right' ? '540px' : '0px',
            }"
          >
            <!-- 16:9 宽屏排布 -->
            <div v-if="draft.aspect === '16:9'" class="grid grid-cols-4 gap-5">
              <div
                v-for="day in draft.days"
                :key="day.dayIndex"
                class="flex flex-col p-5 border"
                :style="{
                  backgroundColor: day.isRest && draft.showRestDays ? hexToRgba(resolved.surface, resolved.isDark ? 0.45 : 0.62) : resolved.surface,
                  borderColor: day.isRest && draft.showRestDays ? hexToRgba(resolved.border, 0.7) : resolved.border,
                  borderRadius: `${resolved.cardRadius}px`,
                  minHeight: '280px',
                  borderStyle: day.isRest && draft.showRestDays ? 'dashed' : 'solid',
                }"
              >
                <div class="flex items-baseline justify-between pb-3 mb-3 border-b" :style="{ borderColor: hexToRgba(resolved.border, 0.65) }">
                  <div class="flex items-baseline gap-2.5">
                    <span class="text-[30px] font-bold" :style="{ fontFamily: resolved.headingFont, color: day.isRest ? resolved.muted : resolved.ink }">
                      {{ day.label }}
                    </span>
                    <span class="text-[16px] tracking-[0.18em] font-semibold" :style="{ color: day.isRest ? resolved.muted : resolved.primary }">
                      {{ day.english }}
                    </span>
                  </div>
                  <span v-if="draft.showDates" class="text-[18px] tabular-nums" :style="{ color: resolved.muted }">
                    {{ day.dateText }}
                  </span>
                </div>

                <div v-if="day.isRest" class="flex-1 flex items-center justify-center text-[24px] font-medium tracking-widest" :style="{ color: resolved.muted }">
                  {{ day.restText || '休息日' }}
                </div>

                <div v-else class="flex-1 flex flex-col gap-3">
                  <div
                    v-for="slot in day.slots"
                    :key="slot.id"
                    class="rounded-xl p-3.5 space-y-1.5"
                    :style="{ backgroundColor: hexToRgba(slot.tagColor || resolved.primary, resolved.isDark ? 0.16 : 0.08) }"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-[22px] font-bold tabular-nums" :style="{ color: resolved.ink }">
                        {{ slot.time || '待定' }}
                      </span>
                      <span
                        v-if="draft.showTags && slot.tag"
                        class="px-2.5 py-0.5 text-[15px] font-semibold rounded-full text-white"
                        :style="{ backgroundColor: slot.tagColor || resolved.primary }"
                      >
                        {{ slot.tag }}
                      </span>
                    </div>
                    <div class="text-[21px] leading-snug font-medium" :style="{ color: resolved.ink }">
                      {{ slot.title }}
                    </div>
                  </div>
                </div>
              </div>

              <!-- 第 8 格：本周备注卡 -->
              <div
                class="flex flex-col justify-between p-5 border"
                :style="{
                  backgroundColor: resolved.accentBg,
                  borderColor: hexToRgba(resolved.primary, 0.28),
                  borderRadius: `${resolved.cardRadius}px`,
                  minHeight: '280px',
                }"
              >
                <div class="space-y-2">
                  <div class="text-[17px] font-semibold tracking-[0.2em]" :style="{ color: resolved.primary }">
                    NOTICE
                  </div>
                  <div class="text-[23px] leading-relaxed font-medium" :style="{ color: resolved.ink }">
                    {{ draft.noticeText }}
                  </div>
                </div>
                <div class="pt-4 border-t text-[18px]" :style="{ borderColor: hexToRgba(resolved.primary, 0.2), color: resolved.muted }">
                  共 {{ draft.days.filter((d) => !d.isRest).length }} 天开播 · {{ draft.days.reduce((n, d) => n + (d.isRest ? 0 : d.slots.length), 0) }} 场安排
                </div>
              </div>
            </div>

            <!-- 3:4 竖版排布 -->
            <div
              v-else
              class="flex flex-col gap-4"
              :style="{
                paddingRight: hasOverlay && draft.overlay.side === 'right' ? '260px' : '0px',
                paddingLeft: hasOverlay && draft.overlay.side === 'left' ? '260px' : '0px',
              }"
            >
              <div
                v-for="day in draft.days"
                :key="day.dayIndex"
                class="flex items-stretch gap-5 p-5 border"
                :style="{
                  backgroundColor: day.isRest && draft.showRestDays ? hexToRgba(resolved.surface, resolved.isDark ? 0.45 : 0.65) : resolved.surface,
                  borderColor: resolved.border,
                  borderRadius: `${resolved.cardRadius}px`,
                  borderStyle: day.isRest && draft.showRestDays ? 'dashed' : 'solid',
                }"
              >
                <div class="w-[165px] shrink-0 flex flex-col justify-center pr-4 border-r" :style="{ borderColor: hexToRgba(resolved.border, 0.7) }">
                  <div class="text-[16px] tracking-[0.2em] font-semibold" :style="{ color: day.isRest ? resolved.muted : resolved.primary }">
                    {{ day.english }}
                  </div>
                  <div class="text-[36px] font-bold leading-tight" :style="{ fontFamily: resolved.headingFont, color: day.isRest ? resolved.muted : resolved.ink }">
                    {{ day.label }}
                  </div>
                  <div v-if="draft.showDates" class="text-[18px] tabular-nums" :style="{ color: resolved.muted }">
                    {{ day.dateText }}
                  </div>
                </div>

                <div v-if="day.isRest" class="flex-1 flex items-center text-[26px] font-medium tracking-widest" :style="{ color: resolved.muted }">
                  {{ day.restText || '休息日' }}
                </div>

                <div v-else class="flex-1 flex flex-col justify-center gap-3">
                  <div
                    v-for="slot in day.slots"
                    :key="slot.id"
                    class="flex items-center gap-4"
                  >
                    <span class="text-[26px] font-bold tabular-nums w-[108px] shrink-0" :style="{ color: resolved.primary }">
                      {{ slot.time || '待定' }}
                    </span>
                    <span
                      v-if="draft.showTags && slot.tag"
                      class="px-3 py-1 text-[17px] font-semibold rounded-full text-white shrink-0"
                      :style="{ backgroundColor: slot.tagColor || resolved.primary }"
                    >
                      {{ slot.tag }}
                    </span>
                    <span class="text-[27px] font-medium leading-snug" :style="{ color: resolved.ink }">
                      {{ slot.title }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </main>

          <!-- 页脚 -->
          <footer class="relative z-10 flex items-center justify-between pt-4 border-t" :style="{ borderColor: hexToRgba(resolved.border, 0.7), color: resolved.muted }">
            <span class="text-[20px]">{{ draft.noticeText }}</span>
            <span class="text-[18px] tracking-wider">{{ draft.footerText }}</span>
          </footer>
        </div>
      </StudioStagePreview>
    </div>
  </div>
</template>
