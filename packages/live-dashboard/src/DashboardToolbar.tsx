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
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  FormField,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SimpleTooltip,
  StatusBadge,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  Bookmark,
  CheckCheck,
  Clock,
  Coins,
  Download,
  EyeOff,
  HelpCircle,
  History,
  Image as ImageIcon,
  Keyboard,
  LayoutGrid,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useState, type ReactNode, type RefObject } from 'react'

import type { DanmakuPulseResult } from './search'
import { SpeechStatusPill } from './SpeechStatusPill'
import {
  ALL_PANEL_IDS,
  LAYOUT_PRESETS,
  PANEL_DEFINITIONS,
  type DanmakuConnectionInfo,
  type DashboardMarker,
  type DashboardSettings,
  type LayoutPresetId,
  type PanelId,
  type SpeechControlActions,
  type SpeechControlState,
} from './types'

const DSL_EXAMPLES: ReadonlyArray<{ expr: string; label: string }> = [
  { expr: 'type:sc,gift', label: 'SC 或礼物' },
  { expr: 'price:>=100', label: '金额 >= 100' },
  { expr: 'price:30..100', label: '金额 30~100' },
  { expr: 'medal:星海', label: '按粉丝牌' },
  { expr: 'note:常客', label: '按本地备注' },
  { expr: 'time:10m', label: '最近 10 分钟' },
  { expr: '-type:enter', label: '排除进房' },
]

export type HistoryRangeMode = 'session' | '1h' | 'today' | '7d' | 'custom'

export interface DashboardToolbarProps {
  roomId: number
  roomTitle: string
  isLive: boolean
  onlineCount: number
  demoRunning: boolean
  danmakuCount: number
  totalRevenue: number
  pulse: DanmakuPulseResult
  markers: readonly DashboardMarker[]
  danmakuConnection?: DanmakuConnectionInfo
  speech?: SpeechControlState
  speechActions?: SpeechControlActions
  searchQuery: string
  searchInputRef: RefObject<HTMLInputElement | null>
  settings: DashboardSettings
  historyRange: HistoryRangeMode
  historyCustomStart: string
  historyCustomEnd: string
  markerDialogOpen: boolean
  privacyMode: boolean
  todayReminderCount: number
  onToggleDemo: () => void
  onQuickMark: (label: string, note?: string) => void
  onDeleteMarker: (id: string) => void
  onSetMarkerDialogOpen: (open: boolean) => void
  onCaptureLongImage: () => void
  onOpenShortcuts: () => void
  onSearchChange: (q: string) => void
  onChangeHistoryCustomStart: (val: string) => void
  onChangeHistoryCustomEnd: (val: string) => void
  onLoadHistoryRange: (range: HistoryRangeMode) => void
  onUpdateSettings: (patch: Partial<DashboardSettings>) => void
  onSelectPreset: (presetId: LayoutPresetId) => void
  onTogglePanel: (panelId: PanelId) => void
  onMarkAllDanmakuRead: () => void
  onOpenExportModal: () => void
  onTogglePrivacyMode: () => void
  onOpenTodayReminder: () => void
  onOpenSettings: () => void
  children?: ReactNode
}

export function DashboardToolbar({
  roomId,
  roomTitle,
  isLive,
  onlineCount,
  demoRunning,
  danmakuCount,
  totalRevenue,
  pulse,
  markers,
  danmakuConnection,
  speech,
  speechActions,
  searchQuery,
  searchInputRef,
  settings,
  historyRange,
  historyCustomStart,
  historyCustomEnd,
  markerDialogOpen,
  privacyMode,
  todayReminderCount,
  onToggleDemo,
  onQuickMark,
  onDeleteMarker,
  onSetMarkerDialogOpen,
  onCaptureLongImage,
  onOpenShortcuts,
  onSearchChange,
  onChangeHistoryCustomStart,
  onChangeHistoryCustomEnd,
  onLoadHistoryRange,
  onUpdateSettings,
  onSelectPreset,
  onTogglePanel,
  onMarkAllDanmakuRead,
  onOpenExportModal,
  onTogglePrivacyMode,
  onOpenTodayReminder,
  onOpenSettings,
  children,
}: DashboardToolbarProps) {
  const [markerLabelDraft, setMarkerLabelDraft] = useState('')
  const [markerNoteDraft, setMarkerNoteDraft] = useState('')

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border bg-card px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            tone={
              danmakuConnection?.status === 'connected' || isLive
                ? 'success'
                : danmakuConnection?.status === 'error'
                  ? 'danger'
                  : demoRunning
                    ? 'info'
                    : 'neutral'
            }
          >
            {danmakuConnection?.status === 'connected'
              ? '弹幕已连接'
              : danmakuConnection?.isServerFetcherOnline
                ? '云端收集中'
                : isLive
                  ? '直播中'
                  : demoRunning
                    ? '演示流'
                    : '待机中'}
          </StatusBadge>
          <span className="max-w-[220px] truncate text-sm font-semibold text-foreground">
            {roomTitle}
          </span>
          <Badge
            variant="secondary"
            className="tabular-nums"
          >
            房间 {roomId}
          </Badge>
          <CopyButton
            text={String(roomId)}
            size="xs"
            label="复制房号"
          />
          {danmakuConnection?.onReconnect && danmakuConnection.status !== 'connected' && (
            <SimpleTooltip content={danmakuConnection.error || '重新连接直播间弹幕'}>
              <Button
                size="xs"
                variant="outline"
                onClick={danmakuConnection.onReconnect}
              >
                <RefreshCw />
                重连弹幕
              </Button>
            </SimpleTooltip>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className="gap-1 tabular-nums"
          >
            <Users className="size-3" />
            {onlineCount}
          </Badge>
          <Badge
            variant="outline"
            className="gap-1 tabular-nums"
          >
            <MessageSquare className="size-3" />
            {danmakuCount}
          </Badge>
          <Badge
            variant="outline"
            className="gap-1 tabular-nums text-amber-600 dark:text-amber-400"
          >
            <Coins className="size-3" />¥{totalRevenue}
          </Badge>
          <Badge
            variant={pulse.isSpike ? 'warning' : 'outline'}
            className="tabular-nums"
          >
            {pulse.ratePerMinute.toFixed(0)}/分
          </Badge>
          {markers.length > 0 && (
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    size="xs"
                    variant="outline"
                    className="gap-1 tabular-nums"
                  />
                }
              >
                <Bookmark className="size-3 text-brand" />
                打点 {markers.length}
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-80 space-y-2 p-3 text-xs"
              >
                <div className="font-semibold text-foreground">高光打点记录</div>
                <div className="scrollbar-thin max-h-60 space-y-1.5 overflow-y-auto">
                  {markers.slice(0, 20).map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-2 rounded-md border border-border px-2 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-foreground">{m.label}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {dayjs(m.timestamp).format('HH:mm:ss')}
                          {m.note ? ` · ${m.note}` : ''}
                        </div>
                      </div>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        onClick={() => onDeleteMarker(m.id)}
                        aria-label="删除打点"
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          )}

          <SpeechStatusPill
            speech={speech}
            actions={speechActions}
          />

          <Button
            variant={demoRunning ? 'secondary' : 'outline'}
            size="sm"
            onClick={onToggleDemo}
          >
            {demoRunning ? <Pause /> : <Play />}
            {demoRunning ? '暂停演示' : '演示流'}
          </Button>

          <Dialog
            open={markerDialogOpen}
            onOpenChange={onSetMarkerDialogOpen}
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
              打点
            </DialogTrigger>
            <DialogContent className="sm:max-w-[400px]">
              <DialogHeader>
                <DialogTitle>记录高光打点</DialogTitle>
                <DialogDescription>保存到本机，并同步出现在场次数据复盘时间轴</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-1">
                <FormField label="高光标题">
                  <Input
                    value={markerLabelDraft}
                    onChange={(e) => setMarkerLabelDraft(e.target.value)}
                    placeholder="例如：副歌高音 / 经典名场面"
                  />
                </FormField>
                <FormField label="补充备注（可选）">
                  <Input
                    value={markerNoteDraft}
                    onChange={(e) => setMarkerNoteDraft(e.target.value)}
                    placeholder="便于剪辑回溯"
                  />
                </FormField>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => onSetMarkerDialogOpen(false)}
                >
                  取消
                </Button>
                <Button
                  variant="brand"
                  onClick={() => {
                    onQuickMark(markerLabelDraft || '高光打点', markerNoteDraft)
                    setMarkerLabelDraft('')
                    setMarkerNoteDraft('')
                    onSetMarkerDialogOpen(false)
                  }}
                >
                  保存打点
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <SimpleTooltip content="保存当前付费/弹幕卡片长图">
            <Button
              variant="outline"
              size="sm"
              onClick={onCaptureLongImage}
            >
              <ImageIcon />
              长图
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="快捷键说明 (?)">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onOpenShortcuts}
              aria-label="快捷键说明"
            >
              <Keyboard />
            </Button>
          </SimpleTooltip>
        </div>
      </header>

      {children}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-border bg-card px-3 py-2">
        <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:max-w-[380px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="搜索关键词或 DSL（如 type:sc price:>=50 note:常客 time:10m）"
              className="pl-8 pr-8"
            />
            {searchQuery && (
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={() => onSearchChange('')}
                className="absolute right-1 top-1/2 -translate-y-1/2"
                aria-label="清空搜索"
              >
                <X />
              </Button>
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
              className="w-80 space-y-2 p-3 text-xs"
            >
              <div className="font-semibold text-foreground">搜索 DSL 快捷语法</div>
              <p className="text-muted-foreground">
                支持 <code className="text-foreground">type:</code>、
                <code className="text-foreground">uid:</code>、
                <code className="text-foreground">ouid:</code>、
                <code className="text-foreground">medal:</code>、
                <code className="text-foreground">price:</code>、
                <code className="text-foreground">note:</code>、
                <code className="text-foreground">time:</code>，前缀{' '}
                <code className="text-foreground">-</code> 表示排除。
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DSL_EXAMPLES.map((item) => (
                  <Button
                    key={item.expr}
                    size="xs"
                    variant="outline"
                    onClick={() => onSearchChange(item.expr)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant={historyRange !== 'session' ? 'secondary' : 'outline'}
                  size="sm"
                />
              }
            >
              <History />
              {historyRange === 'session'
                ? '实时会话'
                : historyRange === '1h'
                  ? '近 1 小时'
                  : historyRange === 'today'
                    ? '今天历史'
                    : historyRange === '7d'
                      ? '近 7 天'
                      : '自定义范围'}
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-72 space-y-2.5 p-3 text-xs"
            >
              <div className="font-semibold text-foreground">数据源时间范围</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['session', '当前实时会话'],
                    ['1h', '最近 1 小时'],
                    ['today', '今天全天'],
                    ['7d', '最近 7 天'],
                  ] as const
                ).map(([r, label]) => (
                  <Button
                    key={r}
                    size="xs"
                    variant={historyRange === r ? 'default' : 'outline'}
                    onClick={() => onLoadHistoryRange(r)}
                  >
                    <Clock className="size-3" />
                    {label}
                  </Button>
                ))}
              </div>
              <div className="space-y-1.5 border-t border-border pt-2">
                <Input
                  type="datetime-local"
                  value={historyCustomStart}
                  onChange={(e) => onChangeHistoryCustomStart(e.target.value)}
                />
                <Input
                  type="datetime-local"
                  value={historyCustomEnd}
                  onChange={(e) => onChangeHistoryCustomEnd(e.target.value)}
                />
                <Button
                  size="xs"
                  variant="secondary"
                  className="w-full"
                  onClick={() => onLoadHistoryRange('custom')}
                >
                  查询自定义时间段
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <Button
            variant={settings.hideRead ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => onUpdateSettings({ hideRead: !settings.hideRead })}
          >
            <EyeOff />
            隐已读
          </Button>
          <Button
            variant={settings.collapseRepeats ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => onUpdateSettings({ collapseRepeats: !settings.collapseRepeats })}
          >
            合并重复
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Select
            value={settings.layoutPreset}
            onValueChange={(value) => {
              if (value) onSelectPreset(value as LayoutPresetId)
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(LAYOUT_PRESETS).map((preset) => (
                <SelectItem
                  key={preset.id}
                  value={preset.id}
                >
                  {preset.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                />
              }
            >
              <LayoutGrid />
              面板 ({settings.activePanels.length})
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56"
            >
              <DropdownMenuLabel>启用的工作区面板</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {ALL_PANEL_IDS.map((panelId) => (
                <DropdownMenuCheckboxItem
                  key={panelId}
                  checked={settings.activePanels.includes(panelId)}
                  onCheckedChange={() => onTogglePanel(panelId)}
                >
                  {PANEL_DEFINITIONS[panelId].label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="outline"
            size="sm"
            onClick={onMarkAllDanmakuRead}
          >
            <CheckCheck />
            全已读
          </Button>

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
              <DropdownMenuItem onClick={onOpenExportModal}>
                按时间段导出（XLSX / CSV / JSON）...
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  onTogglePrivacyMode()
                  toast.info(!privacyMode ? '已开启防露屏遮罩' : '已关闭防露屏遮罩')
                }}
              >
                {privacyMode ? '关闭防露屏遮罩' : '开启防露屏遮罩'}
              </DropdownMenuItem>
              {todayReminderCount > 0 && (
                <DropdownMenuItem onClick={onOpenTodayReminder}>
                  查看今日特别关心（{todayReminderCount}）
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="outline"
            size="sm"
            onClick={onOpenSettings}
          >
            <SlidersHorizontal />
            设置
          </Button>
        </div>
      </div>
    </>
  )
}
