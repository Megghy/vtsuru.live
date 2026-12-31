<script setup lang="ts">
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart3, Coins, Package, RefreshCw, TrendingDown, TrendingUp, Users } from 'lucide-vue-next'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

import type { ResponsePointAnalyticsResult } from '@/api/generated/model'
import { getApiPointAnalytics } from '@/api/generated/point/point'
import { formatNumber } from '@/apps/manage/composables/formatters'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { getUserErrorMessage, isDarkMode, toast } from '@/shared/utils'

echarts.use([TooltipComponent, GridComponent, LegendComponent, LineChart, BarChart, PieChart, CanvasRenderer])

const SOURCE_COLORS: Record<string, string> = {
  guard: '#3b82f6',
  sc: '#f97316',
  gift: '#eab308',
  checkin: '#10b981',
  daily_first: '#06b6d4',
  manual: '#8b5cf6',
  redeem_code: '#ec4899',
  other: '#94a3b8',
}

const days = ref<string>('30')
const loading = ref(false)
const analytics = ref<ResponsePointAnalyticsResult | null>(null)

const trendChartRef = ref<HTMLElement | null>(null)
const sourceChartRef = ref<HTMLElement | null>(null)
let trendChart: echarts.ECharts | null = null
let sourceChart: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

const repeatRateText = computed(() => {
  const active = analytics.value?.activeRedeemers ?? 0
  const repeat = analytics.value?.repeatRedeemers ?? 0
  if (active <= 0) return '0%'
  return `${Math.round((repeat / active) * 100)}%`
})

const totalSourcePoints = computed(() =>
  (analytics.value?.earnedBySource ?? []).reduce((sum, item) => sum + Math.max(0, item.points), 0),
)

let reqSeq = 0

async function loadAnalytics() {
  const seq = ++reqSeq
  loading.value = true
  try {
    const res = await getApiPointAnalytics({ days: Number(days.value) })
    if (seq !== reqSeq) return
    if (res.code === 200 && res.data) {
      analytics.value = res.data
    } else {
      toast.error(getUserErrorMessage(res.message, '加载积分统计失败'))
    }
  } catch (err) {
    if (seq === reqSeq) {
      toast.error(getUserErrorMessage(err, '加载积分统计失败'))
    }
  } finally {
    if (seq === reqSeq) {
      loading.value = false
    }
  }
}

function getSourceColor(source: string) {
  return SOURCE_COLORS[source] ?? SOURCE_COLORS.other
}

function renderTrendChart() {
  if (!trendChart || !analytics.value) return
  const series = analytics.value.dailySeries ?? []
  const dates = series.map((d) => d.date.slice(5))
  const earned = series.map((d) => Number(d.earned.toFixed(2)))
  const spent = series.map((d) => Number(d.spent.toFixed(2)))

  const textColor = isDarkMode.value ? '#a1a1aa' : '#52525b'
  const headingColor = isDarkMode.value ? '#fafafa' : '#18181b'
  const borderColor = isDarkMode.value ? 'rgba(255,255,255,0.1)' : '#e4e4e7'
  const splitColor = isDarkMode.value ? 'rgba(255,255,255,0.06)' : '#f4f4f5'
  const tooltipBg = isDarkMode.value ? 'rgba(18,20,28,0.96)' : 'rgba(255,255,255,0.96)'

  trendChart.setOption(
    {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor,
        borderWidth: 1,
        textStyle: { color: headingColor, fontSize: 12 },
        formatter: (raw: unknown) => {
          if (!Array.isArray(raw) || raw.length === 0) return ''
          const idx = (raw[0] as { dataIndex?: number }).dataIndex ?? 0
          const row = series[idx]
          if (!row) return ''
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${row.date}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:16px;font-size:12px;"><span style="color:#10b981;">发放积分</span><span style="font-family:monospace;font-weight:600;">+${Number(row.earned.toFixed(1))}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:16px;font-size:12px;"><span style="color:#f43f5e;">消耗积分</span><span style="font-family:monospace;font-weight:600;">-${Number(row.spent.toFixed(1))}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:16px;font-size:12px;margin-top:3px;padding-top:3px;border-top:1px dashed ${borderColor};"><span style="color:${textColor};">有效订单</span><span style="font-family:monospace;font-weight:600;">${row.orderCount} 笔</span></div>`,
          ].join('')
        },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: { color: textColor, fontSize: 11 },
      },
      grid: { left: 12, right: 16, top: 32, bottom: 12, containLabel: true },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: borderColor } },
        axisLabel: { color: textColor, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLine: { show: false },
        axisLabel: { color: textColor, fontSize: 11 },
        splitLine: { lineStyle: { color: splitColor } },
      },
      series: [
        {
          name: '发放积分',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          data: earned,
          itemStyle: { color: '#10b981' },
          areaStyle: { color: 'rgba(16, 185, 129, 0.12)' },
        },
        {
          name: '消耗积分',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          data: spent,
          itemStyle: { color: '#f43f5e' },
          areaStyle: { color: 'rgba(244, 63, 94, 0.10)' },
        },
      ],
    },
    true,
  )
}

function renderSourceChart() {
  if (!sourceChart || !analytics.value) return
  const items = (analytics.value.earnedBySource ?? []).filter((i) => i.points > 0)
  const headingColor = isDarkMode.value ? '#fafafa' : '#18181b'
  const borderColor = isDarkMode.value ? 'rgba(255,255,255,0.1)' : '#e4e4e7'
  const tooltipBg = isDarkMode.value ? 'rgba(18,20,28,0.96)' : 'rgba(255,255,255,0.96)'

  sourceChart.setOption(
    {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: tooltipBg,
        borderColor,
        borderWidth: 1,
        textStyle: { color: headingColor, fontSize: 12 },
        formatter: '{b}: {c} 分 ({d}%)',
      },
      series: [
        {
          type: 'pie',
          radius: ['52%', '78%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          label: { show: false },
          data: items.map((item) => ({
            name: item.label,
            value: Number(item.points.toFixed(1)),
            itemStyle: { color: getSourceColor(item.source) },
          })),
        },
      ],
    },
    true,
  )
}

async function syncCharts() {
  await nextTick()
  if (!analytics.value) return

  if (trendChartRef.value && !trendChart) {
    trendChart = echarts.init(trendChartRef.value)
  }
  if (sourceChartRef.value && !sourceChart) {
    sourceChart = echarts.init(sourceChartRef.value)
  }

  if (!resizeObserver) {
    resizeObserver = new ResizeObserver(() => {
      trendChart?.resize()
      sourceChart?.resize()
    })
  }
  if (trendChartRef.value) resizeObserver.observe(trendChartRef.value)
  if (sourceChartRef.value) resizeObserver.observe(sourceChartRef.value)

  renderTrendChart()
  renderSourceChart()
}

watch(days, () => {
  void loadAnalytics()
})

watch([analytics, isDarkMode], () => {
  void syncCharts()
})

onMounted(() => {
  void loadAnalytics()
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  trendChart?.dispose()
  sourceChart?.dispose()
})
</script>

<template>
  <div class="space-y-4">
    <!-- 顶部周期切换 -->
    <div class="flex-between flex-wrap gap-2">
      <div class="flex items-center gap-2 text-xs text-muted-foreground">
        <BarChart3 class="size-4 text-primary" />
        <span>统计范围覆盖区间内全部发放流水与有效兑换订单（已排除已取消/已拒绝订单）</span>
      </div>
      <div class="flex items-center gap-2">
        <ToggleGroup
          type="single"
          :model-value="days"
          @update:model-value="(v) => v && (days = String(v))"
        >
          <ToggleGroupItem value="7">近 7 天</ToggleGroupItem>
          <ToggleGroupItem value="30">近 30 天</ToggleGroupItem>
          <ToggleGroupItem value="90">近 90 天</ToggleGroupItem>
        </ToggleGroup>
        <Button
          variant="outline"
          :loading="loading"
          @click="loadAnalytics"
        >
          <RefreshCw class="size-3.5 mr-1" />
          刷新
        </Button>
      </div>
    </div>

    <MotionContentSwap
      :swap-key="loading && !analytics ? 'loading' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="loading && !analytics"
        variant="stats"
        :count="5"
      />
      <div
        v-else-if="analytics"
        class="space-y-4"
      >
        <!-- 核心指标卡片 -->
        <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Card v-reveal="'pop'">
            <CardContent class="p-3.5 space-y-1">
              <div class="flex-between text-[11px] text-muted-foreground">
                <span>区间发放积分</span>
                <TrendingUp class="size-3.5 text-emerald-500" />
              </div>
              <div class="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                +{{ formatNumber(Number(analytics.totalEarned.toFixed(1))) }}
              </div>
            </CardContent>
          </Card>

          <Card v-reveal="'pop'">
            <CardContent class="p-3.5 space-y-1">
              <div class="flex-between text-[11px] text-muted-foreground">
                <span>区间消耗积分</span>
                <TrendingDown class="size-3.5 text-rose-500" />
              </div>
              <div class="text-lg font-bold font-mono text-rose-600 dark:text-rose-400">
                {{ analytics.totalSpent > 0 ? '-' : '' }}{{ formatNumber(Number(analytics.totalSpent.toFixed(1))) }}
              </div>
            </CardContent>
          </Card>

          <Card v-reveal="'pop'">
            <CardContent class="p-3.5 space-y-1">
              <div class="flex-between text-[11px] text-muted-foreground">
                <span>区间净变动</span>
                <Coins class="size-3.5 text-primary" />
              </div>
              <div
                class="text-lg font-bold font-mono"
                :class="analytics.netChange >= 0 ? 'text-primary' : 'text-amber-500'"
              >
                {{ analytics.netChange >= 0 ? '+' : '' }}{{ formatNumber(Number(analytics.netChange.toFixed(1))) }}
              </div>
            </CardContent>
          </Card>

          <Card v-reveal="'pop'">
            <CardContent class="p-3.5 space-y-1">
              <div class="flex-between text-[11px] text-muted-foreground">
                <span>有效兑换订单</span>
                <Package class="size-3.5 text-blue-500" />
              </div>
              <div class="text-lg font-bold font-mono text-foreground">
                {{ formatNumber(analytics.orderCount) }}
              </div>
            </CardContent>
          </Card>

          <Card v-reveal="'pop'" class="col-span-2 md:col-span-1">
            <CardContent class="p-3.5 space-y-1">
              <div class="flex-between text-[11px] text-muted-foreground">
                <span>活跃兑换观众</span>
                <Users class="size-3.5 text-primary" />
              </div>
              <div class="flex items-baseline gap-2">
                <span class="text-lg font-bold font-mono text-foreground">
                  {{ formatNumber(analytics.activeRedeemers) }}
                </span>
                <Badge
                  variant="secondary"
                  size="xs"
                  class="font-mono"
                >
                  多次兑换 {{ repeatRateText }}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        <!-- 趋势图与来源占比 -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card v-reveal="'section'" class="lg:col-span-2">
            <CardHeader class="p-3.5 pb-2">
              <CardTitle class="text-xs font-semibold">每日积分发放与消耗趋势</CardTitle>
            </CardHeader>
            <CardContent class="p-3.5 pt-1">
              <div
                ref="trendChartRef"
                class="w-full h-64"
              />
            </CardContent>
          </Card>

          <Card v-reveal="'section'">
            <CardHeader class="p-3.5 pb-2">
              <CardTitle class="text-xs font-semibold">积分发放渠道占比</CardTitle>
            </CardHeader>
            <CardContent class="p-3.5 pt-1 space-y-3">
              <Empty
                v-if="totalSourcePoints <= 0"
                description="该周期暂无发放记录"
                class="py-10"
              />
              <template v-else>
                <div
                  ref="sourceChartRef"
                  class="w-full h-44"
                />
                <div class="space-y-1.5 text-xs">
                  <div
                    v-for="item in analytics.earnedBySource"
                    :key="item.source"
                    class="flex-between gap-2"
                  >
                    <div class="flex items-center gap-2 min-w-0">
                      <span
                        class="size-2.5 rounded-full shrink-0"
                        :style="{ backgroundColor: getSourceColor(item.source) }"
                      />
                      <span class="text-foreground truncate">{{ item.label }}</span>
                      <span class="text-[11px] text-muted-foreground">({{ item.count }} 次)</span>
                    </div>
                    <span class="font-mono font-medium shrink-0">
                      {{ Number(item.points.toFixed(1)) }}
                      <span class="text-[11px] text-muted-foreground">
                        ({{ totalSourcePoints > 0 ? Math.round((item.points / totalSourcePoints) * 100) : 0 }}%)
                      </span>
                    </span>
                  </div>
                </div>
              </template>
            </CardContent>
          </Card>
        </div>

        <!-- 热门兑换礼物 Top 10 -->
        <Card v-reveal="'section'">
          <CardHeader class="p-3.5 pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle class="text-xs font-semibold">热门兑换礼物排行 (Top 10)</CardTitle>
            <span class="text-[11px] text-muted-foreground">按有效兑换总件数排序</span>
          </CardHeader>
          <CardContent class="p-0">
            <Empty
              v-if="!analytics.topGoods.length"
              description="该周期暂无有效兑换订单"
              class="py-10"
            />
            <div
              v-else
              class="overflow-x-auto"
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead class="w-16 text-center">排名</TableHead>
                    <TableHead>礼物名称</TableHead>
                    <TableHead class="w-28 text-right">订单数</TableHead>
                    <TableHead class="w-28 text-right">兑换件数</TableHead>
                    <TableHead class="w-32 text-right pr-4">消耗积分</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow
                    v-for="(item, idx) in analytics.topGoods"
                    :key="`${item.goodsId}-${idx}`"
                  >
                    <TableCell class="text-center font-mono text-xs">
                      <Badge
                        v-if="idx < 3"
                        :variant="idx === 0 ? 'warning' : 'secondary'"
                        size="xs"
                      >
                        #{{ idx + 1 }}
                      </Badge>
                      <span
                        v-else
                        class="text-muted-foreground"
                      >
                        {{ idx + 1 }}
                      </span>
                    </TableCell>
                    <TableCell class="text-xs font-medium text-foreground">
                      {{ item.goodsName }}
                    </TableCell>
                    <TableCell class="text-right font-mono text-xs">
                      {{ formatNumber(item.orderCount) }}
                    </TableCell>
                    <TableCell class="text-right font-mono text-xs font-semibold">
                      {{ formatNumber(item.totalQuantity) }}
                    </TableCell>
                    <TableCell class="text-right font-mono text-xs text-primary pr-4">
                      {{ formatNumber(Number(item.totalPoints.toFixed(1))) }}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </MotionContentSwap>
  </div>
</template>
