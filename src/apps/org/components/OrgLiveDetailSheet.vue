<script setup lang="ts">
import { format } from 'date-fns'
import { Crown, Gift, MessageSquare, Sparkles, Users, Wallet } from 'lucide-vue-next'
import { ref, watch } from 'vue'

import { unwrapOk } from '@/api/query'
import { Badge } from '@/shared/ui/badge'
import { Empty } from '@/shared/ui/empty'
import { ScrollArea } from '@/shared/ui/scroll-area'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { Spin } from '@/shared/ui/spin'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { getUserErrorMessage, toast } from '@/shared/utils'

import { getOrgLiveDetail } from '../api'
import { useOrgContext } from '../composables/useOrgContext'
import type { OrgLiveDetailModel } from '../types'
import { formatMinutes } from '../utils'
import OrgUserAvatar from './OrgUserAvatar.vue'

const props = defineProps<{
  liveId: string | null
}>()

const open = defineModel<boolean>('open', { required: true })
const ctx = useOrgContext()

const loading = ref(false)
const detail = ref<OrgLiveDetailModel | null>(null)
const innerTab = ref('paid')
let loadSeq = 0

async function loadDetail(liveId: string) {
  const targetOrgId = ctx.orgId.value
  if (!targetOrgId) return
  const seq = ++loadSeq
  loading.value = true
  try {
    const data = unwrapOk(await getOrgLiveDetail(targetOrgId, liveId), '加载场次详情失败')
    if (seq !== loadSeq || targetOrgId !== ctx.orgId.value) return
    detail.value = data
  } catch (err) {
    if (seq !== loadSeq || targetOrgId !== ctx.orgId.value) return
    toast.error(getUserErrorMessage(err, '加载场次详情失败'))
  } finally {
    if (seq === loadSeq) {
      loading.value = false
    }
  }
}

watch(
  () => ctx.orgId.value,
  () => {
    loadSeq += 1
    detail.value = null
    loading.value = false
    open.value = false
  },
)

watch(
  () => [open.value, props.liveId] as const,
  ([isOpen, id]) => {
    if (isOpen && id) {
      if (detail.value?.live.liveId !== id) detail.value = null
      void loadDetail(id)
    }
  },
)

function eventTypeLabel(type: number): string {
  if (type === 0) return '大航海'
  if (type === 1) return 'SC'
  if (type === 2) return '礼物'
  return '弹幕'
}

function durationText(startAt: number, stopAt?: number | null): string {
  const end = stopAt ?? Date.now()
  const mins = Math.max(0, (end - startAt) / 60000)
  return formatMinutes(mins)
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      side="right"
      class="w-full sm:max-w-xl flex flex-col p-0 gap-0"
    >
      <SheetHeader class="px-5 py-3.5 pr-12 border-b border-border/70">
        <SheetTitle class="text-sm font-semibold truncate">
          {{ detail?.live.title || '直播场次明细' }}
        </SheetTitle>
      </SheetHeader>

      <div
        v-if="loading && !detail"
        class="flex-1 flex-center py-16"
      >
        <Spin />
      </div>

      <ScrollArea
        v-else-if="detail"
        class="flex-1 min-h-0"
      >
        <div class="p-4 space-y-4 text-xs">
          <!-- 主播与场次基础信息 -->
          <div class="flex items-center gap-3 p-3 rounded-lg border border-border/70 bg-muted/20">
            <OrgUserAvatar
              :face-url="detail.streamer.faceUrl"
              :size="36"
            />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-semibold text-foreground truncate">{{ detail.streamer.name }}</span>
                <Badge
                  :variant="detail.live.isFinish ? 'secondary' : 'default'"
                  size="xs"
                >
                  {{ detail.live.isFinish ? '已结束' : '直播中' }}
                </Badge>
                <span class="text-[11px] text-muted-foreground">
                  {{ detail.live.parentArea }} / {{ detail.live.area }}
                </span>
              </div>
              <div class="text-[11px] text-muted-foreground font-mono tabular-nums mt-0.5">
                {{ format(detail.live.startAt, 'yyyy-MM-dd HH:mm') }}
                <template v-if="detail.live.stopAt"> - {{ format(detail.live.stopAt, 'HH:mm') }}</template>
                · 时长 {{ durationText(detail.live.startAt, detail.live.stopAt) }}
              </div>
            </div>
          </div>

          <!-- 核心数据格 -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div
              v-if="ctx.canViewRevenue.value"
              class="p-2.5 rounded-lg border border-border/70 bg-card space-y-0.5"
            >
              <span class="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                <Wallet class="size-3" /> 总收入
              </span>
              <div class="font-mono font-semibold text-sm text-foreground tabular-nums">
                ¥{{ (detail.live.totalIncomeWithGuard ?? 0).toFixed(2) }}
              </div>
            </div>
            <div
              v-if="ctx.canViewRevenue.value"
              class="p-2.5 rounded-lg border border-border/70 bg-card space-y-0.5"
            >
              <span class="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                <Gift class="size-3" /> 礼物 / SC
              </span>
              <div class="font-mono font-semibold text-xs text-foreground tabular-nums">
                ¥{{ (detail.live.totalGiftIncome ?? 0).toFixed(0) }} / ¥{{ (detail.live.totalSCIncome ?? 0).toFixed(0) }}
              </div>
            </div>
            <div
              v-if="ctx.canViewRevenue.value"
              class="p-2.5 rounded-lg border border-border/70 bg-card space-y-0.5"
            >
              <span class="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                <Crown class="size-3" /> 大航海
              </span>
              <div class="font-mono font-semibold text-sm text-foreground tabular-nums">
                ¥{{ (detail.live.totalGuardIncome ?? 0).toFixed(0) }}
              </div>
            </div>
            <div class="p-2.5 rounded-lg border border-border/70 bg-card space-y-0.5">
              <span class="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                <Users class="size-3" /> 互动 / 弹幕
              </span>
              <div class="font-mono font-semibold text-xs text-foreground tabular-nums">
                {{ detail.live.interactionCount }} / {{ detail.live.danmakusCount }}
              </div>
            </div>
          </div>

          <!-- 付费事件与弹幕记录 -->
          <Tabs v-model="innerTab">
            <TabsList size="xs">
              <TabsTrigger value="paid">
                高能付费 ({{ detail.paidEvents.length }})
              </TabsTrigger>
              <TabsTrigger value="danmaku">
                近期弹幕 ({{ detail.recentDanmakus.length }})
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value="paid"
              class="mt-3"
            >
              <Empty
                v-if="detail.paidEvents.length === 0"
                description="本场暂无高能付费记录"
                class="py-8"
              />
              <div
                v-else
                class="divide-y divide-border/60 rounded-lg border border-border/70 bg-card"
              >
                <div
                  v-for="(ev, idx) in detail.paidEvents"
                  :key="`${ev.time}-${idx}`"
                  class="px-3 py-2 flex items-start justify-between gap-2"
                >
                  <div class="min-w-0 flex-1 space-y-0.5">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <Badge
                        :variant="ev.type === 0 ? 'default' : ev.type === 1 ? 'outline' : 'secondary'"
                        size="xs"
                      >
                        <Sparkles
                          v-if="ev.type === 1"
                          class="size-2.5 mr-0.5"
                        />
                        {{ eventTypeLabel(ev.type) }}
                      </Badge>
                      <span class="font-medium text-foreground truncate">{{ ev.name }}</span>
                      <span class="text-[11px] text-muted-foreground font-mono tabular-nums">
                        {{ format(ev.time, 'HH:mm:ss') }}
                      </span>
                    </div>
                    <p
                      v-if="ev.message"
                      class="text-muted-foreground m-0 break-words"
                    >
                      {{ ev.message }}
                      <span
                        v-if="ev.num > 1"
                        class="font-mono ml-1"
                      >x{{ ev.num }}</span>
                    </p>
                  </div>
                  <span
                    v-if="ctx.canViewRevenue.value && ev.price > 0"
                    class="font-mono font-semibold text-primary shrink-0 tabular-nums"
                  >
                    ¥{{ ev.price.toFixed(1) }}
                  </span>
                </div>
              </div>
            </TabsContent>

            <TabsContent
              value="danmaku"
              class="mt-3"
            >
              <Empty
                v-if="detail.recentDanmakus.length === 0"
                description="暂无弹幕归档"
                class="py-8"
              />
              <div
                v-else
                class="divide-y divide-border/60 rounded-lg border border-border/70 bg-card"
              >
                <div
                  v-for="(dm, idx) in detail.recentDanmakus"
                  :key="`${dm.time}-${idx}`"
                  class="px-3 py-2 flex items-start gap-2"
                >
                  <MessageSquare class="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
                  <div class="min-w-0 flex-1">
                    <span class="font-medium text-foreground mr-1.5">{{ dm.name }}</span>
                    <span class="text-muted-foreground break-words">{{ dm.message }}</span>
                  </div>
                  <span class="text-[11px] text-muted-foreground font-mono tabular-nums shrink-0">
                    {{ format(dm.time, 'HH:mm:ss') }}
                  </span>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>
    </SheetContent>
  </Sheet>
</template>
