import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiBusinessError, getDefaultApiEndpoints } from '@vtsuru/api'
import type {
  GetApiScheduleBiliReserveParams,
  GetApiScheduleGetParams,
  PostApiScheduleBiliReserveAutoSyncParams,
  PostApiScheduleDeleteParams,
  RequestCopyScheduleModel,
  RequestUpdateScheduleModel,
  ResponseBiliLiveReserveModel,
  ResponseScheduleModel,
} from '@vtsuru/api/generated'
import { getGetApiScheduleIdIcsUrl } from '@vtsuru/api/generated/schedule'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  confirm,
  CopyButton,
  Empty,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  Skeleton,
  StatMetric,
  SurfaceCard,
  Switch,
  toast,
} from '@vtsuru/ui'
import { resolveScheduleTemplate, weekKey } from '@vtsuru/ui/schedule'
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Layers,
  LayoutTemplate,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { AssistantTrigger } from '../../assistant/AssistantHost'
import { studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { getStudioOrigin } from './_helpers'
import {
  AddWeekDialog,
  BatchAddScheduleDialog,
  CopyWeekDialog,
  ScheduleItemDialog,
  type ItemEditorState,
} from './schedule/ScheduleDialogs'
import { ScheduleExportDialog } from './schedule/ScheduleExportDialog'
import { ScheduleTemplateSheet } from './schedule/ScheduleTemplateSheet'
import {
  createDemoBiliReserve,
  createDemoSchedules,
  createEmptyDays,
  formatMonthDay,
  getAllWeeksForYear,
  getCurrentYearAndWeek,
  isSameDay,
  normalizeScheduleWeek,
  offsetYearAndWeek,
  sanitizeScheduleDays,
  WEEKDAYS,
  type BiliLiveReserveState,
  type ScheduleDayItem,
  type ScheduleWeekModel,
} from './schedule/types'

function sortSchedules(list: ScheduleWeekModel[]): ScheduleWeekModel[] {
  return [...list].toSorted((a, b) => b.year - a.year || b.week - a.week)
}

function formatReserveTime(sec: number): string {
  if (!sec) return '-'
  const d = new Date(sec < 1e12 ? sec * 1000 : sec)
  return `${formatMonthDay(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function ScheduleManagePage() {
  const queryClient = useQueryClient()
  const { account, isDemoMode, patchLocalSettings } = useAccount()

  const currentMeta = useMemo(() => getCurrentYearAndWeek(), [])
  const [selectedYear, setSelectedYear] = useState(currentMeta.year)
  const [selectedWeek, setSelectedWeek] = useState(currentMeta.week)

  const [demoSchedules, setDemoSchedules] = useState<ScheduleWeekModel[]>(createDemoSchedules)
  const [demoReserve, setDemoReserve] = useState<BiliLiveReserveState>(createDemoBiliReserve)

  const [saving, setSaving] = useState(false)
  const [refreshingReserve, setRefreshingReserve] = useState(false)
  const [syncingReserve, setSyncingReserve] = useState(false)

  const [itemDialogOpen, setItemDialogOpen] = useState(false)
  const [itemEditorState, setItemEditorState] = useState<ItemEditorState | null>(null)
  const [addWeekOpen, setAddWeekOpen] = useState(false)
  const [copyWeekOpen, setCopyWeekOpen] = useState(false)
  const [batchAddOpen, setBatchAddOpen] = useState(false)
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false)
  const [posterOpen, setPosterOpen] = useState(false)

  const schedulesQuery = useQuery({
    queryKey: ['schedule', 'list', account?.id, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoSchedules
      if (!account?.id) return []
      const list = await studioGet<ResponseScheduleModel[]>('/api/schedule/get', {
        params: { id: String(account.id) } satisfies GetApiScheduleGetParams,
      })
      return sortSchedules((Array.isArray(list) ? list : []).map(normalizeScheduleWeek))
    },
    enabled: Boolean(account?.id || isDemoMode),
    staleTime: 30_000,
  })

  const reserveQuery = useQuery({
    queryKey: ['schedule', 'bili-reserve', account?.id, isDemoMode],
    queryFn: async () => {
      if (isDemoMode) return demoReserve
      if (!account?.id) return createDemoBiliReserve()
      return studioGet<ResponseBiliLiveReserveModel>('/api/schedule/bili-reserve', {
        params: { id: String(account.id) } satisfies GetApiScheduleBiliReserveParams,
      })
    },
    enabled: Boolean(account?.id || isDemoMode),
    staleTime: 30_000,
  })

  const schedules = useMemo(
    () => (isDemoMode ? demoSchedules : (schedulesQuery.data ?? [])),
    [demoSchedules, isDemoMode, schedulesQuery.data],
  )
  const reserveState = isDemoMode
    ? demoReserve
    : (reserveQuery.data ?? {
        items: [],
        fetchedAt: 0,
        intervalMinutes: 15,
        syncEnabled: false,
      })

  const activeSchedule = useMemo(
    () => schedules.find((s) => s.year === selectedYear && s.week === selectedWeek) ?? null,
    [schedules, selectedYear, selectedWeek],
  )

  const yearWeeks = useMemo(() => getAllWeeksForYear(selectedYear), [selectedYear])
  const activeWeekMeta = useMemo(
    () => yearWeeks.find((w) => w.week === selectedWeek) ?? yearWeeks[0],
    [yearWeeks, selectedWeek],
  )

  const existingTags = useMemo(() => {
    const map = new Map<string, string>()
    for (const sch of schedules) {
      for (const dayList of sch.days) {
        for (const item of dayList) {
          const t = item.tag?.trim()
          if (t && !map.has(t)) {
            map.set(t, item.tagColor ?? '#2080F0')
          }
        }
      }
    }
    return Array.from(map.entries()).map(([tag, color]) => ({ tag, color }))
  }, [schedules])

  const publicUrl = `${getStudioOrigin()}/@${encodeURIComponent(account?.name || 'demo')}/schedule`
  const icalUrl = new URL(
    getGetApiScheduleIdIcsUrl(String(account?.id || 10001)),
    getDefaultApiEndpoints().origin,
  ).toString()

  const updateScheduleStore = (nextWeek: ScheduleWeekModel) => {
    if (isDemoMode) {
      setDemoSchedules((prev) => {
        const idx = prev.findIndex((s) => s.year === nextWeek.year && s.week === nextWeek.week)
        const next = [...prev]
        if (idx >= 0) next[idx] = nextWeek
        else next.push(nextWeek)
        return sortSchedules(next)
      })
      return
    }
    queryClient.setQueryData<ScheduleWeekModel[]>(
      ['schedule', 'list', account?.id, isDemoMode],
      (prev = []) => {
        const idx = prev.findIndex((s) => s.year === nextWeek.year && s.week === nextWeek.week)
        const next = [...prev]
        if (idx >= 0) next[idx] = nextWeek
        else next.push(nextWeek)
        return sortSchedules(next)
      },
    )
  }

  const persistWeekDays = async (
    year: number,
    week: number,
    days: ScheduleDayItem[][],
    expectedVersion: string,
  ): Promise<boolean> => {
    const sanitized = sanitizeScheduleDays(days)
    if (isDemoMode) {
      updateScheduleStore({
        year,
        week,
        version: `demo-${Date.now()}`,
        days: sanitized,
      })
      return true
    }
    try {
      const updated = await studioPost<ResponseScheduleModel>('/api/schedule/update', {
        year,
        week,
        days: sanitized,
        expectedVersion,
      } satisfies RequestUpdateScheduleModel)
      updateScheduleStore(normalizeScheduleWeek(updated))
      return true
    } catch (err) {
      if (err instanceof ApiBusinessError && err.code === 409) {
        toast.warning('日程已在其他窗口更新，正在刷新最新版本')
        await queryClient.invalidateQueries({ queryKey: ['schedule', 'list'] })
        return false
      }
      toast.error(err instanceof Error ? err.message : '保存日程失败')
      return false
    }
  }

  const handleSaveItem = async (state: ItemEditorState) => {
    setSaving(true)
    try {
      const baseDays = activeSchedule ? activeSchedule.days.map((d) => [...d]) : createEmptyDays()
      const dayList = baseDays[state.dayIndex] ?? []
      const payloadItem: ScheduleDayItem = {
        id: state.itemIndex !== null ? (dayList[state.itemIndex]?.id ?? null) : null,
        title: state.title || null,
        tag: state.tag || null,
        time: state.time || null,
        tagColor: state.tagColor || null,
      }
      if (state.itemIndex !== null && state.itemIndex >= 0 && state.itemIndex < dayList.length) {
        dayList[state.itemIndex] = payloadItem
      } else {
        dayList.push(payloadItem)
      }
      baseDays[state.dayIndex] = dayList

      const ok = await persistWeekDays(
        selectedYear,
        selectedWeek,
        baseDays,
        activeSchedule?.version ?? '',
      )
      if (ok) {
        setItemDialogOpen(false)
        toast.success(state.itemIndex !== null ? '日程已更新' : '日程项已添加')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteItem = async (dayIndex: number, itemIndex: number) => {
    if (!activeSchedule) return
    const target = activeSchedule.days[dayIndex]?.[itemIndex]
    if (!target) return
    const ok = await confirm({
      title: `删除日程「${target.title || target.tag || '未命名'}」？`,
      description: `${WEEKDAYS[dayIndex] ?? ''} ${target.time ?? ''}`,
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return

    const nextDays = activeSchedule.days.map((list, idx) =>
      idx === dayIndex ? list.filter((_, i) => i !== itemIndex) : [...list],
    )
    const saved = await persistWeekDays(
      selectedYear,
      selectedWeek,
      nextDays,
      activeSchedule.version,
    )
    if (saved) toast.success('已删除日程项')
  }

  const handleMoveItem = async (dayIndex: number, itemIndex: number, dir: 'up' | 'down') => {
    if (!activeSchedule) return
    const dayList = [...(activeSchedule.days[dayIndex] ?? [])]
    const targetIdx = dir === 'up' ? itemIndex - 1 : itemIndex + 1
    if (targetIdx < 0 || targetIdx >= dayList.length) return
    const a = dayList[itemIndex]
    const b = dayList[targetIdx]
    if (!a || !b) return
    dayList[itemIndex] = b
    dayList[targetIdx] = a

    const nextDays = activeSchedule.days.map((list, idx) =>
      idx === dayIndex ? dayList : [...list],
    )
    await persistWeekDays(selectedYear, selectedWeek, nextDays, activeSchedule.version)
  }

  const handleDuplicateNextDay = async (dayIndex: number, item: ScheduleDayItem) => {
    const nextDay = (dayIndex + 1) % 7
    const baseDays = activeSchedule ? activeSchedule.days.map((d) => [...d]) : createEmptyDays()
    baseDays[nextDay] = [...(baseDays[nextDay] ?? []), { ...item, id: null }]
    const saved = await persistWeekDays(
      selectedYear,
      selectedWeek,
      baseDays,
      activeSchedule?.version ?? '',
    )
    if (saved) toast.success(`已复制到${WEEKDAYS[nextDay] ?? '次日'}`)
  }

  const handleCreateWeek = async (year: number, week: number) => {
    setSaving(true)
    try {
      const ok = await persistWeekDays(year, week, createEmptyDays(), '')
      if (ok) {
        setSelectedYear(year)
        setSelectedWeek(week)
        setAddWeekOpen(false)
        toast.success(`已创建 ${year} 年第 ${week} 周程`)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCurrentWeek = async () => {
    if (!activeSchedule) return
    const ok = await confirm({
      title: `删除 ${selectedYear} 年第 ${selectedWeek} 周日程？`,
      description: '将删除本周的全部排班安排，此操作不可撤销。',
      confirmText: '确认删除',
      destructive: true,
    })
    if (!ok) return

    if (isDemoMode) {
      setDemoSchedules((prev) =>
        prev.filter((s) => !(s.year === selectedYear && s.week === selectedWeek)),
      )
      toast.success('已删除本周日程')
      return
    }
    try {
      await studioPost<ResponseScheduleModel>('/api/schedule/delete', undefined, {
        params: {
          year: selectedYear,
          week: selectedWeek,
          expectedVersion: activeSchedule.version ?? '',
        } satisfies PostApiScheduleDeleteParams,
      })
      toast.success('已删除本周日程')
      await queryClient.invalidateQueries({ queryKey: ['schedule', 'list'] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleCopyWeek = async ({
    targetYear,
    targetWeek,
    mode,
  }: {
    targetYear: number
    targetWeek: number
    mode: 'merge' | 'replace'
  }) => {
    if (!activeSchedule) return
    setSaving(true)
    try {
      const target = schedules.find((s) => s.year === targetYear && s.week === targetWeek)
      if (isDemoMode) {
        const clonedDays = activeSchedule.days.map((list) =>
          list.map((item) => ({ ...item, id: null })),
        )
        const mergedDays =
          mode === 'merge' && target
            ? Array.from({ length: 7 }, (_, i) => [
                ...(target.days[i] ?? []),
                ...(clonedDays[i] ?? []),
              ])
            : clonedDays
        updateScheduleStore({
          year: targetYear,
          week: targetWeek,
          version: `demo-${Date.now()}`,
          days: mergedDays,
        })
        setSelectedYear(targetYear)
        setSelectedWeek(targetWeek)
        setCopyWeekOpen(false)
        toast.success(`已复制到 ${targetYear} 年第 ${targetWeek} 周`)
        return
      }
      const copied = await studioPost<ResponseScheduleModel>('/api/schedule/copy', {
        sourceYear: activeSchedule.year,
        sourceWeek: activeSchedule.week,
        targetYear,
        targetWeek,
        sourceVersion: activeSchedule.version ?? '',
        targetVersion: target?.version ?? '',
        mode,
      } satisfies RequestCopyScheduleModel)
      updateScheduleStore(normalizeScheduleWeek(copied))
      setSelectedYear(targetYear)
      setSelectedWeek(targetWeek)
      setCopyWeekOpen(false)
      toast.success(`已复制到 ${targetYear} 年第 ${targetWeek} 周`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '跨周复制失败')
    } finally {
      setSaving(false)
    }
  }

  const handleBatchAdd = async ({
    year,
    weekFrom,
    weekTo,
    dayIndex,
    item,
  }: {
    year: number
    weekFrom: number
    weekTo: number
    dayIndex: number
    item: ScheduleDayItem
  }) => {
    setSaving(true)
    try {
      const weeksToUpdate = Array.from(
        { length: Math.max(0, weekTo - weekFrom + 1) },
        (_, i) => weekFrom + i,
      )
      const results = await Promise.all(
        weeksToUpdate.map((w) => {
          const existing = schedules.find((s) => s.year === year && s.week === w)
          const baseDays = existing ? existing.days.map((d) => [...d]) : createEmptyDays()
          baseDays[dayIndex] = [...(baseDays[dayIndex] ?? []), { ...item, id: null }]
          return persistWeekDays(year, w, baseDays, existing?.version ?? '')
        }),
      )
      if (results.some((ok) => !ok)) return
      setSelectedYear(year)
      setSelectedWeek(weekFrom)
      setBatchAddOpen(false)
      toast.success(`已批量写入第 ${weekFrom} 至第 ${weekTo} 周`)
    } finally {
      setSaving(false)
    }
  }

  const handleRefreshBiliReserve = async () => {
    setRefreshingReserve(true)
    try {
      if (isDemoMode) {
        setDemoReserve((prev) => ({
          ...prev,
          fetchedAt: Math.floor(Date.now() / 1000),
        }))
        toast.success('已刷新 B 站直播预约列表')
        return
      }
      const res = await studioPost<ResponseBiliLiveReserveModel>(
        '/api/schedule/bili-reserve/refresh',
      )
      queryClient.setQueryData(['schedule', 'bili-reserve', account?.id, isDemoMode], res)
      toast.success('已刷新 B 站直播预约列表')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '刷新预约失败，请确认 B 站绑定状态')
    } finally {
      setRefreshingReserve(false)
    }
  }

  const handleToggleAutoSync = async (enable: boolean) => {
    setSyncingReserve(true)
    try {
      if (isDemoMode) {
        setDemoReserve((prev) => ({ ...prev, syncEnabled: enable }))
        toast.success(enable ? '已开启预约自动写入日程表' : '已关闭预约自动写入日程表')
        return
      }
      const res = await studioPost<ResponseBiliLiveReserveModel>(
        '/api/schedule/bili-reserve/auto-sync',
        undefined,
        { params: { enable } satisfies PostApiScheduleBiliReserveAutoSyncParams },
      )
      queryClient.setQueryData(['schedule', 'bili-reserve', account?.id, isDemoMode], res)
      toast.success(enable ? '已开启预约自动写入日程表' : '已关闭预约自动写入日程表')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新自动同步失败')
    } finally {
      setSyncingReserve(false)
    }
  }

  const openCreateItem = (dayIndex = 0) => {
    setItemEditorState({
      dayIndex,
      itemIndex: null,
      title: '',
      tag: existingTags[0]?.tag ?? '歌回',
      time: '20:00',
      tagColor: existingTags[0]?.color ?? '#2080F0',
    })
    setItemDialogOpen(true)
  }

  const openEditItem = (dayIndex: number, itemIndex: number, item: ScheduleDayItem) => {
    setItemEditorState({
      dayIndex,
      itemIndex,
      title: item.title ?? '',
      tag: item.tag ?? '',
      time: item.time ?? '20:00',
      tagColor: item.tagColor ?? '#2080F0',
    })
    setItemDialogOpen(true)
  }

  const weekItemCount = useMemo(
    () => (activeSchedule ? activeSchedule.days.reduce((sum, list) => sum + list.length, 0) : 0),
    [activeSchedule],
  )
  const activeDayCount = useMemo(
    () => (activeSchedule ? activeSchedule.days.filter((list) => list.length > 0).length : 0),
    [activeSchedule],
  )

  const stepWeek = (delta: number) => {
    const target = offsetYearAndWeek(selectedYear, selectedWeek, delta)
    setSelectedYear(target.year)
    setSelectedWeek(target.week)
  }

  const isCurrentWeek = selectedYear === currentMeta.year && selectedWeek === currentMeta.week
  const [today] = useState(() => new Date())

  return (
    <div className="space-y-4">
      <PageHeader
        title="日程表管理"
        description="按周编排直播预告计划，支持多周切换、跨周复制、批量添加与 B 站直播预约同步。"
        actions={
          <>
            <AssistantTrigger
              label="AI 排周表"
              docked
              entity={{
                entityType: 'schedule',
                extra: { year: String(selectedYear), week: String(selectedWeek) },
              }}
              prompt={`请查看 ${selectedYear} 年第 ${selectedWeek} 周的直播日程，帮我安排或调整排班。`}
            />
            <CopyButton
              text={publicUrl}
              label="复制公开页"
              toastMessage="日程表公开链接已复制"
            />
            <CopyButton
              text={icalUrl}
              label="复制 iCal 订阅"
              toastMessage="iCal 日历订阅链接已复制"
            />
            <Button
              variant="outline"
              onClick={() => window.open(publicUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="size-3.5" />
              预览公开页
            </Button>
            <Button
              variant="outline"
              disabled={!schedules.length}
              onClick={() => setPosterOpen(true)}
            >
              <Download />
              导出海报
            </Button>
            <Button
              variant="outline"
              onClick={() => setTemplateSheetOpen(true)}
            >
              <LayoutTemplate className="size-3.5" />
              展示模板
            </Button>
            <Button
              variant="outline"
              onClick={() => setBatchAddOpen(true)}
            >
              <Layers className="size-3.5" />
              批量添加
            </Button>
            <Button
              variant="outline"
              onClick={() => setAddWeekOpen(true)}
            >
              <CalendarPlus className="size-3.5" />
              新增周程
            </Button>
            <Button
              variant="brand"
              onClick={() => openCreateItem(0)}
            >
              <Plus className="size-3.5" />
              新增日程
            </Button>
          </>
        }
      />

      {/* 统计与多周切换栏 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="当前周场次"
          value={weekItemCount}
          hint={`${selectedYear} 年第 ${selectedWeek} 周`}
          icon={<CalendarClock className="size-3.5" />}
        />
        <StatMetric
          label="开播天数"
          value={`${activeDayCount} / 7 天`}
        />
        <StatMetric
          label="休息日"
          value={`${7 - activeDayCount} 天`}
        />
        <StatMetric
          label="已排班周数"
          value={schedules.length}
          hint={`模板：${account?.settings.scheduleTemplate || 'default'}`}
        />
      </div>

      {/* 周次切换工具栏 */}
      <SurfaceCard
        padding="sm"
        className="flex-between flex-wrap gap-2.5"
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="上一周"
            onClick={() => stepWeek(-1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant={isCurrentWeek ? 'brand' : 'outline'}
            onClick={() => {
              setSelectedYear(currentMeta.year)
              setSelectedWeek(currentMeta.week)
            }}
          >
            本周
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="下一周"
            onClick={() => stepWeek(1)}
          >
            <ChevronRight className="size-4" />
          </Button>

          <Select
            value={String(selectedYear)}
            onValueChange={(v) => {
              if (!v) return
              const year = Number(v)
              setSelectedYear(year)
              setSelectedWeek((week) => Math.min(week, getAllWeeksForYear(year).length))
            }}
          >
            <SelectTrigger
              className="w-24"
              aria-label="日程年份"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[currentMeta.year - 1, currentMeta.year, currentMeta.year + 1].map((yr) => (
                <SelectItem
                  key={yr}
                  value={String(yr)}
                >
                  {yr}年
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={String(selectedWeek)}
            onValueChange={(v) => {
              if (v) setSelectedWeek(Number(v))
            }}
          >
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearWeeks.map((meta) => {
                const exists = schedules.some(
                  (s) => s.year === selectedYear && s.week === meta.week,
                )
                return (
                  <SelectItem
                    key={meta.week}
                    value={String(meta.week)}
                  >
                    第{meta.week}周 ({meta.rangeLabel}){exists ? ' · 已安排' : ''}
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {activeSchedule ? (
            <>
              <Button
                variant="outline"
                onClick={() => setCopyWeekOpen(true)}
              >
                <Copy className="size-3.5" />
                复制到其他周
              </Button>
              <Button
                variant="ghost"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => void handleDeleteCurrentWeek()}
              >
                <Trash2 className="size-3.5" />
                删除本周
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => void handleCreateWeek(selectedYear, selectedWeek)}
            >
              <CalendarPlus className="size-3.5" />
              初始化本周日程
            </Button>
          )}
        </div>
      </SurfaceCard>

      {/* B 站直播预约同步面板 */}
      <Card>
        <CardHeader className="p-3.5 pb-2 flex-row items-center justify-between space-y-0 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Radio className="size-4 text-brand" />
            <CardTitle className="text-xs font-semibold">B 站直播预约同步</CardTitle>
            <Badge variant="secondary">{reserveState.items.length} 项预约</Badge>
            {reserveState.fetchedAt > 0 ? (
              <span className="text-[11px] text-muted-foreground">
                更新于 {formatReserveTime(reserveState.fetchedAt)}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">自动写入日程表</span>
              <Switch
                checked={reserveState.syncEnabled}
                disabled={syncingReserve}
                onCheckedChange={(checked) => void handleToggleAutoSync(checked)}
              />
            </div>
            <Button
              size="xs"
              variant="outline"
              disabled={refreshingReserve}
              onClick={() => void handleRefreshBiliReserve()}
            >
              <RefreshCw className={`size-3 ${refreshingReserve ? 'animate-spin' : ''}`} />
              刷新预约
            </Button>
          </div>
        </CardHeader>
        {reserveState.items.length > 0 ? (
          <CardContent className="p-3.5 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {reserveState.items.map((item) => (
                <div
                  key={item.sid}
                  className="flex-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-medium text-foreground truncate">{item.title}</div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      预计开播：{formatReserveTime(item.planStart)} · {item.total} 人预约
                    </div>
                  </div>
                  <Badge variant="outline">B 站预约</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        ) : null}
      </Card>

      {/* 7 天网格卡片 */}
      {schedulesQuery.isLoading && !isDemoMode ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton
              key={i}
              className="h-44 w-full rounded-lg"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {WEEKDAYS.map((dayLabel, dayIndex) => {
            const dayItems = activeSchedule?.days[dayIndex] ?? []
            const dayDate = activeWeekMeta
              ? new Date(
                  activeWeekMeta.startDate.getFullYear(),
                  activeWeekMeta.startDate.getMonth(),
                  activeWeekMeta.startDate.getDate() + dayIndex,
                )
              : null
            const isToday = dayDate ? isSameDay(dayDate, today) : false
            const dateStr = activeWeekMeta?.dayLabels[dayIndex] ?? ''

            return (
              <SurfaceCard
                key={dayLabel}
                padding="md"
                className={`flex flex-col gap-3 ${isToday ? 'border-brand/60 bg-brand-soft/15' : ''}`}
              >
                <div className="flex-between border-b border-border/60 pb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-foreground">{dayLabel}</span>
                    {dateStr ? (
                      <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                        {dateStr}
                      </span>
                    ) : null}
                    {isToday ? <Badge variant="brand">今天</Badge> : null}
                    <Badge variant={dayItems.length > 0 ? 'secondary' : 'outline'}>
                      {dayItems.length > 0 ? `${dayItems.length} 场` : '休息'}
                    </Badge>
                  </div>
                  <SimpleTooltip content={`在${dayLabel}新增日程`}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`在${dayLabel}新增日程`}
                      onClick={() => openCreateItem(dayIndex)}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </SimpleTooltip>
                </div>

                {dayItems.length === 0 ? (
                  <Empty
                    title="暂未安排直播"
                    className="py-5"
                  />
                ) : (
                  <div className="space-y-2">
                    {dayItems.map((item, itemIndex) => (
                      <div
                        key={item.id || `${dayIndex}-${itemIndex}`}
                        className="rounded-md border border-border bg-muted/40 p-2.5 space-y-1.5"
                        style={
                          item.tagColor
                            ? { borderLeftWidth: '3px', borderLeftColor: item.tagColor }
                            : undefined
                        }
                      >
                        <div className="flex-between gap-1">
                          <Badge
                            variant="outline"
                            className="font-mono"
                          >
                            {item.time || '--:--'}
                          </Badge>
                          {item.tag ? <Badge variant="secondary">{item.tag}</Badge> : null}
                        </div>
                        <div className="text-xs font-medium text-foreground break-words">
                          {item.title || item.tag || '直播安排'}
                        </div>
                        <div className="flex justify-end gap-0.5 pt-0.5">
                          <SimpleTooltip content="上移">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={itemIndex === 0}
                              aria-label="上移"
                              onClick={() => void handleMoveItem(dayIndex, itemIndex, 'up')}
                            >
                              <ArrowUp className="size-3" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="下移">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={itemIndex === dayItems.length - 1}
                              aria-label="下移"
                              onClick={() => void handleMoveItem(dayIndex, itemIndex, 'down')}
                            >
                              <ArrowDown className="size-3" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="复制到次日">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="复制到次日"
                              onClick={() => void handleDuplicateNextDay(dayIndex, item)}
                            >
                              <Copy className="size-3" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="编辑日程">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="编辑日程"
                              onClick={() => openEditItem(dayIndex, itemIndex, item)}
                            >
                              <Edit3 className="size-3" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="删除日程">
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              aria-label="删除日程"
                              onClick={() => void handleDeleteItem(dayIndex, itemIndex)}
                            >
                              <Trash2 className="size-3 text-destructive" />
                            </Button>
                          </SimpleTooltip>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            )
          })}
        </div>
      )}

      <ScheduleItemDialog
        open={itemDialogOpen}
        onOpenChange={setItemDialogOpen}
        initialState={itemEditorState}
        existingTags={existingTags}
        saving={saving}
        onSubmit={handleSaveItem}
      />

      <AddWeekDialog
        open={addWeekOpen}
        onOpenChange={setAddWeekOpen}
        schedules={schedules}
        saving={saving}
        onCreateWeek={handleCreateWeek}
      />

      <CopyWeekDialog
        open={copyWeekOpen}
        onOpenChange={setCopyWeekOpen}
        sourceWeek={{ year: selectedYear, week: selectedWeek }}
        schedules={schedules}
        saving={saving}
        onCopyWeek={handleCopyWeek}
      />

      <BatchAddScheduleDialog
        open={batchAddOpen}
        onOpenChange={setBatchAddOpen}
        saving={saving}
        onBatchAdd={handleBatchAdd}
      />

      <ScheduleExportDialog
        open={posterOpen}
        onOpenChange={setPosterOpen}
        template={resolveScheduleTemplate(account?.settings.scheduleTemplate)}
        weeks={schedules}
        currentWeek={weekKey({ year: selectedYear, week: selectedWeek })}
        accountId={account?.id}
        name={account?.streamerInfo?.name || account?.name || '演示账号'}
        avatar={account?.faceUrl || ''}
        isDemo={isDemoMode}
      />
      <ScheduleTemplateSheet
        open={templateSheetOpen}
        onOpenChange={setTemplateSheetOpen}
        currentTemplate={account?.settings.scheduleTemplate || 'default'}
        accountId={account?.id}
        name={account?.streamerInfo?.name || account?.name || '演示账号'}
        avatar={account?.faceUrl || ''}
        weeks={schedules}
        currentWeek={weekKey({ year: selectedYear, week: selectedWeek })}
        publicUrl={publicUrl}
        isDemoMode={isDemoMode}
        onSaved={(tpl) => patchLocalSettings('scheduleTemplate', tpl)}
      />
    </div>
  )
}
