import { Button, ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@vtsuru/ui'
import { Coins, LayoutGrid, MessageSquare, MessageSquareHeart } from 'lucide-react'
import { Fragment, useMemo, useState, type DragEvent } from 'react'

import type { CardGrid } from './cardGrid'
import { DanmakuStreamPanel } from './DanmakuStreamPanel'
import type { EmojiMap } from './message'
import { PanelFrame } from './PanelFrame'
import { RevenuePanel } from './RevenuePanel'
import type { SaveImageTarget } from './SaveImageModal'
import type { DanmakuPulseResult } from './search'
import { getToolPanelIcon, ToolPanelBody } from './ToolPanels'
import {
  LAYOUT_PRESETS,
  PANEL_DEFINITIONS,
  type CollapsedDashboardEvent,
  type DashboardEvent,
  type DashboardSettings,
  type LayoutColumnCount,
  type PanelId,
  type SpeechControlActions,
  type TranscriptEntry,
} from './types'
import type { FanInlineMeta } from './useFanProfiles'

function getDefaultColumnWidths(columns: LayoutColumnCount): number[] {
  if (columns === 1) return [100]
  if (columns === 3) return [42, 30, 28]
  return [58, 42]
}

export interface DashboardWorkspaceProps {
  settings: DashboardSettings
  unblockedEvents: readonly DashboardEvent[]
  danmakuEvents: readonly CollapsedDashboardEvent[]
  interactionEvents: readonly DashboardEvent[]
  pulse: DanmakuPulseResult
  emojis: EmojiMap
  cardGrid: CardGrid
  unreadPaidCount: number
  accountId?: number
  accountName?: string
  biliAuthCode?: string | null
  isDemoMode: boolean
  canBanUser: boolean
  speechActions?: SpeechControlActions
  transcripts?: readonly TranscriptEntry[]
  translations: ReadonlyMap<string, string>
  getFanMeta: (event: DashboardEvent) => FanInlineMeta
  hasUserNote: (event: DashboardEvent) => boolean
  onUpdateSettings: (patch: Partial<DashboardSettings>) => void
  onLayoutChanged: (layoutKey: string, layout: Record<string, number>) => void
  onMovePanel: (panelId: PanelId, delta: -1 | 1) => void
  onTogglePanel: (panelId: PanelId) => void
  onReorderPanels: (sourceId: PanelId, targetId: PanelId) => void
  onMarkRead: (ids: readonly string[], read: boolean) => void
  onMarkHighlight: (event: DashboardEvent) => void
  onQuickMark: (
    label: string,
    note?: string,
    source?: 'manual' | 'shortcut',
    username?: string,
  ) => void
  onOpenUserMenu: (event: DashboardEvent) => void
  onFilterByUser: (uid: number, uname: string) => void
  onBlockUser: (uid: number, uname: string) => void
  onBanUser: (uid: number, uname: string) => void
  onTranslateEvent: (event: DashboardEvent) => void
  onRememberEvent: (event: DashboardEvent) => void
  onSaveImage: (target: SaveImageTarget) => void
  onHideCardSlot: (slotIndex: number) => void
  onNavigateManage?: (path: string) => void
}

export function computeWorkspaceLayoutKey(settings: DashboardSettings): string {
  const activePreset = LAYOUT_PRESETS[settings.layoutPreset]
  const effectiveColumns: LayoutColumnCount = settings.columnsOverride ?? activePreset.columns
  const activeCount = Math.min(effectiveColumns, Math.max(1, settings.activePanels.length))
  return `${settings.layoutPreset}:${activeCount}`
}

export function DashboardWorkspace({
  settings,
  unblockedEvents,
  danmakuEvents,
  interactionEvents,
  pulse,
  emojis,
  cardGrid,
  unreadPaidCount,
  accountId,
  accountName,
  biliAuthCode,
  isDemoMode,
  canBanUser,
  speechActions,
  transcripts,
  translations,
  getFanMeta,
  hasUserNote,
  onUpdateSettings,
  onLayoutChanged,
  onMovePanel,
  onTogglePanel,
  onReorderPanels,
  onMarkRead,
  onMarkHighlight,
  onQuickMark,
  onOpenUserMenu,
  onFilterByUser,
  onBlockUser,
  onBanUser,
  onTranslateEvent,
  onRememberEvent,
  onSaveImage,
  onHideCardSlot,
  onNavigateManage,
}: DashboardWorkspaceProps) {
  const [draggedPanelId, setDraggedPanelId] = useState<PanelId | null>(null)
  const [dragTargetPanelId, setDragTargetPanelId] = useState<PanelId | null>(null)

  const activePreset = LAYOUT_PRESETS[settings.layoutPreset]
  const effectiveColumns: LayoutColumnCount = settings.columnsOverride ?? activePreset.columns

  const orderedActivePanels = useMemo(() => {
    const activeSet = new Set(settings.activePanels)
    const ordered = settings.panelOrder.filter((id) => activeSet.has(id))
    for (const id of settings.activePanels) {
      if (!ordered.includes(id)) ordered.push(id)
    }
    return ordered
  }, [settings.activePanels, settings.panelOrder])

  const columnGroups = useMemo(() => {
    const cols: PanelId[][] = Array.from({ length: effectiveColumns }, () => [])
    if (orderedActivePanels.length === 0) return cols
    if (effectiveColumns === 1) {
      cols[0] = [...orderedActivePanels]
      return cols
    }
    const primary = orderedActivePanels.includes(activePreset.primaryPanel)
      ? activePreset.primaryPanel
      : orderedActivePanels[0]!
    cols[0]!.push(primary)
    const rest = orderedActivePanels.filter((id) => id !== primary)
    rest.forEach((id, idx) => {
      const colIdx = 1 + (idx % (effectiveColumns - 1))
      cols[colIdx]!.push(id)
    })
    return cols.filter((group) => group.length > 0)
  }, [activePreset.primaryPanel, effectiveColumns, orderedActivePanels])

  const layoutKey = `${settings.layoutPreset}:${columnGroups.length}`
  const savedLayout = settings.panelSizesByPreset[layoutKey] ?? {}
  const defaultWidths = getDefaultColumnWidths(columnGroups.length as LayoutColumnCount)

  const renderPanelContent = (panelId: PanelId, index: number) => {
    const def = PANEL_DEFINITIONS[panelId]
    const moveProps = {
      canMoveUp: index > 0,
      canMoveDown: index < orderedActivePanels.length - 1,
      onMoveUp: () => onMovePanel(panelId, -1),
      onMoveDown: () => onMovePanel(panelId, 1),
      onClose: () => onTogglePanel(panelId),
      onDragStart: (id: PanelId, _ev: DragEvent<HTMLDivElement>) => setDraggedPanelId(id),
      onDragOver: (id: PanelId) => {
        if (draggedPanelId && draggedPanelId !== id) setDragTargetPanelId(id)
      },
      onDrop: (id: PanelId) => {
        if (draggedPanelId && draggedPanelId !== id) {
          onReorderPanels(draggedPanelId, id)
        }
        setDraggedPanelId(null)
        setDragTargetPanelId(null)
      },
      isDragTarget: dragTargetPanelId === panelId && draggedPanelId !== panelId,
    }

    if (panelId === 'danmaku') {
      return (
        <PanelFrame
          key={panelId}
          panelId={panelId}
          title={def.label}
          icon={<MessageSquare className="size-3.5" />}
          badge={danmakuEvents.length}
          className="h-full"
          actions={
            <div className="flex items-center gap-1">
              <Button
                size="xs"
                variant={settings.cardMode ? 'secondary' : 'ghost'}
                onClick={() => onUpdateSettings({ cardMode: !settings.cardMode })}
              >
                <LayoutGrid />
                卡片模式
              </Button>
              {!settings.cardMode && (
                <Button
                  size="xs"
                  variant={settings.autoScroll ? 'secondary' : 'ghost'}
                  onClick={() => onUpdateSettings({ autoScroll: !settings.autoScroll })}
                >
                  自动滚动
                </Button>
              )}
              <Button
                size="xs"
                variant={settings.onlyQuestions ? 'secondary' : 'ghost'}
                onClick={() => onUpdateSettings({ onlyQuestions: !settings.onlyQuestions })}
              >
                只看提问
              </Button>
            </div>
          }
          {...moveProps}
        >
          <DanmakuStreamPanel
            events={danmakuEvents}
            interactionEvents={interactionEvents}
            pulse={pulse}
            emojis={emojis}
            cardGrid={cardGrid}
            cardMode={settings.cardMode}
            showDanmakuPulse={settings.showDanmakuPulse}
            showAvatar={settings.showAvatar}
            showMedal={settings.showMedal}
            absoluteTime={settings.absoluteTime}
            fontSize={settings.fontSize}
            autoScroll={settings.autoScroll}
            showInteractionStrip={settings.showInteractionStrip}
            canBanUser={canBanUser}
            canSpeak={Boolean(speechActions?.speakEvent)}
            translations={translations}
            getFanMeta={getFanMeta}
            hasUserNote={hasUserNote}
            onToggleInteractionStrip={() =>
              onUpdateSettings({ showInteractionStrip: !settings.showInteractionStrip })
            }
            onMarkRead={onMarkRead}
            onMarkHighlight={onMarkHighlight}
            onMarkSpike={(label) => onQuickMark(label, '热词脉冲触发', 'manual')}
            onOpenUserMenu={onOpenUserMenu}
            onFilterByUser={onFilterByUser}
            onBlockUser={onBlockUser}
            onBanUser={onBanUser}
            onTranslateEvent={onTranslateEvent}
            onSpeakEvent={speechActions?.speakEvent}
            onRememberEvent={onRememberEvent}
            onSaveImage={(ev) => onSaveImage({ kind: 'single', event: ev })}
            onHideCardSlot={onHideCardSlot}
            onApplyKeywordFilter={(word) => onFilterByUser(0, word)}
          />
        </PanelFrame>
      )
    }

    if (panelId === 'sc' || panelId === 'gift') {
      const mode = panelId
      const targetList = unblockedEvents.filter((ev) =>
        mode === 'sc'
          ? ev.type === 'sc' || ev.type === 'guard'
          : ev.type === 'gift' || ev.type === 'guard',
      )
      return (
        <PanelFrame
          key={panelId}
          panelId={panelId}
          title={def.label}
          icon={
            mode === 'sc' ? (
              <MessageSquareHeart className="size-3.5" />
            ) : (
              <Coins className="size-3.5" />
            )
          }
          badge={targetList.length}
          className="h-full"
          {...moveProps}
        >
          <RevenuePanel
            mode={mode}
            events={unblockedEvents}
            emojis={emojis}
            sortBy={settings.scGiftSortBy}
            readFilter={settings.scGiftReadFilter}
            giftMinPrice={settings.giftMinPrice}
            showFreeGift={settings.showFreeGift}
            showAvatar={settings.showAvatar}
            showMedal={settings.showMedal}
            absoluteTime={settings.absoluteTime}
            translations={translations}
            onChangeSortBy={(scGiftSortBy) => onUpdateSettings({ scGiftSortBy })}
            onChangeReadFilter={(scGiftReadFilter) => onUpdateSettings({ scGiftReadFilter })}
            onChangeGiftFilter={(patch) => onUpdateSettings(patch)}
            onMarkRead={onMarkRead}
            onMarkAllRead={(ids) => onMarkRead(ids, true)}
            onOpenUserMenu={onOpenUserMenu}
            onSaveImage={(ev) => onSaveImage({ kind: 'single', event: ev })}
            onSaveLongImage={(evs, title) => onSaveImage({ kind: 'long', title, events: evs })}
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
        badge={panelId === 'todo' && unreadPaidCount > 0 ? unreadPaidCount : undefined}
        className="h-full"
        {...moveProps}
      >
        <ToolPanelBody
          panelId={panelId}
          events={unblockedEvents}
          accountId={accountId}
          biliAuthCode={biliAuthCode}
          isDemoMode={isDemoMode}
          transcripts={transcripts}
          onQuickMark={(label, note) => onQuickMark(label, note, 'manual', accountName)}
          onMarkRead={onMarkRead}
          onOpenUserMenu={onOpenUserMenu}
          onNavigateManage={onNavigateManage}
        />
      </PanelFrame>
    )
  }

  return (
    <div className="min-h-[460px] flex-1">
      <ResizablePanelGroup
        key={layoutKey}
        orientation="horizontal"
        onLayoutChanged={(layout) => onLayoutChanged(layoutKey, layout)}
      >
        {columnGroups.map((colPanels, colIdx) => {
          const colId = `col-${colIdx}`
          const colWidth = savedLayout[colId] ?? defaultWidths[colIdx] ?? 33
          return (
            <Fragment key={colId}>
              {colIdx > 0 && <ResizableHandle withHandle />}
              <ResizablePanel
                id={colId}
                defaultSize={`${colWidth}%`}
                minSize="18%"
              >
                {colPanels.length === 1 ? (
                  renderPanelContent(colPanels[0]!, orderedActivePanels.indexOf(colPanels[0]!))
                ) : (
                  <ResizablePanelGroup
                    key={`${layoutKey}:${colId}:${colPanels.join(',')}`}
                    orientation="vertical"
                    onLayoutChanged={(layout) => onLayoutChanged(layoutKey, layout)}
                  >
                    {colPanels.map((panelId, pIdx) => {
                      const panelHeight =
                        savedLayout[`panel-${panelId}`] ??
                        Math.round((100 / colPanels.length) * 10) / 10
                      return (
                        <Fragment key={panelId}>
                          {pIdx > 0 && <ResizableHandle withHandle />}
                          <ResizablePanel
                            id={`panel-${panelId}`}
                            defaultSize={`${panelHeight}%`}
                            minSize="15%"
                          >
                            {renderPanelContent(panelId, orderedActivePanels.indexOf(panelId))}
                          </ResizablePanel>
                        </Fragment>
                      )
                    })}
                  </ResizablePanelGroup>
                )}
              </ResizablePanel>
            </Fragment>
          )
        })}
      </ResizablePanelGroup>
    </div>
  )
}
