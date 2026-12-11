<script setup lang="ts">
import { Clock, Download, ExternalLink, MessageSquare, Radio, Search, Users, Wallet } from 'lucide-vue-next'
import { format } from 'date-fns'
import { computed, onMounted, ref, watch } from 'vue'

import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { ImagePreview } from '@/shared/ui/image-preview'
import { Input } from '@/shared/ui/input'
import { Pagination } from '@/shared/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { SimpleTooltip } from '@/shared/ui/tooltip'
import { Spin } from '@/shared/ui/spin'

import { useOrgContext } from '../../composables/useOrgContext'
import { injectOrgLives } from '../../composables/useOrgLives'
import type { LiveRangePreset } from '../../composables/useOrgLives'
import { injectOrgStreamers } from '../../composables/useOrgStreamers'
import { exportCsv, formatMinutes, withImageSize } from '../../utils'
import OrgLiveDetailSheet from '../OrgLiveDetailSheet.vue'

const ctx = useOrgContext()
const { loading, error, view, streamerFilter, sortKey, rangePreset, livingOnly, search, load } = injectOrgLives()
const { options: streamerOptions } = injectOrgStreamers()

const page = ref(1)
const pageSize = 24
const activeLiveId = ref<string | null>(null)
const showDetailSheet = ref(false)

const pagedView = computed(() => {
  const start = (page.value - 1) * pageSize
  return view.value.slice(start, start + pageSize)
})

watch([streamerFilter, sortKey, livingOnly, search, rangePreset], () => {
  page.value = 1
})

const sortOptions = computed(() => {
  const base = [{ label: '按时间', value: 'startAt' }]
  if (ctx.canViewRevenue.value) base.push({ label: '按营收', value: 'income' })
  base.push({ label: '按互动', value: 'interaction' }, { label: '按弹幕', value: 'danmaku' })
  return base
})

const streamerSelectOptions = computed(() => [{ label: '全部主播', value: 0 }, ...streamerOptions.value])

function openLiveDetail(liveId: string) {
  activeLiveId.value = liveId
  showDetailSheet.value = true
}

function durationMinutes(startAt: number, stopAt?: number | null): string {
  const end = stopAt ?? Date.now()
  return formatMinutes(Math.max(0, (end - startAt) / 60000))
}

function exportLives() {
  const headers = ctx.canViewRevenue.value
    ? ['主播', '标题', '分区', '开始时间', '结束时间', '总营收(含航海)', '礼物', 'SC', '大航海', '互动', '弹幕', '点赞']
    : ['主播', '标题', '分区', '开始时间', '结束时间', '互动', '弹幕', '点赞']
  exportCsv(
    `直播记录_${ctx.orgName.value || ctx.orgId.value}_${rangePreset.value}.csv`,
    headers,
    view.value.map(({ streamer, live }) =>
      ctx.canViewRevenue.value
        ? [
            streamer.name,
            live.title,
            `${live.parentArea}/${live.area}`,
            new Date(live.startAt).toLocaleString(),
            live.stopAt ? new Date(live.stopAt).toLocaleString() : '直播中',
            live.totalIncomeWithGuard.toFixed(2),
            (live.totalGiftIncome ?? 0).toFixed(2),
            (live.totalSCIncome ?? 0).toFixed(2),
            (live.totalGuardIncome ?? 0).toFixed(2),
            live.interactionCount,
            live.danmakusCount,
            live.likeCount,
          ]
        : [
            streamer.name,
            live.title,
            `${live.parentArea}/${live.area}`,
            new Date(live.startAt).toLocaleString(),
            live.stopAt ? new Date(live.stopAt).toLocaleString() : '直播中',
            live.interactionCount,
            live.danmakusCount,
            live.likeCount,
          ],
    ),
  )
}

watch(
  () => ctx.refreshTick.value,
  () => {
    void load(true, rangePreset.value)
  },
)

onMounted(() => load())
</script>

<template>
  <div class="space-y-3.5 text-xs">
    <!-- 搜索与筛选工具栏 -->
    <div class="flex items-center gap-2 flex-wrap p-2.5 rounded-lg border border-border/70 bg-card">
      <div class="relative w-52 max-w-full">
        <Input
          v-model="search"
          placeholder="搜索标题 / 主播"
          class="pl-8"
        />
        <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>

      <Select
        :model-value="String(streamerFilter)"
        @update:model-value="streamerFilter = Number($event)"
      >
        <SelectTrigger class="w-40">
          <SelectValue placeholder="筛选主播" />
        </SelectTrigger>
        <SelectContent class="max-h-56">
          <SelectItem
            v-for="opt in streamerSelectOptions"
            :key="opt.value"
            :value="String(opt.value)"
          >
            {{ opt.label }}
          </SelectItem>
        </SelectContent>
      </Select>

      <Select
        :model-value="rangePreset"
        @update:model-value="load(true, $event as LiveRangePreset)"
      >
        <SelectTrigger class="w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="7d">近 7 天</SelectItem>
          <SelectItem value="30d">近 30 天</SelectItem>
          <SelectItem value="thisMonth">本月</SelectItem>
          <SelectItem value="lastMonth">上月</SelectItem>
          <SelectItem value="60d">近 60 天</SelectItem>
          <SelectItem value="180d">近 180 天</SelectItem>
        </SelectContent>
      </Select>

      <Select
        :model-value="sortKey"
        @update:model-value="sortKey = $event as any"
      >
        <SelectTrigger class="w-28">
          <SelectValue placeholder="排序" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem
            v-for="s in sortOptions"
            :key="s.value"
            :value="s.value"
          >
            {{ s.label }}
          </SelectItem>
        </SelectContent>
      </Select>

      <Button
        :variant="livingOnly ? 'default' : 'outline'"
        size="xs"
        class="gap-1.5"
        @click="livingOnly = !livingOnly"
      >
        <Radio class="size-3.5" />
        仅看在播
      </Button>

      <Button
        variant="outline"
        size="xs"
        class="gap-1.5"
        :disabled="view.length === 0"
        @click="exportLives"
      >
        <Download class="size-3.5" />
        导出 CSV
      </Button>

      <span class="text-[11px] text-muted-foreground font-mono tabular-nums ml-auto">共 {{ view.length }} 场</span>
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
          @click="load(true, rangePreset)"
        >
          重试
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="loading"
      class="py-12 flex-center"
    >
      <Spin />
    </div>
    <div
      v-else-if="view.length === 0"
      class="py-10"
    >
      <Empty :description="livingOnly ? '当前没有正在直播的主播' : '暂无直播记录'" />
    </div>

    <template v-else>
      <!-- 直播卡片网格 -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <Card
          v-for="item in pagedView"
          :key="item.live.liveId"
          class="overflow-hidden flex flex-col hover:border-primary/50 transition-colors"
        >
          <!-- 封面大图 -->
          <div class="h-36 overflow-hidden relative bg-muted/40">
            <ImagePreview
              v-if="item.live.coverUrl"
              :src="withImageSize(item.live.coverUrl, '@140h')"
              :preview-src="item.live.coverUrl"
              :alt="item.live.title"
              wrapper-class="block size-full"
            >
              <template #default="{ open }">
                <button
                  type="button"
                  class="block size-full cursor-zoom-in p-0 border-0 bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  :aria-label="`放大查看 ${item.live.title}`"
                  @click="open()"
                >
                  <img
                    :src="withImageSize(item.live.coverUrl, '@140h')"
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover"
                    :alt="item.live.title"
                  />
                </button>
              </template>
            </ImagePreview>
            <div
              v-else
              class="w-full h-full flex-center text-muted-foreground"
            >
              <Clock class="size-8 opacity-50" />
            </div>

            <!-- 状态标签 -->
            <div class="pointer-events-none absolute top-2 right-2 flex items-center gap-1">
              <Badge
                v-if="!item.live.isFinish"
                variant="default"
                size="xs"
                class="bg-emerald-600 hover:bg-emerald-600 text-white shadow-xs"
              >
                LIVE
              </Badge>
              <Badge
                v-else
                variant="secondary"
                size="xs"
                class="bg-black/60 text-white border-none shadow-xs font-mono"
              >
                {{ durationMinutes(item.live.startAt, item.live.stopAt) }}
              </Badge>
            </div>

            <!-- 主播信息条 -->
            <div
              class="absolute bottom-2 left-2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs text-white text-[11px]"
            >
              <img
                v-if="item.streamer.faceUrl"
                :src="withImageSize(item.streamer.faceUrl, '@20w')"
                referrerpolicy="no-referrer"
                class="size-4 rounded-full object-cover border border-white/60"
                alt=""
              />
              <span class="truncate max-w-[120px]">{{ item.streamer.name }}</span>
            </div>
          </div>

          <CardContent class="p-3 flex-1 flex flex-col justify-between gap-2.5">
            <div>
              <SimpleTooltip :content="item.live.title">
                <button
                  type="button"
                  class="text-left font-medium text-xs text-foreground line-clamp-2 leading-snug m-0 p-0 border-0 bg-transparent hover:text-primary transition-colors cursor-pointer"
                  @click="openLiveDetail(item.live.liveId)"
                >
                  {{ item.live.title }}
                </button>
              </SimpleTooltip>

              <div class="flex-between gap-2 text-[11px] text-muted-foreground mt-1.5">
                <span class="truncate">{{ item.live.parentArea }} / {{ item.live.area }}</span>
                <span class="whitespace-nowrap font-mono tabular-nums">
                  {{ format(item.live.startAt, 'MM-dd HH:mm') }}
                  <template v-if="item.live.stopAt"> - {{ format(item.live.stopAt, 'HH:mm') }}</template>
                  <template v-else-if="!item.live.isFinish"> - 直播中</template>
                </span>
              </div>
            </div>

            <div class="pt-2 border-t border-border/60 flex items-center justify-between gap-2 text-[11px] text-muted-foreground font-mono tabular-nums">
              <div class="flex items-center gap-3">
                <SimpleTooltip
                  v-if="ctx.canViewRevenue.value"
                  content="总营收（含大航海）"
                >
                  <span class="inline-flex items-center gap-1 text-foreground font-medium">
                    <Wallet class="size-3 text-primary" />
                    ¥{{ item.live.totalIncomeWithGuard.toFixed(0) }}
                  </span>
                </SimpleTooltip>
                <SimpleTooltip content="互动人数">
                  <span class="inline-flex items-center gap-1">
                    <Users class="size-3" />
                    {{ item.live.interactionCount }}
                  </span>
                </SimpleTooltip>
                <SimpleTooltip content="弹幕数">
                  <span class="inline-flex items-center gap-1">
                    <MessageSquare class="size-3" />
                    {{ item.live.danmakusCount }}
                  </span>
                </SimpleTooltip>
              </div>

              <Button
                variant="ghost"
                size="xs"
                class="gap-1 px-1.5 text-muted-foreground hover:text-primary"
                @click="openLiveDetail(item.live.liveId)"
              >
                明细
                <ExternalLink class="size-3" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div
        v-if="view.length > pageSize"
        class="flex justify-center pt-2"
      >
        <Pagination
          :total="view.length"
          :items-per-page="pageSize"
          :page="page"
          @update:page="page = $event"
        />
      </div>
    </template>

    <OrgLiveDetailSheet
      v-model:open="showDetailSheet"
      :live-id="activeLiveId"
    />
  </div>
</template>
