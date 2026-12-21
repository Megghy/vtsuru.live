<script setup lang="ts">
import { ArrowDownWideNarrow, CheckCheck, Clock, Eye, EyeOff, Filter, Image as ImageIcon } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import { EventDataTypes } from '@/api/generated/model'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { FormField } from '@/shared/ui/form-field'
import { NumberField } from '@/shared/ui/number-field'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { SettingRow } from '@/shared/ui/setting-row'
import { Switch } from '@/shared/ui/switch'
import { SimpleTooltip } from '@/shared/ui/tooltip'

import type { PaidReadFilter } from '../../store/settings'
import { useDashboardUi } from '../../store/ui'
import { useLiveDashboard } from '../../store/useLiveDashboard'
import EventList from './EventList.vue'
import IconAction from '../layout/IconAction.vue'
import PaidCard from './PaidCard.vue'
import PanelShell from '../layout/PanelShell.vue'

const props = defineProps<{ panel: 'sc' | 'gift'; blurred?: boolean }>()
const dashboard = useLiveDashboard()
const ui = useDashboardUi()

const giftTypeFilter = ref<'all' | 'gift' | 'guard'>('all')

const items = computed(() => (props.panel === 'sc' ? dashboard.scList : dashboard.giftList))
const filteredItems = computed(() => {
  if (props.panel !== 'gift' || giftTypeFilter.value === 'all') return items.value
  const targetType = giftTypeFilter.value === 'guard' ? EventDataTypes.Guard : EventDataTypes.Gift
  return items.value.filter((item) => item.type === targetType)
})

const summary = computed(() => {
  let totalPrice = 0
  let blindBoxCount = 0
  let blindBoxProfit = 0

  for (const ev of filteredItems.value) {
    totalPrice += ev.price
    if (ev.mysteryBoxName || ev.mysteryBoxPrice != null) {
      blindBoxCount++
      blindBoxProfit += (ev.mysteryBoxPrice ?? 0) - ev.price
    }
  }

  return {
    totalPrice: Math.round(totalPrice * 100) / 100,
    blindBoxCount,
    blindBoxProfit: Math.round(blindBoxProfit * 100) / 100,
  }
})

const sort = computed({
  get: () => dashboard.settings.sort[props.panel],
  set: (value) => (dashboard.settings.sort[props.panel] = value),
})
const readFilter = computed({
  get: () => dashboard.settings.paidReadFilter[props.panel],
  set: (value: PaidReadFilter) => (dashboard.settings.paidReadFilter[props.panel] = value),
})
const readFilterLabel = computed(() =>
  readFilter.value === 'unread' ? '未读' : readFilter.value === 'read' ? '已读' : '',
)
const hasPanelFilter = computed(
  () =>
    readFilter.value !== 'all' ||
    dashboard.settings.hideRead ||
    (props.panel === 'gift' && (giftTypeFilter.value !== 'all' || dashboard.settings.giftMinPrice > 0)),
)

function markAllRead() {
  dashboard.setRead(
    filteredItems.value.filter((e) => !dashboard.isRead(e)),
    true,
  )
}

function saveLongImage() {
  if (!filteredItems.value.length) return
  ui.imageTarget = {
    kind: 'long',
    title: props.panel === 'sc' ? '醒目留言' : '礼物与大航海',
    events: filteredItems.value.slice(0, 30),
  }
}
</script>

<template>
  <PanelShell
    :title="panel === 'sc' ? '醒目留言' : '礼物'"
    :panel-id="panel"
    :count="filteredItems.length"
    :unread="dashboard.unreadCounts[panel]"
    :blurred="blurred"
  >
    <template #actions>
      <IconAction
        :icon="sort === 'price' ? ArrowDownWideNarrow : Clock"
        :tip="sort === 'price' ? '当前按金额排序，点击改为按时间' : '当前按时间排序，点击改为按金额'"
        :active="sort === 'price'"
        @click="sort = sort === 'price' ? 'time' : 'price'"
      />
      <Popover v-if="panel === 'gift'">
        <PopoverTrigger as-child>
          <span class="inline-flex">
            <SimpleTooltip content="礼物金额与免费礼物筛选">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="礼物过滤"
                :class="
                  dashboard.settings.giftMinPrice > 0 || dashboard.settings.showFreeGift
                    ? 'text-primary'
                    : 'text-muted-foreground'
                "
              >
                <Filter class="size-3.5" />
              </Button>
            </SimpleTooltip>
          </span>
        </PopoverTrigger>
        <PopoverContent
          class="w-[220px]"
          align="end"
        >
          <div class="grid gap-2.5 w-[200px] text-xs">
            <FormField label="最低金额（元），大航海不受影响">
              <NumberField
                v-model="dashboard.settings.giftMinPrice"
                :min="0"
                :step="1"
              />
            </FormField>
            <SettingRow
              variant="none"
              title="显示免费礼物"
            >
              <Switch v-model="dashboard.settings.showFreeGift" />
            </SettingRow>
          </div>
        </PopoverContent>
      </Popover>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <span class="inline-flex">
            <SimpleTooltip
              :content="
                readFilter === 'unread'
                  ? '仅显示未读'
                  : readFilter === 'read'
                    ? '仅显示已读'
                    : '已读筛选（当前显示全部，受全局隐藏已读影响）'
              "
            >
              <Button
                variant="ghost"
                :size="readFilterLabel ? 'xs' : 'icon-xs'"
                :class="[readFilter !== 'all' ? 'text-primary gap-1 px-1.5' : 'text-muted-foreground']"
                aria-label="筛选已读状态"
              >
                <component
                  :is="readFilter === 'unread' ? EyeOff : Eye"
                  class="size-3.5 shrink-0"
                />
                <span
                  v-if="readFilterLabel"
                  class="leading-none"
                  >{{ readFilterLabel }}</span
                >
              </Button>
            </SimpleTooltip>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup v-model="readFilter">
            <DropdownMenuRadioItem value="all"> 全部 </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="unread"> 仅未读 </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="read"> 仅已读 </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <IconAction
        :icon="ImageIcon"
        tip="导出列表长图（最多 30 条）"
        :disabled="!filteredItems.length"
        @click="saveLongImage"
      />
      <IconAction
        :icon="CheckCheck"
        tip="全部标为已读"
        @click="markAllRead"
      />
    </template>

    <div class="flex flex-col h-full min-h-0">
      <div class="flex flex-wrap items-center justify-between gap-1.5 border-b border-border bg-muted/25 px-2.5 py-1.5 shrink-0">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <Badge
            variant="secondary"
            size="sm"
            class="tabular-nums"
          >
            合计 ¥{{ summary.totalPrice.toFixed(1) }}
          </Badge>
          <Badge
            v-if="summary.blindBoxCount > 0"
            :variant="summary.blindBoxProfit >= 0 ? 'success' : 'destructive'"
            size="sm"
            class="tabular-nums"
          >
            盲盒盈亏 {{ summary.blindBoxProfit >= 0 ? '+' : '' }}¥{{ summary.blindBoxProfit.toFixed(1) }}
          </Badge>
        </div>

        <div
          v-if="panel === 'gift'"
          class="flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5"
        >
          <Button
            v-for="tab in [
              { key: 'all', label: '全部' },
              { key: 'gift', label: '礼物' },
              { key: 'guard', label: '大航海' },
            ] as const"
            :key="tab.key"
            size="none"
            :variant="giftTypeFilter === tab.key ? 'secondary' : 'ghost'"
            class="h-5 px-2 text-[11px]"
            @click="giftTypeFilter = tab.key"
          >
            {{ tab.label }}
          </Button>
        </div>
      </div>

      <div class="flex-1 min-h-0">
        <EventList
          :items="filteredItems"
          :item-size="panel === 'sc' ? 96 : 56"
          anchor="top"
          :empty-text="panel === 'sc' ? '已连接，暂无醒目留言' : '已连接，暂无礼物记录'"
          :has-filter="hasPanelFilter"
        >
          <template #default="{ item }">
            <PaidCard :event="item" />
          </template>
        </EventList>
      </div>
    </div>
  </PanelShell>
</template>
