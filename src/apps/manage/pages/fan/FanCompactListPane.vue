<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import {
  AlertTriangle,
  Cake,
  ChevronLeft,
  ChevronRight,
  Crown,
  ListTodo,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'

import {
  FAN_RELATION_STAGES,
  type FanListItem,
  type FanOverviewStats,
  type FanTagCountItem,
  getRelationStageLabel,
} from '@/api/fanProfile'
import { useFanPrivacy } from '@/shared/composables/useFanPrivacy'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import { SimpleTooltip } from '@/shared/ui/tooltip'

export type FanFilterType =
  | 'all'
  | 'starred'
  | 'todo'
  | 'self'
  | 'birthday'
  | 'pending'
  | 'guard'
  | 'dormant'
  | 'profiled'

export type FanSortType = 'lastActive' | 'price' | 'lives' | 'interacts' | 'birthday' | 'updated'

const props = defineProps<{
  items: FanListItem[]
  total: number
  page: number
  totalPages: number
  loading: boolean
  selectedOuid?: string
  stats: FanOverviewStats
  allTags: FanTagCountItem[]
  keyword: string
  filter: FanFilterType
  stageFilter: string
  tagFilter: string
  sort: FanSortType
}>()

const emit = defineEmits<{
  'update:keyword': [value: string]
  'update:filter': [value: FanFilterType]
  'update:stageFilter': [value: string]
  'update:tagFilter': [value: string]
  'update:sort': [value: FanSortType]
  'update:page': [value: number]
  select: [ouid: string, uid?: number | null]
  toggleStar: [fan: FanListItem]
  resetFilters: []
}>()

const { formatPrice } = useFanPrivacy()

const listScrollRef = ref<HTMLElement | null>(null)
const listHasMoreBelow = ref(false)

function updateListScrollIndicator() {
  const el = listScrollRef.value
  if (!el) {
    listHasMoreBelow.value = false
    return
  }
  listHasMoreBelow.value = el.scrollHeight - el.scrollTop - el.clientHeight > 10
}

useResizeObserver(listScrollRef, () => {
  updateListScrollIndicator()
})

watch(
  () => [props.items.length, props.page],
  async () => {
    await nextTick()
    updateListScrollIndicator()
  },
)

const filterOptions = computed<Array<{ value: FanFilterType; label: string; count?: number }>>(() => [
  { value: 'all', label: '全部粉丝' },
  { value: 'starred', label: '重点粉丝', count: props.stats.starredCount },
  { value: 'todo', label: '有待办', count: props.stats.openTodosCount },
  { value: 'self', label: '自填名片', count: props.stats.selfSubmittedCount },
  { value: 'birthday', label: '30天生日', count: props.stats.upcomingBirthdays },
  { value: 'pending', label: '待确认线索', count: props.stats.pendingFactsCount },
  { value: 'guard', label: '在舰', count: props.stats.activeGuardsCount },
  { value: 'dormant', label: '沉睡老粉', count: props.stats.dormantOldFansCount },
  { value: 'profiled', label: '已建档', count: props.stats.totalProfiles },
])

const sortLabelMap: Record<FanSortType, string> = {
  lastActive: '最近活跃',
  price: '累计消费',
  lives: '参与场次',
  interacts: '累计互动',
  birthday: '生日临近',
  updated: '最近编辑',
}

const activeAdvancedCount = computed(() => {
  let count = 0
  if (props.stageFilter !== '__all__') count++
  if (props.tagFilter !== '__all__') count++
  if (props.sort !== 'lastActive') count++
  return count
})

const hasAnyFilter = computed(
  () =>
    Boolean(props.keyword.trim()) ||
    props.filter !== 'all' ||
    props.stageFilter !== '__all__' ||
    props.tagFilter !== '__all__' ||
    props.sort !== 'lastActive',
)

function stageLabelOf(stage?: string | null) {
  return getRelationStageLabel(stage)
}

function handleFilterChange(val: unknown) {
  const next = String(val ?? 'all') as FanFilterType
  emit('update:filter', next)
}

function handleStageChange(val: unknown) {
  emit('update:stageFilter', String(val ?? '__all__'))
}

function handleTagChange(val: unknown) {
  emit('update:tagFilter', String(val ?? '__all__'))
}

function handleSortChange(val: unknown) {
  emit('update:sort', String(val ?? 'lastActive') as FanSortType)
}
</script>

<template>
  <Card class="flex flex-col h-full min-h-0 overflow-hidden">
    <!-- 顶部紧凑搜索与筛选区 -->
    <div class="p-2.5 border-b border-border space-y-2 shrink-0 bg-card">
      <div class="relative">
        <Search class="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          :model-value="keyword"
          class="pl-8 pr-7"
          placeholder="搜称呼 / 昵称 / 标签 / UID"
          @update:model-value="emit('update:keyword', String($event ?? ''))"
        />
        <Button
          v-if="keyword"
          type="button"
          variant="ghost"
          size="none"
          aria-label="清空搜索"
          class="size-5 rounded-sm absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          @click="emit('update:keyword', '')"
        >
          <X class="size-3" />
        </Button>
      </div>

      <div class="flex items-center gap-1.5">
        <Select
          :model-value="filter"
          @update:model-value="handleFilterChange"
        >
          <SelectTrigger class="flex-1 min-w-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="opt in filterOptions"
              :key="opt.value"
              :value="opt.value"
            >
              <span>{{ opt.label }}</span>
              <span
                v-if="opt.count !== undefined"
                class="ml-1.5 text-muted-foreground tabular-nums"
              >
                ({{ opt.count }})
              </span>
            </SelectItem>
          </SelectContent>
        </Select>

        <Popover>
          <PopoverTrigger as-child>
            <span class="inline-flex shrink-0">
              <SimpleTooltip content="阶段、标签与排序">
                <Button
                  type="button"
                  :variant="activeAdvancedCount > 0 ? 'secondary' : 'outline'"
                  size="icon-sm"
                  aria-label="更多筛选与排序"
                  class="relative"
                >
                  <SlidersHorizontal class="size-3.5" />
                  <span
                    v-if="activeAdvancedCount > 0"
                    class="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-brand"
                  />
                </Button>
              </SimpleTooltip>
            </span>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            class="w-64 p-3 space-y-3"
          >
            <div class="flex-between">
              <span class="text-xs font-semibold text-foreground">筛选与排序</span>
              <Button
                v-if="hasAnyFilter"
                type="button"
                variant="ghost"
                size="xs"
                class="text-muted-foreground"
                @click="emit('resetFilters')"
              >
                <RotateCcw class="size-3 mr-1" />
                重置
              </Button>
            </div>

            <FormField label="排序方式">
              <Select
                :model-value="sort"
                @update:model-value="handleSortChange"
              >
                <SelectTrigger class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lastActive">最近活跃</SelectItem>
                  <SelectItem value="price">累计消费</SelectItem>
                  <SelectItem value="lives">参与场次</SelectItem>
                  <SelectItem value="interacts">累计互动</SelectItem>
                  <SelectItem value="birthday">生日临近</SelectItem>
                  <SelectItem value="updated">最近编辑</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="关系阶段">
              <Select
                :model-value="stageFilter"
                @update:model-value="handleStageChange"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="全部阶段" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">全部阶段</SelectItem>
                  <SelectItem
                    v-for="st in FAN_RELATION_STAGES.filter((s) => s.value)"
                    :key="st.value"
                    :value="st.value"
                  >
                    {{ st.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="自定义标签">
              <Select
                :model-value="tagFilter"
                @update:model-value="handleTagChange"
              >
                <SelectTrigger class="w-full">
                  <SelectValue placeholder="全部标签" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">全部标签</SelectItem>
                  <SelectItem
                    v-for="t in allTags"
                    :key="t.tag"
                    :value="t.tag"
                  >
                    {{ t.tag }} ({{ t.count }})
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </PopoverContent>
        </Popover>
      </div>

      <!-- 已激活的高级筛选芯片 -->
      <div
        v-if="activeAdvancedCount > 0"
        class="flex flex-wrap items-center gap-1 pt-0.5"
      >
        <Badge
          v-if="stageFilter !== '__all__'"
          variant="secondary"
          class="text-[11px] gap-1 pr-1"
        >
          {{ stageLabelOf(stageFilter) }}
          <Button
            type="button"
            variant="ghost"
            size="none"
            class="size-3.5 rounded-sm"
            aria-label="清除阶段筛选"
            @click="emit('update:stageFilter', '__all__')"
          >
            <X class="size-2.5" />
          </Button>
        </Badge>
        <Badge
          v-if="tagFilter !== '__all__'"
          variant="secondary"
          class="text-[11px] gap-1 pr-1"
        >
          #{{ tagFilter }}
          <Button
            type="button"
            variant="ghost"
            size="none"
            class="size-3.5 rounded-sm"
            aria-label="清除标签筛选"
            @click="emit('update:tagFilter', '__all__')"
          >
            <X class="size-2.5" />
          </Button>
        </Badge>
        <Badge
          v-if="sort !== 'lastActive'"
          variant="outline"
          class="text-[11px] gap-1 pr-1 text-muted-foreground"
        >
          {{ sortLabelMap[sort] }}
          <Button
            type="button"
            variant="ghost"
            size="none"
            class="size-3.5 rounded-sm"
            aria-label="恢复默认排序"
            @click="emit('update:sort', 'lastActive')"
          >
            <X class="size-2.5" />
          </Button>
        </Badge>
      </div>
    </div>

    <!-- 中间极简粉丝列表（常驻细滚动条 + 底部溢出渐隐） -->
    <div class="relative flex-1 min-h-0 flex flex-col">
      <div
        ref="listScrollRef"
        class="flex-1 min-h-0 overflow-y-auto scrollbar-thin"
        @scroll.passive="updateListScrollIndicator"
      >
        <MotionContentSwap
          :swap-key="loading && items.length === 0 ? 'loading' : 'ready'"
          variant="fade"
        >
          <PageSkeleton
            v-if="loading && items.length === 0"
            variant="rows"
            :count="6"
            class="p-2.5"
          />

          <div
            v-else-if="items.length > 0"
            class="divide-y divide-border/60"
          >
          <div
            v-for="fan in items"
            :key="fan.canonicalOUId"
            role="button"
            tabindex="0"
            class="group relative px-2.5 py-2 flex items-center gap-2 cursor-pointer transition-colors"
            :class="
              selectedOuid === fan.canonicalOUId
                ? 'bg-accent/80 text-foreground'
                : 'hover:bg-muted/50 text-foreground'
            "
            @click="emit('select', fan.canonicalOUId, fan.uId)"
            @keydown.enter="emit('select', fan.canonicalOUId, fan.uId)"
          >
            <!-- 左侧选中态细指示条 -->
            <span
              v-if="selectedOuid === fan.canonicalOUId"
              class="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-primary"
            />

            <img
              v-if="fan.avatar"
              :src="fan.avatar"
              referrerpolicy="no-referrer"
              loading="lazy"
              class="size-7 rounded-full object-cover border border-border shrink-0"
            />
            <div
              v-else
              class="size-7 rounded-full bg-muted flex-center text-[11px] font-semibold text-muted-foreground shrink-0"
            >
              {{ fan.displayName.slice(0, 1) }}
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1 min-w-0">
                <span class="text-xs font-medium truncate">{{ fan.displayName }}</span>
                <Crown
                  v-if="fan.isActiveGuard"
                  class="size-3 text-amber-500 shrink-0"
                />
              </div>

              <div class="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5 min-w-0 tabular-nums">
                <span
                  v-if="fan.daysUntilBirthday !== null && fan.daysUntilBirthday !== undefined && fan.daysUntilBirthday <= 14"
                  class="inline-flex items-center gap-0.5 text-rose-500 dark:text-rose-400 shrink-0"
                >
                  <Cake class="size-2.5" />
                  {{ fan.daysUntilBirthday === 0 ? '今日' : `${fan.daysUntilBirthday}天` }}
                </span>
                <span
                  v-if="fan.openTodoCount > 0"
                  class="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 shrink-0"
                >
                  <ListTodo class="size-2.5" />
                  {{ fan.openTodoCount }}
                </span>
                <span
                  v-if="fan.pendingFactCount > 0"
                  class="inline-flex items-center gap-0.5 text-brand shrink-0"
                >
                  <AlertTriangle class="size-2.5" />
                  {{ fan.pendingFactCount }}
                </span>
                <span class="truncate">
                  <template v-if="sort === 'price' && fan.totalPrice > 0">
                    {{ formatPrice(fan.totalPrice) }}
                  </template>
                  <template v-else-if="stageLabelOf(fan.relationStage)">
                    {{ stageLabelOf(fan.relationStage) }}
                  </template>
                  <template v-else-if="fan.liveCount > 0">
                    {{ fan.liveCount }} 场
                  </template>
                  <template v-else-if="fan.hasSelfProfile">
                    自填名片
                  </template>
                  <template v-else>
                    未活跃
                  </template>
                </span>
              </div>
            </div>

            <SimpleTooltip :content="fan.isStarred ? '取消重点粉丝' : '设为重点粉丝'">
              <Button
                type="button"
                variant="ghost"
                size="none"
                :aria-label="fan.isStarred ? '取消重点粉丝' : '设为重点粉丝'"
                class="size-6 rounded-sm shrink-0 transition-opacity"
                :class="fan.isStarred ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'"
                @click.stop="emit('toggleStar', fan)"
              >
                <Star
                  class="size-3.5"
                  :class="fan.isStarred ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground hover:text-amber-500'"
                />
              </Button>
            </SimpleTooltip>
          </div>
        </div>

          <div
            v-else
            class="p-6"
          >
            <Empty description="暂无匹配粉丝" />
          </div>
        </MotionContentSwap>
      </div>

      <!-- 底部溢出渐隐阴影 -->
      <div
        class="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-card via-card/80 to-transparent transition-opacity duration-150"
        :class="listHasMoreBelow ? 'opacity-100' : 'opacity-0'"
      />
    </div>

    <!-- 底部紧凑分页条 -->
    <div class="px-2.5 py-2 border-t border-border bg-muted/20 flex-between gap-1.5 text-[11px] text-muted-foreground shrink-0 tabular-nums">
      <span class="truncate">
        {{ total }} 位 · {{ page }}/{{ totalPages }}
      </span>
      <div class="flex items-center gap-1 shrink-0">
        <SimpleTooltip content="上一页">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="上一页"
            :disabled="page <= 1 || loading"
            @click="emit('update:page', page - 1)"
          >
            <ChevronLeft class="size-3.5" />
          </Button>
        </SimpleTooltip>
        <SimpleTooltip content="下一页">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="下一页"
            :disabled="page >= totalPages || loading"
            @click="emit('update:page', page + 1)"
          >
            <ChevronRight class="size-3.5" />
          </Button>
        </SimpleTooltip>
      </div>
    </div>
  </Card>
</template>
