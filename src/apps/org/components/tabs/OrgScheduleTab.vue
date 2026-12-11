<script setup lang="ts">
import { addWeeks, format, getISOWeek, getISOWeekYear, startOfISOWeek } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, Pencil, Plus, RefreshCw, Table as TableIcon, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'

import { unwrapOk } from '@/api/query'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Empty } from '@/shared/ui/empty'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Spin } from '@/shared/ui/spin'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { toast } from '@/shared/utils'

import { getOrgSchedules, postOrgScheduleUpdate } from '../../api'
import { useOrgContext } from '../../composables/useOrgContext'
import { injectOrgGroups } from '../../composables/useOrgGroups'
import type { OrgScheduleDayItem, OrgStreamerScheduleRow, OrgWeekScheduleModel } from '../../types'
import OrgUserAvatar from '../OrgUserAvatar.vue'

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const TAG_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#ef4444']

const ctx = useOrgContext()
const groupsStore = injectOrgGroups()

const anchorDate = ref(startOfISOWeek(new Date()))
const groupFilter = ref<string>('all')
const viewMode = ref<'board' | 'matrix'>('board')

const loading = ref(false)
const error = ref<string | null>(null)
const data = ref<OrgWeekScheduleModel | null>(null)

const isoYear = computed(() => getISOWeekYear(anchorDate.value))
const isoWeek = computed(() => getISOWeek(anchorDate.value))

const weekDates = computed(() => {
  const start = anchorDate.value
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
})

const todayKey = format(new Date(), 'yyyy-MM-dd')

const weekRangeLabel = computed(() => {
  const first = weekDates.value[0]
  const last = weekDates.value[6]
  return `${isoYear.value} 第 ${isoWeek.value} 周 (${format(first, 'MM/dd')} - ${format(last, 'MM/dd')})`
})

interface DayBoardEntry {
  streamerId: number
  streamerName: string
  faceUrl?: string | null
  groupName?: string | null
  groupColor?: string | null
  allowScheduleManage: boolean
  row: OrgStreamerScheduleRow
  item: OrgScheduleDayItem
}

const dayBoards = computed<DayBoardEntry[][]>(() => {
  const rows = data.value?.streamers ?? []
  const buckets: DayBoardEntry[][] = Array.from({ length: 7 }, () => [])
  for (const row of rows) {
    for (let d = 0; d < 7; d++) {
      const items = row.days?.[d] ?? []
      for (const item of items) {
        buckets[d].push({
          streamerId: row.streamer.id,
          streamerName: row.streamer.name,
          faceUrl: row.streamer.faceUrl,
          groupName: row.groupName,
          groupColor: row.groupColor,
          allowScheduleManage: row.allowScheduleManage,
          row,
          item,
        })
      }
    }
  }
  for (const bucket of buckets) {
    bucket.sort((a, b) => (a.item.time || '99:99').localeCompare(b.item.time || '99:99'))
  }
  return buckets
})

const totalEventCount = computed(() => dayBoards.value.reduce((acc, b) => acc + b.length, 0))

function stepWeek(delta: -1 | 1) {
  anchorDate.value = addWeeks(anchorDate.value, delta)
  void load()
}

function jumpCurrentWeek() {
  anchorDate.value = startOfISOWeek(new Date())
  void load()
}

async function load() {
  if (!ctx.orgId.value) return
  loading.value = true
  error.value = null
  try {
    const gid = groupFilter.value === 'all' ? undefined : Number(groupFilter.value)
    data.value = unwrapOk(
      await getOrgSchedules(ctx.orgId.value, {
        year: isoYear.value,
        week: isoWeek.value,
        groupId: gid,
      }),
      '加载联合日程失败',
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : '加载联合日程失败'
    error.value = msg
    toast.error(msg)
  } finally {
    loading.value = false
  }
}

// 代编辑单日日程弹窗
const editRow = ref<OrgStreamerScheduleRow | null>(null)
const editDayIndex = ref<number>(0)
const editItems = ref<OrgScheduleDayItem[]>([])
const savingEdit = ref(false)

function openDayEditor(row: OrgStreamerScheduleRow, dayIdx: number) {
  if (!ctx.canManageSchedule.value || !row.allowScheduleManage) return
  editRow.value = row
  editDayIndex.value = dayIdx
  const existing = row.days?.[dayIdx] ?? []
  editItems.value = existing.length > 0
    ? existing.map((it) => ({
        title: it.title || '',
        time: it.time || '',
        tag: it.tag || '',
        tagColor: it.tagColor || TAG_COLORS[0],
      }))
    : [{ title: '', time: '20:00', tag: '', tagColor: TAG_COLORS[0] }]
}

function addEditItem() {
  editItems.value.push({ title: '', time: '20:00', tag: '', tagColor: TAG_COLORS[0] })
}

function removeEditItem(idx: number) {
  editItems.value.splice(idx, 1)
}

async function saveDayEdit() {
  if (!editRow.value) return
  const cleaned: OrgScheduleDayItem[] = []
  for (const item of editItems.value) {
    const title = (item.title || '').trim()
    const time = (item.time || '').trim()
    const tag = (item.tag || '').trim()
    if (!title && !time && !tag) continue
    if (time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      toast.warning(`时间格式需为 HH:mm（例如 20:00），请检查「${time}」`)
      return
    }
    cleaned.push({
      title: title || undefined,
      time: time || undefined,
      tag: tag || undefined,
      tagColor: item.tagColor || undefined,
    })
  }

  savingEdit.value = true
  try {
    const nextDays: OrgScheduleDayItem[][] = Array.from({ length: 7 }, (_, i) =>
      i === editDayIndex.value ? cleaned : (editRow.value?.days?.[i] ?? []),
    )
    const resp = await postOrgScheduleUpdate(ctx.orgId.value, {
      streamerId: editRow.value.streamer.id,
      year: isoYear.value,
      week: isoWeek.value,
      day: editDayIndex.value,
      days: nextDays,
      expectedVersion: editRow.value.version || '',
    })
    if (resp.code === 409) {
      toast.warning('该主播日程已在别处更新，已重新加载最新数据')
      editRow.value = null
      await load()
      return
    }
    unwrapOk(resp, '保存日程失败')
    toast.success('主播日程已更新')
    editRow.value = null
    await load()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '保存日程失败')
  } finally {
    savingEdit.value = false
  }
}

watch(groupFilter, () => void load())
watch(() => ctx.refreshTick.value, () => void load())
onMounted(load)
</script>

<template>
  <div class="space-y-4 text-xs">
    <!-- 工具栏 -->
    <div class="p-3 rounded-lg border border-border/80 bg-card flex-between gap-3 flex-wrap">
      <div class="flex items-center gap-2 flex-wrap">
        <div class="inline-flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-xs"
            aria-label="上一周"
            @click="stepWeek(-1)"
          >
            <ChevronLeft class="size-3.5" />
          </Button>
          <span class="px-2 font-mono tabular-nums font-semibold text-foreground">
            {{ weekRangeLabel }}
          </span>
          <Button
            variant="outline"
            size="icon-xs"
            aria-label="下一周"
            @click="stepWeek(1)"
          >
            <ChevronRight class="size-3.5" />
          </Button>
        </div>

        <Button
          size="xs"
          variant="outline"
          @click="jumpCurrentWeek"
        >
          本周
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
            <SelectItem
              v-for="g in groupsStore.groups.value"
              :key="g.id"
              :value="String(g.id)"
            >
              {{ g.name }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <div class="inline-flex items-center rounded-md border border-border/70 p-0.5 bg-muted/30">
          <Button
            size="xs"
            :variant="viewMode === 'board' ? 'default' : 'ghost'"
            class="gap-1"
            @click="viewMode = 'board'"
          >
            <LayoutGrid class="size-3" />
            日历看板
          </Button>
          <Button
            size="xs"
            :variant="viewMode === 'matrix' ? 'default' : 'ghost'"
            class="gap-1"
            @click="viewMode = 'matrix'"
          >
            <TableIcon class="size-3" />
            主播排班表
          </Button>
        </div>

        <Button
          size="xs"
          variant="outline"
          class="gap-1"
          :disabled="loading"
          @click="load"
        >
          <RefreshCw
            class="size-3.5"
            :class="{ 'animate-spin': loading }"
          />
          刷新
        </Button>
      </div>
    </div>

    <div class="flex-between gap-2 flex-wrap text-[11px] text-muted-foreground">
      <span>本周共汇总 {{ totalEventCount }} 条排班日程（覆盖 {{ data?.streamers.length ?? 0 }} 位主播）</span>
      <span v-if="ctx.canManageSchedule.value">
        主播在组织列表页开启「日程代编辑」后，可直接点击单元格代为维护排班。
      </span>
    </div>

    <Alert
      v-if="error"
      variant="destructive"
    >
      <AlertDescription class="flex-between gap-2">
        <span>{{ error }}</span>
        <Button
          size="xs"
          variant="outline"
          @click="load"
        >
          重试
        </Button>
      </AlertDescription>
    </Alert>

    <div
      v-else-if="loading && !data"
      class="py-12 flex-center"
    >
      <Spin />
    </div>

    <div
      v-else-if="!data || data.streamers.length === 0"
      class="py-10"
    >
      <Empty description="当前范围内暂无主播" />
    </div>

    <!-- 视图一：七日联合看板 -->
    <div
      v-else-if="viewMode === 'board'"
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5"
    >
      <Card
        v-for="(date, idx) in weekDates"
        :key="idx"
        class="flex flex-col min-w-0"
        :class="format(date, 'yyyy-MM-dd') === todayKey ? 'border-primary/60 bg-primary/5' : ''"
      >
        <div class="px-3 py-2 border-b border-border/60 flex-between gap-1">
          <div class="flex items-center gap-1.5">
            <span class="font-semibold text-foreground">{{ WEEKDAY_LABELS[idx] }}</span>
            <Badge
              v-if="format(date, 'yyyy-MM-dd') === todayKey"
              size="xs"
              variant="default"
            >
              今天
            </Badge>
          </div>
          <span class="text-[11px] text-muted-foreground font-mono tabular-nums">
            {{ format(date, 'MM/dd') }}
          </span>
        </div>

        <CardContent class="p-2 space-y-2 flex-1">
          <div
            v-if="dayBoards[idx].length === 0"
            class="py-6 text-center text-[11px] text-muted-foreground/70"
          >
            暂无排班
          </div>

          <div
            v-for="(entry, eIdx) in dayBoards[idx]"
            :key="`${entry.streamerId}-${eIdx}`"
            class="p-2 rounded-md border border-border/70 bg-card space-y-1 transition-colors"
            :class="ctx.canManageSchedule.value && entry.allowScheduleManage ? 'hover:border-primary/50 cursor-pointer' : ''"
            @click="openDayEditor(entry.row, idx)"
          >
            <div class="flex-between gap-1">
              <div class="flex items-center gap-1.5 min-w-0">
                <OrgUserAvatar
                  :face-url="entry.faceUrl"
                  :size="18"
                />
                <span class="font-medium text-foreground truncate text-[11px]">{{ entry.streamerName }}</span>
              </div>
              <span
                v-if="entry.item.time"
                class="font-mono tabular-nums text-[11px] text-primary shrink-0"
              >
                {{ entry.item.time }}
              </span>
            </div>

            <div class="text-foreground leading-snug break-words">
              {{ entry.item.title || '（未填标题）' }}
            </div>

            <div
              v-if="entry.item.tag"
              class="flex items-center gap-1"
            >
              <Badge
                variant="outline"
                size="xs"
                :style="entry.item.tagColor ? { borderColor: entry.item.tagColor, color: entry.item.tagColor } : undefined"
              >
                {{ entry.item.tag }}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- 视图二：按主播排班矩阵（支持点击单元格代编辑） -->
    <Card
      v-else
      class="overflow-hidden"
    >
      <div class="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead class="min-w-[150px] sticky left-0 bg-card z-10">主播</TableHead>
              <TableHead
                v-for="(date, idx) in weekDates"
                :key="idx"
                class="min-w-[130px]"
              >
                <div class="flex items-center gap-1.5">
                  <span>{{ WEEKDAY_LABELS[idx] }}</span>
                  <span class="text-[11px] text-muted-foreground font-mono">{{ format(date, 'MM/dd') }}</span>
                </div>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow
              v-for="row in data.streamers"
              :key="row.streamer.id"
            >
              <TableCell class="align-top sticky left-0 bg-card z-10">
                <div class="flex items-center gap-2">
                  <OrgUserAvatar
                    :face-url="row.streamer.faceUrl"
                    :size="28"
                  />
                  <div class="min-w-0 space-y-0.5">
                    <div class="font-medium text-foreground truncate max-w-[110px]">
                      {{ row.streamer.name }}
                    </div>
                    <div class="flex items-center gap-1 flex-wrap">
                      <Badge
                        v-if="row.groupName"
                        variant="outline"
                        size="xs"
                      >
                        {{ row.groupName }}
                      </Badge>
                      <Badge
                        v-if="row.allowScheduleManage"
                        variant="secondary"
                        size="xs"
                      >
                        可代编
                      </Badge>
                    </div>
                  </div>
                </div>
              </TableCell>

              <TableCell
                v-for="d in 7"
                :key="d"
                class="align-top p-2"
              >
                <div
                  class="min-h-14 rounded-md p-1.5 space-y-1 transition-colors border border-transparent"
                  :class="
                    ctx.canManageSchedule.value && row.allowScheduleManage
                      ? 'hover:border-primary/40 hover:bg-muted/30 cursor-pointer group'
                      : ''
                  "
                  @click="openDayEditor(row, d - 1)"
                >
                  <div
                    v-for="(it, i) in row.days[d - 1]"
                    :key="i"
                    class="p-1.5 rounded bg-muted/40 border border-border/50 space-y-0.5"
                  >
                    <div class="flex-between gap-1 text-[11px]">
                      <span
                        v-if="it.time"
                        class="font-mono text-primary"
                      >
                        {{ it.time }}
                      </span>
                      <span
                        v-if="it.tag"
                        class="text-[10px] text-muted-foreground truncate"
                      >
                        {{ it.tag }}
                      </span>
                    </div>
                    <div class="text-[11px] text-foreground leading-snug break-words">
                      {{ it.title || '（无标题）' }}
                    </div>
                  </div>

                  <div
                    v-if="(row.days[d - 1]?.length ?? 0) === 0 && ctx.canManageSchedule.value && row.allowScheduleManage"
                    class="h-10 flex-center text-[11px] text-muted-foreground/50 opacity-0 group-hover:opacity-100 transition-opacity gap-1"
                  >
                    <Pencil class="size-3" />
                    添加
                  </div>
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </Card>

    <!-- 代编辑单日日程弹窗 -->
    <Dialog
      :open="!!editRow"
      @update:open="(v) => { if (!v) editRow = null }"
    >
      <DialogContent class="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle class="flex items-center gap-1.5">
            <CalendarDays class="size-4 text-primary" />
            编辑日程 · {{ editRow?.streamer.name }}（{{ WEEKDAY_LABELS[editDayIndex] }} {{ format(weekDates[editDayIndex], 'MM/dd') }}）
          </DialogTitle>
        </DialogHeader>

        <div class="space-y-3 py-1">
          <div
            v-if="editItems.length === 0"
            class="py-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-md"
          >
            当日已清空，保存后将移除该日排班。
          </div>

          <div
            v-for="(item, idx) in editItems"
            :key="idx"
            class="p-3 rounded-md border border-border/80 bg-muted/20 space-y-2.5"
          >
            <div class="flex-between gap-2">
              <span class="text-[11px] font-medium text-muted-foreground">行程 {{ idx + 1 }}</span>
              <Button
                size="icon-xs"
                variant="ghost"
                class="text-destructive hover:bg-destructive/10"
                aria-label="删除行程"
                @click="removeEditItem(idx)"
              >
                <Trash2 class="size-3.5" />
              </Button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <FormField label="时间 (HH:mm)">
                <Input
                  v-model="item.time"
                  placeholder="20:00"
                  maxlength="5"
                  class="font-mono"
                />
              </FormField>

              <FormField
                label="标签"
                class="sm:col-span-2"
              >
                <Input
                  v-model="item.tag"
                  placeholder="例如：歌回 / 联动 / 游戏"
                  maxlength="10"
                />
              </FormField>
            </div>

            <FormField label="日程内容">
              <Input
                v-model="item.title"
                placeholder="填写直播主题或活动说明"
                maxlength="50"
              />
            </FormField>

            <div class="flex items-center gap-1.5">
              <span class="text-[11px] text-muted-foreground mr-1">标签色</span>
              <button
                v-for="color in TAG_COLORS"
                :key="color"
                type="button"
                class="size-4 rounded-full border-2 cursor-pointer"
                :class="item.tagColor === color ? 'border-foreground scale-110' : 'border-transparent'"
                :style="{ backgroundColor: color }"
                :aria-label="`标签色 ${color}`"
                @click="item.tagColor = color"
              />
            </div>
          </div>

          <Button
            size="xs"
            variant="outline"
            class="w-full gap-1"
            @click="addEditItem"
          >
            <Plus class="size-3.5" />
            添加一条行程
          </Button>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="editRow = null"
          >
            取消
          </Button>
          <Button
            :loading="savingEdit"
            @click="saveDayEdit"
          >
            保存当日日程
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
