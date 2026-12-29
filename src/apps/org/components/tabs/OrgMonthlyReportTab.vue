<script setup lang="ts">
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Download, Radio, RefreshCw } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'

import { unwrapOk } from '@/api/query'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { NumberField } from '@/shared/ui/number-field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Spin } from '@/shared/ui/spin'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { getOrgMonthlyReport } from '../../api'
import { useOrgContext } from '../../composables/useOrgContext'
import { injectOrgGroups } from '../../composables/useOrgGroups'
import type { OrgMonthlyReportModel } from '../../types'
import { exportCsv, formatMinutes } from '../../utils'
import OrgUserAvatar from '../OrgUserAvatar.vue'

const ctx = useOrgContext()
const groupsStore = injectOrgGroups()

const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)
const minEffectiveMinutes = ref(120)
const groupFilter = ref<string>('all')

const loading = ref(false)
const error = ref<string | null>(null)
const report = ref<OrgMonthlyReportModel | null>(null)

const monthLabel = computed(() => `${year.value}年${String(month.value).padStart(2, '0')}月`)

function stepMonth(delta: -1 | 1) {
  const d = new Date(year.value, month.value - 1 + delta, 1)
  year.value = d.getFullYear()
  month.value = d.getMonth() + 1
  void load()
}

function jumpCurrentMonth() {
  const cur = new Date()
  year.value = cur.getFullYear()
  month.value = cur.getMonth() + 1
  void load()
}

async function load() {
  if (!ctx.orgId.value) return
  loading.value = true
  error.value = null
  try {
    const gid = groupFilter.value === 'all' ? undefined : Number(groupFilter.value)
    report.value = unwrapOk(
      await getOrgMonthlyReport(ctx.orgId.value, {
        year: year.value,
        month: month.value,
        minEffectiveMinutes: minEffectiveMinutes.value || 120,
        groupId: gid,
      }),
      '加载月度考核报表失败',
    )
  } catch (err) {
    const msg = getUserErrorMessage(err, '加载月度考核报表失败')
    error.value = msg
    toast.error(msg)
  } finally {
    loading.value = false
  }
}

function exportReportCsv() {
  if (!report.value) return
  const canRev = ctx.canViewRevenue.value
  const headers = canRev
    ? [
        '主播',
        'ID',
        '分组',
        '开播场次',
        '开播天数',
        '有效天数',
        '目标天数',
        '总时长(分)',
        '目标时长(分)',
        '总收入(含航海)',
        '礼物收入',
        'SC收入',
        '大航海收入',
        '付费人数',
        '弹幕数',
        '互动数',
        '未播天数',
      ]
    : ['主播', 'ID', '分组', '开播场次', '开播天数', '有效天数', '目标天数', '总时长(分)', '目标时长(分)', '弹幕数', '互动数', '未播天数']

  exportCsv(
    `月度考核报表_${ctx.orgName.value || ctx.orgId.value}_${monthLabel.value}.csv`,
    headers,
    report.value.items.map((r) =>
      canRev
        ? [
            r.streamer.name,
            r.streamer.id,
            r.groupName || '未分组',
            r.liveCount,
            r.activeDays,
            r.effectiveDays,
            r.targetDays ?? '-',
            r.liveMinutes,
            r.targetMinutes ?? '-',
            r.totalIncomeWithGuard.toFixed(2),
            r.totalGiftIncome.toFixed(2),
            r.totalSCIncome.toFixed(2),
            r.totalGuardIncome.toFixed(2),
            r.payingUsers,
            r.danmakuCount,
            r.interactionCount,
            r.isLiving ? 0 : (r.idleDays ?? '-'),
          ]
        : [
            r.streamer.name,
            r.streamer.id,
            r.groupName || '未分组',
            r.liveCount,
            r.activeDays,
            r.effectiveDays,
            r.targetDays ?? '-',
            r.liveMinutes,
            r.targetMinutes ?? '-',
            r.danmakuCount,
            r.interactionCount,
            r.isLiving ? 0 : (r.idleDays ?? '-'),
          ],
    ),
  )
}

watch(
  () => ctx.refreshTick.value,
  () => {
    void load()
  },
)

watch(groupFilter, () => {
  void load()
})

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-4 text-xs">
    <!-- 顶部月份与考核阈值栏 -->
    <div class="p-3 rounded-lg border border-border/80 bg-card flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex items-center gap-2 flex-wrap">
        <div class="inline-flex items-center rounded-md border border-border/80 bg-background">
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="上一个月"
            @click="stepMonth(-1)"
          >
            <ChevronLeft class="size-3.5" />
          </Button>
          <span class="px-2.5 font-mono font-semibold text-foreground tabular-nums">
            {{ monthLabel }}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="下一个月"
            @click="stepMonth(1)"
          >
            <ChevronRight class="size-3.5" />
          </Button>
        </div>

        <Button
          variant="outline"
          size="xs"
          @click="jumpCurrentMonth"
        >
          回到本月
        </Button>

        <Select
          v-if="groupsStore.groups.value.length > 0"
          v-model="groupFilter"
        >
          <SelectTrigger class="w-36">
            <SelectValue placeholder="全部分组" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部分组</SelectItem>
            <SelectItem value="0">未分组</SelectItem>
            <SelectItem
              v-for="g in groupsStore.groups.value"
              :key="g.id"
              :value="String(g.id)"
            >
              {{ g.name }}
            </SelectItem>
          </SelectContent>
        </Select>

        <div class="flex items-center gap-1.5">
          <span class="text-muted-foreground whitespace-nowrap">有效天门槛(分)</span>
          <NumberField
            v-model="minEffectiveMinutes"
            :min="10"
            :max="720"
            :step="30"
            class="w-28"
          />
          <Button
            variant="outline"
            size="xs"
            :loading="loading"
            @click="load"
          >
            重算
          </Button>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Button
          variant="outline"
          size="xs"
          class="gap-1.5"
          :loading="loading"
          @click="load"
        >
          <RefreshCw class="size-3.5" />
          刷新
        </Button>
        <Button
          variant="outline"
          size="xs"
          class="gap-1.5"
          :disabled="!report || report.items.length === 0"
          @click="exportReportCsv"
        >
          <Download class="size-3.5" />
          导出结算表 CSV
        </Button>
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
      v-else-if="loading && !report"
      class="py-12 flex-center"
    >
      <Spin />
    </div>

    <template v-else-if="report">
      <!-- 汇总卡片 -->
      <div
        class="grid grid-cols-2 gap-3"
        :class="ctx.canViewRevenue.value ? 'xl:grid-cols-4' : 'xl:grid-cols-3'"
      >
        <Card>
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-muted-foreground">开播覆盖 / 达标</span>
            <div class="text-lg font-semibold font-mono tabular-nums text-foreground">
              {{ report.summary.activeStreamers }} / {{ report.summary.totalStreamers }} 人
            </div>
            <div class="text-[11px] text-muted-foreground font-mono tabular-nums">
              已达标 {{ report.summary.targetAchievedStreamers }} 人 · 共 {{ report.summary.totalEffectiveDays }} 有效天
            </div>
          </CardContent>
        </Card>

        <Card v-if="ctx.canViewRevenue.value">
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-muted-foreground">月总收入（含大航海）</span>
            <div class="text-lg font-semibold font-mono tabular-nums text-foreground">
              <span class="text-primary text-xs mr-0.5">¥</span>{{ report.summary.totalIncomeWithGuard.toFixed(2) }}
            </div>
            <div class="text-[11px] text-muted-foreground font-mono tabular-nums truncate">
              礼物 ¥{{ report.summary.totalGiftIncome.toFixed(0) }} / SC ¥{{ report.summary.totalSCIncome.toFixed(0) }} / 航海 ¥{{ report.summary.totalGuardIncome.toFixed(0) }}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-muted-foreground">总开播时长</span>
            <div class="text-lg font-semibold font-mono tabular-nums text-foreground">
              {{ formatMinutes(report.summary.totalLiveMinutes) }}
            </div>
            <div class="text-[11px] text-muted-foreground font-mono tabular-nums">
              共 {{ report.summary.totalLives }} 场直播
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent class="p-3.5 space-y-1">
            <span class="text-[11px] text-muted-foreground">互动与弹幕</span>
            <div class="text-lg font-semibold font-mono tabular-nums text-foreground">
              {{ report.summary.totalDanmakuCount }} 弹幕
            </div>
            <div class="text-[11px] text-muted-foreground font-mono tabular-nums">
              互动 {{ report.summary.totalInteractionCount }}<template v-if="ctx.canViewRevenue.value"> · 付费 {{ report.summary.totalPayingUsers }} 人次</template>
            </div>
          </CardContent>
        </Card>
      </div>

      <Empty
        v-if="report.items.length === 0"
        description="当前筛选条件下暂无主播"
        class="py-12"
      />

      <!-- 桌面端明细对账表 -->
      <div
        v-else
        class="rounded-lg border border-border/80 bg-card overflow-x-auto scrollbar-thin"
      >
        <Table>
          <TableHeader>
            <TableRow class="whitespace-nowrap">
              <TableHead class="min-w-40">主播</TableHead>
              <TableHead class="w-24">分组</TableHead>
              <TableHead class="w-28 text-right">有效天数</TableHead>
              <TableHead class="w-28 text-right">开播时长</TableHead>
              <TableHead class="w-16 text-right">场次</TableHead>
              <TableHead
                v-if="ctx.canViewRevenue.value"
                class="w-28 text-right"
              >
                总收入(含航海)
              </TableHead>
              <TableHead
                v-if="ctx.canViewRevenue.value"
                class="w-40 text-right"
              >
                礼物 / SC / 航海
              </TableHead>
              <TableHead class="w-24 text-right">弹幕 / 互动</TableHead>
              <TableHead class="w-24 text-right">活跃状态</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="row in report.items"
              :key="row.streamer.id"
              class="whitespace-nowrap"
            >
              <TableCell>
                <div class="flex items-center gap-2">
                  <OrgUserAvatar
                    :face-url="row.streamer.faceUrl"
                    :size="28"
                  />
                  <div class="min-w-0">
                    <div class="font-medium text-foreground truncate max-w-36">{{ row.streamer.name }}</div>
                    <div class="text-[11px] text-muted-foreground font-mono">ID {{ row.streamer.id }}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge
                  v-if="row.groupName"
                  variant="secondary"
                  size="xs"
                >
                  {{ row.groupName }}
                </Badge>
                <span
                  v-else
                  class="text-muted-foreground"
                >
                  未分组
                </span>
              </TableCell>
              <TableCell class="text-right font-mono tabular-nums">
                <span class="font-semibold text-foreground">{{ row.effectiveDays }}</span>
                <span
                  v-if="row.targetDays"
                  class="text-muted-foreground"
                >
                  / {{ row.targetDays }}天
                </span>
                <CheckCircle2
                  v-if="row.daysAchieved === true"
                  class="size-3.5 text-emerald-500 inline ml-1"
                />
              </TableCell>
              <TableCell class="text-right font-mono tabular-nums">
                <div>{{ formatMinutes(row.liveMinutes) }}</div>
                <div
                  v-if="row.targetMinutes"
                  class="text-[11px]"
                  :class="row.minutesAchieved ? 'text-emerald-600' : 'text-amber-600'"
                >
                  目标 {{ formatMinutes(row.targetMinutes) }}
                </div>
              </TableCell>
              <TableCell class="text-right font-mono tabular-nums">{{ row.liveCount }}</TableCell>
              <TableCell
                v-if="ctx.canViewRevenue.value"
                class="text-right font-mono font-semibold tabular-nums text-foreground"
              >
                ¥{{ row.totalIncomeWithGuard.toFixed(2) }}
              </TableCell>
              <TableCell
                v-if="ctx.canViewRevenue.value"
                class="text-right font-mono tabular-nums text-[11px] text-muted-foreground"
              >
                {{ row.totalGiftIncome.toFixed(0) }} / {{ row.totalSCIncome.toFixed(0) }} / {{ row.totalGuardIncome.toFixed(0) }}
              </TableCell>
              <TableCell class="text-right font-mono tabular-nums text-[11px]">
                {{ row.danmakuCount }} / {{ row.interactionCount }}
              </TableCell>
              <TableCell class="text-right">
                <Badge
                  v-if="row.isLiving"
                  variant="outline"
                  size="xs"
                  class="text-emerald-600 border-emerald-500/40 bg-emerald-500/10 gap-1"
                >
                  <Radio class="size-2.5" />
                  直播中
                </Badge>
                <Badge
                  v-else-if="row.idleDays != null && row.idleDays >= 3"
                  variant="outline"
                  size="xs"
                  class="text-amber-600 border-amber-500/40 bg-amber-500/10 gap-1 font-mono"
                >
                  <AlertTriangle class="size-2.5" />
                  {{ row.idleDays }}天未播
                </Badge>
                <span
                  v-else-if="row.idleDays != null"
                  class="text-[11px] text-muted-foreground font-mono"
                >
                  {{ row.idleDays === 0 ? '今日已播' : `${row.idleDays}天前` }}
                </span>
                <span
                  v-else
                  class="text-[11px] text-muted-foreground"
                >
                  无记录
                </span>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </template>
  </div>
</template>
