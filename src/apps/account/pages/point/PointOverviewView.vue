<script setup lang="ts">
import { format } from 'date-fns'
import { ArrowRight, CalendarCheck, CheckCircle2, ChevronDown, ChevronUp, Flame, Gift, RefreshCw, Search, Ticket, Wallet } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { postApiCheckinCheckIn } from '@/api/generated/check-in/check-in'
import type { ResponseAllPointsModel } from '@/api/generated/model'
import { getApiPointUserGetAllPoint } from '@/api/generated/point/point'
import { fetchUserUnclaimedGrantCount, userUnclaimedGrantCount } from '@/api/point-grants'
import AccountPageHeader from '@/apps/account/components/AccountPageHeader.vue'
import PointRedeemCodeDialog from '@/domains/points/PointRedeemCodeDialog.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Empty } from '@/shared/ui/empty'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, getUserErrorMessage, toast } from '@/shared/utils'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const auth = useBiliAuth()
const route = useRoute()
const router = useRouter()
const isLoading = ref(false)
const showRedeemDialog = ref(false)
const pendingRedeemCode = ref('')
const points = ref<ResponseAllPointsModel[]>([])
const expandedOwnerId = ref<number | null>(null)
const keyword = ref('')
const sortBy = ref<'points' | 'streak'>('points')
const checkingInOwnerId = ref<number | null>(null)

function isTodayTimestamp(ts?: number | null) {
  if (!ts) return false
  const value = ts < 1e12 ? ts * 1000 : ts
  const d = new Date(value)
  const now = new Date()
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
}

async function checkInChannel(item: ResponseAllPointsModel) {
  if (checkingInOwnerId.value !== null) return
  checkingInOwnerId.value = item.owner.id
  try {
    const headers = Object.fromEntries(await auth.getBiliAuthHeaders())
    const res = await postApiCheckinCheckIn({ vId: item.owner.id }, { headers })
    if (res.code === 200 && res.data?.success) {
      const gained = res.data.points ?? 0
      toast.success(`「${item.owner.name}」签到成功${gained > 0 ? `，获得 ${gained} 积分` : ''}`)
      await loadPoints()
    } else {
      toast.info(getUserErrorMessage(res.data?.message || res.message, '该频道暂不支持网页自助签到'))
    }
  } catch (error) {
    toast.error(getUserErrorMessage(error, '签到失败'))
  } finally {
    checkingInOwnerId.value = null
  }
}

const filteredPoints = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const list = kw ? points.value.filter((item) => item.owner.name.toLowerCase().includes(kw)) : points.value
  return list.toSorted((a, b) =>
    sortBy.value === 'streak'
      ? (b.consecutiveCheckInDays ?? 0) - (a.consecutiveCheckInDays ?? 0) || b.points - a.points
      : b.points - a.points,
  )
})

const topChannel = computed(() => {
  if (!points.value.length) return null
  return points.value.reduce((best, item) => (item.points > best.points ? item : best), points.value[0])
})
const maxStreak = computed(() =>
  points.value.reduce((max, item) => Math.max(max, item.consecutiveCheckInDays ?? 0), 0),
)
const totalCheckIns = computed(() =>
  points.value.reduce((sum, item) => sum + (item.totalCheckInDays ?? 0), 0),
)

function formatDate(ts?: number | null) {
  if (!ts) return ''
  const value = ts < 1e12 ? ts * 1000 : ts
  return format(value, 'MM-dd')
}

function formatFullDate(ts?: number | null) {
  if (!ts) return ''
  const value = ts < 1e12 ? ts * 1000 : ts
  return format(value, 'yyyy-MM-dd')
}

function toggleCheckInHistory(ownerId: number) {
  expandedOwnerId.value = expandedOwnerId.value === ownerId ? null : ownerId
}

async function loadPoints() {
  isLoading.value = true
  const requestIdentity = `${auth.usesAccountIdentity}:${auth.biliAuth.id ?? ''}:${auth.biliToken ?? ''}`
  const isSameIdentity = () =>
    `${auth.usesAccountIdentity}:${auth.biliAuth.id ?? ''}:${auth.biliToken ?? ''}` === requestIdentity
  try {
    const headers = Object.fromEntries(await auth.getBiliAuthHeaders())
    if (!isSameIdentity()) return
    void fetchUserUnclaimedGrantCount(headers, { shouldCommit: isSameIdentity }).catch(() => {})
    const response = await getApiPointUserGetAllPoint({ headers })
    if (!isSameIdentity()) return
    if (response.code !== 200) throw new Error(response.message)
    points.value = response.data
  } catch (error) {
    if (isSameIdentity()) {
      toast.error(formatUserError('获取积分失败', error))
    }
  } finally {
    if (isSameIdentity()) {
      isLoading.value = false
    }
  }
}

onMounted(loadPoints)

watch(
  () => route.query.redeem,
  (raw) => {
    const code = typeof raw === 'string' ? raw.trim() : ''
    if (!code) return
    pendingRedeemCode.value = code
    showRedeemDialog.value = true
    const nextQuery = { ...route.query }
    delete nextQuery.redeem
    void router.replace({ query: nextQuery })
  },
  { immediate: true },
)
</script>

<template>
  <div class="point-overview flex flex-col gap-4">
    <AccountPageHeader
      title="我的积分与签到"
      subtitle="查看你在各主播频道的积分余额、连签进度与兑换入口。"
    >
      <template #actions>
        <div class="flex items-center gap-2">
          <Button
            class="flex items-center gap-1.5"
            @click="((pendingRedeemCode = ''), (showRedeemDialog = true))"
          >
            <Ticket class="size-3.5" />
            兑换码
          </Button>
          <Button
            variant="outline"
            :disabled="isLoading"
            class="flex items-center gap-1.5"
            @click="loadPoints"
          >
            <RefreshCw
              class="size-3.5"
              :class="{ 'animate-spin': isLoading }"
            />
            刷新
          </Button>
        </div>
      </template>
    </AccountPageHeader>

    <Alert
      v-if="userUnclaimedGrantCount > 0"
      class="flex-between gap-3 py-2.5 px-3.5 border-brand/40 bg-brand-soft/40"
    >
      <div class="flex items-center gap-2 min-w-0">
        <Gift class="size-4 text-brand shrink-0" />
        <AlertDescription class="text-xs text-foreground">
          你有 <strong class="tabular-nums">{{ userUnclaimedGrantCount }}</strong> 份来自主播的待领取礼物，无需消耗积分即可直接领取。
        </AlertDescription>
      </div>
      <Button
        size="xs"
        class="shrink-0"
        @click="router.push({ name: 'bili-user-grants' })"
      >
        前往领取
      </Button>
    </Alert>

    <div class="summary-grid grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div
        v-reveal="'pop'"
        class="summary-item summary-item--primary flex items-center gap-3.5 p-4 rounded-lg border border-primary/30 bg-primary/5"
      >
        <span class="summary-icon size-10 rounded-lg bg-primary/10 text-primary flex-center shrink-0">
          <Wallet class="size-5" />
        </span>
        <div class="summary-content flex flex-col min-w-0">
          <span class="summary-label text-xs text-muted-foreground">最高频道余额</span>
          <div class="flex items-baseline gap-2 min-w-0">
            <strong class="summary-value text-xl font-bold font-mono tabular-nums tracking-tight shrink-0">{{
              (topChannel?.points ?? 0).toLocaleString()
            }}</strong>
            <span
              v-if="topChannel"
              class="text-[11px] text-muted-foreground truncate"
            >
              {{ topChannel.owner.name }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-reveal="'pop'"
        class="summary-item flex items-center gap-3.5 p-4 rounded-lg border border-border bg-card"
      >
        <span class="summary-icon size-10 rounded-lg bg-muted text-muted-foreground flex-center shrink-0">
          <Gift class="size-5" />
        </span>
        <div class="summary-content flex flex-col min-w-0">
          <span class="summary-label text-xs text-muted-foreground">已加入频道</span>
          <strong class="summary-value text-xl font-bold font-mono tabular-nums tracking-tight">{{
            points.length
          }}</strong>
        </div>
      </div>

      <div
        v-reveal="'pop'"
        class="summary-item flex items-center gap-3.5 p-4 rounded-lg border border-border bg-card"
      >
        <span class="summary-icon size-10 rounded-lg bg-amber-500/10 text-amber-500 flex-center shrink-0">
          <Flame class="size-5" />
        </span>
        <div class="summary-content flex flex-col min-w-0">
          <span class="summary-label text-xs text-muted-foreground">最高连签</span>
          <div class="flex items-baseline gap-2 flex-wrap">
            <strong class="summary-value text-xl font-bold font-mono tabular-nums tracking-tight">
              {{ maxStreak }} 天
            </strong>
            <span class="text-[11px] text-muted-foreground tabular-nums">累计 {{ totalCheckIns }} 天</span>
          </div>
        </div>
      </div>
    </div>

    <section
      v-reveal="'section'"
      class="balance-panel rounded-lg border border-border bg-card p-4 space-y-4"
    >
      <div class="balance-panel__heading pb-3 border-b border-border/60 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 class="text-sm font-semibold text-foreground">频道积分与签到</h2>
          <p class="text-xs text-muted-foreground mt-0.5">进入各主播频道即可签到或兑换礼物与特权。</p>
        </div>

        <div
          v-if="points.length > 1 || Boolean(keyword)"
          class="flex items-center gap-2 flex-wrap"
        >
          <div class="relative w-44">
            <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input
              v-model="keyword"
              placeholder="搜索主播频道..."
              class="pl-8"
            />
          </div>
          <ToggleGroup
            :model-value="sortBy"
            type="single"
            @update:model-value="(val) => { if (val === 'points' || val === 'streak') sortBy = val }"
          >
            <ToggleGroupItem value="points">按积分降序</ToggleGroupItem>
            <ToggleGroupItem value="streak">按连签天数</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <MotionContentSwap
        :swap-key="isLoading ? 'loading' : points.length === 0 ? 'empty' : filteredPoints.length === 0 ? 'filtered-empty' : 'ready'"
        variant="fade"
      >
        <PageSkeleton
          v-if="isLoading"
          variant="rows"
          :count="4"
        />

        <Empty
          v-else-if="points.length === 0"
          description="暂无任何频道的积分"
          class="py-10"
        >
          <template #extra>
            <span class="text-xs text-muted-foreground mt-1 block">
              在已开通积分的直播间互动、签到或赠送礼物后，积分与签到记录会自动同步。
            </span>
          </template>
        </Empty>

        <Empty
          v-else-if="filteredPoints.length === 0"
          description="没有匹配的主播频道"
          class="py-10"
        />

        <div
          v-else
          class="balance-list divide-y divide-border/60"
        >
          <article
            v-for="item in filteredPoints"
            :key="item.owner.id"
            v-reveal="'row'"
            class="py-3 first:pt-0 last:pb-0 space-y-2.5"
          >
          <div class="flex items-center justify-between flex-wrap gap-3">
            <div class="flex items-center gap-3 flex-1 min-w-0">
              <RouterLink
                :to="{ name: 'user-index', params: { id: item.owner.name } }"
                class="shrink-0 rounded-full hover:opacity-85 transition-opacity"
              >
                <Avatar class="size-10">
                  <AvatarImage :src="item.owner.faceUrl" />
                  <AvatarFallback>{{ item.owner.name.slice(0, 1) }}</AvatarFallback>
                </Avatar>
              </RouterLink>
              <div class="min-w-0 flex-1 space-y-0.5">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <RouterLink
                    :to="{ name: 'user-index', params: { id: item.owner.name } }"
                    class="text-sm font-medium truncate text-foreground hover:text-primary transition-colors"
                  >
                    {{ item.owner.name }}
                  </RouterLink>
                  <Badge
                    v-if="(item.consecutiveCheckInDays ?? 0) > 0"
                    variant="secondary"
                    size="xs"
                    class="gap-1"
                  >
                    <Flame class="size-3 text-amber-500" />
                    连签 {{ item.consecutiveCheckInDays }} 天
                  </Badge>
                </div>
                <div class="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                  <span>频道专属积分</span>
                  <template v-if="(item.totalCheckInDays ?? 0) > 0">
                    <span>· 累计签到 {{ item.totalCheckInDays }} 天</span>
                    <span v-if="item.lastCheckInAt">· 最近 {{ formatFullDate(item.lastCheckInAt) }}</span>
                  </template>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-3 shrink-0 ml-auto">
              <div class="text-right">
                <strong class="text-base font-bold font-mono tabular-nums text-foreground">
                  {{ item.points.toLocaleString() }}
                </strong>
                <span class="text-xs text-muted-foreground ml-1">分</span>
              </div>

              <div class="flex items-center gap-1.5 flex-wrap justify-end">
                <Button
                  size="xs"
                  :variant="isTodayTimestamp(item.lastCheckInAt) ? 'secondary' : 'default'"
                  :disabled="isTodayTimestamp(item.lastCheckInAt) || checkingInOwnerId === item.owner.id"
                  class="gap-1"
                  @click="checkInChannel(item)"
                >
                  <CheckCircle2
                    v-if="isTodayTimestamp(item.lastCheckInAt)"
                    class="size-3"
                  />
                  <CalendarCheck
                    v-else
                    class="size-3"
                  />
                  {{ isTodayTimestamp(item.lastCheckInAt) ? '今日已签' : '签到' }}
                </Button>
                <Button
                  v-if="item.recentCheckInDates && item.recentCheckInDates.length > 0"
                  size="xs"
                  variant="ghost"
                  class="gap-1"
                  @click="toggleCheckInHistory(item.owner.id)"
                >
                  记录
                  <ChevronUp
                    v-if="expandedOwnerId === item.owner.id"
                    class="size-3"
                  />
                  <ChevronDown
                    v-else
                    class="size-3"
                  />
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  class="gap-1"
                  @click="router.push({ name: 'user-goods', params: { id: item.owner.name } })"
                >
                  前往兑换
                  <ArrowRight class="size-3" />
                </Button>
              </div>
            </div>
          </div>

          <div
            v-if="expandedOwnerId === item.owner.id && item.recentCheckInDates?.length"
            class="pl-13 pt-1 flex flex-col gap-2"
          >
            <div class="flex-between gap-2 text-xs text-muted-foreground">
              <span>近期签到记录（最近 {{ item.recentCheckInDates.length }} 次）</span>
              <Button
                variant="link"
                size="xs"
                class="h-auto p-0 text-xs"
                @click="router.push({ name: 'user-checkin', params: { id: item.owner.name } })"
              >
                查看频道签到榜
              </Button>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <Badge
                v-for="ts in item.recentCheckInDates"
                :key="ts"
                variant="outline"
                size="xs"
                class="font-mono tabular-nums"
              >
                {{ formatDate(ts) }}
              </Badge>
            </div>
          </div>
        </article>
      </div>
      </MotionContentSwap>
    </section>

    <PointRedeemCodeDialog
      v-model:open="showRedeemDialog"
      :initial-code="pendingRedeemCode"
      @redeemed="loadPoints"
    />
  </div>
</template>
