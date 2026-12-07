<script setup lang="ts">
import {
  BarChart3,
  Coins,
  ExternalLink,
  Gift,
  Heart,
  MessageSquare,
  Music,
  ShoppingBag,
} from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import {
  type FanDanmakuItem,
  type FanDetailResponse,
  getFanDanmakus,
} from '@/api/fanProfile'
import { EventDataTypes } from '@/api/generated/model'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SimpleTooltip } from '@/shared/ui/tooltip'

const props = withDefaults(
  defineProps<{
    detail: FanDetailResponse
    wide?: boolean
  }>(),
  {
    wide: false,
  },
)

const router = useRouter()
const { privacyMode, formatPrice } = useFanPrivacy()

const dmFilterType = ref<string>('all')
const dmList = ref<FanDanmakuItem[]>([])
const dmLoading = ref(false)
const dmHasMore = ref(true)

watch(
  () => props.detail,
  (d) => {
    dmList.value = [...(d.recentDanmakus ?? [])]
    dmHasMore.value = dmList.value.length >= 60
    dmFilterType.value = 'all'
  },
  { immediate: true },
)

const trendBars = computed(() => {
  const lives = (props.detail.recentLives ?? []).slice(0, 12).toReversed()
  const maxVal = Math.max(1, ...lives.map((l) => l.interactCount || l.danmakuCount || 1))
  return lives.map((l) => {
    const val = l.interactCount || l.danmakuCount
    const tip = `${l.title || '未命名直播'} (${l.startDate.slice(0, 10)}) · 互动 ${l.interactCount} · 弹幕 ${l.danmakuCount}${!privacyMode.value && l.totalPrice > 0 ? ` · ¥${l.totalPrice.toFixed(0)}` : ''}`
    return {
      ...l,
      val,
      tip,
      heightPct: Math.max(10, Math.round((val / maxVal) * 100)),
      shortDate: l.startDate ? l.startDate.slice(5, 10) : '',
    }
  })
})

async function loadDanmakus(reset: boolean) {
  if (dmLoading.value) return
  dmLoading.value = true
  try {
    const offset = reset ? 0 : dmList.value.length
    const typeParam = dmFilterType.value === 'all' ? undefined : (Number(dmFilterType.value) as EventDataTypes)
    const res = await getFanDanmakus({
      ouid: props.detail.canonicalOUId,
      type: typeParam,
      limit: 60,
      offset,
    })
    if (res.code === 200 && res.data) {
      dmList.value = reset ? res.data : [...dmList.value, ...res.data]
      dmHasMore.value = res.data.length >= 60
    }
  } finally {
    dmLoading.value = false
  }
}

watch(dmFilterType, () => {
  void loadDanmakus(true)
})

function goPointUsers() {
  const kw = props.detail.uId ? String(props.detail.uId) : props.detail.latestKnownName
  router.push({ name: 'manage-pointUsers', query: kw ? { keyword: kw } : undefined })
}

function formatDate(iso?: string | null) {
  if (!iso) return '-'
  return iso.replace('T', ' ').slice(0, 16)
}

function eventTypeLabel(t: EventDataTypes) {
  switch (t) {
    case EventDataTypes.Guard:
      return '上舰'
    case EventDataTypes.SC:
      return 'SC'
    case EventDataTypes.Gift:
      return '礼物'
    case EventDataTypes.Message:
      return '弹幕'
    case EventDataTypes.Enter:
      return '进场'
    case EventDataTypes.Follow:
      return '关注'
    case EventDataTypes.Like:
      return '点赞'
    default:
      return '互动'
  }
}
</script>

<template>
  <div class="p-4 space-y-4">
    <!-- 外部空间与积分模块快捷联动栏 -->
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
      <div class="flex items-center gap-2 text-xs text-muted-foreground">
        <Coins class="size-3.5 text-amber-500" />
        <span v-if="detail.point">
          当前积分 <strong class="text-foreground tabular-nums">{{ Math.round(detail.point.point) }}</strong>
          · 累计签到 <strong class="text-foreground tabular-nums">{{ detail.point.totalCheckInDays }}</strong> 天
        </span>
        <span v-else>暂无积分签到记录</span>
      </div>
      <div class="flex items-center gap-1.5">
        <Button
          size="xs"
          variant="outline"
          @click="goPointUsers"
        >
          积分与订单管理
        </Button>
        <Button
          v-if="detail.uId"
          as="a"
          :href="`https://space.bilibili.com/${detail.uId}`"
          target="_blank"
          rel="noopener noreferrer"
          size="xs"
          variant="outline"
        >
          <ExternalLink class="size-3 mr-1" />
          B 站空间
        </Button>
      </div>
    </div>

    <!-- 近 12 场互动趋势柱状图 -->
    <div
      v-if="trendBars.length > 0"
      class="rounded-lg border border-border bg-card p-3 space-y-2.5"
    >
      <div class="flex-between gap-2">
        <div class="text-xs font-semibold flex items-center gap-1.5">
          <BarChart3 class="size-3.5 text-primary" />
          近 {{ trendBars.length }} 场互动趋势
        </div>
        <span class="text-[11px] text-muted-foreground tabular-nums">
          累计参与 {{ detail.liveCount }} 场 · 共 {{ detail.interactCount }} 次互动
        </span>
      </div>
      <div class="grid grid-flow-col auto-cols-fr gap-1.5 items-end pt-1">
        <SimpleTooltip
          v-for="bar in trendBars"
          :key="bar.liveId"
          :content="bar.tip"
        >
          <button
            type="button"
            class="flex flex-col items-center justify-end gap-1 group min-w-0 cursor-pointer"
            @click="router.push({ name: 'manage-liveDetail', params: { id: bar.liveId } })"
          >
            <span class="text-[10px] leading-none text-muted-foreground tabular-nums opacity-75 group-hover:opacity-100">
              {{ bar.val }}
            </span>
            <div class="w-full h-14 flex items-end justify-center">
              <div
                class="w-full max-w-[26px] rounded-t-sm bg-primary/70 group-hover:bg-primary transition-colors"
                :style="{ height: `${bar.heightPct}%` }"
              />
            </div>
            <span class="text-[9px] leading-none text-muted-foreground tabular-nums truncate w-full text-center">
              {{ bar.shortDate }}
            </span>
          </button>
        </SimpleTooltip>
      </div>
    </div>

    <!-- 宽屏双列主体：左列 ClickHouse 历史互动明细 / 右列场次与跨模块足迹 -->
    <div :class="wide ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-5 items-start' : 'space-y-4'">
      <!-- ClickHouse 历史弹幕明细 -->
      <div class="space-y-2 min-w-0">
        <div class="flex-between gap-2">
          <div class="text-xs font-semibold flex items-center gap-1.5">
            <MessageSquare class="size-3.5 text-brand" />
            历史互动明细
          </div>
          <Select v-model="dmFilterType">
            <SelectTrigger class="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem :value="String(EventDataTypes.Message)">弹幕</SelectItem>
              <SelectItem :value="String(EventDataTypes.SC)">醒目留言</SelectItem>
              <SelectItem :value="String(EventDataTypes.Gift)">礼物</SelectItem>
              <SelectItem :value="String(EventDataTypes.Guard)">大航海</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div
          v-if="dmList.length > 0"
          class="rounded-md border border-border divide-y divide-border overflow-y-auto scrollbar-thin"
          :class="wide ? 'max-h-[540px]' : 'max-h-[280px]'"
        >
        <div
          v-for="(dm, idx) in dmList"
          :key="`${dm.time}-${idx}`"
          class="px-2.5 py-1.5 text-xs flex items-start gap-2"
        >
          <Badge
            variant="secondary"
            class="text-[10px] shrink-0 mt-0.5"
          >
            {{ eventTypeLabel(dm.type) }}
          </Badge>
          <div class="min-w-0 flex-1">
            <span class="text-foreground wrap-anywhere">{{ dm.message || (dm.mysteryBoxName ? `盲盒 ${dm.mysteryBoxName}` : '-') }}</span>
            <span
              v-if="dm.price > 0"
              class="ml-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 tabular-nums"
            >
              {{ formatPrice(dm.price) }}
            </span>
          </div>
          <span class="text-[11px] text-muted-foreground shrink-0 tabular-nums">{{ formatDate(dm.time) }}</span>
        </div>
      </div>
      <Button
        v-if="dmHasMore"
        variant="outline"
        size="xs"
        class="w-full"
        :disabled="dmLoading"
        @click="loadDanmakus(false)"
      >
        {{ dmLoading ? '加载中...' : '加载更多历史弹幕' }}
      </Button>
      </div>

      <div class="space-y-4 min-w-0">
      <!-- 近期参与场次 -->
    <div
      v-if="detail.recentLives.length > 0"
      class="space-y-1.5"
    >
      <div class="text-xs font-semibold flex items-center gap-1.5">
        <Gift class="size-3.5 text-muted-foreground" />
        近期参与场次（{{ detail.recentLives.length }}）
      </div>
      <div class="rounded-md border border-border divide-y divide-border">
        <button
          v-for="live in detail.recentLives.slice(0, 12)"
          :key="live.liveId"
          type="button"
          class="w-full text-left px-2.5 py-2 list-item-interactive flex-between gap-2 text-xs cursor-pointer"
          @click="router.push({ name: 'manage-liveDetail', params: { id: live.liveId } })"
        >
          <div class="min-w-0">
            <div class="font-medium truncate">{{ live.title || '未命名直播' }}</div>
            <div class="text-[11px] text-muted-foreground tabular-nums">{{ formatDate(live.startDate) }}</div>
          </div>
          <div class="text-right text-[11px] text-muted-foreground shrink-0 tabular-nums">
            <div>弹幕 {{ live.danmakuCount }} · 互动 {{ live.interactCount }}</div>
            <div
              v-if="live.totalPrice > 0"
              class="text-amber-600 dark:text-amber-400 font-medium"
            >
              {{ formatPrice(live.totalPrice) }}
            </div>
          </div>
        </button>
      </div>
    </div>

    <!-- 点歌记录 -->
    <div
      v-if="detail.recentSongRequests.length > 0"
      class="space-y-1.5"
    >
      <div class="text-xs font-semibold flex items-center gap-1.5">
        <Music class="size-3.5 text-muted-foreground" />
        点歌历史（{{ detail.recentSongRequests.length }}）
      </div>
      <div class="flex flex-wrap gap-1.5">
        <Badge
          v-for="s in detail.recentSongRequests.slice(0, 15)"
          :key="s.id"
          variant="secondary"
          class="text-[11px]"
        >
          {{ s.songName }}
        </Badge>
      </div>
    </div>

    <!-- 商城订单 -->
    <div
      v-if="detail.recentOrders.length > 0"
      class="space-y-1.5"
    >
      <div class="text-xs font-semibold flex items-center gap-1.5">
        <ShoppingBag class="size-3.5 text-muted-foreground" />
        商城兑换 / 舰礼订单（{{ detail.recentOrders.length }}）
      </div>
      <div class="rounded-md border border-border divide-y divide-border">
        <div
          v-for="o in detail.recentOrders"
          :key="o.id"
          class="px-2.5 py-1.5 text-xs flex-between gap-2"
        >
          <div class="min-w-0">
            <span class="font-medium">{{ o.goodsName }} ×{{ o.count }}</span>
            <p
              v-if="o.remark"
              class="text-[11px] text-muted-foreground truncate"
            >
              备注：{{ o.remark }}
            </p>
          </div>
          <span class="text-[11px] text-muted-foreground shrink-0 tabular-nums">{{ formatDate(o.createdAt) }}</span>
        </div>
      </div>
    </div>

    <!-- 非匿名提问箱 -->
    <div
      v-if="detail.recentQAs.length > 0"
      class="space-y-1.5"
    >
      <div class="text-xs font-semibold flex items-center gap-1.5">
        <Heart class="size-3.5 text-muted-foreground" />
        非匿名提问箱记录（{{ detail.recentQAs.length }}）
      </div>
      <div class="space-y-1.5">
        <div
          v-for="q in detail.recentQAs"
          :key="q.id"
          class="rounded-md border border-border bg-card p-2.5 text-xs space-y-1"
        >
          <p class="text-foreground wrap-anywhere">Q: {{ q.question }}</p>
          <p
            v-if="q.answer"
            class="text-muted-foreground wrap-anywhere"
          >
            A: {{ q.answer }}
          </p>
        </div>
      </div>
    </div>
      </div>
    </div>
  </div>
</template>
