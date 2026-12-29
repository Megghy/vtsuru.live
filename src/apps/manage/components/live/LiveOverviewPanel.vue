<script setup lang="ts">
import { snapdom } from '@zumer/snapdom'
import {
  Banknote as Money24Regular,
  BookmarkPlus as BookmarkAdd24Regular,
  ChartLine as DataTrending24Regular,
  Clock as Clock24Regular,
  Copy as Copy24Regular,
  FileSpreadsheet,
  Hand as HandRight24Regular,
  Image as ImageIcon,
  MessageCircle as Chat24Regular,
  ReceiptText,
  RefreshCw,
  Sparkles,
  Trophy as Trophy24Filled,
  User as Person24Regular,
} from 'lucide-vue-next'
import { useClipboard } from '@vueuse/core'
import { saveAs } from 'file-saver'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'

import { useAccount } from '@/api/account'
import { getLiveDanmakuSentiment, type LiveDanmakuSentimentReport } from '@/api/ai-tools'
import type { DanmakuModel } from '@/api/client-types'
import { getApiLiveRanking } from '@/api/generated/live/live'
import type { ResponseLiveInfoModel, ResponseLiveRankingEntryModel } from '@/api/generated/model'
import { EventDataTypes } from '@/api/generated/model'
import { getLiveSessionInsights, type LiveSessionInsightsResponse } from '@/api/liveInsights'
import ThankYouGeneratorDialog from '@/domains/thank-you/ThankYouGeneratorDialog.vue'
import type { LiveHighlightMarker } from '@/apps/live-dashboard/core/db'
import { dashboardDB } from '@/apps/live-dashboard/core/db'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Checkbox } from '@/shared/ui/checkbox'
import { Empty } from '@/shared/ui/empty'
import { NumberField } from '@/shared/ui/number-field'
import { Progress } from '@/shared/ui/progress'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { formatUserError, getUserErrorMessage } from '@/shared/utils'
import { escapeCsvCell } from '@/shared/utils/csv'
import type { HighlightEntry } from '@/shared/utils/liveHighlights'
import {
  buildHighlightCommentText,
  buildHighlightSrtText,
  detectAutoHighlights,
} from '@/shared/utils/liveHighlights'
import { formatBiliOffset } from '@/shared/utils/songTimeline'

const props = defineProps<{
  live: ResponseLiveInfoModel
  danmakus: DanmakuModel[]
}>()

const account = useAccount()

const rankingList = ref<ResponseLiveRankingEntryModel[]>([])
const isRankingLoading = ref(false)
const thankYouDialogOpen = ref(false)
const insights = ref<LiveSessionInsightsResponse | null>(null)
const recapRootRef = ref<HTMLElement | null>(null)
const exportingImage = ref(false)
let insightsSeq = 0

async function fetchInsights() {
  const seq = ++insightsSeq
  insights.value = null
  const targetLiveId = props.live.liveId
  if (!targetLiveId) {
    return
  }
  try {
    const res = await getLiveSessionInsights(targetLiveId)
    if (seq !== insightsSeq) return
    insights.value = res
  } catch {
    if (seq !== insightsSeq) return
    insights.value = null
  }
}

// 弹幕情绪分析
const sentimentReport = ref<LiveDanmakuSentimentReport | null>(null)
const sentimentLoading = ref(false)
const sentimentError = ref<string | null>(null)
let sentimentAbort: AbortController | null = null

const sentimentMaxBucketCount = computed(() =>
  Math.max(1, ...(sentimentReport.value?.buckets.map((b) => b.count) ?? [1])),
)

async function analyzeDanmakuSentiment() {
  if (!props.live.liveId) return
  sentimentAbort?.abort()
  const abort = new AbortController()
  sentimentAbort = abort
  sentimentLoading.value = true
  sentimentError.value = null
  try {
    sentimentReport.value = await getLiveDanmakuSentiment(props.live.liveId, abort.signal)
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    sentimentError.value = getUserErrorMessage(err, '弹幕情绪分析失败')
    toast.error(formatUserError('弹幕情绪分析失败', err))
  } finally {
    if (sentimentAbort === abort) {
      sentimentLoading.value = false
    }
  }
}

watch(
  () => props.live.liveId,
  () => {
    sentimentAbort?.abort()
    sentimentAbort = null
    sentimentReport.value = null
    sentimentError.value = null
    sentimentLoading.value = false
  },
)

onUnmounted(() => {
  sentimentAbort?.abort()
})

// 基础时长
const durationMinutes = computed(() => {
  const start = Number(props.live.startAt) || 0
  const end = props.live.isFinish ? Number(props.live.stopAt) || start : Date.now()
  return Math.max(0, Math.floor((end - start) / 60000))
})

const durationText = computed(() => {
  const mins = durationMinutes.value
  if (mins < 1) return '不足 1 分钟'
  const hours = Math.floor(mins / 60)
  const remMins = mins % 60
  if (hours > 0) {
    return remMins > 0 ? `${hours} 小时 ${remMins} 分` : `${hours} 小时`
  }
  return `${mins} 分钟`
})

function formatTimeHHmm(val: number | string | undefined | null) {
  if (!val) return ''
  const d = new Date(Number(val))
  if (isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// 观众画像去重与转化率
const chatterStats = computed(() => {
  const interactors = new Set<string>()
  const chatters = new Set<string>()
  const payers = new Set<string>()

  for (const d of props.danmakus) {
    const uid = d.ouId || (d.uId ? String(d.uId) : '')
    if (!uid) continue
    interactors.add(uid)
    if (d.type === EventDataTypes.Message) {
      chatters.add(uid)
    }
    if (
      (d.type === EventDataTypes.Gift || d.type === EventDataTypes.SC || d.type === EventDataTypes.Guard) &&
      (d.price || 0) > 0
    ) {
      payers.add(uid)
    }
  }

  const uniqueInteractors = insights.value?.uniqueInteractors ?? Math.max(interactors.size, chatters.size, payers.size)
  const uniqueChatters = insights.value?.uniqueChatters ?? (chatters.size || (props.live.danmakusCount > 0 ? 1 : 0))
  const uniquePayers = insights.value?.uniquePayers ?? payers.size
  const avgDanmakuPerUser = uniqueChatters > 0 ? (props.live.danmakusCount / uniqueChatters).toFixed(1) : '0'
  const payRate =
    insights.value?.payRate !== undefined
      ? insights.value.payRate * 100
      : uniqueInteractors > 0
        ? (uniquePayers / uniqueInteractors) * 100
        : 0
  const arppu =
    insights.value?.arppu !== undefined
      ? insights.value.arppu
      : uniquePayers > 0
        ? (props.live.totalIncome || 0) / uniquePayers
        : 0
  const maxOnline = insights.value?.maxOnline ?? null
  const newAudienceCount = insights.value?.newAudienceCount ?? null
  const returningAudienceCount = insights.value?.returningAudienceCount ?? null
  const newAudienceRatio =
    newAudienceCount !== null && returningAudienceCount !== null && newAudienceCount + returningAudienceCount > 0
      ? Math.round((newAudienceCount / (newAudienceCount + returningAudienceCount)) * 100)
      : null

  return {
    uniqueInteractors,
    uniqueChatters,
    uniquePayers,
    avgDanmakuPerUser,
    payRateText: `${payRate.toFixed(1)}%`,
    arppuText: `¥${arppu.toFixed(1)}`,
    maxOnline,
    newAudienceCount,
    returningAudienceCount,
    newAudienceRatio,
  }
})

// 收入构成分析与盲盒盈亏统计
const incomeBreakdown = computed(() => {
  let sc = 0
  let gift = 0
  let guard = 0
  let mysteryCount = 0
  let mysteryCost = 0
  let mysteryValue = 0

  for (const d of props.danmakus) {
    const price = d.price || 0
    if (d.type === EventDataTypes.SC) sc += price
    else if (d.type === EventDataTypes.Gift) {
      gift += price
      if (d.mysteryBoxName || (d.mysteryBoxPrice ?? 0) > 0) {
        mysteryCount += Math.max(1, d.num || 1)
        mysteryCost += price
        mysteryValue += d.mysteryBoxPrice ?? 0
      }
    } else if (d.type === EventDataTypes.Guard) guard += price
  }

  const total = props.live.totalIncome || sc + gift + guard || 0
  const scPercent = total > 0 ? Math.round((sc / total) * 100) : 0
  const giftPercent = total > 0 ? Math.round((gift / total) * 100) : 0
  const guardPercent = total > 0 ? Math.round((guard / total) * 100) : 0
  const mysteryProfit = Math.round((mysteryValue - mysteryCost) * 100) / 100

  return {
    total,
    sc: sc.toFixed(1),
    gift: gift.toFixed(1),
    guard: guard.toFixed(1),
    scPercent,
    giftPercent,
    guardPercent,
    mysteryCount,
    mysteryCost: mysteryCost.toFixed(1),
    mysteryValue: mysteryValue.toFixed(1),
    mysteryProfit,
  }
})

// 弹幕时段密度走势分桶
interface TimeBucket {
  label: string
  timeRange: string
  danmakuCount: number
  income: number
  guardCount: number
  majorGiftCount: number
  danmakuHeightPercent: number
}

const activityBuckets = computed<TimeBucket[]>(() => {
  const start = Number(props.live.startAt) || 0
  if (!start || props.danmakus.length === 0) return []

  const end = props.live.isFinish ? Number(props.live.stopAt) || start + 3600000 : Date.now()
  const span = Math.max(60000, end - start)

  const bucketCount = Math.min(24, Math.max(12, Math.ceil(span / (10 * 60000))))
  const bucketDuration = span / bucketCount

  const buckets: TimeBucket[] = Array.from({ length: bucketCount }, (_, i) => {
    const bStart = start + i * bucketDuration
    const bEnd = bStart + bucketDuration
    const sDate = new Date(bStart)
    const eDate = new Date(bEnd)
    const formatTime = (d: Date) =>
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    return {
      label: formatTime(sDate),
      timeRange: `${formatTime(sDate)} ~ ${formatTime(eDate)}`,
      danmakuCount: 0,
      income: 0,
      guardCount: 0,
      majorGiftCount: 0,
      danmakuHeightPercent: 0,
    }
  })

  for (const d of props.danmakus) {
    const t = Number(d.time) || 0
    if (t < start || t > end) continue
    const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((t - start) / bucketDuration)))
    if (buckets[idx]) {
      if (d.type === EventDataTypes.Message) {
        buckets[idx].danmakuCount++
      }
      if (d.type === EventDataTypes.Guard) {
        buckets[idx].guardCount += Math.max(1, d.num || 1)
      }
      if ((d.price || 0) > 0) {
        buckets[idx].income += d.price || 0
        if (d.type !== EventDataTypes.Guard && (d.price || 0) >= 30) {
          buckets[idx].majorGiftCount++
        }
      }
    }
  }

  const maxDanmaku = Math.max(1, ...buckets.map((b) => b.danmakuCount))
  for (const b of buckets) {
    b.danmakuHeightPercent = Math.max(6, Math.round((b.danmakuCount / maxDanmaku) * 100))
  }

  return buckets
})

// 拉取打赏榜
async function fetchRanking() {
  if (!props.live.liveId) return
  isRankingLoading.value = true
  try {
    const res = await getApiLiveRanking({
      liveId: props.live.liveId,
      limit: 10,
    })
    if (res.code === 200 && res.data) {
      rankingList.value = res.data
    }
  } catch (err) {
    console.error('Failed to fetch live ranking:', err)
  } finally {
    isRankingLoading.value = false
  }
}

function getRankBadgeStyle(index: number) {
  if (index === 0) return { background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: '#fff' }
  if (index === 1) return { background: 'linear-gradient(135deg, #94a3b8, #64748b)', color: '#fff' }
  if (index === 2) return { background: 'linear-gradient(135deg, #b45309, #78350f)', color: '#fff' }
  return { background: 'var(--muted)', color: 'var(--muted-foreground)' }
}

onMounted(() => {
  void fetchRanking()
  void fetchInsights()
  void loadLocalMarkers()
})
watch(
  () => [props.live.liveId, account.value.id] as const,
  ([liveId], [prevLiveId]) => {
    if (liveId !== prevLiveId) {
      void fetchRanking()
      void fetchInsights()
    }
    void loadLocalMarkers()
  },
)

function exportRecapCsv() {
  const rows: (string | number | null)[][] = [
    ['直播复盘汇总', props.live.title || '未命名场次'],
    ['开始时间', new Date(Number(props.live.startAt) || 0).toLocaleString()],
    ['直播时长', durationText.value],
    ['弹幕总数', props.live.danmakusCount],
    ['独立发言人数', chatterStats.value.uniqueChatters],
    ['互动独立人数', chatterStats.value.uniqueInteractors],
    ['付费观众数', chatterStats.value.uniquePayers],
    ['付费率', chatterStats.value.payRateText],
    ['付费人均(ARPPU)', chatterStats.value.arppuText],
    ['总打赏收益(元)', props.live.totalIncome],
    ['SC收入(元)', incomeBreakdown.value.sc],
    ['礼物收入(元)', incomeBreakdown.value.gift],
    ['大航海收入(元)', incomeBreakdown.value.guard],
    ['最高同接', chatterStats.value.maxOnline ?? '—'],
    ['新观众数', chatterStats.value.newAudienceCount ?? '—'],
    ['回访观众数', chatterStats.value.returningAudienceCount ?? '—'],
    [],
    ['时段走势', '弹幕数', '收益(元)', '上舰数', '大额礼物数'],
    ...activityBuckets.value.map((b) => [b.timeRange, b.danmakuCount, b.income.toFixed(2), b.guardCount, b.majorGiftCount]),
    [],
    ['本场打赏榜排名', '观众昵称', '打赏总额(元)'],
    ...rankingList.value.map((r, i) => [i + 1, r.uName, r.totalPaid]),
  ]
  const csv = `\uFEFF${rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\r\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  saveAs(blob, `live-recap-${props.live.liveId || Date.now()}.csv`)
  toast.success('已导出本场复盘 CSV')
}

async function exportRecapLongImage() {
  if (!recapRootRef.value || exportingImage.value) return
  exportingImage.value = true
  try {
    const result = await snapdom(recapRootRef.value, { scale: 2, backgroundColor: '#0f172a' })
    const blob = await result.toBlob({ type: 'png' })
    saveAs(blob, `live-recap-${props.live.liveId || Date.now()}.png`)
    toast.success('已保存本场复盘长图 PNG')
  } catch (err) {
    toast.error(formatUserError('复盘长图导出失败', err))
  } finally {
    exportingImage.value = false
  }
}

// 高光打点聚合与时间轴导出
const { copy } = useClipboard()
const localMarkers = ref<LiveHighlightMarker[]>([])
const includeManualMarkers = ref(true)
const includeAutoPeak = ref(true)
const includeAutoSc = ref(true)
const includeAutoGuard = ref(false)
const offsetAdjustSec = ref(0)

let markerLoadSeq = 0

async function loadLocalMarkers() {
  const seq = ++markerLoadSeq
  const start = Number(props.live.startAt) || 0
  const accountId = account.value.id
  if (!start || accountId <= 0) {
    localMarkers.value = []
    return
  }
  const end = props.live.isFinish ? Number(props.live.stopAt) || start + 86400_000 : Date.now()
  try {
    const loaded = await dashboardDB.markers
      .where('[accountId+time]')
      .between([accountId, start], [accountId, end], true, true)
      .toArray()
    if (seq !== markerLoadSeq) return
    localMarkers.value = loaded
  } catch {
    if (seq !== markerLoadSeq) return
    localMarkers.value = []
  }
}

const autoHighlights = computed(() => {
  const start = Number(props.live.startAt) || 0
  const end = props.live.isFinish ? Number(props.live.stopAt) || undefined : undefined
  return detectAutoHighlights(props.danmakus, start, end, { includeGuard: includeAutoGuard.value })
})

const mergedHighlights = computed<HighlightEntry[]>(() => {
  const list: HighlightEntry[] = []
  if (includeManualMarkers.value) {
    for (const m of localMarkers.value) {
      list.push({
        id: `marker-${m.id ?? m.time}`,
        timeMs: m.time,
        label: m.author ? `${m.label} (${m.author})` : m.label,
        source: m.source,
        author: m.author,
      })
    }
  }
  for (const item of autoHighlights.value) {
    if (item.source === 'auto-peak' && !includeAutoPeak.value) continue
    if (item.source === 'auto-sc' && !includeAutoSc.value) continue
    if (item.source === 'auto-guard' && !includeAutoGuard.value) continue
    list.push(item)
  }
  return list.toSorted((a, b) => a.timeMs - b.timeMs)
})

async function copyHighlightComment() {
  const start = Number(props.live.startAt) || 0
  const text = buildHighlightCommentText(mergedHighlights.value, start, offsetAdjustSec.value)
  if (!text) {
    toast.warning('当前筛选下没有可导出的高光点')
    return
  }
  await copy(text)
  toast.success(`已复制 ${mergedHighlights.value.length} 条 B站时间轴评论`)
}

function downloadHighlightSrt() {
  const start = Number(props.live.startAt) || 0
  const srt = buildHighlightSrtText(mergedHighlights.value, start, offsetAdjustSec.value)
  if (!srt) {
    toast.warning('当前筛选下没有可导出的高光点')
    return
  }
  const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' })
  saveAs(blob, `live-highlights-${props.live.liveId || start}.srt`)
  toast.success('已导出 SRT 时间标记文件')
}
</script>

<template>
  <div ref="recapRootRef" class="flex flex-col gap-3 w-full">
    <!-- 顶部复盘导出条 -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="text-xs text-muted-foreground">
        单场复盘概览 · {{ live.title || '直播场次' }}
      </div>
      <div class="flex items-center gap-2">
        <Button
          size="xs"
          variant="outline"
          class="gap-1.5"
          @click="exportRecapCsv"
        >
          <FileSpreadsheet class="size-3.5" />
          导出 CSV
        </Button>
        <Button
          size="xs"
          variant="outline"
          class="gap-1.5"
          :loading="exportingImage"
          @click="exportRecapLongImage"
        >
          <ImageIcon class="size-3.5" />
          保存复盘长图
        </Button>
      </div>
    </div>

    <!-- 顶部核心指标 4 宫格 -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
      <Card class="p-3.5">
        <div class="flex flex-col gap-1.5">
          <div class="flex-between text-xs text-muted-foreground font-medium">
            <span>直播历时</span>
            <component
              :is="Clock24Regular"
              class="size-4.5"
            />
          </div>
          <div class="text-xl font-bold font-mono">
            {{ durationText }}
          </div>
          <div class="text-[11px] text-muted-foreground">
            {{ formatTimeHHmm(live.startAt) }} ~ {{ live.isFinish ? formatTimeHHmm(live.stopAt) : '(直播中)' }}
          </div>
        </div>
      </Card>

      <Card class="p-3.5">
        <div class="flex flex-col gap-1.5">
          <div class="flex-between text-xs text-muted-foreground font-medium">
            <span>弹幕总数 / 发言人数</span>
            <component
              :is="Chat24Regular"
              class="size-4.5"
            />
          </div>
          <div class="text-xl font-bold font-mono">
            {{ live.danmakusCount.toLocaleString() }}
            <span class="text-xs font-normal text-muted-foreground">条</span>
          </div>
          <div class="text-[11px] text-muted-foreground">
            {{ chatterStats.uniqueChatters }} 位独立观众 · 人均 {{ chatterStats.avgDanmakuPerUser }} 条
          </div>
        </div>
      </Card>

      <Card class="p-3.5">
        <div class="flex flex-col gap-1.5">
          <div class="flex-between text-xs text-muted-foreground font-medium">
            <span>总打赏收益</span>
            <component
              :is="Money24Regular"
              class="size-4.5 text-emerald-500"
            />
          </div>
          <div class="text-xl font-bold font-mono text-emerald-500">
            <span class="text-xs mr-0.5">¥</span>{{ live.totalIncome.toLocaleString() }}
          </div>
          <div class="text-[11px] text-muted-foreground">{{ chatterStats.uniquePayers }} 位付费观众打赏</div>
        </div>
      </Card>

      <Card class="p-3.5">
        <div class="flex flex-col gap-1.5">
          <div class="flex-between text-xs text-muted-foreground font-medium">
            <span>总互动人次</span>
            <component
              :is="HandRight24Regular"
              class="size-4.5"
            />
          </div>
          <div class="text-xl font-bold font-mono">
            {{ live.interactionCount.toLocaleString() }}
            <span class="text-xs font-normal text-muted-foreground">次</span>
          </div>
          <div class="text-[11px] text-muted-foreground">包含进场、点赞与关注</div>
        </div>
      </Card>
    </div>

    <!-- 转化与留存核心指标条 -->
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
      <Card class="p-3">
        <div class="text-[11px] text-muted-foreground">付费观众</div>
        <div class="text-base font-bold font-mono mt-0.5 tabular-nums">
          {{ chatterStats.uniquePayers }} <span class="text-[11px] font-normal text-muted-foreground">人</span>
        </div>
        <div class="text-[11px] text-muted-foreground">互动 {{ chatterStats.uniqueInteractors }} 人</div>
      </Card>
      <Card class="p-3">
        <div class="text-[11px] text-muted-foreground">付费转化率</div>
        <div class="text-base font-bold font-mono mt-0.5 tabular-nums text-emerald-500">
          {{ chatterStats.payRateText }}
        </div>
        <div class="text-[11px] text-muted-foreground">付费 / 独立互动</div>
      </Card>
      <Card class="p-3">
        <div class="text-[11px] text-muted-foreground">付费人均 (ARPPU)</div>
        <div class="text-base font-bold font-mono mt-0.5 tabular-nums">
          {{ chatterStats.arppuText }}
        </div>
        <div class="text-[11px] text-muted-foreground">单付费观众均值</div>
      </Card>
      <Card class="p-3">
        <div class="text-[11px] text-muted-foreground">新观众 / 回访</div>
        <div class="text-base font-bold font-mono mt-0.5 tabular-nums">
          <template v-if="chatterStats.newAudienceCount !== null && chatterStats.returningAudienceCount !== null">
            {{ chatterStats.newAudienceCount }} / {{ chatterStats.returningAudienceCount }}
          </template>
          <template v-else>—</template>
        </div>
        <div class="text-[11px] text-muted-foreground">
          {{ chatterStats.newAudienceRatio !== null ? `新观众占比 ${chatterStats.newAudienceRatio}%` : '跨场次历史归档统计' }}
        </div>
      </Card>
      <Card class="p-3">
        <div class="text-[11px] text-muted-foreground">最高同接</div>
        <div class="text-base font-bold font-mono mt-0.5 tabular-nums">
          {{ chatterStats.maxOnline !== null ? chatterStats.maxOnline.toLocaleString() : '—' }}
        </div>
        <div class="text-[11px] text-muted-foreground">本场峰值在线</div>
      </Card>
    </div>

    <!-- 中间：时段密度波形走势 & 收入构成分析 -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
      <!-- 左侧：弹幕热度时间轴波形走势 (8 cols) -->
      <Card class="lg:col-span-8 p-3.5 flex flex-col">
        <div class="flex-between pb-2 mb-2 border-b border-border">
          <span class="text-sm font-semibold">弹幕热度时间轴走势</span>
          <span class="text-xs text-muted-foreground flex items-center gap-1">
            <component
              :is="DataTrending24Regular"
              class="size-3.5"
            />
            直观定位直播高光时刻
          </span>
        </div>

        <div
          v-if="activityBuckets.length > 0"
          class="activity-timeline-container flex-1 flex flex-col justify-end"
        >
          <div class="activity-bars-wrapper flex items-end gap-1 h-36 pt-4 pb-1">
            <TooltipProvider
              v-for="(b, idx) in activityBuckets"
              :key="idx"
            >
              <Tooltip>
                <TooltipTrigger as-child>
                  <div class="flex-1 flex flex-col items-center h-full justify-end cursor-pointer group relative">
                    <div class="flex items-center justify-center gap-0.5 mb-0.5 h-3">
                      <span
                        v-if="b.guardCount > 0"
                        class="inline-block w-0 h-0 border-l-[4px] border-r-[4px] border-b-[6px] border-l-transparent border-r-transparent border-b-rose-500"
                      />
                      <span
                        v-if="b.majorGiftCount > 0"
                        class="size-1.5 rounded-full bg-amber-400"
                      />
                    </div>
                    <div
                      class="w-full rounded-t transition-all"
                      :class="
                        b.guardCount > 0
                          ? 'bg-rose-500/80 group-hover:bg-rose-500'
                          : b.income > 0
                            ? 'bg-amber-500/80 group-hover:bg-amber-500'
                            : 'bg-primary/50 group-hover:bg-primary'
                      "
                      :style="{ height: `${b.danmakuHeightPercent}%` }"
                    />
                    <span
                      v-if="idx % Math.ceil(activityBuckets.length / 6) === 0"
                      class="text-[10px] text-muted-foreground mt-1 select-none"
                    >
                      {{ b.label }}
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <div class="text-xs space-y-1">
                    <div class="font-medium">{{ b.timeRange }}</div>
                    <div>
                      弹幕数: <strong>{{ b.danmakuCount }} 条</strong>
                    </div>
                    <div
                      v-if="b.income > 0"
                      class="text-amber-500"
                    >
                      打赏收益: <strong>¥{{ b.income.toFixed(1) }}</strong>
                    </div>
                    <div
                      v-if="b.guardCount > 0"
                      class="text-rose-500"
                    >
                      上舰次数: <strong>{{ b.guardCount }} 次</strong>
                    </div>
                    <div
                      v-if="b.majorGiftCount > 0"
                      class="text-amber-400"
                    >
                      大额打赏 (≥¥30): <strong>{{ b.majorGiftCount }} 笔</strong>
                    </div>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
        <div
          v-else
          class="h-36 flex-center text-xs text-muted-foreground"
        >
          暂无详细时段弹幕事件
        </div>
      </Card>

      <!-- 右侧：打赏与收入构成 (4 cols) -->
      <Card class="lg:col-span-4 p-3.5 flex flex-col">
        <div class="text-sm font-semibold pb-2 mb-2 border-b border-border">本场打赏构成</div>
        <div class="flex flex-col gap-3.5 py-1">
          <div class="space-y-1.5">
            <div class="flex justify-between text-xs">
              <span class="flex items-center gap-1.5 text-muted-foreground">
                <span class="size-2 rounded-full bg-amber-500" />
                醒目留言 (SC)
              </span>
              <span class="font-mono font-medium">¥{{ incomeBreakdown.sc }} ({{ incomeBreakdown.scPercent }}%)</span>
            </div>
            <div class="w-full bg-muted rounded-full h-1.5 overflow-hidden">
              <div
                class="bg-amber-500 h-full rounded-full"
                :style="{ width: `${incomeBreakdown.scPercent}%` }"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="flex justify-between text-xs">
              <span class="flex items-center gap-1.5 text-muted-foreground">
                <span class="size-2 rounded-full bg-emerald-500" />
                付费礼物
              </span>
              <span class="font-mono font-medium"
                >¥{{ incomeBreakdown.gift }} ({{ incomeBreakdown.giftPercent }}%)</span
              >
            </div>
            <div class="w-full bg-muted rounded-full h-1.5 overflow-hidden">
              <div
                class="bg-emerald-500 h-full rounded-full"
                :style="{ width: `${incomeBreakdown.giftPercent}%` }"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="flex justify-between text-xs">
              <span class="flex items-center gap-1.5 text-muted-foreground">
                <span class="size-2 rounded-full bg-indigo-500" />
                大航海 / 舰长
              </span>
              <span class="font-mono font-medium"
                >¥{{ incomeBreakdown.guard }} ({{ incomeBreakdown.guardPercent }}%)</span
              >
            </div>
            <div class="w-full bg-muted rounded-full h-1.5 overflow-hidden">
              <div
                class="bg-indigo-500 h-full rounded-full"
                :style="{ width: `${incomeBreakdown.guardPercent}%` }"
              />
            </div>
          </div>

          <div
            v-if="incomeBreakdown.mysteryCount > 0"
            class="pt-2.5 mt-1 border-t border-border/60 space-y-1 text-xs"
          >
            <div class="flex justify-between items-center">
              <span class="text-muted-foreground">盲盒统计 ({{ incomeBreakdown.mysteryCount }} 个)</span>
              <span
                class="font-mono font-semibold"
                :class="incomeBreakdown.mysteryProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'"
              >
                {{ incomeBreakdown.mysteryProfit >= 0 ? '+' : '-' }}¥{{
                  Math.abs(incomeBreakdown.mysteryProfit).toFixed(1)
                }}
              </span>
            </div>
            <div class="text-[11px] text-muted-foreground flex justify-between font-mono">
              <span>投入 ¥{{ incomeBreakdown.mysteryCost }}</span>
              <span>爆出 ¥{{ incomeBreakdown.mysteryValue }}</span>
            </div>
          </div>
        </div>
      </Card>
    </div>

    <!-- 弹幕情绪分析 -->
    <Card class="p-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-border">
        <div class="flex items-center gap-2">
          <Sparkles class="size-4 text-primary" />
          <span class="text-sm font-semibold">弹幕情绪分析</span>
          <template v-if="sentimentReport && sentimentReport.analyzedCount > 0">
            <Badge
              variant="secondary"
              size="xs"
            >
              样本 {{ sentimentReport.analyzedCount }} / {{ sentimentReport.totalDanmaku }}
            </Badge>
            <Badge
              variant="outline"
              size="xs"
              class="font-mono"
            >
              均分 {{ sentimentReport.summary.avgPolarity >= 0 ? '+' : '' }}{{ sentimentReport.summary.avgPolarity.toFixed(2) }}
            </Badge>
          </template>
        </div>
        <Button
          variant="outline"
          :loading="sentimentLoading"
          @click="analyzeDanmakuSentiment"
        >
          <RefreshCw
            v-if="sentimentReport"
            class="size-3.5 mr-1"
          />
          <Sparkles
            v-else
            class="size-3.5 mr-1"
          />
          {{ sentimentReport ? '重新分析' : '分析弹幕情绪' }}
        </Button>
      </div>

      <div
        v-if="sentimentLoading && !sentimentReport"
        class="space-y-2 py-2"
      >
        <Skeleton class="h-3 w-full" />
        <Skeleton class="h-24 w-full" />
      </div>

      <div
        v-else-if="sentimentError && !sentimentReport"
        class="py-4 text-center text-xs text-destructive"
      >
        {{ sentimentError }}
      </div>

      <div
        v-else-if="!sentimentReport"
        class="py-4 text-center text-xs text-muted-foreground"
      >
        尚未分析，可查看本场弹幕正负向占比、时段情绪走势与高光弹幕
      </div>

      <div
        v-else-if="sentimentReport.analyzedCount === 0"
        class="py-4 text-center text-xs text-muted-foreground"
      >
        本场暂无可分析的文本弹幕
      </div>

      <div
        v-else
        class="flex flex-col gap-3"
      >
        <!-- 正/中/负总体占比条 -->
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span class="text-emerald-600">
              正向 {{ Math.round(sentimentReport.summary.positiveRatio * 100) }}% ({{ sentimentReport.summary.positive }})
            </span>
            <span class="text-muted-foreground">
              中性 {{ Math.round(sentimentReport.summary.neutralRatio * 100) }}% ({{ sentimentReport.summary.neutral }})
            </span>
            <span class="text-rose-500">
              负向 {{ Math.round(sentimentReport.summary.negativeRatio * 100) }}% ({{ sentimentReport.summary.negative }})
            </span>
          </div>
          <div class="w-full h-2 rounded-full bg-muted overflow-hidden flex">
            <div
              class="bg-emerald-500 h-full transition-all"
              :style="{ width: `${sentimentReport.summary.positiveRatio * 100}%` }"
            />
            <div
              class="bg-slate-400/70 h-full transition-all"
              :style="{ width: `${sentimentReport.summary.neutralRatio * 100}%` }"
            />
            <div
              class="bg-rose-500 h-full transition-all"
              :style="{ width: `${sentimentReport.summary.negativeRatio * 100}%` }"
            />
          </div>
        </div>

        <!-- 时段情绪走势柱 -->
        <div
          v-if="sentimentReport.buckets.length > 0"
          class="flex items-end gap-1.5 h-24 pt-2"
        >
          <Tooltip
            v-for="(b, idx) in sentimentReport.buckets"
            :key="b.startAt"
          >
            <TooltipTrigger as-child>
              <div class="flex-1 flex flex-col items-center h-full justify-end cursor-pointer group">
                <div
                  class="w-full rounded-t transition-all"
                  :class="
                    b.count === 0
                      ? 'bg-muted/40'
                      : b.avgPolarity >= 0.15
                        ? 'bg-emerald-500/80 group-hover:bg-emerald-500'
                        : b.avgPolarity <= -0.15
                          ? 'bg-rose-500/80 group-hover:bg-rose-500'
                          : 'bg-slate-400/70 group-hover:bg-slate-500'
                  "
                  :style="{ height: `${b.count === 0 ? 4 : Math.max(12, Math.round((b.count / sentimentMaxBucketCount) * 100))}%` }"
                />
                <span
                  v-if="idx % Math.ceil(sentimentReport.buckets.length / 6) === 0"
                  class="text-[10px] text-muted-foreground mt-1 select-none"
                >
                  {{ b.label }}
                </span>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <div class="text-xs space-y-0.5 font-mono">
                <div class="font-medium">{{ b.label }} · {{ b.count }} 条</div>
                <div class="text-emerald-500">正 {{ b.positive }} / 中 {{ b.neutral }} / 负 {{ b.negative }}</div>
                <div>均分 {{ b.avgPolarity >= 0 ? '+' : '' }}{{ b.avgPolarity.toFixed(2) }}</div>
              </div>
            </TooltipContent>
          </Tooltip>
        </div>

        <!-- 正负向典型弹幕 -->
        <div
          v-if="sentimentReport.positiveHighlights.length || sentimentReport.negativeHighlights.length"
          class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-border/60"
        >
          <div class="space-y-1.5">
            <div class="text-xs font-medium text-emerald-600">正向高光弹幕</div>
            <div
              v-if="sentimentReport.positiveHighlights.length"
              class="space-y-1"
            >
              <div
                v-for="(item, i) in sentimentReport.positiveHighlights"
                :key="`pos-${i}`"
                class="text-xs flex items-baseline justify-between gap-2 bg-emerald-500/5 rounded px-2 py-1"
              >
                <span class="truncate">
                  <span class="text-muted-foreground mr-1">{{ formatTimeHHmm(item.timeMs) }}</span>
                  <span class="font-medium mr-1">{{ item.senderName }}:</span>
                  {{ item.text }}
                </span>
                <span class="font-mono text-[11px] text-emerald-600 shrink-0">+{{ item.polarity.toFixed(2) }}</span>
              </div>
            </div>
            <div
              v-else
              class="text-xs text-muted-foreground"
            >
              无显著正向样本
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="text-xs font-medium text-rose-500">负向预警弹幕</div>
            <div
              v-if="sentimentReport.negativeHighlights.length"
              class="space-y-1"
            >
              <div
                v-for="(item, i) in sentimentReport.negativeHighlights"
                :key="`neg-${i}`"
                class="text-xs flex items-baseline justify-between gap-2 bg-rose-500/5 rounded px-2 py-1"
              >
                <span class="truncate">
                  <span class="text-muted-foreground mr-1">{{ formatTimeHHmm(item.timeMs) }}</span>
                  <span class="font-medium mr-1">{{ item.senderName }}:</span>
                  {{ item.text }}
                </span>
                <span class="font-mono text-[11px] text-rose-500 shrink-0">{{ item.polarity.toFixed(2) }}</span>
              </div>
            </div>
            <div
              v-else
              class="text-xs text-muted-foreground"
            >
              无显著负向样本
            </div>
          </div>
        </div>
      </div>
    </Card>

    <!-- 高光时间轴与切片定位导出 -->
    <Card class="p-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-border">
        <div class="flex items-center gap-2">
          <component
            :is="BookmarkAdd24Regular"
            class="size-4 text-primary"
          />
          <span class="text-sm font-semibold">高光时间轴与切片定位</span>
          <Badge
            variant="secondary"
            size="xs"
          >
            {{ mergedHighlights.length }} 个标记
          </Badge>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <label class="flex items-center gap-1 cursor-pointer">
            <Checkbox v-model:checked="includeManualMarkers" />
            <span>主动打点 ({{ localMarkers.length }})</span>
          </label>
          <label class="flex items-center gap-1 cursor-pointer">
            <Checkbox v-model:checked="includeAutoPeak" />
            <span>弹幕峰值</span>
          </label>
          <label class="flex items-center gap-1 cursor-pointer">
            <Checkbox v-model:checked="includeAutoSc" />
            <span>高额 SC</span>
          </label>
          <label class="flex items-center gap-1 cursor-pointer">
            <Checkbox v-model:checked="includeAutoGuard" />
            <span>上舰</span>
          </label>
          <div class="flex items-center gap-1">
            <span class="text-muted-foreground">片头偏移(秒)</span>
            <NumberField
              v-model="offsetAdjustSec"
              class="w-20"
            />
          </div>
          <Button
            size="xs"
            variant="outline"
            class="gap-1"
            :disabled="mergedHighlights.length === 0"
            @click="copyHighlightComment"
          >
            <component
              :is="Copy24Regular"
              class="size-3.5"
            />
            复制评论区时间轴
          </Button>
          <Button
            size="xs"
            :disabled="mergedHighlights.length === 0"
            @click="downloadHighlightSrt"
          >
            导出剪映 .SRT 标记
          </Button>
        </div>
      </div>

      <div
        v-if="mergedHighlights.length > 0"
        class="max-h-48 overflow-y-auto scrollbar-thin grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs"
      >
        <div
          v-for="item in mergedHighlights"
          :key="item.id"
          class="flex items-center gap-2 rounded-md border bg-muted/20 px-2.5 py-1.5"
        >
          <Badge
            variant="outline"
            size="xs"
            class="font-mono shrink-0"
          >
            {{ formatBiliOffset(item.timeMs - Number(live.startAt) + offsetAdjustSec * 1000) }}
          </Badge>
          <span class="truncate flex-1">{{ item.label }}</span>
        </div>
      </div>
      <div
        v-else
        class="py-4 text-center text-xs text-muted-foreground"
      >
        暂无高光点（直播期间在中控台按 Alt+M 或发送 !mark 即可记录，或勾选弹幕峰值/SC 自动识别）
      </div>
    </Card>

    <!-- 底部：本场打赏贡献榜 Top 10 -->
    <Card class="p-3.5">
      <div class="flex-between gap-2 flex-wrap pb-2 mb-3 border-b border-border">
        <div class="flex items-center gap-2">
          <span class="text-sm font-semibold">本场打赏贡献榜 (Top 10)</span>
          <span class="text-xs text-muted-foreground hidden sm:inline-flex items-center gap-1">
            <component
              :is="Trophy24Filled"
              class="size-3.5 text-amber-500"
            />
            基于观众打赏总额排行
          </span>
        </div>
        <Button
          size="xs"
          variant="outline"
          class="gap-1.5"
          @click="thankYouDialogOpen = true"
        >
          <ReceiptText class="size-3.5" />
          生成心意感谢单
        </Button>
      </div>

      <div
        v-if="isRankingLoading"
        class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5"
      >
        <Skeleton
          v-for="i in 5"
          :key="i"
          class="h-14 w-full rounded-lg"
        />
      </div>

      <div
        v-else-if="rankingList.length > 0"
        class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5"
      >
        <div
          v-for="(rank, idx) in rankingList"
          :key="rank.ouId"
          class="flex items-center gap-2.5 p-2 rounded-lg border border-border bg-card/50"
        >
          <div
            class="size-5 rounded flex-center text-[11px] font-bold shrink-0"
            :style="getRankBadgeStyle(idx)"
          >
            {{ idx + 1 }}
          </div>

          <Avatar class="size-8">
            <AvatarImage :src="rank.uFace" />
            <AvatarFallback>
              <component
                :is="Person24Regular"
                class="size-4"
              />
            </AvatarFallback>
          </Avatar>

          <div class="min-w-0 flex-1">
            <div
              class="text-xs font-medium truncate"
              :title="rank.uName"
            >
              {{ rank.uName }}
            </div>
            <div class="text-xs font-mono font-semibold text-emerald-500">
              <span class="text-[10px]">¥</span>{{ rank.totalPaid.toLocaleString() }}
            </div>
          </div>
        </div>
      </div>
      <div
        v-else
        class="py-8 flex justify-center"
      >
        <Empty description="本场直播暂无观众打赏记录" />
      </div>
    </Card>

    <ThankYouGeneratorDialog
      v-model:open="thankYouDialogOpen"
      mode="live"
      :live-id="live.liveId"
      :live-title="live.title"
    />
  </div>
</template>
