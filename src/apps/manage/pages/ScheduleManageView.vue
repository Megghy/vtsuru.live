<script setup lang="ts">
import { addWeeks, getISOWeek, getISOWeeksInYear, getISOWeekYear } from 'date-fns'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import type { ResponseScheduleDayModel, ResponseScheduleModel } from '@/api/generated/model'
import { FunctionTypes } from '@/api/generated/model'
import { getApiScheduleGet } from '@/api/generated/schedule/schedule'
import FanScheduleCalendarStrip from '@/apps/manage/components/FanScheduleCalendarStrip.vue'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import ScheduleWeekGrid from '@/apps/manage/components/schedule/ScheduleWeekGrid.vue'
import TemplateManager from '@/apps/manage/pages/settings/TemplateManager.vue'
import ScheduleView from '@/apps/user/pages/ScheduleView.vue'
import AssistantTriggerButton from '@/domains/assistant/components/AssistantTriggerButton.vue'
import { onAssistantProposalExecuted } from '@/domains/assistant/events/assistantEvents'
import BiliLiveReservePanel from '@/domains/live-reserve/BiliLiveReservePanel.vue'
import { getISOWeekStart } from '@/domains/schedule/templates/scheduleTemplateUtils'
import { ScheduleTemplateMap } from '@/domains/templates/templates'
import { SCHEDULE_API_URL } from '@/shared/config'
import { buildUserPublicUrl } from '@/domains/user-page/publicLinks'
import { MotionContentSwap, PageSkeleton } from '@/shared/motion'
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { useMessage } from '@/shared/utils'

import ScheduleWeekDialogs from './schedule-manage/ScheduleWeekDialogs.vue'
import { createEmptyWeek, getAllWeeks, normalizeWeek } from './schedule-manage/scheduleWeekModel'
import { useScheduleReserve } from './schedule-manage/useScheduleReserve'
import { useScheduleWeekDialogs } from './schedule-manage/useScheduleWeekDialogs'

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const currentYear = getISOWeekYear(new Date())
const currentRoute = useRoute()
const routerInstance = useRouter()
const showPosterExportModal = ref(false)
const showTemplateModal = ref(false)

watch(
  () => currentRoute.query.openTemplate,
  (val) => {
    if (val === '1') {
      showTemplateModal.value = true
      const nextQuery = { ...currentRoute.query }
      delete nextQuery.openTemplate
      void routerInstance.replace({ query: nextQuery })
    }
  },
  { immediate: true },
)
const accountInfo = useAccount()
const schedules = ref<ResponseScheduleModel[]>([])
const message = useMessage()

const isLoading = ref(true)
const schedulePageUrl = computed(() => buildUserPublicUrl(accountInfo.value, 'schedule'))
const scheduleSubscribeUrl = computed(() =>
  accountInfo.value?.id ? `${SCHEDULE_API_URL}${accountInfo.value.id}.ics` : '',
)

function sortSchedules(list: ResponseScheduleModel[]) {
  return [...list].toSorted((a, b) => b.year - a.year || b.week - a.week)
}

async function get() {
  isLoading.value = true
  try {
    const data = await getApiScheduleGet({
      id: String(accountInfo.value?.id ?? -1),
    })
    if (data.code !== 200) throw new Error(data.message || '加载失败')
    schedules.value = sortSchedules((data.data ?? []).map((week) => normalizeWeek(week)))
  } catch (error) {
    message.error(error instanceof Error ? `加载失败: ${error.message}` : '加载失败')
    throw error
  } finally {
    isLoading.value = false
  }
}

const isFetching = ref(false)
const workspaceDate = ref(new Date())
const {
  biliReserve,
  refreshingReserve,
  syncingReserve,
  liveRoomUrl,
  loadBiliReserve,
  refreshBiliReserve,
  setBiliReserveAutoSync,
} = useScheduleReserve(accountInfo, message)
const { weekDialogs, onOpenUpdateModal, onOpenCopyModal, onDeleteSchedule, saveSchedule } = useScheduleWeekDialogs({
  currentYear,
  weekdays,
  schedules,
  message,
  isFetching,
  get,
  sortSchedules,
  workspaceDate,
})
const { showAddModal, showBatchAddModal } = weekDialogs
const workspaceYear = computed(() => getISOWeekYear(workspaceDate.value))
const workspaceYears = computed(() =>
  [...new Set([currentYear, currentYear + 1, workspaceYear.value, ...schedules.value.map((s) => s.year)])].toSorted(
    (a, b) => a - b,
  ),
)
const workspaceWeek = computed(() => getISOWeek(workspaceDate.value))
const weekStart = computed(() => getISOWeekStart(workspaceYear.value, workspaceWeek.value))
const activeWeek = computed(() =>
  schedules.value.find((s) => s.year === workspaceYear.value && s.week === workspaceWeek.value),
)
const displayedWeek = computed(() => activeWeek.value ?? createEmptyWeek(workspaceYear.value, workspaceWeek.value))
const activeDays = computed(() => displayedWeek.value.days.filter((day) => day.length).length)
const weekLabel = computed(() => `${workspaceYear.value} 年第 ${workspaceWeek.value} 周`)
const metrics = computed(() => [
  { label: '当前周场次', value: displayedWeek.value.days.reduce((n, day) => n + day.length, 0), hint: weekLabel.value },
  { label: '开播天数', value: `${activeDays.value} / 7 天` },
  { label: '休息日', value: `${7 - activeDays.value} 天` },
  {
    label: '已排班周数',
    value: schedules.value.length,
    hint: `模板 · ${(ScheduleTemplateMap[accountInfo.value?.extra?.templateTypes.schedule?.toLowerCase() ?? ''] ?? ScheduleTemplateMap.default).name}`,
  },
])

function saveGridDays(days: ResponseScheduleDayModel[][]) {
  return saveSchedule(null, { ...displayedWeek.value, days })
}

let offAssistantProposal: (() => void) | null = null
onMounted(() => {
  void get()
  loadBiliReserve()
  offAssistantProposal = onAssistantProposalExecuted('schedule', () => {
    void get()
  })
})
onUnmounted(() => {
  offAssistantProposal?.()
})
</script>

<template>
  <div class="space-y-4 w-full">
    <ManagePageHeader
      title="日程表管理"
      subtitle="安排直播预告与周程计划，支持 B 站预约自动同步、多周复制、iCal 日历订阅与自定义展示"
      :function-type="FunctionTypes.Schedule"
      :links="[
        { label: '日程表展示页链接', value: schedulePageUrl, openable: true },
        { label: '订阅链接', value: scheduleSubscribeUrl, description: '通过订阅链接可以订阅日程表到日历软件中' },
      ]"
    >
      <template #action>
        <div class="flex items-center gap-2">
          <AssistantTriggerButton
            size="xs"
            label="AI 排周表"
            tooltip="口述或上传日程截图，让 AI 助手批量排班与改时间"
            prompt="帮我看看这周和下周的直播日程，准备安排或调整一下排班"
          />
          <Button as-child variant="outline" size="xs">
            <RouterLink :to="{ name: 'obs-store-schedule-manage' }">直播日程 OBS 挂件</RouterLink>
          </Button>
          <Button
            size="xs"
            variant="brand"
            @click="showAddModal = true"
          >
            添加周程
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="showBatchAddModal = true"
          >
            批量添加
          </Button>
          <Button
            size="xs"
            variant="outline"
            @click="showTemplateModal = true"
          >
            修改模板
          </Button>
          <Button
            size="xs"
            variant="outline"
            :disabled="!schedules?.length"
            @click="showPosterExportModal = true"
          >
            导出海报
          </Button>
        </div>
      </template>
    </ManagePageHeader>

    <div class="grid grid-cols-2 gap-2 md:grid-cols-4">
      <Card
        v-for="metric in metrics"
        :key="metric.label"
        v-reveal="'pop'"
        class="p-3"
      >
        <div class="text-xs text-muted-foreground">{{ metric.label }}</div>
        <div class="text-xl font-semibold tabular-nums">{{ isLoading ? '…' : metric.value }}</div>
        <div
          v-if="metric.hint"
          class="text-xs text-muted-foreground"
        >
          {{ metric.hint }}
        </div>
      </Card>
    </div>

    <MotionContentSwap
      :swap-key="isLoading && !schedules.length ? 'loading' : 'ready'"
      variant="fade"
    >
      <PageSkeleton
        v-if="isLoading && !schedules.length"
        variant="schedule"
      />
      <section
        v-else
        v-reveal="'section'"
        class="space-y-3"
      >
      <div class="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          @click="workspaceDate = addWeeks(weekStart, -1)"
          >上一周</Button
        >
        <Button
          variant="outline"
          @click="workspaceDate = new Date()"
          >本周</Button
        >
        <Button
          variant="outline"
          @click="workspaceDate = addWeeks(weekStart, 1)"
          >下一周</Button
        >
        <Select
          :model-value="String(workspaceYear)"
          @update:model-value="
            (y) =>
              (workspaceDate = getISOWeekStart(
                Number(y),
                Math.min(workspaceWeek, getISOWeeksInYear(new Date(Number(y), 6, 1))),
              ))
          "
        >
          <SelectTrigger
            class="w-24"
            aria-label="选择年份"
            ><SelectValue
          /></SelectTrigger>
          <SelectContent
            ><SelectItem
              v-for="year in workspaceYears"
              :key="year"
              :value="String(year)"
              >{{ year }} 年</SelectItem
            ></SelectContent
          >
        </Select>
        <Select
          :model-value="String(workspaceWeek)"
          @update:model-value="(w) => (workspaceDate = getISOWeekStart(workspaceYear, Number(w)))"
        >
          <SelectTrigger
            class="w-44"
            aria-label="选择周次"
            ><SelectValue
          /></SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="[index, range] in getAllWeeks(workspaceYear)"
              :key="index"
              :value="String(index + 1)"
              >第 {{ index + 1 }} 周 ({{ range }})</SelectItem
            >
          </SelectContent>
        </Select>
        <template v-if="activeWeek">
          <Button
            variant="outline"
            :disabled="isFetching"
            @click="onOpenUpdateModal(activeWeek)"
            >编辑周程</Button
          >
          <Button
            variant="outline"
            :disabled="isFetching"
            @click="onOpenCopyModal(activeWeek)"
            >复制周程</Button
          >
          <AlertDialog>
            <AlertDialogTrigger as-child
              ><Button
                variant="outline"
                :disabled="isFetching"
                >删除本周</Button
              ></AlertDialogTrigger
            >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>删除 {{ weekLabel }}日程？</AlertDialogTitle>
                <AlertDialogDescription>本周的全部行程将被删除，此操作无法撤销。</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction @click="onDeleteSchedule(activeWeek)">确认删除</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </template>
      </div>
      <ScheduleWeekGrid
        :key="weekLabel + displayedWeek.version"
        :schedule="displayedWeek"
        :start="weekStart"
        :busy="isFetching"
        @save="saveGridDays"
      />
      </section>
    </MotionContentSwap>

    <div v-reveal="'section'">
      <BiliLiveReservePanel
        manage
        :items="biliReserve.items"
        :fetched-at="biliReserve.fetchedAt"
        :interval-minutes="biliReserve.intervalMinutes"
        :live-room-url="liveRoomUrl"
        :auto-sync="biliReserve.syncEnabled"
        :refreshing="refreshingReserve"
        :syncing="syncingReserve"
        @refresh="refreshBiliReserve"
        @update:auto-sync="setBiliReserveAutoSync"
      />
    </div>

    <div v-reveal="'section'">
      <FanScheduleCalendarStrip />
    </div>

    <ScheduleWeekDialogs :dialogs="weekDialogs" />

    <Dialog v-model:open="showTemplateModal">
      <DialogContent class="w-[calc(100%-2rem)] max-w-6xl h-[86dvh] flex flex-col p-4">
        <DialogHeader class="shrink-0">
          <DialogTitle class="text-base">日程表展示模板</DialogTitle>
          <DialogDescription class="text-xs">
            选择公开日程表的展示模板并调整外观参数，实时预览周程排版效果。
          </DialogDescription>
        </DialogHeader>
        <div class="flex-1 min-h-0 overflow-hidden pt-1">
          <TemplateManager
            v-if="showTemplateModal"
            fixed-page="schedule"
            fill-height
          />
        </div>
      </DialogContent>
    </Dialog>

    <Dialog v-model:open="showPosterExportModal">
      <DialogContent class="max-w-5xl max-h-[90vh] flex flex-col p-4">
        <DialogHeader>
          <div class="flex items-center gap-3 pr-6">
            <DialogTitle class="text-base">导出周程海报图</DialogTitle>
            <Button variant="outline" @click="showTemplateModal = true">切换模板</Button>
          </div>
          <DialogDescription class="text-xs">
            直接复用当前选定的公开展示模板渲染，可在上方切换周次并一键保存 2x 高清 PNG 图片
          </DialogDescription>
        </DialogHeader>
        <div class="flex-1 min-h-0 overflow-y-auto scrollbar-thin rounded border border-border/60 p-2 bg-muted/20">
          <ScheduleView
            v-if="showPosterExportModal"
            :user-info="accountInfo"
            :bili-info="undefined"
            :fake-data="schedules ?? []"
          />
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>
