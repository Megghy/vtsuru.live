<script setup lang="ts">
import { addWeeks, getISOWeek, getISOWeeksInYear, getISOWeekYear } from 'date-fns'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useAccount } from '@/api/account'
import AssistantTriggerButton from '@/apps/assistant/components/AssistantTriggerButton.vue'
import { onAssistantProposalExecuted } from '@/apps/assistant/events/assistantEvents'
import type {
  ResponseBiliLiveReserveModel,
  ResponseScheduleDayModel,
  ResponseScheduleModel,
} from '@/api/generated/model'
import { FunctionTypes } from '@/api/generated/model'
import {
  getApiScheduleBiliReserve,
  getApiScheduleGet,
  postApiScheduleBiliReserveAutoSync,
  postApiScheduleBiliReserveRefresh,
  postApiScheduleCopy,
  postApiScheduleDelete,
  postApiScheduleUpdate,
} from '@/api/generated/schedule/schedule'
import ManagePageHeader from '@/apps/manage/components/ManagePageHeader.vue'
import FanScheduleCalendarStrip from '@/apps/manage/components/FanScheduleCalendarStrip.vue'
import TemplateManager from '@/apps/manage/pages/settings/TemplateManager.vue'
import ScheduleView from '@/apps/user/pages/ScheduleView.vue'
import BiliLiveReservePanel from '@/components/BiliLiveReservePanel.vue'
import ScheduleWeekGrid from '@/apps/manage/components/schedule/ScheduleWeekGrid.vue'
import { getISOWeekStart, getWeekDateRange } from '@/apps/user/pages/scheduleTemplate/scheduleTemplateUtils'
import { ScheduleTemplateMap } from '@/shared/config/templates'
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/shared/ui/alert-dialog'
import { CURRENT_HOST, SCHEDULE_API_URL } from '@/shared/config'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardHeader } from '@/shared/ui/card'
import { ColorPicker } from '@/shared/ui/color-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Separator } from '@/shared/ui/separator'
import { useMessage } from '@/shared/utils'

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
const yearOptions = [
  { label: currentYear.toString(), value: currentYear.toString() },
  { label: (currentYear + 1).toString(), value: (currentYear + 1).toString() },
]

const weekOptions = computed(() => {
  const all = getAllWeeks(Number(selectedScheduleYear.value))
  return all.map((week) => {
    const isExist =
      (schedules.value?.findIndex((s) => s.year === Number(selectedScheduleYear.value) && s.week === week[0] + 1) ??
        -1) > -1
    return {
      label: `${isExist ? '(已安排) ' : ''}第${week[0] + 1}周 (${week[1]})`,
      value: String(week[0] + 1),
      disabled: isExist,
    }
  })
})

const copyWeekOptions = computed(() =>
  getAllWeeks(Number(selectedScheduleYear.value)).map((week) => ({
    label: `${schedules.value.some((s) => s.year === Number(selectedScheduleYear.value) && s.week === week[0] + 1) ? '(已有行程) ' : ''}第${week[0] + 1}周 (${week[1]})`,
    value: String(week[0] + 1),
  })),
)

const dayOptions = computed(() => {
  return weekdays.map((label, index) => {
    const entries = updateScheduleModel.value?.days?.[index] ?? []
    const count = entries.length
    return {
      label: count > 0 ? `${label} (共${count}项)` : label,
      value: String(index),
    }
  })
})

const existTagOptions = computed(() => {
  const colors: { label: string; value: string }[] = []
  const exists = new Set<string>()
  schedules.value?.forEach((s) => {
    s.days.forEach((dayList) => {
      dayList.forEach((item) => {
        const tag = item.tag ?? ''
        const color = normalizeColor(item.tagColor) ?? ''
        if (tag) {
          const key = `${tag}__${color}`
          if (!exists.has(key)) {
            exists.add(key)
            colors.push({ label: tag, value: color })
          }
        }
      })
    })
  })
  return colors
})

function normalizeColor(color: any): string | null {
  if (color == null) return null

  const hslToHex = (hue360: number, s: number, l: number) => {
    const hue = (((hue360 % 360) + 360) % 360) / 360
    const saturation = Math.min(Math.max(s / 100, 0), 1)
    const lightness = Math.min(Math.max(l / 100, 0), 1)

    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1
      if (t > 1) t -= 1
      if (t < 1 / 6) return p + (q - p) * 6 * t
      if (t < 1 / 2) return q
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
      return p
    }

    let r: number, g: number, b: number
    if (saturation === 0) {
      r = g = b = lightness
    } else {
      const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation
      const p = 2 * lightness - q
      r = hue2rgb(p, q, hue + 1 / 3)
      g = hue2rgb(p, q, hue)
      b = hue2rgb(p, q, hue - 1 / 3)
    }

    const toHex = (c: number) => {
      const hex = Math.round(Math.min(Math.max(c, 0), 1) * 255).toString(16)
      return hex.length === 1 ? `0${hex}` : hex
    }

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
  }

  if (typeof color === 'string') {
    const str = color.trim()
    if (str.startsWith('#')) {
      const hex = str.replace('#', '')
      if (hex.length === 3) {
        const r = hex[0]
        const g = hex[1]
        const b = hex[2]
        return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
      }
      if (hex.length >= 6) {
        return `#${hex.substring(0, 6)}`.toUpperCase()
      }
      return str.toUpperCase()
    }

    const hslMatch = str.match(
      /^hsla?\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)%\s*,\s*([+-]?\d+(?:\.\d+)?)%(?:\s*,\s*([+-]?\d+(?:\.\d+)?))?\s*\)$/i,
    )
    if (hslMatch) {
      const hue = Number.parseFloat(hslMatch[1])
      const s = Number.parseFloat(hslMatch[2])
      const l = Number.parseFloat(hslMatch[3])
      return hslToHex(hue, s, l)
    }

    const rgbMatch = str.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([+-]?\d+(?:\.\d+)?))?\s*\)$/i)
    if (rgbMatch) {
      const r = Math.min(255, Math.max(0, Number.parseInt(rgbMatch[1])))
      const g = Math.min(255, Math.max(0, Number.parseInt(rgbMatch[2])))
      const b = Math.min(255, Math.max(0, Number.parseInt(rgbMatch[3])))
      const toHex = (n: number) => n.toString(16).padStart(2, '0')
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
    }

    return str
  }

  if (Array.isArray(color) && color.length >= 3) {
    const [hue, s, l] = color
    return hslToHex(Number(hue), Number(s), Number(l))
  }

  return null
}

function createEmptyDay(): ResponseScheduleDayModel {
  return {
    title: null,
    tag: null,
    tagColor: null,
    time: null,
    id: null,
  }
}

function createEmptyDays(): ResponseScheduleDayModel[][] {
  return Array.from({ length: 7 }, () => [] as ResponseScheduleDayModel[])
}

function normalizeWeek(week?: ResponseScheduleModel): ResponseScheduleModel {
  const normalizedDays = Array.from({ length: 7 }, (_, index) => {
    const list = week?.days?.[index]
    if (!Array.isArray(list)) return [] as ResponseScheduleDayModel[]
    return list.filter(Boolean).map((item) => ({
      title: item?.title ?? null,
      tag: item?.tag ?? null,
      tagColor: normalizeColor(item?.tagColor),
      time: item?.time ?? null,
      id: item?.id ?? null,
    }))
  })

  return {
    year: week?.year ?? getISOWeekYear(new Date()),
    week: week?.week ?? getISOWeek(new Date()),
    version: week?.version ?? '',
    days: normalizedDays,
  }
}

function cloneWeek(week: ResponseScheduleModel, options: { resetIds?: boolean } = {}): ResponseScheduleModel {
  const deepCloned = JSON.parse(JSON.stringify(week))
  const normalized = normalizeWeek(deepCloned)
  return {
    year: normalized.year,
    week: normalized.week,
    version: normalized.version,
    days: normalized.days.map((dayList) =>
      dayList.map((item) => ({
        title: item.title ?? null,
        tag: item.tag ?? null,
        tagColor: normalizeColor(item.tagColor),
        time: item.time ?? null,
        id: options.resetIds ? null : (item.id ?? null),
      })),
    ),
  }
}

function createEmptyWeek(year?: number, week?: number): ResponseScheduleModel {
  return {
    year: year ?? getISOWeekYear(new Date()),
    week: week ?? getISOWeek(new Date()),
    version: '',
    days: createEmptyDays(),
  }
}

function ensureDayInitialized(target: ResponseScheduleModel, dayIndex: number) {
  if (!target.days || !Array.isArray(target.days)) {
    target.days = createEmptyDays()
  }
  if (!Array.isArray(target.days[dayIndex])) {
    target.days[dayIndex] = []
  }
  if (target.days[dayIndex].length === 0) {
    target.days[dayIndex].push(createEmptyDay())
  }
}

function sanitizeDays(days?: ResponseScheduleDayModel[][]): ResponseScheduleDayModel[][] {
  return Array.from({ length: 7 }, (_, index) => {
    const list = days?.[index] ?? []
    return list
      .filter((item) => Boolean(item) && Boolean(item.title?.trim() || item.tag?.trim() || item.time?.trim()))
      .map((item) => ({
        title: item.title?.trim() || null,
        tag: item.tag?.trim() || null,
        tagColor: normalizeColor(item.tagColor),
        time: item.time?.trim() || null,
        id: item.id ?? null,
      }))
  })
}

function getAllWeeks(year: number) {
  return Array.from({ length: getISOWeeksInYear(new Date(year, 6, 1)) }, (_, index): [number, string] =>
    [index, getWeekDateRange(year, index + 1)])
}

const accountInfo = useAccount()
const schedules = ref<ResponseScheduleModel[]>([])
const message = useMessage()

const isLoading = ref(true)
const schedulePageUrl = computed(() =>
  accountInfo.value?.name ? `${CURRENT_HOST}@${accountInfo.value.name}/schedule` : '',
)
const scheduleSubscribeUrl = computed(() =>
  accountInfo.value?.id ? `${SCHEDULE_API_URL}${accountInfo.value.id}.ics` : '',
)

function sortSchedules(list: ResponseScheduleModel[]) {
  return [...list].toSorted((a, b) => b.year - a.year || b.week - a.week)
}

const showUpdateModal = ref(false)
const showAddModal = ref(false)
const showCopyModal = ref(false)
const showBatchAddModal = ref(false)
const updateScheduleModel = ref<ResponseScheduleModel>(createEmptyWeek())
const scheduleConflict = ref(false)
const copyMode = ref<'merge' | 'replace'>('merge')

const selectedDay = ref('0')
const selectedScheduleYear = ref(String(getISOWeekYear(new Date())))
const selectedScheduleWeek = ref(String(getISOWeek(new Date())))

const batchAddYear = ref(String(getISOWeekYear(new Date())))
const batchAddWeekFrom = ref(String(getISOWeek(new Date())))
const batchAddWeekTo = ref(String(getISOWeek(new Date())))
const batchAddDay = ref('0')
const batchAddItem = ref<ResponseScheduleDayModel>(createEmptyDay())

const batchWeekOptions = computed(() => {
  const all = getAllWeeks(Number(batchAddYear.value))
  return all.map((week) => ({
    label: `第${week[0] + 1}周 (${week[1]})`,
    value: String(week[0] + 1),
  }))
})

const batchDayOptions = computed(() =>
  weekdays.map((label, index) => ({
    label,
    value: String(index),
  })),
)

const showItemTransferModal = ref(false)
const itemTransferMode = ref<'copy' | 'move'>('copy')
const itemTransferItemIndex = ref<number | null>(null)
const itemTransferTargetDay = ref('0')

watch(showUpdateModal, (visible) => {
  if (visible) {
    ensureDayInitialized(updateScheduleModel.value, Number(selectedDay.value))
    updateScheduleModel.value.days.forEach((dayList) => {
      dayList.forEach((item) => {
        if (item.tagColor && Array.isArray(item.tagColor)) {
          item.tagColor = normalizeColor(item.tagColor)
        }
      })
    })
  }
})

watch(selectedDay, (value) => {
  ensureDayInitialized(updateScheduleModel.value, Number(value))
})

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

async function reloadAfterConflict() {
  scheduleConflict.value = true
  message.warning(showUpdateModal.value || showCopyModal.value ? '日程已更新，请加载最新版本后重试' : '日程已更新，正在刷新周历')
  await get()
}

async function loadLatestScheduleVersion() {
  await get()
  const latest = schedules.value.find(
    (schedule) => schedule.year === updateScheduleModel.value.year && schedule.week === updateScheduleModel.value.week,
  )
  updateScheduleModel.value = latest
    ? cloneWeek(latest, { resetIds: showCopyModal.value })
    : createEmptyWeek(updateScheduleModel.value.year, updateScheduleModel.value.week)
  ensureDayInitialized(updateScheduleModel.value, Number(selectedDay.value))
  scheduleConflict.value = false
  message.success('已加载最新版本，请重新确认修改')
}

const isFetching = ref(false)
const biliReserve = ref<ResponseBiliLiveReserveModel>({
  items: [],
  fetchedAt: 0,
  intervalMinutes: 15,
  syncEnabled: false,
})
const refreshingReserve = ref(false)
const syncingReserve = ref(false)
const liveRoomUrl = computed(() =>
  accountInfo.value?.biliRoomId ? `https://live.bilibili.com/${accountInfo.value.biliRoomId}` : undefined,
)

async function loadBiliReserve() {
  if (!accountInfo.value?.id) return
  try {
    const response = await getApiScheduleBiliReserve({
      id: String(accountInfo.value.id),
    })
    if (response.code === 200 && response.data) {
      biliReserve.value = response.data
      if (accountInfo.value.settings) {
        accountInfo.value.settings.syncBiliLiveReserveToSchedule = response.data.syncEnabled
      }
    }
  } catch {
    message.error('加载 B 站预约失败')
  }
}

async function refreshBiliReserve() {
  refreshingReserve.value = true
  try {
    const response = await postApiScheduleBiliReserveRefresh()
    if (response.code === 200 && response.data) {
      biliReserve.value = response.data
      message.success('已刷新 B 站预约')
    } else {
      message.error(response.message || '刷新失败')
    }
  } catch {
    message.error('刷新失败')
  } finally {
    refreshingReserve.value = false
  }
}

async function setBiliReserveAutoSync(enable: boolean) {
  syncingReserve.value = true
  try {
    const response = await postApiScheduleBiliReserveAutoSync({
      enable,
    })
    if (response.code === 200 && response.data) {
      biliReserve.value = response.data
      if (accountInfo.value?.settings) {
        accountInfo.value.settings.syncBiliLiveReserveToSchedule = response.data.syncEnabled
      }
      message.success(enable ? '已开启写入日程表' : '已关闭写入日程表')
    } else {
      message.error(response.message || '设置失败')
    }
  } catch {
    message.error('设置失败')
  } finally {
    syncingReserve.value = false
  }
}

async function addSchedule() {
  isFetching.value = true
  const emptyWeek = createEmptyWeek(Number(selectedScheduleYear.value), Number(selectedScheduleWeek.value))
  try {
    const data = await postApiScheduleUpdate({
      year: emptyWeek.year,
      week: emptyWeek.week,
      days: emptyWeek.days as any,
      expectedVersion: '',
    })
    if (data.code === 409) return await reloadAfterConflict()
    if (data.code !== 200 || !data.data) return message.error(`添加失败: ${data.message}`)
    message.success('添加成功')
    showAddModal.value = false
    workspaceDate.value = getISOWeekStart(emptyWeek.year, emptyWeek.week)
    schedules.value = sortSchedules([...schedules.value, normalizeWeek(data.data)])
  } finally {
    isFetching.value = false
  }
}

async function onCopySchedule() {
  isFetching.value = true
  const targetYear = Number(selectedScheduleYear.value)
  const targetWeek = Number(selectedScheduleWeek.value)
  const target = schedules.value.find((s) => s.year === targetYear && s.week === targetWeek)
  try {
    const response = await postApiScheduleCopy({
      sourceYear: updateScheduleModel.value.year,
      sourceWeek: updateScheduleModel.value.week,
      targetYear,
      targetWeek,
      sourceVersion: updateScheduleModel.value.version ?? '',
      targetVersion: target?.version ?? '',
      mode: copyMode.value as any,
    })
    if (response.code === 409) {
      await reloadAfterConflict()
      return
    }
    if (response.code !== 200 || !response.data) {
      message.error(`复制失败: ${response.message}`)
      return
    }
    const copied = normalizeWeek(response.data)
    const index = schedules.value.findIndex((s) => s.year === copied.year && s.week === copied.week)
    if (index >= 0) schedules.value.splice(index, 1, copied)
    else schedules.value.push(copied)
    schedules.value = sortSchedules(schedules.value)
    workspaceDate.value = getISOWeekStart(copied.year, copied.week)
    message.success('复制成功')
    showCopyModal.value = false
  } finally {
    isFetching.value = false
  }
}

async function saveSchedule(day: number | null, draft = updateScheduleModel.value) {
  isFetching.value = true
  try {
    const data = await postApiScheduleUpdate({
      year: draft.year,
      week: draft.week,
      days: sanitizeDays(draft.days),
      ...(day === null ? {} : { day }),
      expectedVersion: draft.version ?? '',
    })
    if (data.code === 409) return await reloadAfterConflict()
    if (data.code !== 200 || !data.data) return message.error(`修改失败: ${data.message}`)
    const saved = normalizeWeek(data.data)
    const others = schedules.value.filter(s => s.year !== saved.year || s.week !== saved.week)
    schedules.value = sortSchedules([...others, saved])
    if (day !== null) {
      updateScheduleModel.value = cloneWeek(saved)
      ensureDayInitialized(updateScheduleModel.value, day)
    }
    message.success('已保存')
  } finally {
    isFetching.value = false
  }
}

async function onDeleteSchedule(schedule: ResponseScheduleModel) {
  isFetching.value = true
  try {
    const data = await postApiScheduleDelete({
      year: schedule.year,
      week: schedule.week,
      expectedVersion: schedule.version ?? '',
    })
    if (data.code === 409) return await reloadAfterConflict()
    if (data.code !== 200) return message.error(`删除失败: ${data.message}`)
    schedules.value = schedules.value.filter(s => s.year !== schedule.year || s.week !== schedule.week)
    message.success('已删除')
  } finally {
    isFetching.value = false
  }
}

function onOpenUpdateModal(schedule: ResponseScheduleModel) {
  scheduleConflict.value = false
  updateScheduleModel.value = cloneWeek(schedule)
  selectedDay.value = '0'
  ensureDayInitialized(updateScheduleModel.value, Number(selectedDay.value))
  showUpdateModal.value = true
}

function onOpenCopyModal(schedule: ResponseScheduleModel) {
  scheduleConflict.value = false
  updateScheduleModel.value = cloneWeek(schedule, { resetIds: true })
  copyMode.value = 'merge'
  selectedDay.value = '0'
  ensureDayInitialized(updateScheduleModel.value, Number(selectedDay.value))
  showCopyModal.value = true
}

const workspaceDate = ref(new Date())
const workspaceYear = computed(() => getISOWeekYear(workspaceDate.value))
const workspaceYears = computed(() => [...new Set([currentYear, currentYear + 1, workspaceYear.value, ...schedules.value.map(s => s.year)])].toSorted((a, b) => a - b))
const workspaceWeek = computed(() => getISOWeek(workspaceDate.value))
const weekStart = computed(() => getISOWeekStart(workspaceYear.value, workspaceWeek.value))
const activeWeek = computed(() => schedules.value.find(s => s.year === workspaceYear.value && s.week === workspaceWeek.value))
const displayedWeek = computed(() => activeWeek.value ?? createEmptyWeek(workspaceYear.value, workspaceWeek.value))
const activeDays = computed(() => displayedWeek.value.days.filter(day => day.length).length)
const weekLabel = computed(() => `${workspaceYear.value} 年第 ${workspaceWeek.value} 周`)
const metrics = computed(() => [
  { label: '当前周场次', value: displayedWeek.value.days.reduce((n, day) => n + day.length, 0), hint: weekLabel.value },
  { label: '开播天数', value: `${activeDays.value} / 7 天` },
  { label: '休息日', value: `${7 - activeDays.value} 天` },
  { label: '已排班周数', value: schedules.value.length, hint: `模板 · ${(ScheduleTemplateMap[accountInfo.value?.extra?.templateTypes.schedule?.toLowerCase() ?? ''] ?? ScheduleTemplateMap.default).name}` },
])

function initializeWorkspaceWeek() {
  selectedScheduleYear.value = String(workspaceYear.value)
  selectedScheduleWeek.value = String(workspaceWeek.value)
  return addSchedule()
}

function saveGridDays(days: ResponseScheduleDayModel[][]) {
  return saveSchedule(null, { ...displayedWeek.value, days })
}

async function onBatchAddSchedule() {
  const year = Number(batchAddYear.value)
  const weekFrom = Number(batchAddWeekFrom.value)
  const weekTo = Number(batchAddWeekTo.value)
  const dayIndex = Number(batchAddDay.value)

  const maxWeeks = getAllWeeks(year).length
  if (weekTo < weekFrom) {
    message.error('结束周不能小于开始周')
    return
  }
  if (weekFrom < 1 || weekTo > maxWeeks) {
    message.error(`周数范围应为 1-${maxWeeks}`)
    return
  }
  if (dayIndex < 0 || dayIndex > 6) {
    message.error('星期范围应为 0-6')
    return
  }

  const fixedItem: ResponseScheduleDayModel = {
    title: batchAddItem.value.title?.trim() || null,
    tag: batchAddItem.value.tag?.trim() || null,
    tagColor: normalizeColor(batchAddItem.value.tagColor),
    time: batchAddItem.value.time?.trim() || null,
    id: null,
  }
  if (!fixedItem.title && !fixedItem.tag && !fixedItem.time) {
    message.error('请至少填写标签/内容/时间其中一项')
    return
  }

  isFetching.value = true
  try {
    for (let week = weekFrom; week <= weekTo; week++) {
      const existing = schedules.value.find((s) => s.year === year && s.week === week)
      const targetWeek = existing ? cloneWeek(existing) : createEmptyWeek(year, week)
      ensureDayInitialized(targetWeek, dayIndex)
      targetWeek.days[dayIndex].push({ ...fixedItem, id: null })

      const sanitizedDays = sanitizeDays(targetWeek.days)
      const resp = await postApiScheduleUpdate({
        year,
        week,
        days: sanitizedDays as any,
        expectedVersion: targetWeek.version ?? '',
      })

      if (resp.code === 409) {
        await reloadAfterConflict()
        return
      }
      if (resp.code !== 200 || !resp.data) {
        message.error(`第${week}周添加失败: ${resp.message}`)
        return
      }

      const normalizedWeek = normalizeWeek(resp.data as ResponseScheduleModel)
      const index = schedules.value.findIndex((s) => s.year === year && s.week === week)
      if (index >= 0) {
        schedules.value.splice(index, 1, normalizedWeek)
      } else {
        schedules.value.push(normalizedWeek)
      }
    }

    schedules.value = sortSchedules(schedules.value)
    workspaceDate.value = getISOWeekStart(year, weekFrom)
    message.success('批量添加完成')
    showBatchAddModal.value = false
  } catch {
    message.error('批量添加失败')
  } finally {
    isFetching.value = false
  }
}

function onOpenItemTransferModal(mode: 'copy' | 'move', itemIndex: number) {
  itemTransferMode.value = mode
  itemTransferItemIndex.value = itemIndex
  itemTransferTargetDay.value = selectedDay.value
  showItemTransferModal.value = true
}

function onConfirmItemTransfer() {
  const itemIndex = itemTransferItemIndex.value
  if (itemIndex === null) return

  const fromDay = Number(selectedDay.value)
  const toDay = Number(itemTransferTargetDay.value)

  if (itemTransferMode.value === 'move' && fromDay === toDay) {
    message.error('移动目标不能是当前星期')
    return
  }

  const fromList = updateScheduleModel.value.days[fromDay]
  const target = fromList?.[itemIndex]
  if (!target) return

  if (!Array.isArray(updateScheduleModel.value.days[toDay])) {
    updateScheduleModel.value.days[toDay] = []
  }
  const toList = updateScheduleModel.value.days[toDay]

  if (itemTransferMode.value === 'copy') {
    toList.push({
      title: target.title ?? null,
      tag: target.tag ?? null,
      tagColor: normalizeColor(target.tagColor),
      time: target.time ?? null,
      id: null,
    })
  } else {
    const [moved] = fromList.splice(itemIndex, 1)
    toList.push(moved)
    if (fromList.length === 0) {
      fromList.push(createEmptyDay())
    }
  }

  showItemTransferModal.value = false
}

function addScheduleItem() {
  ensureDayInitialized(updateScheduleModel.value, Number(selectedDay.value))
  updateScheduleModel.value.days[Number(selectedDay.value)].push(createEmptyDay())
}

function removeScheduleItem(index: number) {
  const dayList = updateScheduleModel.value.days[Number(selectedDay.value)]
  if (dayList && dayList.length > 0) {
    dayList.splice(index, 1)
    if (dayList.length === 0) {
      dayList.push(createEmptyDay())
    }
  }
}

function moveScheduleItem(index: number, direction: 'up' | 'down') {
  const dayList = updateScheduleModel.value.days[Number(selectedDay.value)]
  if (!dayList) return

  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= dayList.length) return

  const temp = dayList[index]
  dayList[index] = dayList[targetIndex]
  dayList[targetIndex] = temp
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
        { label: '日程表展示页链接', value: schedulePageUrl },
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
            display-mode="dock"
          />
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
      <Card v-for="metric in metrics" :key="metric.label" class="p-3">
        <div class="text-xs text-muted-foreground">{{ metric.label }}</div>
        <div class="text-xl font-semibold tabular-nums">{{ isLoading ? '…' : metric.value }}</div>
        <div v-if="metric.hint" class="text-xs text-muted-foreground">{{ metric.hint }}</div>
      </Card>
    </div>

    <div
      v-if="isLoading"
      class="text-center py-20 text-xs text-muted-foreground"
    >
      正在加载日程表…
    </div>
    <section v-else class="space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" @click="workspaceDate = addWeeks(weekStart, -1)">上一周</Button>
        <Button variant="outline" @click="workspaceDate = new Date()">本周</Button>
        <Button variant="outline" @click="workspaceDate = addWeeks(weekStart, 1)">下一周</Button>
        <Select :model-value="String(workspaceYear)" @update:model-value="y => workspaceDate = getISOWeekStart(Number(y), Math.min(workspaceWeek, getISOWeeksInYear(new Date(Number(y), 6, 1))))">
          <SelectTrigger class="w-24" aria-label="选择年份"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem v-for="year in workspaceYears" :key="year" :value="String(year)">{{ year }} 年</SelectItem></SelectContent>
        </Select>
        <Select :model-value="String(workspaceWeek)" @update:model-value="w => workspaceDate = getISOWeekStart(workspaceYear, Number(w))">
          <SelectTrigger class="w-44" aria-label="选择周次"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem v-for="[index, range] in getAllWeeks(workspaceYear)" :key="index" :value="String(index + 1)">第 {{ index + 1 }} 周 ({{ range }})</SelectItem>
          </SelectContent>
        </Select>
        <template v-if="activeWeek">
          <Button variant="outline" :disabled="isFetching" @click="onOpenUpdateModal(activeWeek)">编辑周程</Button>
          <Button variant="outline" :disabled="isFetching" @click="onOpenCopyModal(activeWeek)">复制周程</Button>
          <AlertDialog>
            <AlertDialogTrigger as-child><Button variant="outline" :disabled="isFetching">删除本周</Button></AlertDialogTrigger>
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
        <Button v-else :disabled="isFetching" @click="initializeWorkspaceWeek">初始化本周日程</Button>
      </div>
      <ScheduleWeekGrid :key="weekLabel + displayedWeek.version" :schedule="displayedWeek" :start="weekStart" :busy="isFetching" @save="saveGridDays" />
    </section>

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

    <FanScheduleCalendarStrip />

    <!-- 添加周程弹窗 -->
    <Dialog v-model:open="showAddModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base"> 添加周程 </DialogTitle>
          <DialogDescription class="text-xs"> 选择年份和未安排的周次以创建新的一周行程表。 </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <FormField label="年份">
            <Select v-model="selectedScheduleYear">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="y in yearOptions"
                  :key="y.value"
                  :value="y.value"
                >
                  {{ y.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="第几周">
            <Select v-model="selectedScheduleWeek">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="w in weekOptions"
                  :key="w.value"
                  :value="w.value"
                  :disabled="w.disabled"
                >
                  {{ w.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showAddModal = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :loading="isFetching"
            @click="addSchedule"
          >
            添加
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 复制周程弹窗 -->
    <Dialog v-model:open="showCopyModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base"> 复制周程 </DialogTitle>
          <DialogDescription class="text-xs"> 只复制手工行程，B 站同步预约不受影响。 </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2">
          <Alert size="sm" v-if="scheduleConflict" variant="destructive">
            <AlertDescription class="flex-between">
              <span>源周或目标周已更新，请加载最新版本。</span>
              <Button
                size="xs"
                variant="outline"
                @click="loadLatestScheduleVersion"
              >
                加载最新
              </Button>
            </AlertDescription>
          </Alert>

          <FormField label="目标年份">
            <Select v-model="selectedScheduleYear">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="y in yearOptions"
                  :key="y.value"
                  :value="y.value"
                >
                  {{ y.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="目标周">
            <Select v-model="selectedScheduleWeek">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem
                  v-for="w in copyWeekOptions"
                  :key="w.value"
                  :value="w.value"
                >
                  {{ w.label }}
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="复制方式">
            <Select v-model="copyMode">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="merge"> 合并（保留目标周已有行程） </SelectItem>
                <SelectItem value="replace"> 替换手工行程 </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showCopyModal = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :loading="isFetching"
            @click="onCopySchedule"
          >
            确认复制
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 编辑周程弹窗 -->
    <Dialog v-model:open="showUpdateModal">
      <DialogContent class="sm:max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle class="text-base"> 编辑周程项 </DialogTitle>
          <DialogDescription class="text-xs"> 选择星期并为当天安排标签、活动内容与开播时间。 </DialogDescription>
        </DialogHeader>

        <div class="flex-1 overflow-y-auto space-y-3 py-2 -mx-1 pl-1 pr-2">
          <Alert size="sm" v-if="scheduleConflict" variant="destructive">
            <AlertDescription class="flex-between">
              <span>当前草稿已保留，加载最新版本会替换草稿。</span>
              <Button
                size="xs"
                variant="outline"
                @click="loadLatestScheduleVersion"
              >
                加载最新版本
              </Button>
            </AlertDescription>
          </Alert>

          <div class="flex-between gap-3">
            <div class="flex-1">
              <Select v-model="selectedDay">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="d in dayOptions"
                    :key="d.value"
                    :value="d.value"
                  >
                    {{ d.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              size="xs"
              variant="outline"
              @click="addScheduleItem"
            >
              + 添加行程项
            </Button>
          </div>

          <Separator />

          <!-- 当天行程项列表 -->
          <div class="space-y-3">
            <Card
              v-for="(item, itemIndex) in updateScheduleModel.days[Number(selectedDay)]"
              :key="itemIndex"
              class="border-/60"
              :style="{
                borderLeft: item.tagColor ? `4px solid ${item.tagColor}` : undefined,
              }"
            >
              <CardHeader class="p-3 flex-row items-center justify-between">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-semibold">行程 {{ itemIndex + 1 }}</span>
                  <Button
                    v-if="itemIndex > 0"
                    size="icon-xs"
                    variant="ghost"
                    @click="moveScheduleItem(itemIndex, 'up')"
                  >
                    ↑
                  </Button>
                  <Button
                    v-if="itemIndex < updateScheduleModel.days[Number(selectedDay)].length - 1"
                    size="icon-xs"
                    variant="ghost"
                    @click="moveScheduleItem(itemIndex, 'down')"
                  >
                    ↓
                  </Button>
                </div>

                <div class="flex items-center gap-1">
                  <Button
                    size="xs"
                    variant="ghost"
                    @click="onOpenItemTransferModal('copy', itemIndex)"
                  >
                    复制
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    @click="onOpenItemTransferModal('move', itemIndex)"
                  >
                    移动
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    class="text-destructive hover:bg-destructive/10"
                    @click="removeScheduleItem(itemIndex)"
                  >
                    删除
                  </Button>
                </div>
              </CardHeader>

              <CardContent class="p-3 space-y-2.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <Input
                    size="xs"
                    v-model="item.tag"
                    placeholder="标签名称 (如 杂谈)"
                    class="w-36"
                    maxlength="10"
                  />
                  <Input
                    size="xs"
                    v-model="item.title"
                    placeholder="事件内容描述"
                    class="flex-1 min-w-[180px]"
                    maxlength="50"
                  />
                </div>

                <div class="flex items-center gap-2 flex-wrap">
                  <div class="flex items-center gap-1">
                    <span class="text-xs text-muted-foreground">时间:</span>
                    <Input
                      v-model="item.time"
                      type="time"
                      class="w-24"
                    />
                  </div>
                  <div class="flex items-center gap-1">
                    <span class="text-xs text-muted-foreground">颜色:</span>
                    <ColorPicker
                      :value="normalizeColor(item.tagColor)"
                      :swatches="['#18A058', '#2080F0', '#F0A020', '#D03050', '#9333EA', '#14B8A6']"
                      default-value="#2080F0"
                      :show-alpha="false"
                      :modes="['hex']"
                      size="small"
                      @update:value="(val) => (item.tagColor = normalizeColor(val))"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showUpdateModal = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :loading="isFetching"
            @click="saveSchedule(Number(selectedDay))"
          >
            保存当天
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 复制/移动跨星期弹窗 -->
    <Dialog v-model:open="showItemTransferModal">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle class="text-base">
            {{ itemTransferMode === 'copy' ? '复制行程项到其他星期' : '移动行程项到其他星期' }}
          </DialogTitle>
          <DialogDescription class="text-xs">
            {{
              itemTransferMode === 'copy'
                ? '复制会在目标星期新增一条行程项。'
                : '移动会把当前行程项从本星期移到目标星期。'
            }}
          </DialogDescription>
        </DialogHeader>

        <FormField
          label="目标星期"
          class="py-2"
        >
          <Select v-model="itemTransferTargetDay">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="d in batchDayOptions"
                :key="d.value"
                :value="d.value"
              >
                {{ d.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showItemTransferModal = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            @click="onConfirmItemTransfer"
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 批量添加固定行程弹窗 -->
    <Dialog v-model:open="showBatchAddModal">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle class="text-base"> 批量添加固定行程 </DialogTitle>
          <DialogDescription class="text-xs">
            一次性把同一条行程添加到连续周的同一天（不存在的周程会自动创建）。
          </DialogDescription>
        </DialogHeader>

        <div class="space-y-3 py-2 text-xs">
          <div class="grid grid-cols-2 gap-2">
            <FormField
              label="年份"
              class="min-w-0"
            >
              <Select v-model="batchAddYear">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="y in yearOptions"
                    :key="y.value"
                    :value="y.value"
                  >
                    {{ y.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="星期"
              class="min-w-0"
            >
              <Select v-model="batchAddDay">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="d in batchDayOptions"
                    :key="d.value"
                    :value="d.value"
                  >
                    {{ d.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField label="周范围">
            <div class="flex items-center gap-2">
              <Select v-model="batchAddWeekFrom">
                <SelectTrigger class="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="w in batchWeekOptions"
                    :key="w.value"
                    :value="w.value"
                  >
                    {{ w.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <span class="text-muted-foreground">至</span>
              <Select v-model="batchAddWeekTo">
                <SelectTrigger class="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="w in batchWeekOptions"
                    :key="w.value"
                    :value="w.value"
                  >
                    {{ w.label }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </FormField>

          <Separator />

          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <Input
                v-model="batchAddItem.tag"
                placeholder="标签名称"
                class="w-36"
                maxlength="10"
              />
              <Input
                v-model="batchAddItem.title"
                placeholder="事件描述"
                class="flex-1"
                maxlength="50"
              />
            </div>

            <div class="flex items-center gap-3">
              <div class="flex items-center gap-1">
                <span class="text-muted-foreground">时间:</span>
                <Input
                  v-model="batchAddItem.time"
                  type="time"
                  class="w-24"
                />
              </div>
              <div class="flex items-center gap-1">
                <span class="text-muted-foreground">颜色:</span>
                <ColorPicker
                  :value="normalizeColor(batchAddItem.tagColor)"
                  :swatches="['#18A058', '#2080F0', '#F0A020', '#D03050', '#9333EA', '#14B8A6']"
                  default-value="#2080F0"
                  :show-alpha="false"
                  :modes="['hex']"
                  size="small"
                  @update:value="(val) => (batchAddItem.tagColor = normalizeColor(val))"
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            @click="showBatchAddModal = false"
          >
            取消
          </Button>
          <Button
            variant="brand"
            :loading="isFetching"
            @click="onBatchAddSchedule"
          >
            批量添加
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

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
          <DialogTitle class="text-base">导出周程海报图</DialogTitle>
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
