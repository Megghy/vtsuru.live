<script setup lang="ts">
import { addDays, endOfDay, format, formatDistanceToNow, startOfDay } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { BarChart, LineChart } from 'echarts/charts'
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkPointComponent,
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import {
  Award,
  CalendarClock,
  Heart,
  Info,
  Play,
  Radio,
  RotateCw,
  Shield,
  Users,
  Zap,
} from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import VChart from 'vue-echarts'

import { useAccount } from '@/api/account'
import {
  fetchHistoryAll,
  type DailySnapshotRecord,
  type HistoryLiveEvent,
  type HistoryRecordItem,
  type HistoryUpstatItem,
  type ReservationTrend,
} from '@/api/history'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { DateRangePicker } from '@/shared/ui/date-picker'
import { Empty } from '@/shared/ui/empty'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Separator } from '@/shared/ui/separator'
import { Switch } from '@/shared/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, isDarkMode, useMessage } from '@/shared/utils'

import {
  computePeriodSummaryKpi,
  detectMilestones,
  formatCompactNumber,
  formatSignedNumber,
  groupLiveEventsByDay,
} from './history/historyAnalytics'
import {
  buildContentChartOption,
  buildElecChartOption,
  buildEngagementChartOption,
  buildFansChartOption,
  buildFansClubChartOption,
  buildGuardChartOption,
  buildReservationChartOption,
  type ContentChartMode,
  type EngagementChartMode,
  type GuardChartMode,
} from './history/historyCharts'

use([
  CanvasRenderer,
  LineChart,
  BarChart,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DataZoomComponent,
  ToolboxComponent,
  MarkPointComponent,
])

const accountInfo = useAccount()
const message = useMessage()

const fansHistory = ref<HistoryRecordItem[]>([])
const guardHistory = ref<HistoryRecordItem[]>([])
const upstatHistory = ref<HistoryUpstatItem[]>([])
const likeHistory = ref<HistoryRecordItem[]>([])
const dailySnapshots = ref<DailySnapshotRecord[]>([])
const liveEvents = ref<HistoryLiveEvent[]>([])
const reservations = ref<ReservationTrend[]>([])

const fansUpdateAt = ref(0)
const guardUpdateAt = ref(0)
const dailySnapshotUpdateAt = ref(0)
const creatorSyncAt = ref(0)

const isLoading = ref(true)
const hasLoadedOnce = ref(false)
const showLiveMarkers = ref(true)
const guardChartMode = ref<GuardChartMode>('total')
const contentChartMode = ref<ContentChartMode>('total')
const engagementChartMode = ref<EngagementChartMode>('likes')

const statisticStartDate = new Date(2023, 10, 4)

type DatePreset = '7d' | '30d' | '90d' | 'all' | 'custom'
const activePreset = ref<DatePreset>('30d')
const nowAnchor = ref(new Date())
const customStartDate = ref(format(addDays(nowAnchor.value, -29), 'yyyy-MM-dd'))
const customEndDate = ref(format(nowAnchor.value, 'yyyy-MM-dd'))
const customDateRange = ref<[number, number] | null>(null)

function parseLocalYmd(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim())
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function setPreset(preset: DatePreset) {
  activePreset.value = preset
  nowAnchor.value = new Date()
  const now = nowAnchor.value
  customDateRange.value = null
  if (preset === '7d') {
    customStartDate.value = format(addDays(now, -6), 'yyyy-MM-dd')
    customEndDate.value = format(now, 'yyyy-MM-dd')
  } else if (preset === '30d') {
    customStartDate.value = format(addDays(now, -29), 'yyyy-MM-dd')
    customEndDate.value = format(now, 'yyyy-MM-dd')
  } else if (preset === '90d') {
    customStartDate.value = format(addDays(now, -89), 'yyyy-MM-dd')
    customEndDate.value = format(now, 'yyyy-MM-dd')
  } else if (preset === 'all') {
    customStartDate.value = ''
    customEndDate.value = ''
  }
}

function handleCustomDateApply() {
  const startDate = parseLocalYmd(customStartDate.value)
  const endDate = parseLocalYmd(customEndDate.value)
  if (!startDate || !endDate) return
  activePreset.value = 'custom'
  const start = startOfDay(startDate).getTime()
  const end = endOfDay(endDate).getTime()
  customDateRange.value = start <= end ? [start, end] : [end, start]
}

const resolvedBounds = computed(() => {
  const now = nowAnchor.value
  if (activePreset.value === 'custom' && customDateRange.value) {
    return {
      startTime: startOfDay(new Date(customDateRange.value[0])),
      endTime: endOfDay(new Date(customDateRange.value[1])),
    }
  }
  if (activePreset.value === '7d') {
    return { startTime: startOfDay(addDays(now, -6)), endTime: endOfDay(now) }
  }
  if (activePreset.value === '30d') {
    return { startTime: startOfDay(addDays(now, -29)), endTime: endOfDay(now) }
  }
  if (activePreset.value === '90d') {
    return { startTime: startOfDay(addDays(now, -89)), endTime: endOfDay(now) }
  }
  let startBase = new Date(accountInfo.value?.createAt ?? now.getTime())
  if (startBase < statisticStartDate) startBase = statisticStartDate
  return { startTime: startOfDay(startBase), endTime: endOfDay(now) }
})

const liveByDay = computed(() => groupLiveEventsByDay(liveEvents.value))

const summaryKpi = computed(() =>
  computePeriodSummaryKpi({
    fanRecords: fansHistory.value,
    guardRecords: guardHistory.value,
    upstatRecords: upstatHistory.value,
    likeRecords: likeHistory.value,
    snapshots: dailySnapshots.value,
    liveEvents: liveEvents.value,
    startTime: resolvedBounds.value.startTime,
    endTime: resolvedBounds.value.endTime,
  }),
)

const milestones = computed(() => detectMilestones(fansHistory.value, guardHistory.value, 6))

const fansOption = computed(() =>
  buildFansChartOption({
    records: fansHistory.value,
    startTime: resolvedBounds.value.startTime,
    endTime: resolvedBounds.value.endTime,
    liveByDay: liveByDay.value,
    showLiveMarkers: showLiveMarkers.value,
    isDark: isDarkMode.value,
  }),
)

const guardsOption = computed(() =>
  buildGuardChartOption({
    mode: guardChartMode.value,
    guardRecords: guardHistory.value,
    snapshots: dailySnapshots.value,
    startTime: resolvedBounds.value.startTime,
    endTime: resolvedBounds.value.endTime,
    liveByDay: liveByDay.value,
    showLiveMarkers: showLiveMarkers.value,
    isDark: isDarkMode.value,
  }),
)

const fansClubOption = computed(() =>
  buildFansClubChartOption({
    snapshots: dailySnapshots.value,
    fanRecords: fansHistory.value,
    startTime: resolvedBounds.value.startTime,
    endTime: resolvedBounds.value.endTime,
    isDark: isDarkMode.value,
  }),
)

const elecOption = computed(() =>
  buildElecChartOption({
    snapshots: dailySnapshots.value,
    startTime: resolvedBounds.value.startTime,
    endTime: resolvedBounds.value.endTime,
    isDark: isDarkMode.value,
  }),
)

const contentOption = computed(() =>
  buildContentChartOption({
    mode: contentChartMode.value,
    snapshots: dailySnapshots.value,
    upstatRecords: upstatHistory.value,
    startTime: resolvedBounds.value.startTime,
    endTime: resolvedBounds.value.endTime,
    isDark: isDarkMode.value,
  }),
)

const engagementOption = computed(() =>
  buildEngagementChartOption({
    mode: engagementChartMode.value,
    snapshots: dailySnapshots.value,
    likeRecords: likeHistory.value,
    startTime: resolvedBounds.value.startTime,
    endTime: resolvedBounds.value.endTime,
    isDark: isDarkMode.value,
  }),
)

const reservationOption = computed(() =>
  buildReservationChartOption({
    reservations: reservations.value,
    isDark: isDarkMode.value,
  }),
)

const primaryChartHeight = '320px'
const secondaryChartHeight = '260px'

function formatRelativeTime(ts: number) {
  if (!ts) return ''
  try {
    return formatDistanceToNow(new Date(ts), { addSuffix: true, locale: zhCN })
  } catch {
    return ''
  }
}

function deltaToneClass(val: number | null | undefined) {
  if (val == null || val === 0) return 'text-muted-foreground'
  return val > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
}

async function refreshHistory() {
  nowAnchor.value = new Date()
  isLoading.value = true
  try {
    const response = await fetchHistoryAll()
    if (response.code === 200 && response.data) {
      fansHistory.value = response.data.fan?.records ?? []
      guardHistory.value = response.data.guard?.records ?? []
      upstatHistory.value = response.data.upstat?.records ?? []
      likeHistory.value = response.data.like?.records ?? []
      dailySnapshots.value = response.data.dailySnapshots ?? []
      liveEvents.value = response.data.liveEvents ?? []
      reservations.value = response.data.reservations ?? []
      fansUpdateAt.value = response.data.fan?.updateAt ?? 0
      guardUpdateAt.value = response.data.guard?.updateAt ?? 0
      dailySnapshotUpdateAt.value = response.data.dailySnapshotUpdateAt ?? 0
      creatorSyncAt.value = response.data.creatorSyncAt ?? 0
    } else {
      message.error(formatUserError('加载失败', response.message))
    }
  } catch (err) {
    message.error(formatUserError('加载失败', err))
  } finally {
    isLoading.value = false
    hasLoadedOnce.value = true
  }
}

onMounted(async () => {
  if (accountInfo.value?.isBiliVerified === true) {
    await refreshHistory()
  } else {
    isLoading.value = false
  }
})
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader title="历史趋势">
      <template #action>
        <div
          v-if="accountInfo?.isBiliVerified === true"
          class="flex items-center gap-2"
        >
          <Popover>
            <PopoverTrigger as-child>
              <Button
                size="xs"
                variant="outline"
              >
                <Info class="size-3.5 mr-1 text-muted-foreground" />
                数据口径
              </Button>
            </PopoverTrigger>
            <PopoverContent class="w-80 space-y-2">
              <div class="text-xs font-semibold text-foreground">采集来源与口径</div>
              <Separator />
              <div class="space-y-1.5 text-muted-foreground text-[11px] leading-relaxed">
                <div>• 公开维度（粉丝、大航海分档与增减、粉丝团、全站获赞、投稿数、充电、直播预约）：服务端每日汇总采集。</div>
                <div>• 创作中心维度（视频播放、每日互动增量、大航海到期预警）：由桌面客户端带主播登录态每日同步。</div>
                <div v-if="creatorSyncAt">
                  • 创作中心上次同步：{{ formatRelativeTime(creatorSyncAt) }}
                </div>
                <div class="pt-1">
                  <RouterLink
                    :to="{ name: 'client-download' }"
                    class="text-brand hover:underline font-medium"
                  >
                    下载或更新桌面客户端 →
                  </RouterLink>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <Button
            size="xs"
            variant="outline"
            :loading="isLoading"
            @click="refreshHistory"
          >
            <RotateCw class="size-3.5 mr-1" />
            刷新
          </Button>
        </div>
      </template>
    </ManagePageHeader>

    <Alert
      v-if="accountInfo?.isBiliVerified !== true"
      variant="default"
    >
      <AlertTitle>尚未进行 Bilibili 认证</AlertTitle>
      <AlertDescription>完成 Bilibili 账号绑定认证后即可查看历史趋势。</AlertDescription>
    </Alert>

    <div
      v-else
      class="space-y-4"
    >
      <!-- 时间范围与标点控制栏 -->
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-2 flex-wrap">
          <ToggleGroup
            v-model="activePreset"
            type="single"
          >
            <ToggleGroupItem
              value="7d"
              @click="setPreset('7d')"
            >
              近7天
            </ToggleGroupItem>
            <ToggleGroupItem
              value="30d"
              @click="setPreset('30d')"
            >
              近30天
            </ToggleGroupItem>
            <ToggleGroupItem
              value="90d"
              @click="setPreset('90d')"
            >
              近90天
            </ToggleGroupItem>
            <ToggleGroupItem
              value="all"
              @click="setPreset('all')"
            >
              全部
            </ToggleGroupItem>
          </ToggleGroup>

          <DateRangePicker
            v-model:start="customStartDate"
            v-model:end="customEndDate"
            @update:start="handleCustomDateApply"
            @update:end="handleCustomDateApply"
          />
        </div>

        <label class="flex items-center gap-2 text-xs text-muted-foreground select-none cursor-pointer">
          <Radio class="size-3.5 text-amber-500" />
          <span>叠加开播日标点</span>
          <Switch v-model="showLiveMarkers" />
        </label>
      </div>

      <!-- 区间核心 KPI 摘要 -->
      <MotionContentSwap
        :swap-key="isLoading && !hasLoadedOnce ? 'loading' : 'ready'"
        variant="fade"
      >
        <PageSkeleton
          v-if="isLoading && !hasLoadedOnce"
          variant="stats"
        />

        <div
          v-else
          class="space-y-4"
        >
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card v-reveal="'pop'" class="p-3.5 space-y-1.5 min-w-0">
              <div class="flex items-center justify-between text-xs text-muted-foreground">
                <span>粉丝总量</span>
                <Users class="size-3.5 text-blue-500" />
              </div>
              <div class="text-xl font-semibold tabular-nums text-foreground">
                {{ formatCompactNumber(summaryKpi.latestFans) }}
              </div>
              <div class="flex items-center gap-2 text-[11px] tabular-nums">
                <span :class="deltaToneClass(summaryKpi.fansDelta)">
                  区间 {{ formatSignedNumber(summaryKpi.fansDelta) }}
                </span>
                <span
                  v-if="summaryKpi.prevFansDelta != null"
                  class="text-muted-foreground"
                >
                  上期 {{ formatSignedNumber(summaryKpi.prevFansDelta) }}
                </span>
              </div>
            </Card>

            <Card v-reveal="'pop'" class="p-3.5 space-y-1.5 min-w-0">
              <div class="flex items-center justify-between text-xs text-muted-foreground">
                <span>大航海在籍</span>
                <Shield class="size-3.5 text-cyan-500" />
              </div>
              <div class="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
                <span class="text-xl font-semibold tabular-nums text-foreground">
                  {{ formatCompactNumber(summaryKpi.latestGuards) }}
                </span>
                <span
                  v-if="summaryKpi.guardStructure?.hasTierData"
                  class="text-[11px] text-muted-foreground tabular-nums"
                >
                  总督 {{ summaryKpi.guardStructure.governor }} · 提督 {{ summaryKpi.guardStructure.admiral }} · 舰长 {{ summaryKpi.guardStructure.captain }}
                </span>
              </div>
              <div class="flex items-center flex-wrap gap-2 text-[11px] tabular-nums">
                <span :class="deltaToneClass(summaryKpi.guardsDelta)">
                  区间 {{ formatSignedNumber(summaryKpi.guardsDelta) }}
                </span>
                <span
                  v-if="summaryKpi.guardStructure?.expiring7d != null"
                  class="text-amber-600 dark:text-amber-400"
                >
                  7日到期 {{ summaryKpi.guardStructure.expiring7d }}
                </span>
              </div>
            </Card>

            <Card v-reveal="'pop'" class="p-3.5 space-y-1.5 min-w-0">
              <div class="flex items-center justify-between text-xs text-muted-foreground">
                <span>粉丝团</span>
                <Zap class="size-3.5 text-pink-500" />
              </div>
              <div class="flex items-baseline gap-2">
                <span class="text-xl font-semibold tabular-nums text-foreground">
                  {{ formatCompactNumber(summaryKpi.latestFansClub) }}
                </span>
                <span
                  v-if="summaryKpi.fansClubRatio != null"
                  class="text-[11px] text-muted-foreground tabular-nums"
                >
                  占比 {{ summaryKpi.fansClubRatio }}%
                </span>
              </div>
              <div class="flex items-center gap-2 text-[11px] tabular-nums text-muted-foreground">
                <span
                  v-if="summaryKpi.fansClubDelta != null"
                  :class="deltaToneClass(summaryKpi.fansClubDelta)"
                >
                  区间 {{ formatSignedNumber(summaryKpi.fansClubDelta) }}
                </span>
                <span v-if="summaryKpi.latestElecMonth != null">
                  本月充电 {{ summaryKpi.latestElecMonth.toLocaleString('zh-CN') }}
                </span>
                <span v-else-if="summaryKpi.latestArchiveCount != null">
                  投稿 {{ summaryKpi.latestArchiveCount.toLocaleString('zh-CN') }}
                </span>
              </div>
            </Card>

            <Card v-reveal="'pop'" class="p-3.5 space-y-1.5 min-w-0">
              <div class="flex items-center justify-between text-xs text-muted-foreground">
                <span>开播与停播日均涨粉</span>
                <Radio class="size-3.5 text-amber-500" />
              </div>
              <div class="flex items-baseline gap-2.5 tabular-nums">
                <span
                  class="text-xl font-semibold"
                  :class="deltaToneClass(summaryKpi.liveVsOff.liveDayAvgDelta)"
                >
                  {{ formatSignedNumber(summaryKpi.liveVsOff.liveDayAvgDelta) }}
                </span>
                <span class="text-xs text-muted-foreground">/</span>
                <span
                  class="text-sm font-medium"
                  :class="deltaToneClass(summaryKpi.liveVsOff.offDayAvgDelta)"
                >
                  {{ formatSignedNumber(summaryKpi.liveVsOff.offDayAvgDelta) }}
                </span>
              </div>
              <div class="text-[11px] text-muted-foreground tabular-nums">
                开播 {{ summaryKpi.liveVsOff.liveDayCount }} 天 · 停播 {{ summaryKpi.liveVsOff.offDayCount }} 天
              </div>
            </Card>
          </div>

          <!-- 里程碑记录条 -->
          <div
            v-if="milestones.length > 0"
            v-reveal="'fade'"
            class="flex items-center gap-2 flex-wrap"
          >
            <span class="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Award class="size-3.5 text-amber-500" />
              里程碑
            </span>
            <Badge
              v-for="m in milestones"
              :key="`${m.kind}-${m.threshold}`"
              variant="secondary"
              class="tabular-nums font-normal gap-1.5"
            >
              <span class="font-medium text-foreground">{{ m.label }}</span>
              <span class="text-muted-foreground">{{ m.dateKey }}</span>
            </Badge>
          </div>

          <!-- 粉丝与大航海主曲线 -->
          <Card v-reveal="'section'" class="p-4 space-y-5">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-semibold text-foreground flex items-center gap-2">
                  <span class="size-2 rounded-full bg-blue-500" />
                  <span>粉丝总量与每日增量</span>
                </div>
                <span
                  v-if="fansUpdateAt"
                  class="text-[11px] text-muted-foreground tabular-nums"
                >
                  更新于 {{ formatRelativeTime(fansUpdateAt) }}
                </span>
              </div>

              <VChart
                v-if="fansOption"
                :option="fansOption"
                autoresize
                :style="{ height: primaryChartHeight }"
                class="w-full"
              />
              <Empty
                v-else
                description="暂无粉丝历史数据"
                class="py-8"
              />
            </div>

            <Separator />

            <div class="space-y-2">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="flex items-center gap-2.5 flex-wrap">
                  <div class="text-xs font-semibold text-foreground flex items-center gap-2">
                    <span class="size-2 rounded-full bg-cyan-500" />
                    <span>大航海成长与结构</span>
                  </div>
                  <ToggleGroup
                    v-model="guardChartMode"
                    type="single"
                  >
                    <ToggleGroupItem value="total">在籍总量</ToggleGroupItem>
                    <ToggleGroupItem value="tiers">分档结构</ToggleGroupItem>
                    <ToggleGroupItem value="churn">每日增减</ToggleGroupItem>
                  </ToggleGroup>
                </div>

                <div class="flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                  <span v-if="summaryKpi.guardStructure?.avgAccompanyDays != null">
                    均龄 {{ summaryKpi.guardStructure.avgAccompanyDays }} 天
                  </span>
                  <span v-if="summaryKpi.guardStructure?.expiring30d != null">
                    30日到期 {{ summaryKpi.guardStructure.expiring30d }}
                  </span>
                  <span v-if="guardUpdateAt">
                    更新于 {{ formatRelativeTime(guardUpdateAt) }}
                  </span>
                </div>
              </div>

              <VChart
                v-if="guardsOption"
                :option="guardsOption"
                autoresize
                :style="{ height: primaryChartHeight }"
                class="w-full"
              />
              <Empty
                v-else
                :description="guardChartMode === 'total' ? '暂无大航海历史数据' : '暂无大航海分档或增减记录'"
                class="py-8"
              />
            </div>
          </Card>

          <!-- 粉丝团与包月充电 -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card v-reveal="'section'" class="p-4 space-y-2 min-w-0">
              <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-semibold text-foreground flex items-center gap-2">
                  <Heart class="size-3.5 text-pink-500" />
                  <span>粉丝团人数与核心粉占比</span>
                </div>
                <span
                  v-if="dailySnapshotUpdateAt"
                  class="text-[11px] text-muted-foreground tabular-nums"
                >
                  更新于 {{ formatRelativeTime(dailySnapshotUpdateAt) }}
                </span>
              </div>

              <VChart
                v-if="fansClubOption"
                :option="fansClubOption"
                autoresize
                :style="{ height: secondaryChartHeight }"
                class="w-full"
              />
              <Empty
                v-else
                description="暂无粉丝团快照数据"
                class="py-8"
              />
            </Card>

            <Card v-reveal="'section'" class="p-4 space-y-2 min-w-0">
              <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-semibold text-foreground flex items-center gap-2">
                  <Zap class="size-3.5 text-amber-500" />
                  <span>月度与累计充电</span>
                </div>
                <span
                  v-if="summaryKpi.latestElecTotal != null"
                  class="text-[11px] text-muted-foreground tabular-nums"
                >
                  累计 {{ summaryKpi.latestElecTotal.toLocaleString('zh-CN') }} 人次
                </span>
              </div>

              <VChart
                v-if="elecOption"
                :option="elecOption"
                autoresize
                :style="{ height: secondaryChartHeight }"
                class="w-full"
              />
              <Empty
                v-else
                description="暂无充电数据（未开通充电或待同步）"
                class="py-8"
              />
            </Card>
          </div>

          <!-- 视频播放产出与全站获赞互动 -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card v-reveal="'section'" class="p-4 space-y-2 min-w-0">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="text-xs font-semibold text-foreground flex items-center gap-2">
                  <Play class="size-3.5 text-sky-500" />
                  <span>内容播放与投稿产出</span>
                </div>
                <ToggleGroup
                  v-model="contentChartMode"
                  type="single"
                >
                  <ToggleGroupItem value="total">累计与投稿</ToggleGroupItem>
                  <ToggleGroupItem value="daily-views">每日播放增量</ToggleGroupItem>
                </ToggleGroup>
              </div>

              <VChart
                v-if="contentOption"
                :option="contentOption"
                autoresize
                :style="{ height: secondaryChartHeight }"
                class="w-full"
              />
              <Empty
                v-else
                :description="contentChartMode === 'daily-views' ? '暂无每日播放增量，需桌面客户端同步' : '暂无播放量与投稿数据'"
                class="py-8"
              />
            </Card>

            <Card v-reveal="'section'" class="p-4 space-y-2 min-w-0">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="text-xs font-semibold text-foreground flex items-center gap-2">
                  <Heart class="size-3.5 text-rose-500" />
                  <span>全站获赞与创作互动</span>
                </div>
                <ToggleGroup
                  v-model="engagementChartMode"
                  type="single"
                >
                  <ToggleGroupItem value="likes">全站获赞</ToggleGroupItem>
                  <ToggleGroupItem value="interactions">每日互动增量</ToggleGroupItem>
                </ToggleGroup>
              </div>

              <VChart
                v-if="engagementOption"
                :option="engagementOption"
                autoresize
                :style="{ height: secondaryChartHeight }"
                class="w-full"
              />
              <Empty
                v-else
                :description="engagementChartMode === 'interactions' ? '暂无每日互动增量，需桌面客户端同步' : '暂无全站获赞数据'"
                class="py-8"
              />
            </Card>
          </div>

          <!-- 活动预约增长轨迹（有数据时自动展示） -->
          <Card
            v-if="reservationOption"
            v-reveal="'section'"
            class="p-4 space-y-2"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="text-xs font-semibold text-foreground flex items-center gap-2">
                <CalendarClock class="size-3.5 text-pink-500" />
                <span>直播预约增长轨迹</span>
              </div>
              <span class="text-[11px] text-muted-foreground tabular-nums">
                共 {{ reservations.length }} 项预约
              </span>
            </div>

            <VChart
              :option="reservationOption"
              autoresize
              :style="{ height: secondaryChartHeight }"
              class="w-full"
            />
          </Card>
        </div>
      </MotionContentSwap>
    </div>
  </div>
</template>
