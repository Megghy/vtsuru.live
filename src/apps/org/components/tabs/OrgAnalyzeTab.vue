<script setup lang="ts">
import { Calendar, Download, Minus, Radio, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Progress } from '@/shared/ui/progress'
import { Spin } from '@/shared/ui/spin'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { isDarkMode } from '@/shared/utils'

import { useOrgAnalyze } from '../../composables/useOrgAnalyze'
import type { AnalyzePreset } from '../../composables/useOrgAnalyze'
import { useOrgContext } from '../../composables/useOrgContext'
import { exportCsv, formatDate, formatMinutes } from '../../utils'
import OrgUserAvatar from '../OrgUserAvatar.vue'
import { useOrgAnalyzeChart } from '../useOrgAnalyzeChart'
import type { OrgAnalyzeChartMetric } from '../useOrgAnalyzeChart'

const ctx = useOrgContext()
const { data, loading, error, preset, customStart, customEnd, rangeInfo, summary, hasChartData, load } =
  useOrgAnalyze(ctx)

const chartRef = ref<HTMLElement | null>(null)

const presetOptions: { value: AnalyzePreset; label: string }[] = [
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: 'thisMonth', label: '本月' },
  { value: 'lastMonth', label: '上月' },
  { value: '60d', label: '近 60 天' },
  { value: '90d', label: '近 90 天' },
  { value: 'custom', label: '自定义' },
]

const allChartMetrics: OrgAnalyzeChartMetric[] = [
  { label: '总收入(含航海)', value: 'incomeWithGuard', color: '#f59e0b', type: 'line', yAxisIndex: 1 },
  { label: '礼物/SC', value: 'income', color: '#f97316', type: 'line', yAxisIndex: 1 },
  { label: '互动数', value: 'interactionCount', color: '#3b82f6', type: 'line', yAxisIndex: 0 },
  { label: '弹幕数', value: 'danmakuCount', color: '#10b981', type: 'line', yAxisIndex: 0 },
  { label: '直播时长', value: 'liveMinutes', color: '#06b6d4', type: 'line', yAxisIndex: 0 },
  { label: '互动人数', value: 'interactionUsers', color: '#8b5cf6', type: 'bar', yAxisIndex: 0 },
  { label: '付费人数', value: 'payingUsers', color: '#ec4899', type: 'bar', yAxisIndex: 0 },
]

const revenueMetricKeys = new Set(['incomeWithGuard', 'income', 'payingUsers'])

const chartMetrics = computed(() =>
  ctx.canViewRevenue.value ? allChartMetrics : allChartMetrics.filter((m) => !revenueMetricKeys.has(m.value)),
)

const selectedMetrics = ref<string[]>(
  ctx.canViewRevenue.value ? ['incomeWithGuard', 'interactionCount'] : ['interactionCount', 'danmakuCount'],
)

watch(
  () => ctx.canViewRevenue.value,
  (canRev) => {
    if (!canRev) {
      selectedMetrics.value = selectedMetrics.value.filter((k) => !revenueMetricKeys.has(k))
      if (selectedMetrics.value.length === 0) selectedMetrics.value = ['interactionCount', 'danmakuCount']
      if (rankMetric.value === 'income') rankMetric.value = 'interaction'
    } else if (selectedMetrics.value.length === 0) {
      selectedMetrics.value = ['incomeWithGuard', 'interactionCount']
    }
  },
)

const { renderChart, updateChartOption, disposeChart } = useOrgAnalyzeChart({
  chartRef,
  analyzeData: data,
  formatDate,
  selectedMetrics,
  chartMetrics: allChartMetrics,
})

function normalizeTrend(value: number, trend?: number | null): number | null {
  if (trend == null || Number.isNaN(trend)) return null
  if (value === 0 && trend === 100) return 0
  return Number(trend.toFixed(1))
}

const summaryCards = computed(() => {
  const s = summary.value
  if (!s) return []
  const cards: {
    label: string
    display: string
    sub?: string
    money?: boolean
    trend?: number | null
  }[] = []

  if (ctx.canViewRevenue.value) {
    const withGuard = s.totalIncomeWithGuard ?? s.totalIncome ?? 0
    const gift = s.totalGiftIncome ?? 0
    const sc = s.totalSCIncome ?? 0
    const guard = s.totalGuardIncome ?? 0
    cards.push({
      label: '总收入（含大航海）',
      display: withGuard.toFixed(2),
      sub: `礼物 ¥${gift.toFixed(0)} / SC ¥${sc.toFixed(0)} / 航海 ¥${guard.toFixed(0)}`,
      money: true,
      trend: normalizeTrend(withGuard, s.incomeWithGuardTrend ?? s.incomeTrend),
    })
  }
  cards.push(
    {
      label: '互动人次',
      display: String(s.totalInteractions ?? 0),
      sub: `开播 ${s.totalLives ?? 0} 场`,
      trend: normalizeTrend(s.totalInteractions ?? 0, s.interactionTrend),
    },
    {
      label: '弹幕总数',
      display: String(s.totalDanmakuCount ?? 0),
      trend: normalizeTrend(s.totalDanmakuCount ?? 0, s.danmakuTrend),
    },
    {
      label: '直播时长',
      display: formatMinutes(s.totalLiveMinutes),
      sub: s.totalLives ? `场均 ${formatMinutes(s.totalLiveMinutes / s.totalLives)}` : undefined,
    },
  )
  return cards
})

type RankMetric = 'income' | 'danmaku' | 'interaction' | 'liveMinutes'
const rankMetric = ref<RankMetric>(ctx.canViewRevenue.value ? 'income' : 'interaction')

const rankedList = computed(() => {
  const raw = data.value?.streamerRanking ?? []
  return [...raw].toSorted((a, b) => {
    switch (rankMetric.value) {
      case 'income':
        return b.totalIncomeWithGuard - a.totalIncomeWithGuard
      case 'danmaku':
        return b.danmakuCount - a.danmakuCount
      case 'liveMinutes':
        return b.liveMinutes - a.liveMinutes
      default:
        return b.interactionCount - a.interactionCount
    }
  })
})

function rankVal(item: (typeof rankedList.value)[number]): number {
  switch (rankMetric.value) {
    case 'income':
      return item.totalIncomeWithGuard
    case 'danmaku':
      return item.danmakuCount
    case 'liveMinutes':
      return item.liveMinutes
    default:
      return item.interactionCount
  }
}

function rankDisplay(item: (typeof rankedList.value)[number]): string {
  switch (rankMetric.value) {
    case 'income':
      return `¥${item.totalIncomeWithGuard.toFixed(0)}`
    case 'danmaku':
      return `${item.danmakuCount} 弹幕`
    case 'liveMinutes':
      return formatMinutes(item.liveMinutes)
    default:
      return `${item.interactionCount} 互动`
  }
}

const topStreamers = computed(() => {
  const list = rankedList.value.slice(0, 15)
  const max = list[0] ? rankVal(list[0]) : 1
  return list.map((s) => ({
    ...s,
    pct: max > 0 ? Math.min(100, Math.round((rankVal(s) / max) * 100)) : 0,
  }))
})

function exportRanking() {
  const headers = ctx.canViewRevenue.value
    ? ['主播', 'ID', '总收入(含航海)', '礼物', 'SC', '大航海', '弹幕', '互动', '场次', '有效天数', '直播时长(分)']
    : ['主播', 'ID', '弹幕', '互动', '场次', '有效天数', '直播时长(分)']
  exportCsv(
    `主播排行_${ctx.orgName.value || ctx.orgId.value}_${rangeInfo.value.label}.csv`,
    headers,
    rankedList.value.map((s) =>
      ctx.canViewRevenue.value
        ? [
            s.name,
            s.streamerId,
            s.totalIncomeWithGuard.toFixed(2),
            s.totalGiftIncome.toFixed(2),
            s.totalSCIncome.toFixed(2),
            s.totalGuardIncome.toFixed(2),
            s.danmakuCount,
            s.interactionCount,
            s.liveCount,
            s.effectiveDays,
            s.liveMinutes,
          ]
        : [s.name, s.streamerId, s.danmakuCount, s.interactionCount, s.liveCount, s.effectiveDays, s.liveMinutes],
    ),
  )
}

function selectPreset(next: AnalyzePreset) {
  preset.value = next
  if (next === 'custom') {
    if (!customStart.value || !customEnd.value) {
      const now = new Date()
      const start = new Date(now.getFullYear(), now.getMonth(), 1)
      customStart.value = start.toISOString().slice(0, 10)
      customEnd.value = now.toISOString().slice(0, 10)
    }
    return
  }
  void load()
}

watch(
  [chartRef, data, loading, hasChartData],
  async () => {
    if (loading.value || !hasChartData.value) return
    await nextTick()
    renderChart()
  },
  { flush: 'post' },
)

watch(selectedMetrics, updateChartOption, { deep: true })
watch(isDarkMode, () => {
  nextTick(updateChartOption)
})
watch(
  () => ctx.refreshTick.value,
  () => {
    void load()
  },
)

onMounted(() => {
  void load()
})

onUnmounted(disposeChart)
</script>

<template>
  <div class="space-y-4 text-xs">
    <!-- 时间周期控制条 -->
    <div class="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-lg border border-border/70 bg-card">
      <div class="flex items-center gap-1.5 flex-wrap">
        <Button
          v-for="opt in presetOptions"
          :key="opt.value"
          :variant="preset === opt.value ? 'default' : 'ghost'"
          size="xs"
          @click="selectPreset(opt.value)"
        >
          {{ opt.label }}
        </Button>
      </div>

      <div
        v-if="preset === 'custom'"
        class="flex items-center gap-2 flex-wrap"
      >
        <Input
          v-model="customStart"
          type="date"
          class="w-36"
        />
        <span class="text-muted-foreground">至</span>
        <Input
          v-model="customEnd"
          type="date"
          class="w-36"
        />
        <Button
          size="xs"
          :loading="loading"
          @click="load"
        >
          查询
        </Button>
      </div>

      <div
        v-else
        class="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono"
      >
        <Calendar class="size-3.5" />
        <span>统计区间：{{ rangeInfo.label }}</span>
      </div>
    </div>

    <Alert
      v-if="error"
      variant="destructive"
    >
      <AlertDescription class="flex-between gap-2">
        <span>{{ error }}</span>
        <Button
          variant="outline"
          size="xs"
          @click="load"
        >
          重试
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="loading && !data"
      class="py-12 flex-center"
    >
      <Spin />
    </div>

    <div
      v-else-if="!summary"
      class="py-10"
    >
      <Empty description="暂无分析数据" />
    </div>

    <template v-else>
      <!-- 指标概览卡片 -->
      <div
        class="grid grid-cols-1 sm:grid-cols-2 gap-3"
        :class="summaryCards.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'"
      >
        <Card
          v-for="card in summaryCards"
          :key="card.label"
        >
          <CardContent class="p-4 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] text-muted-foreground">{{ card.label }}</span>
              <Badge
                v-if="card.trend != null"
                variant="outline"
                size="xs"
                class="gap-0.5 tabular-nums shrink-0"
                :class="
                  card.trend > 0
                    ? 'text-emerald-600 border-emerald-500/30 bg-emerald-500/10'
                    : card.trend < 0
                      ? 'text-destructive border-destructive/30 bg-destructive/10'
                      : 'text-muted-foreground border-border/60 bg-muted/40'
                "
              >
                <TrendingUp
                  v-if="card.trend > 0"
                  class="size-3"
                />
                <TrendingDown
                  v-else-if="card.trend < 0"
                  class="size-3"
                />
                <Minus
                  v-else
                  class="size-3"
                />
                {{ Math.abs(card.trend) }}%
              </Badge>
            </div>
            <div class="flex items-baseline gap-1">
              <span
                v-if="card.money"
                class="text-sm font-semibold text-primary"
                >¥</span
              >
              <span class="text-xl font-semibold font-mono tabular-nums text-foreground">
                {{ card.display }}
              </span>
            </div>
            <div
              v-if="card.sub"
              class="text-[11px] text-muted-foreground font-mono tabular-nums truncate"
            >
              {{ card.sub }}
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- 趋势图表 -->
      <Card>
        <CardHeader class="p-3.5 border-b border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <CardTitle class="text-xs font-semibold">每日趋势（{{ rangeInfo.label }}）</CardTitle>
          <ToggleGroup
            type="multiple"
            size="xs"
            class="flex-wrap justify-start"
            :model-value="selectedMetrics"
            @update:model-value="
              (val) => {
                selectedMetrics = val as string[]
              }
            "
          >
            <ToggleGroupItem
              v-for="m in chartMetrics"
              :key="m.value"
              :value="m.value"
            >
              {{ m.label }}
            </ToggleGroupItem>
          </ToggleGroup>
        </CardHeader>

        <CardContent class="p-3.5">
          <div
            v-if="loading"
            class="h-[340px] flex-center"
          >
            <Spin />
          </div>
          <div
            v-else-if="!hasChartData"
            class="py-10"
          >
            <Empty description="暂无图表数据" />
          </div>
          <div
            v-else
            ref="chartRef"
            class="w-full h-[340px]"
          />
        </CardContent>
      </Card>

      <!-- 主播排行榜 -->
      <Card>
        <CardHeader class="p-3.5 border-b border-border/60 flex flex-row items-center justify-between flex-wrap gap-2">
          <CardTitle class="text-xs font-semibold">主播表现排行（{{ rangeInfo.label }}）</CardTitle>
          <div class="flex items-center gap-2 flex-wrap">
            <Tabs
              :model-value="rankMetric"
              class="w-auto"
              @update:model-value="rankMetric = $event as RankMetric"
            >
              <TabsList size="xs">
                <TabsTrigger
                  v-if="ctx.canViewRevenue.value"
                  value="income"
                >
                  收入
                </TabsTrigger>
                <TabsTrigger value="interaction">互动</TabsTrigger>
                <TabsTrigger value="danmaku">弹幕</TabsTrigger>
                <TabsTrigger value="liveMinutes">时长</TabsTrigger>
              </TabsList>
            </Tabs>

            <Button
              variant="outline"
              size="xs"
              class="gap-1.5"
              :disabled="rankedList.length === 0"
              @click="exportRanking"
            >
              <Download class="size-3.5" />
              导出 CSV
            </Button>
          </div>
        </CardHeader>

        <CardContent class="p-3.5">
          <div
            v-if="topStreamers.length === 0"
            class="py-8"
          >
            <Empty description="该区间暂无主播开播数据" />
          </div>
          <div
            v-else
            class="space-y-3"
          >
            <div
              v-for="(s, i) in topStreamers"
              :key="s.streamerId"
              class="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 text-xs"
            >
              <div class="flex items-center gap-2 min-w-0 sm:w-44 shrink-0">
                <span
                  class="w-5 text-center font-mono font-semibold tabular-nums shrink-0"
                  :class="i < 3 ? 'text-primary' : 'text-muted-foreground/60'"
                >
                  {{ i + 1 }}
                </span>

                <OrgUserAvatar
                  :face-url="s.faceUrl ?? undefined"
                  :size="24"
                />

                <span class="truncate font-medium text-foreground">
                  {{ s.name }}
                </span>

                <Badge
                  v-if="s.isLiving"
                  variant="outline"
                  size="xs"
                  class="text-emerald-600 border-emerald-500/40 bg-emerald-500/10 shrink-0 gap-0.5"
                >
                  <Radio class="size-2.5" />
                  在播
                </Badge>

                <span class="sm:hidden ml-auto font-mono font-semibold tabular-nums text-foreground shrink-0">
                  {{ rankDisplay(s) }}
                </span>
              </div>

              <div class="flex-1 min-w-0 pl-7 sm:pl-0">
                <Progress :model-value="s.pct" />
              </div>

              <div class="hidden sm:flex items-center justify-end gap-3 w-48 shrink-0 font-mono tabular-nums">
                <span class="text-[11px] text-muted-foreground">
                  {{ s.liveCount }}场 / {{ s.effectiveDays }}有效天
                </span>
                <span class="font-semibold text-foreground min-w-[72px] text-right">
                  {{ rankDisplay(s) }}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
