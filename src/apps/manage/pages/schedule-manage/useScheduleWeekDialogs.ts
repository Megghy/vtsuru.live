import { getISOWeek, getISOWeekYear } from 'date-fns'
import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'

import type { ResponseScheduleDayModel, ResponseScheduleModel } from '@/api/generated/model'
import { postApiScheduleCopy, postApiScheduleDelete, postApiScheduleUpdate } from '@/api/generated/schedule/schedule'
import { getISOWeekStart } from '@/domains/schedule/templates/scheduleTemplateUtils'
import { formatUserError, useMessage } from '@/shared/utils'

import {
  normalizeColor,
  createEmptyDay,
  normalizeWeek,
  cloneWeek,
  createEmptyWeek,
  ensureDayInitialized,
  sanitizeDays,
  getAllWeeks,
} from './scheduleWeekModel'

export function useScheduleWeekDialogs({
  currentYear,
  weekdays,
  schedules,
  message,
  isFetching,
  get,
  sortSchedules,
  workspaceDate,
}: {
  currentYear: number
  weekdays: string[]
  schedules: Ref<ResponseScheduleModel[]>
  message: ReturnType<typeof useMessage>
  isFetching: Ref<boolean>
  workspaceDate: Ref<Date>
  get: () => Promise<void>
  sortSchedules: (list: ResponseScheduleModel[]) => ResponseScheduleModel[]
}) {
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

  async function reloadAfterConflict() {
    scheduleConflict.value = true
    message.warning(
      showUpdateModal.value || showCopyModal.value ? '日程已更新，请加载最新版本后重试' : '日程已更新，正在刷新周历',
    )
    await get()
  }

  async function loadLatestScheduleVersion() {
    await get()
    const latest = schedules.value.find(
      (schedule) =>
        schedule.year === updateScheduleModel.value.year && schedule.week === updateScheduleModel.value.week,
    )
    updateScheduleModel.value = latest
      ? cloneWeek(latest, { resetIds: showCopyModal.value })
      : createEmptyWeek(updateScheduleModel.value.year, updateScheduleModel.value.week)
    ensureDayInitialized(updateScheduleModel.value, Number(selectedDay.value))
    scheduleConflict.value = false
    message.success('已加载最新版本，请重新确认修改')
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
      if (data.code !== 200 || !data.data) return message.error(formatUserError('添加失败', data.message))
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
        message.error(formatUserError('复制失败', response.message))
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
      if (data.code !== 200 || !data.data) return message.error(formatUserError('修改失败', data.message))
      const saved = normalizeWeek(data.data)
      const others = schedules.value.filter((s) => s.year !== saved.year || s.week !== saved.week)
      schedules.value = sortSchedules([...others, saved])
      if (day !== null) {
        const days = [...draft.days]
        days[day] = cloneWeek(saved).days[day]
        updateScheduleModel.value = { ...saved, days }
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
      if (data.code !== 200) return message.error(formatUserError('删除失败', data.message))
      schedules.value = schedules.value.filter((s) => s.year !== schedule.year || s.week !== schedule.week)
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
          message.error(formatUserError(`第 ${week} 周添加失败`, resp.message))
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

  const weekDialogs = {
    showAddModal,
    showCopyModal,
    showUpdateModal,
    showItemTransferModal,
    showBatchAddModal,
    yearOptions,
    weekOptions,
    copyWeekOptions,
    scheduleConflict,
    copyMode,
    selectedScheduleYear,
    selectedScheduleWeek,
    loadLatestScheduleVersion,
    isFetching,
    addSchedule,
    onCopySchedule,
    dayOptions,
    updateScheduleModel,
    selectedDay,
    saveSchedule,
    onOpenItemTransferModal,
    addScheduleItem,
    removeScheduleItem,
    moveScheduleItem,
    itemTransferMode,
    itemTransferTargetDay,
    onConfirmItemTransfer,
    batchAddYear,
    batchAddWeekFrom,
    batchAddWeekTo,
    batchAddDay,
    batchAddItem,
    batchWeekOptions,
    batchDayOptions,
    onBatchAddSchedule,
  }

  return { weekDialogs, onOpenUpdateModal, onOpenCopyModal, onDeleteSchedule, saveSchedule }
}

export type ScheduleWeekDialogsState = ReturnType<typeof useScheduleWeekDialogs>['weekDialogs']
