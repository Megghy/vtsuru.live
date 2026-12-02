import { usePlatform } from '@vtsuru/platform'
import { TooltipProvider, cn, toast } from '@vtsuru/ui'
import dayjs from 'dayjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { translateText, useLiveEmojis } from './api'
import { BridgeBar } from './BridgeBar'
import { CardGrid } from './cardGrid'
import { DashboardToolbar, type HistoryRangeMode } from './DashboardToolbar'
import { DashboardWorkspace, computeWorkspaceLayoutKey } from './DashboardWorkspace'
import {
  clearPersistedEvents,
  deletePersistedMarker,
  loadPersistedEvents,
  loadPersistedMarkers,
  loadUserNotes,
  markEventHighlightedInDb,
  markEventReadInDb,
  prunePersistedEvents,
  queryPersistedEventsInRange,
  savePersistedEvents,
  savePersistedMarker,
  saveUserNote,
} from './db'
import { createNextDemoEvent, createSeedDemoEvents } from './demoStream'
import { ExportModal } from './ExportModal'
import { FanAlertStrip, FanTodayReminderDialog } from './FanComponents'
import { SaveImageModal, type SaveImageTarget } from './SaveImageModal'
import {
  collapseRepeatedDanmaku,
  computeDanmakuPulse,
  createEventSearchPredicate,
  isQuestionMessage,
} from './search'
import { SettingsDrawer } from './SettingsDrawer'
import { ShortcutsModal } from './ShortcutsModal'
import {
  ALL_PANEL_IDS,
  DEFAULT_DASHBOARD_SETTINGS,
  LAYOUT_PRESETS,
  userKeyOf,
  type DanmakuConnectionInfo,
  type DashboardEvent,
  type DashboardMarker,
  type DashboardSettings,
  type LayoutPresetId,
  type PanelId,
  type SpeechControlActions,
  type SpeechControlState,
  type TranscriptEntry,
  type UserNote,
} from './types'
import { useFanProfiles } from './useFanProfiles'
import { UserMenu } from './UserMenu'

export interface LiveDashboardViewProps {
  roomId?: number
  roomTitle?: string
  isLive?: boolean
  onlineCount?: number
  accountId?: number
  accountName?: string
  biliAuthCode?: string | null
  isDemoMode?: boolean
  initialEvents?: DashboardEvent[]
  externalEvents?: DashboardEvent[]
  defaultDemoRunning?: boolean
  danmakuConnection?: DanmakuConnectionInfo
  speech?: SpeechControlState
  speechActions?: SpeechControlActions
  transcripts?: readonly TranscriptEntry[]
  onNavigateManage?: (path: string) => void
  className?: string
}

const SETTINGS_STORAGE_KEY = 'vtsuru:live-dashboard:settings:v2'

function loadStoredSettings(): DashboardSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_DASHBOARD_SETTINGS
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_DASHBOARD_SETTINGS
    const parsed = JSON.parse(raw) as Partial<DashboardSettings>
    return {
      ...DEFAULT_DASHBOARD_SETTINGS,
      ...parsed,
      activePanels: Array.isArray(parsed.activePanels)
        ? parsed.activePanels.filter((id): id is PanelId => ALL_PANEL_IDS.includes(id))
        : DEFAULT_DASHBOARD_SETTINGS.activePanels,
      panelOrder: Array.isArray(parsed.panelOrder)
        ? [
            ...parsed.panelOrder.filter((id): id is PanelId => ALL_PANEL_IDS.includes(id)),
            ...ALL_PANEL_IDS.filter((id) => !parsed.panelOrder?.includes(id)),
          ]
        : DEFAULT_DASHBOARD_SETTINGS.panelOrder,
      panelSizesByPreset:
        parsed.panelSizesByPreset && typeof parsed.panelSizesByPreset === 'object'
          ? parsed.panelSizesByPreset
          : {},
      blockedUids: Array.isArray(parsed.blockedUids) ? parsed.blockedUids : [],
    }
  } catch {
    return DEFAULT_DASHBOARD_SETTINGS
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

function canTriggerDanmakuMark(
  event: DashboardEvent,
  role: DashboardSettings['danmakuMarkRole'],
): boolean {
  if (role === 'all') return true
  if (role === 'guard') return Boolean(event.isAdmin) || (event.guardLevel ?? 0) > 0
  return Boolean(event.isAdmin)
}

export function LiveDashboardView({
  roomId = 10001,
  roomTitle: initialRoomTitle = '晚间歌回与杂谈播控台',
  isLive = false,
  onlineCount: initialOnlineCount = 328,
  accountId,
  accountName,
  biliAuthCode,
  isDemoMode = false,
  initialEvents,
  externalEvents,
  defaultDemoRunning = false,
  danmakuConnection,
  speech,
  speechActions,
  transcripts,
  onNavigateManage,
  className,
}: LiveDashboardViewProps) {
  const platform = usePlatform()
  const bridge = platform.liveBridge
  const canBanUser = Boolean(bridge?.banRoomUser && bridge.getCapabilities().canManageRoom)

  const [settings, setSettings] = useState<DashboardSettings>(loadStoredSettings)
  const [localEvents, setLocalEvents] = useState<DashboardEvent[]>(
    () => initialEvents ?? (isDemoMode || defaultDemoRunning ? createSeedDemoEvents() : []),
  )
  const [dbEvents, setDbEvents] = useState<DashboardEvent[]>([])
  const [eventStateOverrides, setEventStateOverrides] = useState<
    Record<string, { read?: boolean; highlighted?: boolean }>
  >({})
  const [markers, setMarkers] = useState<DashboardMarker[]>([])
  const [userNotesMap, setUserNotesMap] = useState<Map<string, UserNote>>(() => new Map())
  const [translations, setTranslations] = useState<Map<string, string>>(() => new Map())
  const [blockedUsersMap, setBlockedUsersMap] = useState<Map<number, string>>(() => new Map())

  const [roomTitleOverride, setRoomTitleOverride] = useState<string | null>(null)
  const roomTitle = roomTitleOverride ?? initialRoomTitle
  const [searchQuery, setSearchQuery] = useState('')
  const [demoRunning, setDemoRunning] = useState(defaultDemoRunning)
  const [, setDemoSeq] = useState(100)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const [historyRange, setHistoryRange] = useState<HistoryRangeMode>('session')
  const [historyCustomStart, setHistoryCustomStart] = useState(() =>
    dayjs().subtract(6, 'hour').format('YYYY-MM-DDTHH:mm'),
  )
  const [historyCustomEnd, setHistoryCustomEnd] = useState(() => dayjs().format('YYYY-MM-DDTHH:mm'))
  const [historyLoadedEvents, setHistoryLoadedEvents] = useState<DashboardEvent[] | null>(null)

  const [markerDialogOpen, setMarkerDialogOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [todayReminderOpen, setTodayReminderOpen] = useState(false)
  const [privacyMode, setPrivacyMode] = useState(false)
  const [activeUserEvent, setActiveUserEvent] = useState<DashboardEvent | null>(null)
  const [saveImageTarget, setSaveImageTarget] = useState<SaveImageTarget | null>(null)

  const [cardGrid] = useState(() => new CardGrid(settings.cardSize))
  const [, setCardGridTick] = useState(0)

  const searchInputRef = useRef<HTMLInputElement>(null)
  const persistedIdsRef = useRef<Set<string>>(new Set())
  const processedTriggerIdsRef = useRef<Set<string>>(new Set())
  const cardIngestedIdsRef = useRef<Set<string>>(new Set())
  const reminderShownRef = useRef(false)

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // 忽略存储配额限制
    }
  }, [settings])

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  const fanProfiles = useFanProfiles(isDemoMode)
  const emojis = useLiveEmojis(roomId, isDemoMode)

  useEffect(() => {
    if (fanProfiles.todayReminders.length > 0 && !reminderShownRef.current) {
      reminderShownRef.current = true
      const today = new Date().toISOString().slice(0, 10)
      const dismissed =
        typeof localStorage !== 'undefined' &&
        localStorage.getItem('vtsuru:fan:today-reminder-dismissed') === today
      if (!dismissed) {
        const timer = window.setTimeout(() => setTodayReminderOpen(true), 0)
        return () => window.clearTimeout(timer)
      }
    }
    return undefined
  }, [fanProfiles.todayReminders.length])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          await prunePersistedEvents(168)
          const [loadedEvents, loadedMarkers, loadedNotes] = await Promise.all([
            loadPersistedEvents(Math.min(2000, Math.max(300, settings.historyHours * 120))),
            loadPersistedMarkers(),
            loadUserNotes(),
          ])
          if (!active) return
          const cutoff = Date.now() - settings.historyHours * 3_600_000
          const scoped = loadedEvents.filter((ev) => ev.timestamp >= cutoff)
          for (const ev of scoped) {
            persistedIdsRef.current.add(ev.id)
          }
          setDbEvents(scoped)
          setMarkers(loadedMarkers)
          setUserNotesMap(new Map(loadedNotes.map((n) => [n.userKey, n])))
        } catch {
          // IndexedDB 不可用时保持内存态
        }
      })()
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [settings.historyHours])

  useEffect(() => {
    if (!demoRunning) return
    const timer = window.setInterval(() => {
      setDemoSeq((seq) => {
        const nextEvent = createNextDemoEvent(seq)
        setLocalEvents((prev) => [...prev.slice(-1499), nextEvent])
        return seq + 1
      })
    }, 2400)
    return () => window.clearInterval(timer)
  }, [demoRunning])

  const allEvents = useMemo(() => {
    const merged = new Map<string, DashboardEvent>()
    const sourceList = historyLoadedEvents ?? [
      ...dbEvents,
      ...localEvents,
      ...(externalEvents ?? []),
    ]
    for (const item of sourceList) {
      const override = eventStateOverrides[item.id]
      merged.set(item.id, override ? { ...item, ...override } : item)
    }
    return Array.from(merged.values()).toSorted((a, b) => a.timestamp - b.timestamp)
  }, [dbEvents, eventStateOverrides, externalEvents, historyLoadedEvents, localEvents])

  useEffect(() => {
    if (!settings.persistToDb) return
    const unpersisted: DashboardEvent[] = []
    for (const ev of [...localEvents, ...(externalEvents ?? [])]) {
      if (!persistedIdsRef.current.has(ev.id)) {
        persistedIdsRef.current.add(ev.id)
        unpersisted.push(ev)
      }
    }
    if (unpersisted.length > 0) {
      void savePersistedEvents(unpersisted).catch(() => {})
    }
  }, [externalEvents, localEvents, settings.persistToDb])

  const handleQuickMark = useCallback(
    (
      label: string,
      note?: string,
      source: DashboardMarker['source'] = 'manual',
      username?: string,
    ) => {
      const trimmed = label.trim()
      if (!trimmed) return
      const shouldSaveReplay = settings.autoSaveReplayOnMark && Boolean(bridge?.obsSaveReplayBuffer)
      const marker: DashboardMarker = {
        id: `mark-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        time: Date.now(),
        label: trimmed,
        note: note?.trim() || undefined,
        source,
        username,
        replaySaved: shouldSaveReplay,
      }
      setMarkers((prev) => [marker, ...prev])
      if (settings.persistToDb) {
        void savePersistedMarker(marker).catch(() => {})
      }
      if (shouldSaveReplay) {
        void bridge?.obsSaveReplayBuffer?.().catch(() => {})
      }
      toast.success(`已记录高光打点：${trimmed}`)
    },
    [bridge, settings.autoSaveReplayOnMark, settings.persistToDb],
  )

  useEffect(() => {
    let addedCard = false
    const prefix = settings.danmakuMarkPrefix.trim().toLowerCase()
    for (const ev of allEvents) {
      if (processedTriggerIdsRef.current.has(ev.id)) continue
      processedTriggerIdsRef.current.add(ev.id)

      fanProfiles.evaluateRealtimeTriggers(ev)

      if (ev.type === 'danmaku' && !cardIngestedIdsRef.current.has(ev.id)) {
        cardIngestedIdsRef.current.add(ev.id)
        cardGrid.ingest(ev, {
          autoHide: settings.cardAutoHide,
          autoHideThreshold: settings.cardAutoHideThreshold,
          autoHideSeconds: settings.cardAutoHideSeconds,
        })
        addedCard = true
      }

      if (
        prefix &&
        ev.type === 'danmaku' &&
        ev.message &&
        ev.message.trim().toLowerCase().startsWith(prefix) &&
        canTriggerDanmakuMark(ev, settings.danmakuMarkRole)
      ) {
        const label = ev.message.trim().slice(prefix.length).trim() || `${ev.username} 打点`
        const marker: DashboardMarker = {
          id: `dm-mark-${ev.id}`,
          timestamp: ev.timestamp,
          time: ev.timestamp,
          label,
          note: `弹幕指令触发 · ${ev.username}`,
          source: 'danmaku',
          eventId: ev.id,
          username: ev.username,
        }
        window.setTimeout(() => {
          setMarkers((prev) => (prev.some((m) => m.id === marker.id) ? prev : [marker, ...prev]))
          if (settings.persistToDb) {
            void savePersistedMarker(marker).catch(() => {})
          }
          if (settings.autoSaveReplayOnMark) {
            void bridge?.obsSaveReplayBuffer?.().catch(() => {})
          }
        }, 0)
      }
    }
    if (addedCard) {
      window.setTimeout(() => setCardGridTick((t) => t + 1), 0)
    }
  }, [
    allEvents,
    bridge,
    cardGrid,
    fanProfiles,
    settings.autoSaveReplayOnMark,
    settings.cardAutoHide,
    settings.cardAutoHideSeconds,
    settings.cardAutoHideThreshold,
    settings.danmakuMarkPrefix,
    settings.danmakuMarkRole,
    settings.persistToDb,
  ])

  const blockedSet = useMemo(() => new Set(settings.blockedUids), [settings.blockedUids])

  const unblockedEvents = useMemo(
    () => allEvents.filter((ev) => !blockedSet.has(ev.uid)),
    [allEvents, blockedSet],
  )

  const getUserNoteText = useCallback(
    (ev: DashboardEvent) => userNotesMap.get(userKeyOf(ev))?.note ?? '',
    [userNotesMap],
  )

  const searchPredicate = useMemo(
    () => createEventSearchPredicate(searchQuery, getUserNoteText, nowMs),
    [getUserNoteText, nowMs, searchQuery],
  )

  const danmakuEvents = useMemo(() => {
    const filtered = unblockedEvents.filter((ev) => {
      if (ev.type === 'enter' || ev.type === 'follow' || ev.type === 'like') return false
      if (settings.onlyQuestions && !isQuestionMessage(ev.message ?? '')) return false
      if (settings.hideRead && ev.read) return false
      return searchPredicate(ev)
    })
    return settings.collapseRepeats
      ? collapseRepeatedDanmaku(filtered)
      : filtered.map((ev) => ({
          ...ev,
          repeatCount: 1,
          latestTimestamp: ev.timestamp,
          collapsedIds: [ev.id],
        }))
  }, [
    searchPredicate,
    settings.collapseRepeats,
    settings.hideRead,
    settings.onlyQuestions,
    unblockedEvents,
  ])

  const interactionEvents = useMemo(
    () =>
      unblockedEvents
        .filter((ev) => ev.type === 'enter' || ev.type === 'follow' || ev.type === 'like')
        .filter(searchPredicate),
    [searchPredicate, unblockedEvents],
  )

  const pulse = useMemo(
    () => computeDanmakuPulse(unblockedEvents, { now: nowMs }),
    [nowMs, unblockedEvents],
  )

  const stats = useMemo(() => {
    let scTotal = 0
    let giftTotal = 0
    let guardTotal = 0
    let danmakuCount = 0
    let unreadPaidCount = 0

    for (const ev of unblockedEvents) {
      if (ev.type === 'danmaku') danmakuCount += 1
      if (ev.type === 'sc') {
        scTotal += ev.price ?? 0
        if (!ev.read) unreadPaidCount += 1
      }
      if (ev.type === 'gift') {
        giftTotal += ev.price ?? 0
        if (!ev.read && (ev.price ?? 0) > 0) unreadPaidCount += 1
      }
      if (ev.type === 'guard') {
        guardTotal += ev.price ?? 0
        if (!ev.read) unreadPaidCount += 1
      }
    }

    return {
      danmakuCount,
      unreadPaidCount,
      totalRevenue: Number((scTotal + giftTotal + guardTotal).toFixed(1)),
    }
  }, [unblockedEvents])

  const updateSettings = useCallback(
    (patch: Partial<DashboardSettings>) => {
      if (patch.cardSize !== undefined) {
        cardGrid.resize(patch.cardSize)
        setCardGridTick((t) => t + 1)
      }
      setSettings((prev) => ({ ...prev, ...patch }))
    },
    [cardGrid],
  )

  const applyPreset = useCallback((presetId: LayoutPresetId) => {
    const preset = LAYOUT_PRESETS[presetId]
    setSettings((prev) => ({
      ...prev,
      layoutPreset: presetId,
      columnsOverride: undefined,
      activePanels: [...preset.activePanels],
      panelOrder: [...preset.panelOrder],
    }))
    toast.success(`已切换布局预设：${preset.name}`)
  }, [])

  const togglePanel = useCallback((panelId: PanelId) => {
    setSettings((prev) => {
      const exists = prev.activePanels.includes(panelId)
      const nextActive = exists
        ? prev.activePanels.filter((id) => id !== panelId)
        : [...prev.activePanels, panelId]
      return {
        ...prev,
        activePanels: nextActive.length > 0 ? nextActive : ['danmaku'],
      }
    })
  }, [])

  const movePanel = useCallback((panelId: PanelId, delta: -1 | 1) => {
    setSettings((prev) => {
      const activeSet = new Set(prev.activePanels)
      const orderedActive = prev.panelOrder.filter((id) => activeSet.has(id))
      const index = orderedActive.indexOf(panelId)
      const targetIndex = index + delta
      if (index < 0 || targetIndex < 0 || targetIndex >= orderedActive.length) return prev

      const nextActiveOrder = [...orderedActive]
      const temp = nextActiveOrder[index]!
      nextActiveOrder[index] = nextActiveOrder[targetIndex]!
      nextActiveOrder[targetIndex] = temp

      const nextOrder = [...nextActiveOrder, ...prev.panelOrder.filter((id) => !activeSet.has(id))]
      return { ...prev, panelOrder: nextOrder }
    })
  }, [])

  const reorderPanels = useCallback((sourceId: PanelId, targetId: PanelId) => {
    if (sourceId === targetId) return
    setSettings((prev) => {
      const nextOrder = [...prev.panelOrder]
      const sourceIndex = nextOrder.indexOf(sourceId)
      const targetIndex = nextOrder.indexOf(targetId)
      if (sourceIndex < 0 || targetIndex < 0) return prev
      const [removed] = nextOrder.splice(sourceIndex, 1)
      if (!removed) return prev
      nextOrder.splice(targetIndex, 0, removed)
      return { ...prev, panelOrder: nextOrder }
    })
  }, [])

  const handleMarkRead = useCallback(
    (ids: readonly string[], read: boolean) => {
      if (ids.length === 0) return
      setEventStateOverrides((prev) => {
        const next = { ...prev }
        for (const id of ids) {
          next[id] = { ...next[id], read }
        }
        return next
      })
      if (settings.persistToDb) {
        void markEventReadInDb(ids, read).catch(() => {})
      }
    },
    [settings.persistToDb],
  )

  const handleMarkHighlight = useCallback(
    (event: DashboardEvent) => {
      const nextHighlighted = !event.highlighted
      setEventStateOverrides((prev) => ({
        ...prev,
        [event.id]: { ...prev[event.id], highlighted: nextHighlighted },
      }))
      if (settings.persistToDb) {
        void markEventHighlightedInDb(event.id, nextHighlighted).catch(() => {})
      }
      if (nextHighlighted) {
        handleQuickMark(
          `${event.username}: ${event.message ?? event.type}`,
          undefined,
          'manual',
          event.username,
        )
      }
    },
    [handleQuickMark, settings.persistToDb],
  )

  const handleBlockUser = useCallback((uid: number, username: string) => {
    if (uid <= 0) return
    setBlockedUsersMap((prev) => {
      const next = new Map(prev)
      next.set(uid, username)
      return next
    })
    setSettings((prev) =>
      prev.blockedUids.includes(uid) ? prev : { ...prev, blockedUids: [...prev.blockedUids, uid] },
    )
    toast.info(`已在本场屏蔽 ${username}（UID: ${uid}）`)
  }, [])

  const handleBanUser = useCallback(
    async (uid: number, username: string) => {
      if (!bridge?.banRoomUser || uid <= 0) return
      try {
        await bridge.banRoomUser(roomId, uid, 1)
        handleBlockUser(uid, username)
        toast.success(`已向房间请求禁言 ${username}`)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '禁言请求失败')
      }
    },
    [bridge, handleBlockUser, roomId],
  )

  const handleTranslateEvent = useCallback(
    async (event: DashboardEvent) => {
      const text = event.message?.trim()
      if (!text) return
      if (translations.has(event.id)) {
        setTranslations((prev) => {
          const next = new Map(prev)
          next.delete(event.id)
          return next
        })
        return
      }
      try {
        const translated = await translateText(text, 'zh')
        setTranslations((prev) => {
          const next = new Map(prev)
          next.set(event.id, translated)
          return next
        })
      } catch (err) {
        toast.info(err instanceof Error ? err.message : '翻译服务暂不可用')
      }
    },
    [translations],
  )

  const handleSaveUserNote = useCallback(async (userKey: string, uname: string, note: string) => {
    await saveUserNote(userKey, uname, note)
    setUserNotesMap((prev) => {
      const next = new Map(prev)
      if (!note.trim()) {
        next.delete(userKey)
      } else {
        next.set(userKey, { userKey, uname, note: note.trim(), updatedAt: Date.now() })
      }
      return next
    })
  }, [])

  const handleLoadHistoryRange = useCallback(
    async (range: HistoryRangeMode) => {
      setHistoryRange(range)
      if (range === 'session') {
        setHistoryLoadedEvents(null)
        return
      }
      const now = Date.now()
      const start =
        range === '1h'
          ? now - 3_600_000
          : range === 'today'
            ? dayjs().startOf('day').valueOf()
            : range === '7d'
              ? now - 7 * 86_400_000
              : dayjs(historyCustomStart).valueOf() || 0
      const end = range === 'custom' ? dayjs(historyCustomEnd).valueOf() || now : now
      try {
        const rows = await queryPersistedEventsInRange(start, end, 4000)
        setHistoryLoadedEvents(rows)
        toast.success(`已加载时间范围记录（${rows.length} 条）`)
      } catch {
        toast.error('查询本机历史记录失败')
      }
    },
    [historyCustomEnd, historyCustomStart],
  )

  const handleClearLocalDb = useCallback(async () => {
    await clearPersistedEvents()
    persistedIdsRef.current.clear()
    setDbEvents([])
    setHistoryLoadedEvents(null)
    setHistoryRange('session')
    toast.success('已清空本机历史弹幕数据库')
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
        return
      }
      if (isEditableElement(e.target)) return
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault()
        setShortcutsOpen((v) => !v)
        return
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const lower = e.key.toLowerCase()
        if (lower === 'c') {
          e.preventDefault()
          updateSettings({ cardMode: !settings.cardMode })
          return
        }
        if (lower === 'r') {
          e.preventDefault()
          updateSettings({ hideRead: !settings.hideRead })
          return
        }
        if (lower === 'm') {
          e.preventDefault()
          setMarkerDialogOpen(true)
          return
        }
        const num = Number(e.key)
        if (num >= 1 && num <= 9) {
          const panelId = ALL_PANEL_IDS[num - 1]
          if (panelId) {
            e.preventDefault()
            togglePanel(panelId)
          }
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [settings.cardMode, settings.hideRead, togglePanel, updateSettings])

  const layoutKey = computeWorkspaceLayoutKey(settings)

  const handleLayoutChanged = useCallback((targetKey: string, layout: Record<string, number>) => {
    setSettings((prev) => ({
      ...prev,
      panelSizesByPreset: {
        ...prev.panelSizesByPreset,
        [targetKey]: { ...prev.panelSizesByPreset[targetKey], ...layout },
      },
    }))
  }, [])

  return (
    <TooltipProvider delay={200}>
      <div className={cn('flex h-full min-h-[680px] flex-col gap-2.5', className)}>
        <DashboardToolbar
          roomId={roomId}
          roomTitle={roomTitle}
          isLive={isLive}
          onlineCount={initialOnlineCount}
          demoRunning={demoRunning}
          danmakuCount={stats.danmakuCount}
          totalRevenue={stats.totalRevenue}
          pulse={pulse}
          markers={markers}
          danmakuConnection={danmakuConnection}
          speech={speech}
          speechActions={speechActions}
          searchQuery={searchQuery}
          searchInputRef={searchInputRef}
          settings={settings}
          historyRange={historyRange}
          historyCustomStart={historyCustomStart}
          historyCustomEnd={historyCustomEnd}
          markerDialogOpen={markerDialogOpen}
          privacyMode={privacyMode}
          todayReminderCount={fanProfiles.todayReminders.length}
          onToggleDemo={() => setDemoRunning((v) => !v)}
          onQuickMark={(label, note) => handleQuickMark(label, note, 'manual')}
          onDeleteMarker={(id) => {
            setMarkers((prev) => prev.filter((item) => item.id !== id))
            void deletePersistedMarker(id)
          }}
          onSetMarkerDialogOpen={setMarkerDialogOpen}
          onCaptureLongImage={() => {
            const paid = unblockedEvents.filter((ev) => ev.type === 'sc' || ev.type === 'guard')
            const target = paid.length > 0 ? paid : danmakuEvents
            if (target.length === 0) {
              toast.info('暂无可截图的内容')
              return
            }
            setSaveImageTarget({
              kind: 'long',
              title: paid.length > 0 ? '本场醒目留言与大航海' : '弹幕流长图',
              events: target,
            })
          }}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onSearchChange={setSearchQuery}
          onChangeHistoryCustomStart={setHistoryCustomStart}
          onChangeHistoryCustomEnd={setHistoryCustomEnd}
          onLoadHistoryRange={(range) => void handleLoadHistoryRange(range)}
          onUpdateSettings={updateSettings}
          onSelectPreset={applyPreset}
          onTogglePanel={togglePanel}
          onMarkAllDanmakuRead={() => {
            const unreadIds = danmakuEvents.filter((ev) => !ev.read).map((ev) => ev.id)
            handleMarkRead(unreadIds, true)
            toast.success(`已标记 ${unreadIds.length} 条为已读`)
          }}
          onOpenExportModal={() => setExportOpen(true)}
          onTogglePrivacyMode={() => setPrivacyMode((v) => !v)}
          onOpenTodayReminder={() => setTodayReminderOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        >
          <BridgeBar
            roomId={roomId}
            roomTitle={roomTitle}
            onRoomTitleChange={setRoomTitleOverride}
            onLocalDanmakuSent={(msg) => {
              setLocalEvents((prev) => [
                ...prev,
                {
                  id: `self-${Date.now()}`,
                  key: `self-${Date.now()}`,
                  type: 'danmaku',
                  timestamp: Date.now(),
                  time: Date.now(),
                  uid: accountId ?? 0,
                  username: accountName || '主播本人',
                  message: msg,
                  isAdmin: true,
                },
              ])
            }}
            onQuickMark={(label) => handleQuickMark(label, undefined, 'shortcut')}
          />

          <FanAlertStrip
            alerts={fanProfiles.alerts}
            unsyncedLocalNoteCount={fanProfiles.unsyncedLocalNoteCount}
            syncingNotes={fanProfiles.syncingNotes}
            privacyMode={privacyMode}
            onSyncNotes={() => void fanProfiles.syncLocalNotesToCloud()}
            onDismissAlert={fanProfiles.dismissAlert}
            onOpenAlertUser={(ev) => setActiveUserEvent(ev)}
          />
        </DashboardToolbar>

        <DashboardWorkspace
          settings={settings}
          unblockedEvents={unblockedEvents}
          danmakuEvents={danmakuEvents}
          interactionEvents={interactionEvents}
          pulse={pulse}
          emojis={emojis}
          cardGrid={cardGrid}
          unreadPaidCount={stats.unreadPaidCount}
          accountId={accountId}
          accountName={accountName}
          biliAuthCode={biliAuthCode}
          isDemoMode={isDemoMode}
          canBanUser={canBanUser}
          speechActions={speechActions}
          transcripts={transcripts}
          translations={translations}
          getFanMeta={fanProfiles.getInlineMeta}
          hasUserNote={(ev) => Boolean(userNotesMap.get(userKeyOf(ev))?.note)}
          onUpdateSettings={updateSettings}
          onLayoutChanged={handleLayoutChanged}
          onMovePanel={movePanel}
          onTogglePanel={togglePanel}
          onReorderPanels={reorderPanels}
          onMarkRead={handleMarkRead}
          onMarkHighlight={handleMarkHighlight}
          onQuickMark={handleQuickMark}
          onOpenUserMenu={(ev) => setActiveUserEvent(ev)}
          onFilterByUser={(uid, uname) => setSearchQuery(uid > 0 ? `uid:${uid}` : uname)}
          onBlockUser={handleBlockUser}
          onBanUser={(uid, uname) => void handleBanUser(uid, uname)}
          onTranslateEvent={(ev) => void handleTranslateEvent(ev)}
          onRememberEvent={(ev) => void fanProfiles.rememberEvent(ev)}
          onSaveImage={setSaveImageTarget}
          onHideCardSlot={(slotIdx) => {
            cardGrid.hide(slotIdx)
            setCardGridTick((t) => t + 1)
          }}
          onNavigateManage={onNavigateManage}
        />

        <UserMenu
          event={activeUserEvent}
          fanMeta={activeUserEvent ? fanProfiles.getInlineMeta(activeUserEvent) : null}
          localNote={activeUserEvent ? getUserNoteText(activeUserEvent) : ''}
          isDemoMode={isDemoMode}
          isBlocked={activeUserEvent ? blockedSet.has(activeUserEvent.uid) : false}
          canBanUser={canBanUser}
          privacyMode={privacyMode}
          onClose={() => setActiveUserEvent(null)}
          onSaveNote={handleSaveUserNote}
          onQuickSaveFan={fanProfiles.quickSave}
          onToggleStar={fanProfiles.toggleStar}
          onRememberEvent={fanProfiles.rememberEvent}
          onSummarizeAi={fanProfiles.summarize}
          onFilterByUser={(uid, uname) => setSearchQuery(uid > 0 ? `uid:${uid}` : uname)}
          onToggleRead={handleMarkRead}
          onSaveImage={(ev) => setSaveImageTarget({ kind: 'single', event: ev })}
          onBlockUser={handleBlockUser}
          onBanUser={(uid, uname) => void handleBanUser(uid, uname)}
          onNavigateManage={onNavigateManage}
        />

        <SaveImageModal
          target={saveImageTarget}
          emojis={emojis}
          onClose={() => setSaveImageTarget(null)}
        />

        <ExportModal
          open={exportOpen}
          onOpenChange={setExportOpen}
          sessionEvents={unblockedEvents}
          markers={markers}
          persistToDb={settings.persistToDb}
          onImportedEvents={(imported) => {
            setDbEvents((prev) => {
              const map = new Map(prev.map((e) => [e.id, e]))
              for (const ev of imported) map.set(ev.id, ev)
              return Array.from(map.values())
            })
          }}
        />

        <SettingsDrawer
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          settings={settings}
          blockedUsersMap={blockedUsersMap}
          onUpdateSettings={updateSettings}
          onSelectPreset={applyPreset}
          onResetPanelSizes={() => {
            setSettings((prev) => {
              const nextSizes = { ...prev.panelSizesByPreset }
              delete nextSizes[layoutKey]
              return { ...prev, panelSizesByPreset: nextSizes }
            })
            toast.success('已重置当前布局面板比例')
          }}
          onUnblockUid={(uid) =>
            setSettings((prev) => ({
              ...prev,
              blockedUids: prev.blockedUids.filter((id) => id !== uid),
            }))
          }
          onClearBlockedUids={() => updateSettings({ blockedUids: [] })}
          onClearLocalDb={handleClearLocalDb}
          onOpenExportModal={() => {
            setSettingsOpen(false)
            setExportOpen(true)
          }}
          onUserNotesImported={(notes) => {
            setUserNotesMap((prev) => {
              const next = new Map(prev)
              for (const n of notes) next.set(n.userKey, n)
              return next
            })
          }}
        />

        <ShortcutsModal
          open={shortcutsOpen}
          onOpenChange={setShortcutsOpen}
        />

        <FanTodayReminderDialog
          open={todayReminderOpen}
          onOpenChange={setTodayReminderOpen}
          reminders={fanProfiles.todayReminders}
          privacyMode={privacyMode}
          onTogglePrivacyMode={() => setPrivacyMode((v) => !v)}
          onNavigateManage={onNavigateManage}
        />
      </div>
    </TooltipProvider>
  )
}
