<script setup lang="ts">
import { Download as ArrowDownload24Regular, RefreshCw as ArrowSync24Regular, Search } from 'lucide-vue-next'
import { format } from 'date-fns'
import { saveAs } from 'file-saver'
import { computed, onMounted, ref } from 'vue'

import type { ResponsePointHisrotyModel } from '@/api/client-types'
import { PointFrom } from '@/api/generated/model'
import { getApiPointUserGetHistories } from '@/api/generated/point/point'
import AccountDataPanel from '@/apps/account/components/AccountDataPanel.vue'
import AccountPageHeader from '@/apps/account/components/AccountPageHeader.vue'
import PointHistoryCard from '@/domains/points/PointHistoryCard.vue'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { Button } from '@/shared/ui/button'
import { DateRangePicker } from '@/shared/ui/date-picker'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { formatUserError, objectsToCSV, toast } from '@/shared/utils'
import { useBiliAuth } from '@/domains/auth/useBiliAuth'

const emit = defineEmits<{ dataLoaded: [] }>()
const auth = useBiliAuth()
const histories = ref<ResponsePointHisrotyModel[]>([])
const loading = ref(false)
const loaded = ref(false)
let generation = 0
let request: { generation: number; promise: Promise<void> } | undefined

const streamer = ref<string | null>(null)
const keyword = ref('')
const direction = ref<'all' | 'increase' | 'decrease'>('all')
const startDateStr = ref('')
const endDateStr = ref('')

const dateRange = computed<[number, number] | null>(() => {
  if (!startDateStr.value && !endDateStr.value) return null
  const start = startDateStr.value ? new Date(`${startDateStr.value}T00:00:00`).getTime() : 0
  const end = endDateStr.value ? new Date(`${endDateStr.value}T23:59:59.999`).getTime() : Infinity
  return [start, end]
})

const filteredHistories = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return histories.value.filter((item) => {
    const matchesStreamer = !streamer.value || item.extra?.user?.name === streamer.value
    const matchesDirection =
      direction.value === 'all' || (direction.value === 'increase' ? item.point > 0 : item.point < 0)
    const matchesDate = !dateRange.value || (item.createAt >= dateRange.value[0] && item.createAt <= dateRange.value[1])
    const matchesKeyword =
      !kw ||
      (item.extra?.user?.name?.toLowerCase().includes(kw) ?? false) ||
      (item.extra?.goods?.name?.toLowerCase().includes(kw) ?? false) ||
      (item.extra?.reason?.toLowerCase().includes(kw) ?? false) ||
      (item.extra?.remark?.toLowerCase().includes(kw) ?? false) ||
      (item.extra?.danmaku?.msg?.toLowerCase().includes(kw) ?? false)
    return matchesStreamer && matchesDirection && matchesDate && matchesKeyword
  })
})

const streamerOptions = computed(() =>
  [...new Set(histories.value.map((item) => item.extra?.user?.name).filter((name): name is string => !!name))]
    .toSorted((left, right) => left.localeCompare(right, 'zh-CN'))
    .map((name) => ({ label: name, value: name })),
)

const stats = computed(() => {
  const increase = filteredHistories.value.reduce((sum, item) => sum + Math.max(item.point, 0), 0)
  const decrease = Math.abs(filteredHistories.value.reduce((sum, item) => sum + Math.min(item.point, 0), 0))
  return [
    { label: '筛选记录', value: filteredHistories.value.length },
    { label: '获得积分', value: `+${Number(increase.toFixed(1))}`, tone: 'success' as const },
    { label: '消耗积分', value: `-${Number(decrease.toFixed(1))}`, tone: 'error' as const },
    { label: '净变化', value: Number((increase - decrease).toFixed(1)), tone: 'primary' as const },
  ]
})

const sourceText: Record<PointFrom, string> = {
  [PointFrom.Danmaku]: '直播互动',
  [PointFrom.Manual]: '主播调整',
  [PointFrom.Use]: '礼物兑换',
  [PointFrom.CheckIn]: '签到',
  [PointFrom.DailyFirstInteraction]: '每日首次互动',
  [PointFrom.RedeemCode]: '兑换码',
}

async function loadHistories(force = false) {
  if (request?.generation === generation) return request.promise
  if (loaded.value && !force) return

  loading.value = true
  const currentGeneration = generation
  const promise = (async () => {
    const result = await getApiPointUserGetHistories({
      headers: Object.fromEntries(await auth.getBiliAuthHeaders()),
    })
    if (result.code !== 200) throw new Error(result.message || '获取积分记录失败')
    if (currentGeneration !== generation) return
    histories.value = result.data
    loaded.value = true
    emit('dataLoaded')
  })()
  request = { generation: currentGeneration, promise }

  try {
    await promise
  } catch (error) {
    if (currentGeneration === generation) {
      toast.error(formatUserError('获取积分记录失败', error))
    }
  } finally {
    if (request?.promise === promise) {
      request = undefined
      loading.value = false
    }
  }
}

function exportHistories() {
  const csv = objectsToCSV(
    filteredHistories.value.map((item) => ({
      时间: format(item.createAt, 'yyyy-MM-dd HH:mm:ss'),
      积分变化: Number(item.point.toFixed(1)),
      来源: sourceText[item.from],
      主播: item.extra?.user?.name || '-',
      礼物: item.extra?.goods?.name || '-',
      款式: item.extra?.selectedSubItems?.map((part) => `${part.nameSnapshot} x ${part.quantity}`).join('; ') || '-',
      数量: item.count || '-',
      备注: item.extra?.reason || item.extra?.remark || '-',
    })),
  )
  const bom = new Uint8Array([0xef, 0xbb, 0xbf])
  saveAs(
    new Blob([bom, new TextEncoder().encode(csv)], { type: 'text/csv;charset=utf-8;' }),
    `积分记录_${format(Date.now(), 'yyyy-MM-dd_HH-mm-ss')}.csv`,
  )
  toast.success(`已导出 ${filteredHistories.value.length} 条记录`)
}

function refresh() {
  void loadHistories(true)
}

function reset() {
  generation += 1
  histories.value = []
  loaded.value = false
  loading.value = false
  streamer.value = null
  keyword.value = ''
  direction.value = 'all'
  startDateStr.value = ''
  endDateStr.value = ''
}

defineExpose({ getHistories: loadHistories, reset })

onMounted(() => void loadHistories())
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <AccountPageHeader
      title="积分记录"
      subtitle="查看各频道的积分获取与消耗明细。"
    >
      <template #actions>
        <Button
          variant="outline"
          :disabled="filteredHistories.length === 0"
          class="flex items-center gap-1.5"
          @click="exportHistories"
        >
          <component
            :is="ArrowDownload24Regular"
            class="size-4"
          />
          导出
        </Button>
        <Button
          variant="outline"
          :disabled="loading"
          class="flex items-center gap-1.5"
          @click="refresh"
        >
          <component
            :is="ArrowSync24Regular"
            class="size-4"
            :class="{ 'animate-spin': loading }"
          />
          刷新
        </Button>
      </template>
    </AccountPageHeader>

    <MotionContentSwap
      :swap-key="loading ? 'loading' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="loading"
        variant="stats"
        :count="4"
      />

      <div
        v-else
        class="space-y-4"
      >
        <AccountDataPanel
          v-reveal="'section'"
          :stats="stats"
        >
        <template #toolbar>
          <div class="history-toolbar flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="history-filters flex flex-wrap items-center gap-2">
              <div class="relative w-44">
                <Search class="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  v-model="keyword"
                  placeholder="搜索礼物、备注或主播"
                  class="pl-8"
                />
              </div>

              <Select
                :model-value="streamer || 'all'"
                @update:model-value="streamer = $event === 'all' ? null : String($event)"
              >
                <SelectTrigger class="w-40">
                  <SelectValue placeholder="全部主播" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部主播</SelectItem>
                  <SelectItem
                    v-for="opt in streamerOptions"
                    :key="opt.value"
                    :value="opt.value"
                  >
                    {{ opt.label }}
                  </SelectItem>
                </SelectContent>
              </Select>

              <ToggleGroup
                v-model="direction"
                type="single"
              >
                <ToggleGroupItem value="all"> 全部 </ToggleGroupItem>
                <ToggleGroupItem value="increase"> 增加 </ToggleGroupItem>
                <ToggleGroupItem value="decrease"> 减少 </ToggleGroupItem>
              </ToggleGroup>

              <DateRangePicker
                v-model:start="startDateStr"
                v-model:end="endDateStr"
                size="sm"
              />
            </div>

            <div class="history-toolbar__meta">
              <span class="filter-result text-xs text-muted-foreground font-mono">
                显示 {{ filteredHistories.length }} / {{ histories.length }} 条
              </span>
            </div>
          </div>
        </template>
      </AccountDataPanel>

      <PointHistoryCard
        v-reveal="'section'"
        :histories="filteredHistories"
      />
      </div>
    </MotionContentSwap>
  </div>
</template>
