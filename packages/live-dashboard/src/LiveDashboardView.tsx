import { usePlatform } from '@vtsuru/platform'
import {
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  SimpleTooltip,
  StatMetric,
  StatusBadge,
  Switch,
  TooltipProvider,
  cn,
  confirm,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Activity,
  Bookmark,
  CheckCheck,
  Coins,
  Download,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  Gift,
  HelpCircle,
  Layers,
  LayoutGrid,
  MessageSquare,
  MessageSquareHeart,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'

import { BridgeBar } from './BridgeBar'
import { DanmakuStreamPanel } from './DanmakuStreamPanel'
import {
  clearPersistedEvents,
  deletePersistedMarker,
  exportEventsToCsv,
  exportEventsToJson,
  loadPersistedEvents,
  loadPersistedMarkers,
  markEventHighlightedInDb,
  markEventReadInDb,
  savePersistedEvents,
  savePersistedMarker,
  triggerTextDownload,
} from './db'
import { createNextDemoEvent, createSeedDemoEvents } from './demoStream'
import { PanelFrame } from './PanelFrame'
import { RevenuePanel } from './RevenuePanel'
import {
  collapseRepeatedDanmaku,
  computeDanmakuPulse,
  createEventSearchPredicate,
  isQuestionMessage,
} from './search'
import { getToolPanelIcon, ToolPanelBody } from './ToolPanels'
import {
  ALL_PANEL_IDS,
  DEFAULT_DASHBOARD_SETTINGS,
  LAYOUT_PRESETS,
  PANEL_DEFINITIONS,
  type DashboardEvent,
  type DashboardMarker,
  type DashboardSettings,
  type LayoutPresetId,
  type PanelId,
} from './types'

export interface LiveDashboardViewProps {
  roomId?: number
  roomTitle?: string
  isLive?: boolean
  onlineCount?: number
  initialEvents?: DashboardEvent[]
  externalEvents?: DashboardEvent[]
  defaultDemoRunning?: boolean
  className?: string
}

const DSL_EXAMPLES: ReadonlyArray<{ expr: string; label: string }> = [
  { expr: 'type:sc,gift', label: 'SC 或礼物' },
  { expr: 'price:>=100', label: '金额 >= 100' },
  { expr: 'price:30..100', label: '金额 30~100' },
  { expr: 'medal:星海', label: '按粉丝牌' },
  { expr: '-type:enter', label: '排除进房' },
]

export function LiveDashboardView({
  roomId = 10001,
  roomTitle: initialRoomTitle = '晚间歌回与杂谈播控台',
  isLive = false,
  onlineCount: initialOnlineCount = 328,
  initialEvents,
  externalEvents,
  defaultDemoRunning = false,
  className,
}: LiveDashboardViewProps) {
  const platform = usePlatform()
  const bridge = platform.liveBridge
  const canBanUser = Boolean(bridge?.banRoomUser && bridge.getCapabilities().canManageRoom)

  const [settings, setSettings] = useState<DashboardSettings>(DEFAULT_DASHBOARD_SETTINGS)
  const [localEvents, setLocalEvents] = useState<DashboardEvent[]>(
    () => initialEvents ?? createSeedDemoEvents(),
  )
  const [eventStateOverrides, setEventStateOverrides] = useState<
    Record<string, { read?: boolean; highlighted?: boolean }>
  >({})
  const [clearedExternalIds, setClearedExternalIds] = useState<Record<string, true>>({})
  const [markers, setMarkers] = useState<DashboardMarker[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [demoRunning, setDemoRunning] = useState(defaultDemoRunning)
  const [roomTitleOverride, setRoomTitleOverride] = useState<string | null>(null)
  const [onlineCountDelta, setOnlineCountDelta] = useState(0)

  const [markDialogOpen, setMarkDialogOpen] = useState(false)
  const [markLabelDraft, setMarkLabelDraft] = useState('')
  const [markNoteDraft, setMarkNoteDraft] = useState('')
  const [draggingPanel, setDraggingPanel] = useState<PanelId | null>(null)
  const [dragOverPanel, setDragOverPanel] = useState<PanelId | null>(null)

  const demoTickRef = useRef(0)

  const roomTitle = roomTitleOverride ?? initialRoomTitle
  const onlineCount = Math.max(0, initialOnlineCount + onlineCountDelta)

  const events = useMemo(() => {
    const merged: DashboardEvent[] = []
    const seen = new Set<string>()
    for (const item of localEvents) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      const patch = eventStateOverrides[item.id]
      merged.push(patch ? { ...item, ...patch } : item)
    }
    if (externalEvents) {
      for (const item of externalEvents) {
        if (seen.has(item.id) || clearedExternalIds[item.id]) continue
        seen.add(item.id)
        const patch = eventStateOverrides[item.id]
        merged.push(patch ? { ...item, ...patch } : item)
      }
    }
    return merged.slice(-2000)
  }, [clearedExternalIds, eventStateOverrides, externalEvents, localEvents])

  useEffect(() => {
    if (!externalEvents || externalEvents.length === 0 || !settings.persistToDb) return
    void savePersistedEvents(externalEvents)
  }, [externalEvents, settings.persistToDb])

  useEffect(() => {
    let active = true
    const hydrate = async () => {
      try {
        const loadedMarkers = await loadPersistedMarkers()
        if (active && loadedMarkers.length > 0) {
          setMarkers(loadedMarkers)
        }
      } catch {
        // 忽略无 IndexedDB 环境
      }

      if (!initialEvents) {
        try {
          const loadedEvents = await loadPersistedEvents(400)
          if (active && loadedEvents.length > 0) {
            setLocalEvents(loadedEvents)
          }
        } catch {
          // 忽略无 IndexedDB 环境
        }
      }
    }
    void hydrate()

    return () => {
      active = false
    }
  }, [initialEvents])

  useEffect(() => {
    if (!demoRunning) return
    const timer = window.setInterval(() => {
      demoTickRef.current += 1
      const nextEv = createNextDemoEvent(demoTickRef.current)
      setLocalEvents((prev) => [...prev, nextEv].slice(-2000))
      setOnlineCountDelta((prev) => prev + ((demoTickRef.current % 5) - 2))
      if (settings.persistToDb) {
        void savePersistedEvents([nextEv])
      }
    }, 1500)

    return () => window.clearInterval(timer)
  }, [demoRunning, settings.persistToDb])

  const blockedUidSet = useMemo(() => new Set(settings.blockedUids), [settings.blockedUids])

  const searchPredicate = useMemo(() => createEventSearchPredicate(searchQuery), [searchQuery])

  const streamEvents = useMemo(() => {
    const filtered = events.filter((ev) => {
      if (ev.type === 'enter' || ev.type === 'follow' || ev.type === 'like') return false
      if (blockedUidSet.has(ev.uid)) return false
      if (settings.hideRead && ev.read) return false
      if (settings.onlyQuestions && !isQuestionMessage(ev.message)) return false
      return searchPredicate(ev)
    })

    if (settings.collapseRepeats) {
      return collapseRepeatedDanmaku(filtered)
    }

    return filtered.map((ev) => ({
      ...ev,
      repeatCount: 1,
      latestTimestamp: ev.timestamp,
      collapsedIds: [ev.id],
    }))
  }, [
    blockedUidSet,
    events,
    searchPredicate,
    settings.collapseRepeats,
    settings.hideRead,
    settings.onlyQuestions,
  ])

  const interactionEvents = useMemo(
    () =>
      events.filter(
        (ev) =>
          (ev.type === 'enter' || ev.type === 'follow' || ev.type === 'like') &&
          !blockedUidSet.has(ev.uid),
      ),
    [blockedUidSet, events],
  )

  const pulse = useMemo(() => computeDanmakuPulse(events), [events])

  const revenueStats = useMemo(() => {
    let scTotal = 0
    let giftTotal = 0
    let guardTotal = 0
    for (const ev of events) {
      const price = ev.price ?? 0
      if (ev.type === 'sc') scTotal += price
      else if (ev.type === 'gift') giftTotal += price
      else if (ev.type === 'guard') guardTotal += price
    }
    return {
      total: scTotal + giftTotal + guardTotal,
      scTotal,
      giftTotal,
      guardTotal,
    }
  }, [events])

  const orderedActivePanels = useMemo(() => {
    const activeSet = new Set(settings.activePanels)
    const ordered = settings.panelOrder.filter((id) => activeSet.has(id))
    for (const id of settings.activePanels) {
      if (!ordered.includes(id)) ordered.push(id)
    }
    return ordered
  }, [settings.activePanels, settings.panelOrder])

  const handleSelectLayoutPreset = (presetId: LayoutPresetId | null) => {
    if (!presetId) return
    const preset = LAYOUT_PRESETS[presetId]
    setSettings((prev) => ({
      ...prev,
      layoutPreset: presetId,
      activePanels: [...preset.activePanels],
      panelOrder: [...preset.panelOrder],
    }))
    toast.success(`已切换为「${preset.name}」布局`)
  }

  const handleTogglePanel = (panelId: PanelId, enabled: boolean) => {
    setSettings((prev) => {
      const nextActive = enabled
        ? Array.from(new Set([...prev.activePanels, panelId]))
        : prev.activePanels.filter((id) => id !== panelId)
      return { ...prev, activePanels: nextActive }
    })
  }

  const handleMovePanel = useCallback((panelId: PanelId, direction: -1 | 1) => {
    setSettings((prev) => {
      const activeSet = new Set(prev.activePanels)
      const visibleOrder = prev.panelOrder.filter((id) => activeSet.has(id))
      const currentIdx = visibleOrder.indexOf(panelId)
      const targetIdx = currentIdx + direction
      if (currentIdx === -1 || targetIdx < 0 || targetIdx >= visibleOrder.length) return prev

      const targetPanel = visibleOrder[targetIdx]
      if (!targetPanel) return prev

      const nextOrder = [...prev.panelOrder]
      const idxA = nextOrder.indexOf(panelId)
      const idxB = nextOrder.indexOf(targetPanel)
      if (idxA === -1 || idxB === -1) return prev
      nextOrder[idxA] = targetPanel
      nextOrder[idxB] = panelId
      return { ...prev, panelOrder: nextOrder }
    })
  }, [])

  const handleDragStartPanel = useCallback((panelId: PanelId, event: DragEvent<HTMLDivElement>) => {
    setDraggingPanel(panelId)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', panelId)
  }, [])

  const handleDragOverPanel = useCallback((panelId: PanelId) => {
    setDragOverPanel(panelId)
  }, [])

  const handleDropPanel = useCallback(
    (targetPanelId: PanelId) => {
      if (!draggingPanel || draggingPanel === targetPanelId) {
        setDraggingPanel(null)
        setDragOverPanel(null)
        return
      }
      setSettings((prev) => {
        const nextOrder = prev.panelOrder.filter((id) => id !== draggingPanel)
        const targetIdx = nextOrder.indexOf(targetPanelId)
        if (targetIdx === -1) {
          nextOrder.push(draggingPanel)
        } else {
          nextOrder.splice(targetIdx, 0, draggingPanel)
        }
        return { ...prev, panelOrder: nextOrder }
      })
      setDraggingPanel(null)
      setDragOverPanel(null)
    },
    [draggingPanel],
  )

  const handleMarkRead = useCallback(
    (ids: readonly string[], read: boolean) => {
      setEventStateOverrides((prev) => {
        const next = { ...prev }
        for (const id of ids) {
          next[id] = { ...next[id], read }
        }
        return next
      })
      if (settings.persistToDb) {
        void markEventReadInDb(ids, read)
      }
    },
    [settings.persistToDb],
  )

  const handleMarkAllRead = () => {
    const unreadIds = events.filter((ev) => !ev.read).map((ev) => ev.id)
    if (unreadIds.length === 0) {
      toast.info('所有弹幕已为已读状态')
      return
    }
    handleMarkRead(unreadIds, true)
    toast.success(`已将 ${unreadIds.length} 条记录标为已读`)
  }

  const handleCreateMarker = useCallback(
    (label: string, note?: string, linkedEvent?: DashboardEvent) => {
      const marker: DashboardMarker = {
        id: `mark-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: linkedEvent?.timestamp ?? Date.now(),
        label: label.trim() || '!mark 高光时刻',
        note: note?.trim() || linkedEvent?.message,
        eventId: linkedEvent?.id,
        username: linkedEvent?.username,
      }
      setMarkers((prev) => [marker, ...prev])
      void savePersistedMarker(marker)

      if (linkedEvent) {
        setEventStateOverrides((prev) => ({
          ...prev,
          [linkedEvent.id]: { ...prev[linkedEvent.id], highlighted: true },
        }))
        if (settings.persistToDb) {
          void markEventHighlightedInDb(linkedEvent.id, true)
        }
      }
      toast.success(`已打点：${marker.label}`)
    },
    [settings.persistToDb],
  )

  const handleSubmitMarkerDialog = () => {
    handleCreateMarker(markLabelDraft || '!mark 高光时刻', markNoteDraft)
    setMarkLabelDraft('')
    setMarkNoteDraft('')
  }

  const handleDeleteMarker = (id: string) => {
    setMarkers((prev) => prev.filter((item) => item.id !== id))
    void deletePersistedMarker(id)
  }

  const handleBlockUser = (uid: number, username: string) => {
    setSettings((prev) => ({
      ...prev,
      blockedUids: Array.from(new Set([...prev.blockedUids, uid])),
    }))
    toast.info(`已本地屏蔽「${username}」`)
  }

  const handleBanUser = async (uid: number, username: string) => {
    if (!bridge?.banRoomUser) return
    const accepted = await confirm({
      title: `禁言观众「${username}」？`,
      description: '将通过桌面端桥接对 UID ' + uid + ' 执行 1 小时直播间禁言。',
      confirmText: '确认禁言',
      destructive: true,
    })
    if (!accepted) return
    try {
      await bridge.banRoomUser(roomId, uid, 1)
      toast.success(`已禁言「${username}」`)
    } catch {
      toast.error('禁言请求失败')
    }
  }

  const handleClearScreen = () => {
    setLocalEvents([])
    if (externalEvents && externalEvents.length > 0) {
      setClearedExternalIds((prev) => {
        const next = { ...prev }
        for (const item of externalEvents) {
          next[item.id] = true
        }
        return next
      })
    }
    toast.info('已清空当前屏幕显示')
  }

  const handleClearPersisted = async () => {
    const accepted = await confirm({
      title: '清空本地持久化的播控记录？',
      description: '将同时清除浏览器 IndexedDB 中缓存的历史弹幕与当前画面内容。',
      confirmText: '清空记录',
      destructive: true,
    })
    if (!accepted) return
    setLocalEvents([])
    await clearPersistedEvents()
    toast.success('已清空本地历史记录')
  }

  const handleExportJson = () => {
    const content = exportEventsToJson(events, markers)
    triggerTextDownload(
      `vtsuru-dashboard-${dayjs().format('YYYYMMDD-HHmmss')}.json`,
      content,
      'application/json;charset=utf-8',
    )
    toast.success('已导出 JSON 记录')
  }

  const handleExportCsv = () => {
    const content = exportEventsToCsv(events)
    triggerTextDownload(
      `vtsuru-dashboard-${dayjs().format('YYYYMMDD-HHmmss')}.csv`,
      content,
      'text/csv;charset=utf-8',
    )
    toast.success('已导出 CSV 记录')
  }

  const handleLocalDanmakuSent = (message: string) => {
    const nextEv: DashboardEvent = {
      id: `local-${Date.now()}`,
      type: 'danmaku',
      timestamp: Date.now(),
      roomId,
      uid: 0,
      username: '主播',
      isAdmin: true,
      message,
    }
    setLocalEvents((prev) => [...prev, nextEv].slice(-2000))
    if (settings.persistToDb) {
      void savePersistedEvents([nextEv])
    }
  }

  const currentPreset = LAYOUT_PRESETS[settings.layoutPreset]
  const gridColsClass =
    currentPreset.columns === 3 ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1 lg:grid-cols-12'

  const getPanelSpanClass = (panelId: PanelId) => {
    if (panelId === 'danmaku') {
      return currentPreset.columns === 3
        ? 'lg:col-span-5 lg:row-span-2'
        : 'lg:col-span-7 lg:row-span-2'
    }
    if (panelId === 'sc' || panelId === 'gift') {
      return currentPreset.columns === 3 ? 'lg:col-span-4' : 'lg:col-span-5'
    }
    return currentPreset.columns === 3 ? 'lg:col-span-3' : 'lg:col-span-5'
  }

  return (
    <TooltipProvider>
      <div className={cn('flex min-w-0 flex-col gap-3', className)}>
        {/* 顶部状态栏与操作条 */}
        <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <StatusBadge
                tone={isLive ? 'success' : demoRunning ? 'info' : 'neutral'}
                pulse={isLive || demoRunning}
              >
                {isLive ? '直播中' : demoRunning ? '演示流运行中' : '待机监控'}
              </StatusBadge>
              <span className="truncate text-sm font-semibold text-foreground">{roomTitle}</span>
              <Badge variant="outline">房间 {roomId}</Badge>
              <Badge variant="secondary">
                {platform.runtime === 'desktop' ? '桌面端' : 'Web 端'}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={demoRunning ? 'secondary' : 'brand'}
                size="sm"
                onClick={() => {
                  setDemoRunning((prev) => {
                    const next = !prev
                    toast.info(next ? '已启动演示弹幕与礼物模拟流' : '已暂停演示弹幕流')
                    return next
                  })
                }}
              >
                {demoRunning ? <Pause /> : <Play />}
                {demoRunning ? '暂停演示流' : '启动演示流'}
              </Button>

              <Select
                value={settings.layoutPreset}
                onValueChange={(value) => handleSelectLayoutPreset(value as LayoutPresetId | null)}
              >
                <SelectTrigger size="sm">
                  <LayoutGrid className="size-3.5 text-muted-foreground" />
                  <SelectValue placeholder="切换布局预设" />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(LAYOUT_PRESETS) as LayoutPresetId[]).map((presetKey) => (
                    <SelectItem
                      key={presetKey}
                      value={presetKey}
                    >
                      {LAYOUT_PRESETS[presetKey].name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Dialog>
                <DialogTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                    />
                  }
                >
                  <SlidersHorizontal />
                  面板 ({settings.activePanels.length}/13)
                </DialogTrigger>
                <DialogContent className="sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle>播控面板管理</DialogTitle>
                    <DialogDescription>
                      按需开关 13 个功能面板，工作台卡片标题栏支持直接拖动调整位置。
                    </DialogDescription>
                  </DialogHeader>
                  <div className="scrollbar-thin max-h-80 space-y-2 overflow-y-auto pr-1">
                    {ALL_PANEL_IDS.map((panelId) => {
                      const def = PANEL_DEFINITIONS[panelId]
                      const checked = settings.activePanels.includes(panelId)
                      return (
                        <SettingRow
                          key={panelId}
                          variant="compact"
                          title={def.label}
                          description={def.description}
                        >
                          <Switch
                            checked={checked}
                            onCheckedChange={(val) => handleTogglePanel(panelId, val)}
                          />
                        </SettingRow>
                      )
                    })}
                  </div>
                  <DialogFooter showCloseButton />
                </DialogContent>
              </Dialog>

              <Dialog
                open={markDialogOpen}
                onOpenChange={setMarkDialogOpen}
              >
                <DialogTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                    />
                  }
                >
                  <Bookmark />
                  打点 (!mark)
                  {markers.length > 0 && (
                    <Badge
                      variant="secondary"
                      className="tabular-nums"
                    >
                      {markers.length}
                    </Badge>
                  )}
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>高光打点 (!mark)</DialogTitle>
                    <DialogDescription>
                      记录当前时间点并持久化到本地数据库，便于下播后切片定位。
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2.5">
                    <Input
                      value={markLabelDraft}
                      onChange={(event) => setMarkLabelDraft(event.target.value)}
                      placeholder="高光标题，例如：副歌高音 / 经典整活"
                    />
                    <Input
                      value={markNoteDraft}
                      onChange={(event) => setMarkNoteDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') handleSubmitMarkerDialog()
                      }}
                      placeholder="补充备注（可选）"
                    />
                    <Button
                      variant="brand"
                      className="w-full"
                      onClick={handleSubmitMarkerDialog}
                    >
                      <Bookmark />
                      立即记录当前时间点 ({dayjs().format('HH:mm:ss')})
                    </Button>

                    {markers.length > 0 && (
                      <div className="scrollbar-thin max-h-48 space-y-1.5 overflow-y-auto border-t border-border pt-2">
                        {markers.map((marker) => (
                          <div
                            key={marker.id}
                            className="flex-between gap-2 rounded-md border border-border/70 px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                  {dayjs(marker.timestamp).format('HH:mm:ss')}
                                </span>
                                <span className="truncate font-medium text-foreground">
                                  {marker.label}
                                </span>
                              </div>
                              {marker.note && (
                                <div className="truncate text-[11px] text-muted-foreground">
                                  {marker.note}
                                </div>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <CopyButton
                                text={`${dayjs(marker.timestamp).format('HH:mm:ss')} ${marker.label}${marker.note ? ` - ${marker.note}` : ''}`}
                                variant="ghost"
                                iconOnly
                                tooltip="复制打点信息"
                              />
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => handleDeleteMarker(marker.id)}
                                aria-label="删除高光打点"
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                    />
                  }
                >
                  <Download />
                  导出
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={handleExportJson}>
                    <FileJson />
                    导出 JSON（含高光点）
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExportCsv}>
                    <FileSpreadsheet />
                    导出 CSV 表格
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => void handleClearPersisted()}
                  >
                    <Trash2 />
                    清空本地缓存记录
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <StatMetric
              label="在线人数"
              value={onlineCount.toLocaleString()}
              icon={<Users className="size-3.5" />}
              hint={`共收录 ${events.length} 条事件`}
            />
            <StatMetric
              label="弹幕速率"
              value={`${pulse.ratePerMinute} /分`}
              icon={<Activity className="size-3.5" />}
              hint={
                pulse.isSpike
                  ? `较基线突增 ${pulse.spikeRatio}x`
                  : `近 1 分钟 ${pulse.recentCount} 条`
              }
            />
            <StatMetric
              label="本场收益"
              value={`¥${revenueStats.total.toFixed(1)}`}
              icon={<Coins className="size-3.5" />}
              hint={`SC ¥${revenueStats.scTotal.toFixed(0)} · 礼物 ¥${revenueStats.giftTotal.toFixed(0)} · 舰长 ¥${revenueStats.guardTotal.toFixed(0)}`}
            />
            <StatMetric
              label="高光打点"
              value={markers.length}
              icon={<Bookmark className="size-3.5" />}
              hint={`布局：${currentPreset.name}`}
            />
          </div>
        </div>

        {/* 搜索过滤栏 */}
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-border bg-card px-3 py-2">
          <div className="relative flex min-w-[220px] flex-1 items-center gap-1.5">
            <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="高级搜索：type:sc,gift price:>=100 price:30..100 medal:星海 -type:enter"
              className="pl-8 pr-8"
            />
            {searchQuery && (
              <SimpleTooltip content="清空搜索条件">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="absolute right-1"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索条件"
                >
                  <X />
                </Button>
              </SimpleTooltip>
            )}
          </div>

          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                />
              }
            >
              <HelpCircle />
              语法
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-80"
            >
              <PopoverHeader>
                <PopoverTitle>弹幕搜索 DSL 语法</PopoverTitle>
                <PopoverDescription>
                  支持空格 AND、逗号 OR 与前缀 - 取反，点击下方示例快速填入。
                </PopoverDescription>
              </PopoverHeader>
              <div className="flex flex-wrap gap-1.5">
                {DSL_EXAMPLES.map((example) => (
                  <Button
                    key={example.expr}
                    variant="secondary"
                    size="xs"
                    onClick={() =>
                      setSearchQuery((prev) =>
                        prev.trim() ? `${prev.trim()} ${example.expr}` : example.expr,
                      )
                    }
                  >
                    <span className="font-mono">{example.expr}</span>
                    <span className="text-muted-foreground">{example.label}</span>
                  </Button>
                ))}
              </div>
              <div className="space-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
                <div>字段：type / uid / username / message / medal / price</div>
                <div>价格：price:&gt;=100、price:&lt;50、price:30..100</div>
              </div>
            </PopoverContent>
          </Popover>

          <Button
            variant={settings.onlyQuestions ? 'brand' : 'outline'}
            size="sm"
            onClick={() => setSettings((prev) => ({ ...prev, onlyQuestions: !prev.onlyQuestions }))}
          >
            <HelpCircle />
            仅看提问
          </Button>

          <Button
            variant={settings.hideRead ? 'brand' : 'outline'}
            size="sm"
            onClick={() => setSettings((prev) => ({ ...prev, hideRead: !prev.hideRead }))}
          >
            <EyeOff />
            隐藏已读
          </Button>

          <Button
            variant={settings.collapseRepeats ? 'brand' : 'outline'}
            size="sm"
            onClick={() =>
              setSettings((prev) => ({ ...prev, collapseRepeats: !prev.collapseRepeats }))
            }
          >
            <Layers />
            合并刷屏
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkAllRead}
          >
            <CheckCheck />
            全部已读
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleClearScreen}
          >
            <Trash2 />
            清屏
          </Button>

          {settings.blockedUids.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSettings((prev) => ({ ...prev, blockedUids: [] }))
                toast.info('已解除全部本地屏蔽用户')
              }}
            >
              解除屏蔽 ({settings.blockedUids.length})
            </Button>
          )}
        </div>

        {/* 跨宿主平台桥接区 */}
        <BridgeBar
          roomId={roomId}
          roomTitle={roomTitle}
          onRoomTitleChange={setRoomTitleOverride}
          onLocalDanmakuSent={handleLocalDanmakuSent}
          onQuickMark={(label) => handleCreateMarker(label)}
        />

        {/* 多面板工作台 */}
        <div className={cn('grid min-w-0 gap-3', gridColsClass)}>
          {orderedActivePanels.map((panelId, index) => {
            const def = PANEL_DEFINITIONS[panelId]
            const canMoveUp = index > 0
            const canMoveDown = index < orderedActivePanels.length - 1

            if (panelId === 'danmaku') {
              return (
                <PanelFrame
                  key={panelId}
                  panelId={panelId}
                  title={def.label}
                  icon={<MessageSquare className="size-3.5" />}
                  badge={streamEvents.length}
                  canMoveUp={canMoveUp}
                  canMoveDown={canMoveDown}
                  onMoveUp={() => handleMovePanel(panelId, -1)}
                  onMoveDown={() => handleMovePanel(panelId, 1)}
                  onClose={() => handleTogglePanel(panelId, false)}
                  onDragStart={handleDragStartPanel}
                  onDragOver={handleDragOverPanel}
                  onDrop={handleDropPanel}
                  isDragTarget={dragOverPanel === panelId && draggingPanel !== panelId}
                  className={cn('min-h-[460px]', getPanelSpanClass(panelId))}
                  actions={
                    <Button
                      variant={settings.autoScroll ? 'secondary' : 'outline'}
                      size="xs"
                      onClick={() =>
                        setSettings((prev) => ({ ...prev, autoScroll: !prev.autoScroll }))
                      }
                    >
                      {settings.autoScroll ? '跟随底部' : '暂停滚动'}
                    </Button>
                  }
                >
                  <DanmakuStreamPanel
                    events={streamEvents}
                    interactionEvents={interactionEvents}
                    pulse={pulse}
                    autoScroll={settings.autoScroll}
                    showInteractionStrip={settings.showInteractionStrip}
                    canBanUser={canBanUser}
                    onToggleInteractionStrip={() =>
                      setSettings((prev) => ({
                        ...prev,
                        showInteractionStrip: !prev.showInteractionStrip,
                      }))
                    }
                    onMarkRead={handleMarkRead}
                    onMarkHighlight={(ev) =>
                      handleCreateMarker(`!mark ${ev.username}`, ev.message, ev)
                    }
                    onFilterByUser={(uid) => setSearchQuery(`uid:${uid}`)}
                    onBlockUser={handleBlockUser}
                    onBanUser={(uid, username) => void handleBanUser(uid, username)}
                    onApplyKeywordFilter={(word) => setSearchQuery(`message:${word}`)}
                  />
                </PanelFrame>
              )
            }

            if (panelId === 'sc' || panelId === 'gift') {
              const count = events.filter((ev) =>
                panelId === 'sc' ? ev.type === 'sc' || ev.type === 'guard' : ev.type === 'gift',
              ).length
              return (
                <PanelFrame
                  key={panelId}
                  panelId={panelId}
                  title={def.label}
                  icon={
                    panelId === 'sc' ? (
                      <MessageSquareHeart className="size-3.5" />
                    ) : (
                      <Gift className="size-3.5" />
                    )
                  }
                  badge={count}
                  canMoveUp={canMoveUp}
                  canMoveDown={canMoveDown}
                  onMoveUp={() => handleMovePanel(panelId, -1)}
                  onMoveDown={() => handleMovePanel(panelId, 1)}
                  onClose={() => handleTogglePanel(panelId, false)}
                  onDragStart={handleDragStartPanel}
                  onDragOver={handleDragOverPanel}
                  onDrop={handleDropPanel}
                  isDragTarget={dragOverPanel === panelId && draggingPanel !== panelId}
                  className={getPanelSpanClass(panelId)}
                >
                  <RevenuePanel
                    mode={panelId}
                    events={events}
                    sortBy={settings.scGiftSortBy}
                    hideRead={settings.scGiftHideRead}
                    onChangeSortBy={(sortBy) =>
                      setSettings((prev) => ({ ...prev, scGiftSortBy: sortBy }))
                    }
                    onToggleHideRead={() =>
                      setSettings((prev) => ({
                        ...prev,
                        scGiftHideRead: !prev.scGiftHideRead,
                      }))
                    }
                    onMarkRead={handleMarkRead}
                    onMarkAllRead={(ids) => handleMarkRead(ids, true)}
                  />
                </PanelFrame>
              )
            }

            return (
              <PanelFrame
                key={panelId}
                panelId={panelId}
                title={def.label}
                icon={getToolPanelIcon(panelId)}
                canMoveUp={canMoveUp}
                canMoveDown={canMoveDown}
                onMoveUp={() => handleMovePanel(panelId, -1)}
                onMoveDown={() => handleMovePanel(panelId, 1)}
                onClose={() => handleTogglePanel(panelId, false)}
                onDragStart={handleDragStartPanel}
                onDragOver={handleDragOverPanel}
                onDrop={handleDropPanel}
                isDragTarget={dragOverPanel === panelId && draggingPanel !== panelId}
                className={getPanelSpanClass(panelId)}
              >
                <ToolPanelBody
                  panelId={panelId}
                  events={events}
                  onQuickMark={(label, note) => handleCreateMarker(label, note)}
                />
              </PanelFrame>
            )
          })}
        </div>
      </div>
    </TooltipProvider>
  )
}
