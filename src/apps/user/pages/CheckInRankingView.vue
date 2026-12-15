<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  IdCard,
  RefreshCw,
  Search,
  Trophy,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  getApiCheckinKeyword,
  getApiCheckinRanking,
  postApiCheckinCheckIn,
} from '@/api/generated/check-in/check-in'
import type { ResponseUserCheckInModel, ResponseUserInfo } from '@/api/generated/model'
import { getApiPointUserGetAllPoint } from '@/api/generated/point/point'
import PublicFanCardDialog from '@/apps/user/components/PublicFanCardDialog.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { Pagination } from '@/shared/ui/pagination'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { toast } from '@/shared/utils'
import { buildBiliAuthRoute } from '@/shared/utils/authRedirect'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

type CheckInPeriod = 'all' | 'today' | 'week' | 'month'

interface ViewerCheckInStatus {
  hasCheckedInToday: boolean
  consecutiveDays: number
  totalDays: number
  points: number
  todayRank?: number
}

const CHINA_OFFSET_MS = 8 * 60 * 60 * 1000
const chinaDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const exactTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'medium',
  hourCycle: 'h23',
})
const relativeTimeFormatter = new Intl.RelativeTimeFormat('zh-CN', { numeric: 'auto' })

const props = defineProps<{
  userInfo: ResponseUserInfo | undefined
}>()

const route = useRoute()
const router = useRouter()
const biliAuth = useBiliAuth()
const { copy, copied: copiedKeyword } = useClipboard({ copiedDuring: 1800 })

const isLoading = ref(false)
const loadError = ref<string | null>(null)
const rankingData = ref<ResponseUserCheckInModel[]>([])
const timeRange = ref<CheckInPeriod>('all')
const userFilter = ref('')
const checkInKeyword = ref('签到')
const pagination = ref({ page: 1, pageSize: 10 })

const isStatusLoading = ref(false)
const isCheckingIn = ref(false)
const myStatus = ref<ViewerCheckInStatus | null>(null)

const publicCardOpen = ref(false)
const selectedCardOuid = ref<string | undefined>()
const selectedCardName = ref('')

const isBiliAuthed = computed(() => biliAuth.isAuthed && Boolean(biliAuth.biliAuth?.userId || biliAuth.biliAuth?.id))

function normalizeTs(ts: number) {
  return ts < 1e12 ? ts * 1000 : ts
}

function getRangeStart(period: CheckInPeriod, now = Date.now()): number {
  if (period === 'all') return 0
  const local = new Date(now + CHINA_OFFSET_MS)
  local.setUTCHours(0, 0, 0, 0)
  if (period === 'week') local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7))
  if (period === 'month') local.setUTCDate(1)
  return local.getTime() - CHINA_OFFSET_MS
}

function formatCheckInTime(timestamp: number) {
  const ms = normalizeTs(timestamp)
  const minutes = Math.round((ms - Date.now()) / 60_000)
  const hours = Math.round(minutes / 60)
  const days = Math.round(hours / 24)
  const label =
    Math.abs(minutes) < 60
      ? relativeTimeFormatter.format(minutes, 'minute')
      : Math.abs(hours) < 24
        ? relativeTimeFormatter.format(hours, 'hour')
        : relativeTimeFormatter.format(days, 'day')
  return { label, exact: `${exactTimeFormatter.format(ms)}（北京时间）` }
}

const filteredRankingData = computed(() => {
  const keyword = userFilter.value.trim().toLocaleLowerCase()
  const rangeStart = getRangeStart(timeRange.value)

  return rankingData.value.filter((item) => {
    const matchesRange = rangeStart === 0 || normalizeTs(item.lastCheckInTime) >= rangeStart
    const matchesUser = !keyword || item.name.toLocaleLowerCase().includes(keyword)
    return matchesRange && matchesUser
  })
})

const topStreak = computed(() =>
  rankingData.value.reduce((max, item) => Math.max(max, item.consecutiveDays), 0),
)

const currentPage = computed(() => {
  const { page, pageSize } = pagination.value
  const totalPages = Math.max(1, Math.ceil(filteredRankingData.value.length / pageSize))
  return Math.min(page, totalPages)
})

const listSwapKey = computed(() => {
  if (isLoading.value) return 'loading'
  if (loadError.value) return 'error'
  if (filteredRankingData.value.length === 0) return 'empty'
  return `ready-${currentPage.value}`
})

const pagedData = computed(() => {
  const { pageSize } = pagination.value
  const startIndex = (currentPage.value - 1) * pageSize
  return filteredRankingData.value.slice(startIndex, startIndex + pageSize).map((item, index) => ({
    ...item,
    rank: startIndex + index + 1,
  }))
})

watch([timeRange, userFilter, () => pagination.value.pageSize], () => {
  pagination.value.page = 1
})

function openPublicCard(item: ResponseUserCheckInModel) {
  if (!item.ouId) return
  selectedCardOuid.value = item.ouId
  selectedCardName.value = item.name
  publicCardOpen.value = true
}

function goBiliAuth() {
  void router.push(buildBiliAuthRoute(route.fullPath))
}

async function copyKeyword() {
  try {
    await copy(checkInKeyword.value)
    toast.success(`已复制签到口令：${checkInKeyword.value}`)
  } catch {
    toast.error('复制口令失败，请手动复制')
  }
}

async function loadCheckInRanking() {
  const vId = props.userInfo?.id
  if (!vId) return
  isLoading.value = true
  loadError.value = null
  try {
    const response = await getApiCheckinRanking({ vId, count: 100 })
    if (response.code !== 200) {
      throw new Error(response.message || '获取签到排行榜失败')
    }
    rankingData.value = response.data ?? []
  } catch (error) {
    rankingData.value = []
    loadError.value = error instanceof Error ? error.message : '获取签到排行榜失败'
  } finally {
    isLoading.value = false
  }
}

async function fetchCheckInKeyword() {
  const vId = props.userInfo?.id
  if (!vId) return
  try {
    const response = await getApiCheckinKeyword({ vId })
    if (response.code === 200 && response.data?.keyword) {
      checkInKeyword.value = response.data.keyword
    }
  } catch (error) {
    console.error('获取签到关键词失败:', error)
  }
}

async function loadViewerStatus() {
  const vId = props.userInfo?.id
  if (!vId) {
    myStatus.value = null
    return
  }
  await biliAuth.sessionReady
  if (biliAuth.currentToken && !biliAuth.usesAccountIdentity && !biliAuth.biliAuth?.id && !biliAuth.isInvalid) {
    await biliAuth.getAuthInfo()
  }
  if (!isBiliAuthed.value) {
    myStatus.value = null
    return
  }

  isStatusLoading.value = true
  try {
    const headers = Object.fromEntries(await biliAuth.getBiliAuthHeaders())
    const response = await getApiPointUserGetAllPoint({ headers })
    if (response.code !== 200) {
      myStatus.value = null
      return
    }
    const summary = response.data?.find((entry) => entry.owner.id === vId)
    if (!summary) {
      myStatus.value = {
        hasCheckedInToday: false,
        consecutiveDays: 0,
        totalDays: 0,
        points: 0,
      }
      return
    }
    const lastTs = summary.lastCheckInAt ? normalizeTs(summary.lastCheckInAt) : null
    const today = chinaDayFormatter.format(Date.now())
    myStatus.value = {
      hasCheckedInToday: lastTs !== null && chinaDayFormatter.format(lastTs) === today,
      consecutiveDays: summary.consecutiveCheckInDays ?? 0,
      totalDays: summary.totalCheckInDays ?? 0,
      points: summary.points ?? 0,
    }
  } catch (error) {
    console.error('获取观众签到状态失败:', error)
    myStatus.value = null
  } finally {
    isStatusLoading.value = false
  }
}

async function handleCheckIn() {
  const vId = props.userInfo?.id
  if (!vId || isCheckingIn.value || myStatus.value?.hasCheckedInToday) return
  isCheckingIn.value = true
  try {
    const headers = Object.fromEntries(await biliAuth.getBiliAuthHeaders())
    const response = await postApiCheckinCheckIn({ vId }, { headers })
    if (response.code !== 200) {
      throw new Error(response.message || '签到失败')
    }
    const res = response.data
    if (!res.success) {
      toast.warning(res.message || '今日已完成签到')
      void loadViewerStatus()
      return
    }
    myStatus.value = {
      hasCheckedInToday: true,
      consecutiveDays: res.consecutiveDays,
      totalDays: (myStatus.value?.totalDays ?? 0) + 1,
      points: res.points,
      todayRank: res.todayRank,
    }
    toast.success(res.message || '今日签到成功')
    await Promise.all([loadCheckInRanking(), loadViewerStatus()])
  } catch (error) {
    toast.error(error instanceof Error ? error.message : '签到失败')
  } finally {
    isCheckingIn.value = false
  }
}

watch(
  () => props.userInfo?.id,
  (vId) => {
    pagination.value.page = 1
    if (!vId) return
    void Promise.all([fetchCheckInKeyword(), loadCheckInRanking(), loadViewerStatus()])
  },
  { immediate: true },
)

watch(isBiliAuthed, () => {
  void loadViewerStatus()
})
</script>

<template>
  <div class="flex min-w-0 flex-col gap-4">
    <!-- 顶部标题与周期切换 -->
    <div
      v-reveal="'section'"
      class="flex flex-wrap items-center justify-between gap-2"
    >
      <div class="min-w-0">
        <h1 class="m-0 flex items-center gap-2 text-lg font-bold text-foreground">
          <Trophy class="size-5 shrink-0 text-primary" />
          <span class="truncate">每日打卡与签到排行</span>
        </h1>
        <p class="m-0 mt-0.5 text-xs text-muted-foreground">
          支持网页直接打卡或在直播间发送签到口令，累计连续签到天数与积分；点击观众名可查看粉丝名片。
        </p>
      </div>

      <Tabs v-model="timeRange">
        <TabsList>
          <TabsTrigger value="all">全部</TabsTrigger>
          <TabsTrigger value="today">今日</TabsTrigger>
          <TabsTrigger value="week">本周</TabsTrigger>
          <TabsTrigger value="month">本月</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>

    <!-- 今日网页签到打卡卡片 -->
    <Card
      v-reveal="'section'"
      class="border-primary/35 bg-primary/5"
    >
      <CardContent class="flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-semibold text-foreground">今日签到打卡</span>
            <Badge
              v-if="myStatus?.hasCheckedInToday"
              variant="default"
              size="sm"
              class="gap-1"
            >
              <CheckCircle2 class="size-3" />
              <span>今日已打卡</span>
            </Badge>
            <Badge
              v-if="myStatus?.todayRank"
              variant="secondary"
              size="sm"
              class="tabular-nums"
            >
              今日第 {{ myStatus.todayRank }} 位
            </Badge>
          </div>
          <div class="text-xs text-muted-foreground">
            <template v-if="isBiliAuthed">
              <span v-if="isStatusLoading && !myStatus">正在同步当前频道签到状态…</span>
              <span v-else-if="myStatus">
                连续签到 {{ myStatus.consecutiveDays }} 天 · 累计 {{ myStatus.totalDays }} 天 · 当前积分
                {{ myStatus.points.toLocaleString() }}
              </span>
              <span v-else>已完成 B 站观众认证，可点击右侧按钮在本频道打卡。</span>
            </template>
            <span v-else>完成观众 B 站身份认证后即可一键网页签到并累计连签积分。</span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="isBiliAuthed"
            :disabled="isCheckingIn || Boolean(myStatus?.hasCheckedInToday) || !props.userInfo?.id"
            @click="handleCheckIn"
          >
            <CalendarCheck class="size-3.5" />
            <span>
              {{
                isCheckingIn
                  ? '打卡中...'
                  : myStatus?.hasCheckedInToday
                    ? '今日已签到'
                    : '立即每日签到'
              }}
            </span>
          </Button>
          <Button
            v-else
            @click="goBiliAuth"
          >
            认证 B 站账号并签到
          </Button>
        </div>
      </CardContent>
    </Card>

    <!-- 核心指标概览 -->
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      <Card
        v-reveal="'pop'"
        class="min-w-0"
      >
        <CardContent class="flex flex-col gap-1 p-2.5">
          <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span class="truncate">上榜人数</span>
            <Trophy class="size-3.5 shrink-0 opacity-75" />
          </div>
          <div class="truncate text-base font-semibold tabular-nums leading-tight text-foreground">
            {{ filteredRankingData.length }}
          </div>
        </CardContent>
      </Card>

      <Card
        v-reveal="'pop'"
        class="min-w-0"
      >
        <CardContent class="flex flex-col gap-1 p-2.5">
          <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span class="truncate">最高连签</span>
            <Flame class="size-3.5 shrink-0 opacity-75" />
          </div>
          <div class="truncate text-base font-semibold tabular-nums leading-tight text-foreground">
            {{ topStreak }} 天
          </div>
        </CardContent>
      </Card>

      <Card
        v-reveal="'pop'"
        class="col-span-2 min-w-0 sm:col-span-1"
      >
        <CardContent class="flex flex-col gap-1 p-2.5">
          <div class="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span class="truncate">弹幕口令</span>
            <CalendarCheck class="size-3.5 shrink-0 opacity-75" />
          </div>
          <div class="truncate text-base font-semibold tabular-nums leading-tight text-foreground">
            {{ checkInKeyword }}
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- 搜索与口令工具栏 -->
    <Card v-reveal="'section'">
      <CardContent class="flex flex-wrap items-center justify-between gap-2 p-3">
        <div class="relative min-w-44 flex-1">
          <Search class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            v-model="userFilter"
            placeholder="搜索榜单用户名..."
            aria-label="搜索签到用户"
            class="w-full pl-8"
          />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="xs"
            @click="copyKeyword"
          >
            <Check
              v-if="copiedKeyword"
              class="size-3.5 text-emerald-500"
            />
            <Copy
              v-else
              class="size-3.5"
            />
            <span>{{ copiedKeyword ? '已复制口令' : `复制口令「${checkInKeyword}」` }}</span>
          </Button>
          <Button
            variant="outline"
            size="xs"
            :disabled="isLoading"
            @click="loadCheckInRanking"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': isLoading }"
            />
            <span>刷新</span>
          </Button>
        </div>
      </CardContent>
    </Card>

    <!-- 排行榜主体 -->
    <MotionContentSwap :swap-key="listSwapKey">
      <PageSkeleton
        v-if="isLoading"
        variant="table"
        :count="8"
      />

      <Card v-else-if="loadError">
        <CardContent class="p-4">
          <Empty :description="loadError">
            <template #extra>
              <Button
                variant="outline"
                @click="loadCheckInRanking"
              >
                重试
              </Button>
            </template>
          </Empty>
        </CardContent>
      </Card>

      <Card v-else-if="filteredRankingData.length === 0">
        <CardContent class="p-4">
          <Empty :description="rankingData.length === 0 ? '暂无签到数据' : '当前筛选条件下没有签到记录'" />
        </CardContent>
      </Card>

      <Card
        v-else
        class="overflow-hidden"
      >
        <Table
          aria-label="签到排行榜"
          class="table-fixed"
        >
          <TableHeader>
            <TableRow>
              <TableHead class="w-11 px-2 whitespace-nowrap sm:w-14 sm:px-3">排名</TableHead>
              <TableHead class="px-1.5 whitespace-nowrap sm:px-3">观众</TableHead>
              <TableHead class="w-[62px] px-1.5 text-right whitespace-nowrap sm:w-24 sm:px-3">连续签到</TableHead>
              <TableHead class="hidden w-24 text-right whitespace-nowrap sm:table-cell">本月签到</TableHead>
              <TableHead class="w-[66px] pl-1.5 pr-2.5 text-right whitespace-nowrap sm:w-24 sm:px-3">累计签到</TableHead>
              <TableHead class="hidden w-28 text-right whitespace-nowrap sm:table-cell">最近签到</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="item in pagedData"
              :key="item.ouId ?? `${item.name}-${item.rank}`"
              v-reveal="'row'"
            >
              <TableCell class="px-2 sm:px-3">
                <Badge
                  :variant="item.rank <= 3 ? 'default' : 'secondary'"
                  size="sm"
                  class="tabular-nums"
                >
                  #{{ item.rank }}
                </Badge>
              </TableCell>
              <TableCell class="px-1.5 sm:px-3">
                <div class="flex min-w-0 items-center gap-1.5">
                  <Button
                    v-if="item.ouId"
                    variant="ghost"
                    size="xs"
                    class="h-auto max-w-full min-w-0 justify-start gap-1 px-0 py-0.5 font-medium"
                    :aria-label="`查看${item.name}的公开粉丝名片`"
                    @click="openPublicCard(item)"
                  >
                    <span class="truncate">{{ item.name }}</span>
                    <IdCard class="size-3.5 shrink-0 text-muted-foreground" />
                  </Button>
                  <span
                    v-else
                    class="truncate font-medium"
                  >
                    {{ item.name }}
                  </span>
                  <Badge
                    v-if="item.isAuthed"
                    variant="outline"
                    size="xs"
                    class="hidden shrink-0 sm:inline-flex"
                  >
                    已认证
                  </Badge>
                </div>
              </TableCell>
              <TableCell class="px-1.5 text-right tabular-nums sm:px-3">
                {{ item.consecutiveDays }} 天
              </TableCell>
              <TableCell class="hidden text-right tabular-nums sm:table-cell">
                {{ item.monthlyCheckInCount ?? 0 }} 次
              </TableCell>
              <TableCell class="pl-1.5 pr-2.5 text-right tabular-nums sm:px-3">
                {{ item.totalCheckInCount ?? 0 }} 次
              </TableCell>
              <TableCell class="hidden text-right tabular-nums sm:table-cell">
                <SimpleTooltip
                  v-if="item.lastCheckInTime > 0"
                  :content="formatCheckInTime(item.lastCheckInTime).exact"
                >
                  <span class="cursor-help text-muted-foreground hover:text-foreground">
                    {{ formatCheckInTime(item.lastCheckInTime).label }}
                  </span>
                </SimpleTooltip>
                <span
                  v-else
                  class="text-muted-foreground"
                >
                  —
                </span>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <div class="border-t border-border p-3">
          <Pagination
            :total="filteredRankingData.length"
            :page="pagination.page"
            :page-size="pagination.pageSize"
            :page-sizes="[10, 20, 50]"
            show-size-picker
            @update:page="pagination.page = $event"
            @update:page-size="pagination.pageSize = $event"
          />
        </div>
      </Card>
    </MotionContentSwap>

    <PublicFanCardDialog
      v-model:open="publicCardOpen"
      :target="userInfo?.id"
      :ouid="selectedCardOuid"
      :fallback-name="selectedCardName"
    />
  </div>
</template>
